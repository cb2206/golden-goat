// Island heightfield, road network data, terrain mesh + collider, water, grass.
import * as THREE from 'three';
import { G, CG, groups, ALL } from '../core/ctx.js';
import { blockAt } from './city.js';
import { fbm, noise2, smooth, lerp, clamp, hyp, canvasTex, rng } from '../core/util.js';

export const N = 300, CELL = 3, HALF = (N * CELL) / 2, WATER = 0, CITY_Y = 4;
export const ROAD = 12, STEP = 60, LINES = [-180, -120, -60, 0, 60, 120, 180], CITY = 180;
export const LAKE = { x: 255, z: -200, r: 78 }, MOUNT = { x: -262, z: -262, r: 118, h: 88 };
export const FARM = { x: -285, z: 175 }, FAIR = { x: 262, z: 215 }, BEACH = { x: 40, z: 345 };
// offshore islands in the four corners, only reachable by boat, cannon or UFO
export const ISLES = { pirate: { x: 385, z: 385, r: 52 }, volcano: { x: -384, z: 384, r: 58 }, disco: { x: 388, z: -388, r: 50 }, henge: { x: -390, z: -390, r: 48 } }; export const CRATER = 9, CONE = 21;
export const LIMIT = 470; // beyond this the shark (goats) turns you around
const H = new Float32Array((N + 1) * (N + 1)), RD = new Float32Array((N + 1) * (N + 1)).fill(999);
const at = (i, j) => H[j * (N + 1) + i];

function base(x, z) {
  const ang = Math.atan2(z, x), r = hyp(x, z), rim = 385 + 28 * noise2(Math.cos(ang) * 2.2 + 5, Math.sin(ang) * 2.2) + 10 * noise2(Math.cos(ang) * 7, Math.sin(ang) * 7 + 3);
  let h = 4.2 + (fbm(x * 0.011, z * 0.011, 4) + 0.12) * 11;
  h = Math.max(h, 2.6);
  const cx = Math.max(Math.abs(x), Math.abs(z)); h = lerp(CITY_Y, h, smooth(CITY + 16, CITY + 62, cx));
  // mountain
  const md = hyp(x - MOUNT.x, z - MOUNT.z), m = smooth(MOUNT.r, 0, md), ridge = Math.abs(fbm(x * 0.022 + 40, z * 0.022, 4));
  h += Math.pow(m, 1.25) * MOUNT.h * (1 - ridge * 0.42 * smooth(12, 45, md)); h = lerp(h, 4.2 + MOUNT.h * 0.94, smooth(24, 12, md));
  // farm + fairground gently levelled
  h = lerp(h, 5, 0.85 * smooth(75, 45, hyp(x - FARM.x, z - FARM.z))); h = lerp(h, 3.6, smooth(85, 60, hyp(x - FAIR.x, z - FAIR.z)));
  // lake basin
  const ld = hyp(x - LAKE.x, (z - LAKE.z) * 1.12) + 9 * noise2(x * 0.03, z * 0.03); h = lerp(-8, h, smooth(LAKE.r * 0.45, LAKE.r + 10, ld)); 
  // coast: beach shelf then sea floor
  const c = smooth(rim + 34, rim - 34, r); h = lerp(-14, h, c); if (c < 1 && h > 0) h = Math.min(h, lerp(0, h, smooth(0.45, 1, c)) + 0.6);
  for (const k in ISLES) { const I = ISLES[k], d = hyp(x - I.x, z - I.z) + 3 * noise2(x * 0.06 + 7, z * 0.06); if (d > I.r + 4) continue; let y = lerp(-14, -1.2, smooth(I.r, I.r * 0.72, d)) + 4.4 * smooth(I.r * 0.8, I.r * 0.4, d); const e = hyp(x - I.x, z - I.z); if (k === 'volcano') { y += CONE * smooth(31, CRATER, e); y = lerp(y, 3.2 + CONE - 7, smooth(CRATER, CRATER - 4, e)); } else if (k === 'pirate') y += 5 * smooth(17, 4, hyp(x - I.x - 14, z - I.z - 12)); h = Math.max(h, y); }
  return h;
}

// --- country roads --------------------------------------------------------
export const roads = []; // {pts:[Vector3], w, loop, dirt}
function spline(cp, { loop = false, w = 10, dirt = false, min = 2.4, sm = 26 } = {}) {
  const c = new THREE.CatmullRomCurve3(cp.map(([x, z]) => new THREE.Vector3(x, 0, z)), loop, 'centripetal'), n = Math.ceil(c.getLength() / 3), pts = c.getSpacedPoints(n);
  if (loop) pts.pop();
  let hs = pts.map((p) => Math.max(min, base(p.x, p.z)));
  for (let it = 0; it < sm; it++) hs = hs.map((h, i) => { const a = loop ? hs[(i + hs.length - 1) % hs.length] : hs[Math.max(0, i - 1)], b = loop ? hs[(i + 1) % hs.length] : hs[Math.min(hs.length - 1, i + 1)]; return !loop && (i === 0 || i === hs.length - 1) ? h : (a + b + h) / 3; });
  pts.forEach((p, i) => { p.y = hs[i]; }); const r = { pts, w, loop, dirt }; roads.push(r); return r;
}
export let ring, spiral, peakRamp;
export function buildTerrain() {
  ring = spline([[0, -262], [95, -270], [165, -292], [262, -300], [335, -252], [345, -165], [318, -70], [318, 40], [345, 130], [330, 250], [235, 306], [120, 288], [0, 268], [-120, 285], [-235, 268], [-335, 210], [-335, 100], [-282, 10], [-285, -80], [-205, -140], [-128, -205], [-90, -262]], { loop: true });
  spline([[0, -186], [0, -225], [0, -262]]); spline([[0, 186], [0, 226], [0, 268]]); spline([[186, 0], [250, 0], [318, -8]]); spline([[-186, 0], [-235, 2], [-282, 10]]);
  const sp = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = -0.35 + t * Math.PI * 3.4, r = lerp(100, 26, Math.pow(t, 0.85)); sp.push([MOUNT.x + Math.cos(a) * r, MOUNT.z + Math.sin(a) * r]); }
  spiral = spline([[-198, -146], [-172, -196], ...sp], { w: 8, dirt: true, sm: 10 });
  spline([[-335, 150], [-310, 160], [FARM.x, FARM.z]], { w: 6, dirt: true }); spline([[336, 200], [300, 208], [FAIR.x + 14, FAIR.z]], { w: 7, dirt: true });
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = base(i * CELL - HALF, j * CELL - HALF);
  const RH = new Float32Array(H.length), RW = new Float32Array(H.length), R = 8;
  for (const r of roads) for (const p of r.pts) {
    const ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (i < 0 || j < 0 || i > N || j > N) continue; const k = j * (N + 1) + i, d = Math.max(0, hyp(i * CELL - HALF - p.x, j * CELL - HALF - p.z) - r.w / 2);
      const w = Math.exp(-d * 1.2); RH[k] += p.y * w; RW[k] += w; if (d < RD[k]) RD[k] = d;
    }
  }
  for (let k = 0; k < H.length; k++) if (RD[k] < 20) { const i = k % (N + 1), j = (k / (N + 1)) | 0, inCity = Math.max(Math.abs(i * CELL - HALF), Math.abs(j * CELL - HALF)) < CITY + 10; if (!inCity) H[k] = lerp(RH[k] / RW[k], H[k], smooth(3, 17, RD[k])); }
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const c = Math.max(Math.abs(i * CELL - HALF), Math.abs(j * CELL - HALF)); if (c < CITY + 6) RD[j * (N + 1) + i] = 0; }
  // peak ramp launch direction: toward the city
  const a = Math.atan2(-MOUNT.x, -MOUNT.z); peakRamp = { x: MOUNT.x + Math.sin(a) * 17, z: MOUNT.z + Math.cos(a) * 17, yaw: a };
  mesh(); collider(); roadMeshes(); water(); if (G.lowFx) grass(9500, 38, 0.085, 0); else { grass(44000, 48, 0.078, 0); grass(38000, 15, 0.038, 1); }
}
export function heightAt(x, z) {
  const u = clamp((x + HALF) / CELL, 0, N - 1e-4), v = clamp((z + HALF) / CELL, 0, N - 1e-4), i = u | 0, j = v | 0, fx = u - i, fz = v - j;
  const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
  return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}
export function roadDist(x, z) { const i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL); return i < 0 || j < 0 || i > N || j > N ? 999 : RD[j * (N + 1) + i]; }
export const slopeAt = (x, z) => hyp(heightAt(x + 1.5, z) - heightAt(x - 1.5, z), heightAt(x, z + 1.5) - heightAt(x, z - 1.5)) / 3;
export const inCity = (x, z, pad = 0) => Math.abs(x) < CITY + 6 + pad && Math.abs(z) < CITY + 6 + pad;
export const isWater = (x, z) => heightAt(x, z) < WATER - 0.35;

let heightTex, maskTex;
function mesh() {
  const n1 = N + 1, pos = new Float32Array(n1 * n1 * 3), nor = new Float32Array(n1 * n1 * 3), col = new Float32Array(n1 * n1 * 3), idx = new Uint32Array(N * N * 6);
  const C = (h) => new THREE.Color(h), grassA = C(0x6fae3a), grassB = C(0x4f8f32), dry = C(0xb5a84c), sand = C(0xf0d59a), wet = C(0xb99a63), rock = C(0x8d8378), rock2 = C(0x6d655f), snow = C(0xf4f7ff), dirt = C(0xa9804d), field = C(0xd9b24a), basalt = C(0x453c40), ember = C(0x8a2a10), c = new THREE.Color();
  const mask = new Uint8Array(n1 * n1 * 4), hf = new Uint16Array(n1 * n1);
  for (let j = 0, k = 0; j < n1; j++) for (let i = 0; i < n1; i++, k++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, h = H[k]; pos.set([x, h, z], k * 3);
    const l = at(Math.max(0, i - 1), j), r = at(Math.min(N, i + 1), j), u = at(i, Math.max(0, j - 1)), d = at(i, Math.min(N, j + 1)), nx = l - r, nz = u - d, ny = 2 * CELL, L = hyp(nx, ny, nz); nor.set([nx / L, ny / L, nz / L], k * 3);
    const sl = 1 - ny / L, nz1 = fbm(x * 0.03, z * 0.03, 3), nz2 = noise2(x * 0.3, z * 0.3);
    c.copy(grassA).lerp(grassB, clamp(nz1 * 1.4 + 0.5)).lerp(dry, clamp(noise2(x * 0.012 + 9, z * 0.012) * 0.8)); let g = 1;
    const fd = hyp(x - FARM.x - 6, z - FARM.z + 72); if (fd < 40) { c.lerp(field, 0.85); }
    const sn = smooth(2.5, 1.35, h + nz2 * 0.35); c.lerp(sand, sn); g *= 1 - sn; if (h < 0.5) c.lerp(wet, smooth(0.5, -0.4, h));
    const rk = smooth(0.16, 0.3, sl + nz2 * 0.05); c.lerp(nz1 > 0 ? rock : rock2, rk); g *= 1 - rk;
    const sw = smooth(66, 74, h + nz1 * 14) * (1 - rk * 0.8); c.lerp(snow, sw); g *= 1 - sw;
    const rd = RD[k]; if (rd < 7) { c.lerp(dirt, smooth(6, 1, rd) * 0.55); g *= smooth(1.6, 4.5, rd); }
    if (inCity(x, z)) { g = 0; }
    const vd = hyp(x - ISLES.volcano.x, z - ISLES.volcano.z); if (vd < 60 && h > 0.6) { const k = smooth(1.5, 5, h); c.lerp(basalt, k * 0.9); if (vd < CRATER + 5) c.lerp(ember, smooth(CRATER + 5, CRATER - 2, vd) * 0.8); g *= 1 - k; }
    c.multiplyScalar(1 + nz2 * 0.05); col.set([c.r, c.g, c.b], k * 3);
    mask.set([clamp(g) * 255, clamp(c.r) * 255, clamp(c.g) * 255, clamp(c.b) * 255], k * 4); hf[k] = THREE.DataUtils.toHalfFloat(h);
  }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * n1 + i, b = a + 1, c2 = a + n1, d = c2 + 1; idx.set([a, c2, b, b, c2, d], k); k += 6; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  heightTex = new THREE.DataTexture(hf, n1, n1, THREE.RedFormat, THREE.HalfFloatType); heightTex.magFilter = heightTex.minFilter = THREE.LinearFilter; heightTex.needsUpdate = true;
  maskTex = new THREE.DataTexture(mask, n1, n1, THREE.RGBAFormat); maskTex.magFilter = maskTex.minFilter = THREE.LinearFilter; maskTex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }); mat.defines.GRIT = '1.6';
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float n=vn(vWP.xz*1.7)*.5+vn(vWP.xz*5.3)*.3+vn(vWP.xz*17.)*.2; float m=vn(vWP.xz*.09); diffuseColor.rgb*=.78+.36*n+.12*m;
        vec2 f=(vWP.xz-vec2(${(FARM.x + 6).toFixed(1)},${(FARM.z - 72).toFixed(1)})); if(length(f)<41.) diffuseColor.rgb*=.8+.28*smoothstep(-.4,.6,sin(vWP.x*2.2)); }`);
  };
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; G.scene.add(m); G.terrain = m;
}
function collider() {
  const R = G.R, hs = new Float32Array(H.length); for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) hs[i * (N + 1) + j] = at(i, j); // column-major: rows=z, cols=x
  G.terrainCol = G.world.createCollider(R.ColliderDesc.heightfield(N, N, hs, { x: N * CELL, y: 1, z: N * CELL }).setFriction(0.9).setCollisionGroups(groups(CG.STATIC, ALL))).handle;
}
function roadMeshes() {
  const tex = canvasTex(256, 512, (c, w, h) => {
    c.fillStyle = '#4b4c55'; c.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 9000; i++) { const v = 60 + r() * 45; c.fillStyle = `rgba(${v},${v},${v + 6},.35)`; c.fillRect(r() * w, r() * h, 2, 2); }
    c.fillStyle = '#efe9da'; c.fillRect(14, 0, 7, h); c.fillRect(w - 21, 0, 7, h); c.fillStyle = '#ffcf4a'; c.fillRect(w / 2 - 4, 60, 8, 220);
  }, { repeat: true });
  const dirtTex = canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#b08a56'; c.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 3000; i++) { c.fillStyle = r() > 0.5 ? 'rgba(90,60,30,.18)' : 'rgba(230,200,150,.2)'; c.fillRect(r() * w, r() * h, 3, 3); } c.fillStyle = 'rgba(80,52,26,.25)'; c.fillRect(26, 0, 18, h); c.fillRect(w - 44, 0, 18, h); }, { repeat: true });
  for (const r of roads) {
    const pos = [], uv = [], ind = [], n = r.pts.length, M = 6; let s = 0;
    for (let i = 0; i <= (r.loop ? n : n - 1); i++) {
      const p = r.pts[i % n], a = r.pts[r.loop ? (i + n - 1) % n : Math.max(0, i - 1)], b = r.pts[r.loop ? (i + 1) % n : Math.min(n - 1, i + 1)]; let dx = b.x - a.x, dz = b.z - a.z; const L = hyp(dx, dz); dx /= L; dz /= L; if (i) s += 3;
      for (let k = 0; k <= M; k++) { const o = (k / M - 0.5) * r.w, x = p.x + dz * o, z = p.z - dx * o; let y = -99; for (const [ax, az] of [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) y = Math.max(y, heightAt(x + ax, z + az)); pos.push(x, Math.min(y, heightAt(x, z) + 0.12) + 0.05, z); uv.push(k / M, s / 14); }
      if (i) { const q = (i - 1) * (M + 1); for (let k = 0; k < M; k++) { const A = q + k, B = A + 1, C = A + M + 1, D = C + 1; ind.push(A, B, C, B, D, C); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
    const rm = new THREE.MeshStandardMaterial({ map: r.dirt ? dirtTex : tex, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }); rm.defines.GRIT = r.dirt ? '2.' : '1.'; const m = new THREE.Mesh(g, rm); m.receiveShadow = true; G.scene.add(m);
  }
}
export const U = { time: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, night: { value: 0 }, player: { value: new THREE.Vector3() }, storm: { value: 0 }, cloud: { value: 0 }, snow: { value: 0 }, fog: { value: 0 }, bow: { value: 0 }, fogD: { value: 0.002 }, bend: { value: new THREE.Vector4(0, 0, 0, 0) } };
function water() {
  const g = new THREE.PlaneGeometry(2600, 2600, 1, 1); g.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...U, hTex: { value: heightTex } },
    vertexShader: `varying vec3 w; void main(){ w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform float time,night,fogD,storm,cloud; uniform vec3 sunDir,sunCol,sky,horizon; uniform sampler2D hTex; uniform float snow; varying vec3 w;
      #define snowK snow
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float wv(vec2 p){ float t=time*.9; return n(p*.16+t*.22)*1.1+n(p*.37-t*.31)*.55+n(p*.9+vec2(t*.6,-t*.4))*.22+n(p*2.3-t*.7)*.08; }
      void main(){
        float d=length(w.xz-cameraPosition.xz), e=.25+d*.004; vec2 p=w.xz; float a=wv(p),b=wv(p+vec2(e,0)),c=wv(p+vec2(0,e)); float amp=1./(1.+d*.008);
        vec3 N=normalize(vec3((a-b)/e*.55*amp,1.,(a-c)/e*.55*amp)), V=normalize(cameraPosition-w), R=reflect(-V,N); R.y=abs(R.y);
        vec2 uv=(p+${HALF.toFixed(1)})/${(N * CELL).toFixed(1)}; uv=(uv*${N}.+.5)/${N + 1}.; float H=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?-14.:texture2D(hTex,uv).r; float dep=max(0.,-H);
        float lum=mix(1.,.16,night)*mix(1.,.55,max(storm,cloud*.6)); vec3 deep=vec3(.012,.15,.27)*lum, shal=vec3(.08,.56,.56)*lum; vec3 col=mix(shal,deep,1.-exp(-dep*.32));
        float F=.03+.97*pow(1.-max(dot(N,V),0.),5.); vec3 rc=mix(horizon,sky,pow(clamp(R.y,0.,1.),.45)); col=mix(col,rc,clamp(F,0.,.85));
        col+=sunCol*pow(max(dot(R,sunDir),0.),420.)*7.+sunCol*pow(max(dot(R,sunDir),0.),50.)*.16;
        float ed=dep+(a-.9)*.28; float band=sin(dep*5.5-time*1.6+n(p*.5)*4.); float foam=smoothstep(.42,.0,ed)+smoothstep(.72,.95,band)*smoothstep(1.5,.1,dep)*.65; foam*=.55+.6*n(p*2.6+time*.25); col=mix(col,vec3(.95,.98,1.)*lum,clamp(foam,0.,.9));
        if(snowK>0.) col=mix(col,vec3(.86,.93,.97)*lum,snowK*.75*smoothstep(1.1,.1,dep)); float al=mix(.55,.97,1.-exp(-dep*.9)); al=max(al,clamp(foam,0.,1.)); if(H>.25) discard;
        float f=1.-exp(-fogD*fogD*d*d); col=mix(col,horizon,f); gl_FragColor=vec4(col,max(al,f)); }`,
  });
  const m = new THREE.Mesh(g, mat); m.position.y = WATER; m.renderOrder = 2; G.scene.add(m); G.water = m;
}
export let grassMesh;
// Grass fields wrap around the player: a wide one, and a dense one with fine blades close by. City parks get a mown version.
function grass(cnt, R, W, near) {
  const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.46, 0.32, 0, 0.46, 0.32, 0, -0.3, 0.68, 0, 0.3, 0.68, 0, 0, 1, 0], 3)); blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  const g = new THREE.InstancedBufferGeometry(); g.index = blade.index; g.setAttribute('position', blade.attributes.position); const o = new Float32Array(cnt * 4), r = rng(9 + near); for (let i = 0; i < cnt; i++) o.set([r() * R * 2, r() * R * 2, r(), r()], i * 4); g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = cnt;
  const park = new Float32Array(36); for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) park[j * 6 + i] = blockAt(-150 + i * STEP, -150 + j * STEP) === 'K' ? 1 : 0;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: U.time, uP: U.player, hTex: { value: heightTex }, mTex: { value: maskTex }, uB: U.bend, uPk: { value: park }, uSd: U.sunDir, uSc: U.sunCol, uNi: U.night });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 o; uniform float uT; uniform vec3 uP; uniform vec4 uB; uniform float uPk[36]; uniform sampler2D hTex,mTex; varying vec3 vG; varying float vY;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normalize(vec3((o.z-.5)*.7,1.,(o.w-.5)*.7));')
      .replace('#include <begin_vertex>', `
      vec2 R2=vec2(${(R * 2).toFixed(1)}); vec2 wp=mod(o.xy-uP.xz,R2)-R2*.5+uP.xz; vec2 uv=((wp+${HALF.toFixed(1)})/${CELL}.+.5)/${N + 1}.; vec4 mk=texture2D(mTex,uv); float gh=texture2D(hTex,uv).r; float mow=1.;
      vec2 pc=(wp+${CITY.toFixed(1)})/${STEP.toFixed(1)}; if(pc.x>0.&&pc.y>0.&&pc.x<6.&&pc.y<6.){ vec2 pf=abs(fract(pc)-.5)*${STEP.toFixed(1)}; float K=uPk[int(floor(pc.y))*6+int(floor(pc.x))]*step(max(pf.x,pf.y),20.4); mk=vec4(K,.155,.34,.045); gh=${(CITY_Y + 0.19).toFixed(2)}; mow=.5; }
      float dd=length(wp-uP.xz); float clump=.72+.5*sin(wp.x*.7+sin(wp.y*.43)*2.)*sin(wp.y*.61+1.3); float sc=smoothstep(.35,.8,mk.r+o.z*.3-.15)*smoothstep(${R}.,${(R * 0.72).toFixed(1)},dd); float an=o.w*6.283*7.; float hh=(.24+.42*o.z*clump)*sc*mow*(1.+dd*.006);
      float wnd=sin(uT*1.7+wp.x*.21+wp.y*.17)*.5+sin(uT*3.1+wp.x*.6)*.2; vec2 aw=wp-uB.xz; float push=smoothstep(uB.w,0.,length(aw))*step(abs(gh-uB.y),2.5); vec2 bn=vec2(.16,.1)*wnd+vec2(cos(an*1.7),sin(an*1.7))*.34*o.z+normalize(aw+.001)*push*.9;
      float y=position.y, fl=step(${G.lowFx ? '.992' : '.986'},fract(o.w*57.31+o.z))*step(.6,mk.r)*step(mow,1.); float wd=${W.toFixed(3)}*sc*(1.+dd*.03); float px=position.x*(fl>.5?(y>.6?2.6:.5):1.); if(fl>.5&&y>.99) px=0.;
      vec3 transformed=vec3(wp.x+cos(an)*px*wd+bn.x*y*y*hh, gh-.04+y*hh*(1.-push*.6)*(1.+fl*.25), wp.y+sin(an)*px*wd+bn.y*y*y*hh);
      vec3 tip=mk.gba*vec3(1.35,1.22,.8)+vec3(.03,.035,0.); vG=mix(mk.gba*.42,tip,smoothstep(0.,1.,y))*(.82+.4*fract(o.w*13.7)); if(fl>.5&&y>.6) vG=fract(o.z*7.)<.4?vec3(1.,.95,.9):fract(o.z*7.)<.7?vec3(1.,.72,.06):vec3(.95,.28,.5); vY=y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying float vY; uniform vec3 uSd,uSc; uniform float uNi;').replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float bk=pow(max(dot(normalize(-vViewPosition)*mat3(viewMatrix),uSd),0.),3.); totalEmissiveRadiance+=vG*uSc*bk*vY*.55*(1.-uNi); }'); // light shining through the blades
  };
  mat.customProgramCacheKey = () => 'grass' + near;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; G.scene.add(m); grassMesh ||= m; (G.grass ||= []).push(m);
}
