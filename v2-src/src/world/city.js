import * as THREE from 'three';
import { G, CG, groups, ALL } from '../core/ctx.js';
import { rng, Inst, merge, boxG, cylG, sphG, paint, xf, canvasTex, V3, yawQ, clamp, rand, hyp, rboxG } from '../core/util.js';
import { CITY_Y, STEP, LINES, ROAD, CITY, U, heightAt } from './terrain.js';

export const SW = 0.16, ladders = [], buildings = [], houses = [], pools = {}, stations = [], blocks = [];
const MAP = ['HHOHGH', 'HTTTTH', 'OTPTTO', 'HTTKTO', 'GOTTTH', 'HHHOHH'];
export const blockAt = (x, z) => { const i = Math.floor((x + CITY) / STEP), j = Math.floor((z + CITY) / STEP); return i >= 0 && j >= 0 && i < 6 && j < 6 ? MAP[j][i] : null; };
export function onBlock(x, z) { if (Math.abs(x) > CITY || Math.abs(z) > CITY) return false; const fx = (((x + CITY) % STEP) + STEP) % STEP, fz = (((z + CITY) % STEP) + STEP) % STEP, r = ROAD / 2; return fx > r && fx < STEP - r && fz > r && fz < STEP - r; }
export function groundY(x, z) { return onBlock(x, z) ? CITY_Y + SW : heightAt(x, z); }

export const fixedBox = (hx, hy, hz, x, y, z, yaw = 0, data = null) => {
  const c = G.world.createCollider(G.R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(yawQ(yaw)).setFriction(0.6).setCollisionGroups(groups(CG.STATIC, ALL))); if (data) G.colMap.set(c.handle, data); return c;
};

function facadeMat() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 }); m.defines.GRIT = '(1.-gGl)*.9';
  m.onBeforeCompile = (s) => {
    s.uniforms.uN = U.night; s.uniforms.uTm = U.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aSt; varying vec4 vSt; varying vec3 vL,vLN,vSc,vRd;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vSc=sc; vSt=aSt; vL=position*sc; vLN=normal;
      vec3 wP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; vRd=(wP-cameraPosition)*mat3(instanceMatrix[0].xyz/sc.x,instanceMatrix[1].xyz/sc.y,instanceMatrix[2].xyz/sc.z);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vSt; varying vec3 vL,vLN,vSc,vRd; uniform float uN,uTm; float gGl=0.; vec3 gEm=vec3(0.);
      float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      vec3 pal(float t){return .55+.35*cos(6.283*(t+vec3(0.,.33,.6)));}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if(abs(vLN.y)<.5){
        bool xf_=abs(vLN.x)>.5; float W=xf_?vSc.z:vSc.x; float u=(xf_?-vL.z*sign(vLN.x):vL.x*sign(vLN.z))+W*.5; float v=vL.y; vec3 rd=normalize(vRd); vec3 r=vec3(xf_?-rd.z*sign(vLN.x):rd.x*sign(vLN.z),rd.y,-dot(rd,vLN)); r.z=max(r.z,.02);
        float ww=vSt.y, fh=vSt.z, gl=vSt.w; float n=max(1.,floor(W/ww)); ww=W/n; float g0=vSc.y>7.?4.2:0.; bool shop=v<g0; float v2=shop?v:v-g0; float FH=shop?g0:(vSc.y-g0)/max(1.,floor((vSc.y-g0)/fh));
        if(shop){ww=W/max(1.,floor(W/5.));}
        vec2 id=vec2(floor(u/ww),floor(v2/FH)); vec2 f=vec2(fract(u/ww),fract(v2/FH)); vec2 mg=shop?vec2(.05,.09):mix(vec2(.2,.2),vec2(.035,.06),gl); 
        vec2 aa=vec2(fwidth(u/ww),fwidth(v2/FH)); vec2 q=smoothstep(mg-aa,mg+aa,f)*(1.-smoothstep(1.-mg-aa,1.-mg+aa,f)); if(shop) q.y=smoothstep(.1-aa.y,.1+aa.y,f.y)*(1.-smoothstep(.78-aa.y,.78+aa.y,f.y)); float win=q.x*q.y; float far=clamp(max(aa.x,aa.y)*1.6-.3,0.,1.);
        float rn=hh(id+vSt.x*91.+vLN.xz*13.), rn2=hh(id*1.7+vSt.x*37.+vLN.xz*5.);
        // interior mapping
        vec3 o=vec3(f*vec2(ww,FH),0.), sz=vec3(ww,FH,shop?6.:4.5); vec3 t3=vec3(((r.x>0.?sz.x:0.)-o.x)/r.x,((r.y>0.?sz.y:0.)-o.y)/r.y,sz.z/r.z); float t=min(t3.x,min(t3.y,t3.z)); vec3 h=o+r*t; vec3 room=mix(vec3(.62,.55,.46),pal(rn2),.38)*.72; 
        vec3 ic=room; if(t==t3.y) ic=r.y>0.?vec3(.9):vec3(.42,.3,.2); else if(t==t3.z){ vec2 b=h.xy/sz.xy; float fr=step(.3,b.x)*step(b.x,.6)*step(.45,b.y)*step(b.y,.75); ic=mix(room*.9,pal(rn)*.8,fr); if(b.y<.32&&b.x>rn*.5&&b.x<rn*.5+.4) ic=pal(rn+.4)*.5; } else ic*=.78; ic*=mix(1.,.55,h.z/sz.z);
        float on=shop?1.:step(.52,rn); float lamp=mix(.16,on*.8+.03,uN); vec3 warm=mix(vec3(1.,.78,.5),vec3(.75,.9,1.),step(.8,rn2)); vec3 inner=ic*lamp*mix(vec3(1.),warm,uN);
        inner=mix(inner,vec3(.3,.27,.24)*lamp,far); float bl=step(.7,rn2)*step(1.-rn*.6,f.y); inner=mix(inner,vec3(.75,.7,.62)*(.25+lamp*.35),bl*(1.-far)*(shop?0.:1.));
        vec3 wall=diffuseColor.rgb; float gr=hh(floor(vec2(u*1.6+step(.5,fract(v*1.1))*.5,v*2.2))+vSt.x); wall*=mix(1.,.84+.24*gr,(1.-gl)*(1.-far)); float line=smoothstep(.05,.02,abs(f.y-.02))*(shop?0.:1.); wall*=1.-.25*line; wall*=mix(.72,1.,smoothstep(0.,2.5,v)); if(shop) wall*=.8;
        if(!shop&&far<.95){ vec2 wd=vec2(ww,FH), dq=(abs(f-.5)-(.5-mg))*wd; float rim=max(dq.x,dq.y), kr=(1.-far)*(1.-gl); float fr=smoothstep(.17,.13,rim)*step(0.,rim); wall=mix(wall,wall*1.28+.05,fr*kr); float sill=step(f.y*FH,mg.y*FH)*step((mg.y-.05)*FH,f.y*FH)*step(abs(f.x-.5),.5-mg.x*.55); wall=mix(wall,wall*1.5+.06,sill*kr); wall*=1.-.45*kr*smoothstep(.34,.0,(mg.y-.05-f.y)*FH)*step(f.y,mg.y-.05)*step(abs(f.x-.5),.5-mg.x*.5); float mul=step(abs(f.x-.5)*ww,.035)+step(abs(f.y-.56)*FH,.03); inner*=1.-.75*min(mul,1.)*(1.-far); inner*=mix(1.,smoothstep(0.,.5,(1.-mg.y-f.y)*FH),.75*(1.-gl)); }
        diffuseColor.rgb=mix(wall,mix(vec3(.05,.08,.10),vec3(.32,.5,.58),gl*.8),win); gGl=win*(1.-far*.4); gEm=inner*win;
      } else { diffuseColor.rgb*=.6; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.07,gGl);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gGl*mix(.35,.85,vSt.w);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gEm;');
  };
  return m;
}

export const SHOPS = ['BAA-RISTA', 'GOATIFY', 'KID BURGER', 'ZIEGEN-KÄSE', 'HORN & HOOF', 'BLEAT BOX', 'WOOL MART', 'THE G.O.A.T.', 'BOCK BÄCKEREI', 'BILLY BANK', 'MÄH MARKT', 'GRASS & CO', 'HERD HOTEL', 'BUTT KICKS', 'CHEESE LOUISE', 'EIS-ZIEGE'];
const PAL = { brick: [0xb8543c, 0xc9704f, 0x9a4a3c, 0xd48a5e, 0xa65b49], conc: [0xe8dcc6, 0xd9c7a8, 0xc7d0d6, 0xf0e3cf, 0xb9c4c0], modern: [0x6d8896, 0x55707f, 0x8aa0aa, 0x4d6277, 0x9bb0b0], house: [0xf6d9a8, 0xa9d6c8, 0xf2a58c, 0xcfe3f2, 0xf4efe2, 0xe9c15f, 0xb8c98f, 0xd7b2d8], roof: [0xa8452f, 0x7a3c30, 0x4e5b6b, 0x8a5a3a, 0x3f6b62] };

export function initPools() {
  const s = G.scene, unit = new THREE.BoxGeometry(1, 1, 1); unit.translate(0, 0.5, 0);
  const fac = unit.clone(); const st = new THREE.InstancedBufferAttribute(new Float32Array(260 * 4), 4); fac.setAttribute('aSt', st);
  pools.fac = new Inst(s, fac, facadeMat(), 260); pools.fac.st = st;
  const std = new THREE.MeshStandardMaterial({ roughness: 0.78 }), grit = (std.defines.GRIT = '.8'), cu = rboxG(1, 1, 1, 0.012, 0xffffff, 0, 0, 0, 0, 0, 0, 1);
  pools.box = new Inst(s, cu, std, 3200);
  const gl = new THREE.MeshStandardMaterial({ color: 0x9fc6d8, roughness: 0.06, metalness: 0.7, emissive: 0xffc070, emissiveIntensity: 0 }); G.houseGlass = gl; pools.glass = new Inst(s, new THREE.BoxGeometry(1, 1, 1), gl, 700, { cast: false });
  const pr = new THREE.BufferGeometry(); // gable prism, unit: x -.5...5, y 0..1, z -.5...5
  const v = [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [-0.5, 0, -0.5], [0.5, 0, -0.5], [0, 1, -0.5]], f = [0, 1, 2, 4, 3, 5]; pr.setAttribute('position', new THREE.Float32BufferAttribute(f.flatMap((i) => v[i]), 3)); pr.computeVertexNormals(); pools.gable = new Inst(s, pr, std, 90);
  // roof clutter
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  pools.ac = new Inst(s, merge([rboxG(2, 1.4, 1.6, 0.1, 0xc9ced2, 0, 0.7), cylG(0.55, 0.55, 0.12, 0x4a5258, 0, 1.42, 0), boxG(0.2, 0.9, 1.2, 0x7d868c, 1.02, 0.7)]), vc, 90);
  pools.tank = new Inst(s, merge([cylG(1.5, 1.5, 2.6, 0xa8673d, 0, 3.2, 0), cylG(0.05, 1.75, 1, 0x7c4527, 0, 5, 0), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => cylG(0.09, 0.09, 2, 0x55423a, a, 1, b)), cylG(1.53, 1.53, 0.12, 0x5e5148, 0, 2.6, 0), cylG(1.53, 1.53, 0.12, 0x5e5148, 0, 3.9, 0)]), vc, 30);
  pools.antenna = new Inst(s, merge([cylG(0.06, 0.16, 9, 0xd8dde0, 0, 4.5, 0), cylG(0.03, 0.03, 2.4, 0xd8dde0, 0, 6, 0, 0, 0, Math.PI / 2), sphG(0.22, 0xff3322, 0, 9.1, 0)]), vc, 20);
  // fire ladder: a two metre module that is stretched to fit, plus a hoop that sticks out over the roof edge
  const lad = [cylG(0.06, 0.06, 2, 0xffffff, -0.5, 1, 0, 0, 0, 0, 7), cylG(0.06, 0.06, 2, 0xffffff, 0.5, 1, 0, 0, 0, 0, 7), boxG(0.07, 0.07, 0.42, 0x8a8f96, -0.5, 1, -0.22), boxG(0.07, 0.07, 0.42, 0x8a8f96, 0.5, 1, -0.22)]; for (let i = 0; i < 5; i++) lad.push(cylG(0.045, 0.045, 1, 0xffffff, 0, 0.2 + i * 0.4, 0, 0, 0, Math.PI / 2, 6));
  const lm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.25 }); pools.ladder = new Inst(s, merge(lad), lm, 2400, { cull: true, rad: 3 });
  pools.hoop = new Inst(s, merge([...[-0.5, 0.5].flatMap((x) => [cylG(0.07, 0.07, 1.5, 0xffc62e, x, 0.75, 0, 0, 0, 0, 8), cylG(0.07, 0.07, 1.5, 0xffc62e, x, 0.75, -1.5, 0, 0, 0, 8), cylG(0.07, 0.07, 1.6, 0xffc62e, x, 1.5, -0.75, Math.PI / 2, 0, 0, 8), sphG(0.09, 0xffc62e, x, 1.5, 0), sphG(0.09, 0xffc62e, x, 1.5, -1.5)])]), lm, 220, { cull: true, rad: 3 });
  const atlas = canvasTex(1024, 1024, (c) => { SHOPS.forEach((n, i) => { const y = i * 64, h = (i * 47) % 360; c.fillStyle = `hsl(${h},68%,${i % 3 ? 34 : 88}%)`; c.fillRect(0, y, 1024, 64); c.fillStyle = i % 3 ? '#fff6dc' : `hsl(${h},75%,28%)`; c.font = '900 50px "Lilita One", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, 512, y + 35, 960); }); });
  const sg = new THREE.PlaneGeometry(1, 1), sa = new THREE.InstancedBufferAttribute(new Float32Array(130), 1); sg.setAttribute('aRow', sa); const sm = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.5, side: THREE.DoubleSide }); G.signMat = sm;
  sm.onBeforeCompile = (o) => { o.vertexShader = o.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRow;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvec2 su=vec2(uv.x,(15.-aRow+uv.y)/16.); vMapUv=su; vEmissiveMapUv=su;'); }; pools.sign = new Inst(s, sg, sm, 130, { cast: false, color: false }); pools.sign.row = sa;
  const aw = canvasTex(64, 64, (c) => { for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#fff' : '#ddd'; c.fillStyle = i % 2 ? '#ffffff' : '#9a9a9a'; c.fillRect(i * 16, 0, 16, 64); } }, { repeat: true }); void aw;
}
const E = new THREE.Euler(0, 0, 0, "YXZ"), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pn = new THREE.Vector3();
export function part(list, inst, x, y, z, rx, ry, rz, sx, sy, sz, color) { const id = inst.alloc(); if (id < 0) return null; const m = new THREE.Matrix4().compose(Pn.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)); inst.setM(id, m); if (color !== undefined) inst.color(id, color); const p = { inst, id, m }; list.push(p); return p; }

function facade(b, x, y, z, w, h, d, color, seed, ww, fh, gl) { const p = part(b.parts, pools.fac, x, y, z, 0, 0, 0, w, h, d, color); pools.fac.st.setXYZW(p.id, seed, ww, fh, gl); pools.fac.st.needsUpdate = true; return p; }
function tower(r, x, z, w, d, h, face) {
  const y = CITY_Y + SW, b = { type: 'tower', x, z, w, d, h, y, parts: [], cols: [], hp: h * 1.6 + 25, maxHp: h * 1.6 + 25, alive: true, t: 0 }; const style = r(), seed = r();
  const kind = h > 34 ? (style < 0.6 ? 'modern' : 'conc') : style < 0.5 ? 'brick' : 'conc', col = r.pick(PAL[kind]), gl = kind === 'modern' ? 0.92 : r() * 0.35, ww = kind === 'modern' ? 2.6 : r.range(2.6, 3.4), fh = 3.4;
  const tiers = h > 40 ? (r() < 0.6 ? 3 : 2) : h > 24 && r() < 0.5 ? 2 : 1; let ty = y, tw = w, td = d, left = h, low = y; const lf = r.pick(face), ls = r() < 0.5 ? -1 : 1;
  for (let i = 0; i < tiers; i++) {
    const th = i === tiers - 1 ? left : left * r.range(0.4, 0.58); facade(b, x, ty, z, tw, th, td, col, seed + i * 0.13, ww, fh, gl); b.cols.push(fixedBox(tw / 2, th / 2 + 0.25, td / 2, x, ty + th / 2 + 0.25, z, 0, b)); b.top = ty + th + 0.5; ladder(b, lf, ls, tw, td, low, b.top); low = b.top; ty += th; left -= th;
    part(b.parts, pools.box, x, ty + 0.25, z, 0, 0, 0, tw + 0.5, 0.5, td + 0.5, new THREE.Color(col).multiplyScalar(0.75)); if (i < tiers - 1) { tw = Math.min(tw * 0.74, tw - 4.2); td = Math.min(td * 0.74, td - 4.2); }
  }
  if (r() < 0.55) part(b.parts, pools.ac, x + r.range(-tw, tw) * 0.25, ty + 0.5, z + r.range(-td, td) * 0.25, 0, r.int(0, 3) * 1.57, 0, 1.2, 1.2, 1.2);
  if (h < 34 && r() < 0.45) part(b.parts, pools.tank, x - tw * 0.2, ty + 0.5, z + td * 0.2, 0, 0, 0, 1, 1, 1); else if (h > 44) part(b.parts, pools.antenna, x, ty + 0.4, z, 0, 0, 0, 1.4, 1.4, 1.4);
  // shop sign + awning on two street faces
  const row = r.int(0, 15), ac = r.pick([0xd8433a, 0x2e8b6f, 0xe8a928, 0x3b6fc4, 0xc44d8f]);
  for (const f of face) { const [nx, nz] = f, yaw = Math.atan2(nx, nz), off = nx ? w / 2 : d / 2, L = (nx ? d : w) * 0.72; const sp = part(b.parts, pools.sign, x + nx * (off + 0.14), y + 3.95, z + nz * (off + 0.14), 0, yaw, 0, Math.min(L, 9), 0.95, 1); if (sp) { pools.sign.row.setX(sp.id, row); pools.sign.row.needsUpdate = true; }
    part(b.parts, pools.box, x + nx * (off + 0.8), y + 3.1, z + nz * (off + 0.8), 0.28, yaw, 0, L, 0.1, 1.7, ac); }
  buildings.push(b); return b;
}
function ladder(b, [nx, nz], s, tw, td, y0, y1) { // y0: ground or lower roof, y1: roof this ladder reaches
  if (y1 - y0 < 3) return; const off = (nx ? tw : td) / 2 + 0.42, al = ((nx ? td : tw) / 2 - 1.05) * s, x = b.x + nx * off + nz * al, z = b.z + nz * off + nx * al, yaw = Math.atan2(nx, nz), H = y1 - y0 - 0.1, n = Math.round(H / 2);
  for (let i = 0; i < n; i++) part(b.parts, pools.ladder, x, y0 + 0.1 + (i * H) / n, z, 0, yaw, 0, 1, H / n / 2, 1, 0xe2382c); part(b.parts, pools.hoop, x, y1, z, 0, yaw, 0, 1, 1, 1, 0xffffff); ladders.push({ b, x, z, nx, nz, y0, y1 });
}
function house(r, x, z, yaw) {
  const w = r.range(10, 12), d = r.range(8.5, 10), h = 3.5, y = CITY_Y + SW, b = { type: 'house', x, z, w, d, h: h + 3, y, yaw, parts: [], roof: [], cols: [], hp: 45, maxHp: 45, alive: true, inside: false }; const col = r.pick(PAL.house), rc = r.pick(PAL.roof), T = 0.3;
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const box = (lx, ly, lz, sx, sy, sz, cl, solid, list = b.parts, rx = 0, rz = 0) => { const [px, pz] = at(lx, lz); Q.setFromEuler(E.set(rx, 0, rz)); const q2 = yawQ(yaw).multiply(Q); const id = pools.box.alloc(); if (id < 0) return; const m = new THREE.Matrix4().compose(Pn.set(px, y + ly, pz), q2, S.set(sx, sy, sz)); pools.box.setM(id, m); pools.box.color(id, cl); list.push({ inst: pools.box, id, m, solid: true }); if (solid) b.cols.push(fixedBox(sx / 2, sy / 2, sz / 2, px, y + ly, pz, yaw, b)); };
  const pane = (lx, ly, lz, sx, sy, sz) => { const [px, pz] = at(lx, lz); part(b.parts, pools.glass, px, y + ly, pz, 0, yaw, 0, sx, sy, sz); };
  box(0, 0.05, 0, w, 0.12, d, 0x9c7048, false); b.parts[0].solid = false;
  const door = 2.8, sw = (w - door) / 2; // front = +z
  for (const k of [-1, 1]) { box(k * (door / 2 + sw / 2), h / 2, d / 2, sw, h, T, col, true); pane(k * (door / 2 + sw / 2), 1.9, d / 2, sw * 0.45, 1.25, T + 0.08); box(k * (door / 2 + sw / 2), 1.2, d / 2 + 0.12, sw * 0.55, 0.12, 0.4, 0xffffff, false); box(k * w / 2, h / 2, 0, T, h, d, col, true); pane(k * w / 2, 1.9, -d * 0.2, T + 0.08, 1.25, 1.7); pane(k * w / 2, 1.9, d * 0.2, T + 0.08, 1.25, 1.7); }
  box(0, h - 0.4, d / 2, door, 0.8, T, col, true); box(0, h / 2, -d / 2, w, h, T, col, true); pane(-w * 0.25, 1.9, -d / 2, 2, 1.25, T + 0.08); pane(w * 0.25, 1.9, -d / 2, 2, 1.25, T + 0.08);
  box(-door / 2 - 0.08, 1.35, d / 2 + 0.05, 0.16, 2.7, T + 0.15, 0xffffff, false); box(door / 2 + 0.08, 1.35, d / 2 + 0.05, 0.16, 2.7, T + 0.15, 0xffffff, false); box(0, 0.08, d / 2 + 0.9, door + 0.6, 0.16, 1.5, 0xb9b0a2, false);
  // roof: two slabs, ridge along x
  const rise = 2.5, run = d / 2 + 0.6, sl = hyp(rise, run), a = Math.atan2(rise, run); for (const k of [-1, 1]) box(0, h + rise / 2 - 0.12, k * run / 2, w + 1, 0.22, sl + 0.1, rc, false, b.roof, k * a, 0);
  for (const k of [-1, 1]) { const [px, pz] = at(k * (w / 2 - 0.15), 0); part(b.roof, pools.gable, px, y + h - 0.05, pz, 0, yaw + Math.PI / 2, 0, d, rise - 0.15, 0.28, col); }
  box(w * 0.28, h + 2.3, -d * 0.2, 0.9, 2.2, 0.9, 0x9a5240, false, b.roof);
  // interior
  box(0, 0.13, 0, w * 0.5, 0.04, d * 0.45, r.pick([0xb23a48, 0x2f6f8f, 0x3f8f5f]), false); box(-w / 2 + 0.75, 1.1, -d / 2 + 0.6, 1.0, 2.0, 0.6, 0x7a5230, false); box(w / 2 - 1.3, 0.45, -d / 2 + 0.85, 1.9, 0.7, 1, 0x5a7fb0, false); box(w / 2 - 1.3, 0.95, -d / 2 + 0.5, 1.9, 0.7, 0.3, 0x5a7fb0, false);
  b.parts.push(...[]); b.table = at(-w * 0.15, -d * 0.05); b.pick = at(w * 0.18, -d * 0.02); b.front = at(0, d / 2 + 3); b.roofCol = fixedBox(w / 2, 0.15, d / 2, x, y + h + 1.1, z, yaw, b); b.cols.push(b.roofCol); houses.push(b); buildings.push(b); return b;
}
function streets() {
  const mk = (draw, w, h) => { const m = new THREE.MeshStandardMaterial({ map: canvasTex(w, h, draw, { repeat: true }), roughness: 0.9 }); m.defines.GRIT = '1.'; return m; };
  const asphalt = (c, w, h) => { c.fillStyle = '#5b5955'; c.fillRect(0, 0, w, h); const r = rng(w); for (let i = 0; i < w * h * 0.06; i++) { const v = 70 + r() * 50; c.fillStyle = `rgba(${v},${v},${v + 6},.3)`; c.fillRect(r() * w, r() * h, 2, 2); } };
  const seg = mk((c, w, h) => { asphalt(c, w, h); c.fillStyle = '#ffcf4a'; for (let i = 0; i < 6; i++) c.fillRect(w / 2 - 3, (i + 0.2) * h / 6, 6, h / 10); c.fillStyle = '#efe9da'; c.fillRect(8, 0, 5, h); c.fillRect(w - 13, 0, 5, h); for (const y of [6, h - 46]) for (let i = 0; i < 8; i++) c.fillRect(22 + i * 28, y, 16, 40); for (const y of [52, h - 58]) c.fillRect(y < 100 ? 14 : w / 2 + 4, y, w / 2 - 18, 6); }, 256, 1024);
  const cross = mk(asphalt, 256, 256), segG = [], crG = [], y = CITY_Y + 0.03, L = STEP - ROAD;
  const quad = (x, z, w, d, rot) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); if (rot) g.rotateY(Math.PI / 2); g.translate(x, y, z); return g; };
  for (const a of LINES) for (const b of LINES) { crG.push(quad(a, b, ROAD, ROAD)); if (b < CITY) { segG.push(quad(a, b + STEP / 2, ROAD, L)); segG.push(quad(b + STEP / 2, a, ROAD, L, true)); } }
  for (const [gs, m] of [[segG, seg], [crG, cross]]) { const me = new THREE.Mesh(merge(gs), m); me.receiveShadow = true; G.scene.add(me); }
  // connector aprons
  const ap = [quad(0, -188, ROAD, 8), quad(0, 188, ROAD, 8), quad(188, 0, 8, ROAD), quad(-188, 0, 8, ROAD)], am = new THREE.Mesh(merge(ap), cross); am.receiveShadow = true; G.scene.add(am);
  const pave = canvasTex(256, 256, (c, w) => { c.fillStyle = '#cfc6b6'; c.fillRect(0, 0, w, w); const r = rng(3); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 188 + r() * 30; c.fillStyle = `rgb(${v},${v - 7},${v - 20})`; c.fillRect(i * 32 + 1, j * 32 + 1, 30, 30); } }, { repeat: true });
  const lawn = canvasTex(256, 256, (c, w) => { c.fillStyle = '#6fa63c'; c.fillRect(0, 0, w, w); const r = rng(8); for (let i = 0; i < 5000; i++) { c.fillStyle = `hsl(${88 + r() * 24},${45 + r() * 20}%,${30 + r() * 20}%)`; c.fillRect(r() * w, r() * w, 2, 4); } }, { repeat: true });
  const pm = new THREE.MeshStandardMaterial({ map: pave, roughness: 0.85 }), gr1 = (pm.defines.GRIT = '1.1'), lm = new THREE.MeshStandardMaterial({ map: lawn, roughness: 1 }), pg = [], lg = [], cg = [];
  const slab = (x, z, w, d, h, y0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y0 + h / 2, z); const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < p.count; i++) if (n.getY(i) > 0.5) uv.setXY(i, p.getX(i) / 8, p.getZ(i) / 8); else uv.setXY(i, 0.5, 0.5); return g; };
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) {
    const x = -150 + i * STEP, z = -150 + j * STEP, t = MAP[j][i]; pg.push(slab(x, z, L, L, SW, CITY_Y)); cg.push(slab(x, z, L + 0.36, L + 0.36, SW - 0.03, CITY_Y)); if (t === 'H' || t === 'K') lg.push(slab(x, z, L - 7, L - 7, 0.03, CITY_Y + SW)); fixedBox(L / 2, 0.5, L / 2, x, CITY_Y + SW - 0.5, z); blocks.push({ x, z, t, i, j });
  }
  for (const [gs, m] of [[pg, pm], [lg, lm], [cg, new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.8 })]]) { const me = new THREE.Mesh(merge(gs), m); me.receiveShadow = true; G.scene.add(me); }
}
function plaza(x, z) {
  const y = CITY_Y + SW, st = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const g = merge([cylG(7, 7.3, 0.9, 0xe6dcc8, 0, 0.45, 0, 0, 0, 0, 40), cylG(2.2, 2.6, 2.4, 0xd8ccb4, 0, 1.2, 0, 0, 0, 0, 24), cylG(3, 2.4, 0.4, 0xe6dcc8, 0, 2.5, 0, 0, 0, 0, 24), cylG(12, 12, 0.05, 0xd5b98a, 0, 0.02, 0, 0, 0, 0, 48), cylG(10.6, 10.6, 0.06, 0xe9dfcb, 0, 0.025, 0, 0, 0, 0, 48)]);
  const m = new THREE.Mesh(g, st); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; G.scene.add(m);
  const wm = new THREE.Mesh(new THREE.CircleGeometry(6.6, 40), new THREE.MeshStandardMaterial({ color: 0x2f9fc4, roughness: 0.05, metalness: 0.4 })); wm.rotation.x = -Math.PI / 2; wm.position.set(x, y + 0.92, z); G.scene.add(wm);
  G.world.createCollider(G.R.ColliderDesc.cylinder(0.45, 7.1).setTranslation(x, y + 0.45, z).setCollisionGroups(groups(CG.STATIC, ALL))); G.world.createCollider(G.R.ColliderDesc.cylinder(1.35, 2.7).setTranslation(x, y + 1.35, z).setCollisionGroups(groups(CG.STATIC, ALL))); G.plaza = { x, z, y };
}
function station(x, z, face) {
  const y = CITY_Y + SW, b = { type: 'station', x, z, w: 12, d: 8, h: 6, y, parts: [], cols: [], hp: 40, maxHp: 40, alive: true }, P = (inst, ...a) => part(b.parts, inst, ...a);
  P(pools.box, x, y + 5.4, z, 0, 0, 0, 17, 0.8, 11, 0xf4f4f0); P(pools.box, x, y + 5.4, z, 0, 0, 0, 17.1, 0.32, 11.1, 0xe23b2e); for (const [a, c] of [[-6.5, -3.5], [6.5, -3.5], [-6.5, 3.5], [6.5, 3.5]]) { P(pools.box, x + a, y + 2.5, z + c, 0, 0, 0, 0.45, 5, 0.45, 0xe4e4e0); b.cols.push(fixedBox(0.22, 2.5, 0.22, x + a, y + 2.5, z + c, 0, b)); }
  b.cols.push(fixedBox(8.5, 0.4, 5.5, x, y + 5.4, z, 0, b)); buildings.push(b);
  const r = rng(x * 7 + z), sh = tower(r, x, z - 14 * face, 18, 8, 6.6, [[0, face]]); sh.hp = sh.maxHp = 35; stations.push({ x, z, y, canopy: b, pumps: [[x - 3.5, z], [x + 3.5, z], [x, z]] });
}
export function buildCity() {
  initPools(); streets(); const r = rng(2024);
  for (const { x, z, t } of blocks) {
    if (t === 'T') { const dc = 1 - clamp(hyp(x, z) / 130); if (r() < 0.22) tower(r, x, z, 30, 30, r.range(46, 66) * (0.7 + dc * 0.5), [[0, 1], [1, 0], [-1, 0], [0, -1]]); else for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const w = r.range(15, 18.5), d = r.range(15, 18.5); tower(r, x + a * 10.6, z + b * 10.6, w, d, r.range(14, 30) * (0.8 + dc * 1.1) + (r() < 0.2 ? 14 : 0), [[a, 0], [0, b]]); } }
    else if (t === 'O') for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower(r, x + a * 10.6, z + b * 10.6, r.range(14, 18), r.range(14, 18), r.range(8, 15), [[a, 0], [0, b]]);
    else if (t === 'H') for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) house(r, x + a * 10.5, z + b * 10.5, b > 0 ? 0 : Math.PI);
    else if (t === 'P') plaza(x, z); else if (t === 'G') station(x, z + 6, 1);
  }
}
// --- destruction ---------------------------------------------------------
const M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), falling = [];
export function damageBuilding(b, dmg, from) {
  if (!b || !b.alive || b.hp === undefined) return; b.hp -= dmg; b.shake = 0.4; if (b.hp > 0) { if (dmg > 8) G.particles.dust(from || V3(b.x, b.y + 2, b.z), 5, 2.5); return; }
  b.alive = false; for (const c of b.cols) c.setEnabled(false); G.emit('building', b);
  if (b.type === 'house') {
    for (const p of [...b.parts, ...b.roof]) { if (p.inst !== pools.box || p.solid === false) { if (p.solid !== false) p.inst.hide(p.id); continue; } const o = Pn.setFromMatrixPosition(p.m); G.debris.fromPart(p, (from ? S.copy(o).sub(from) : S.set(rand(-1, 1), 0, rand(-1, 1))).setY(0).normalize().multiplyScalar(rand(5, 14)).setY(rand(4, 13))); }
    G.particles.dust(V3(b.x, b.y + 2, b.z), 26, 6); G.shake(0.6); G.sfx.play('collapse', b, 0.8);
  } else { b.t = 0; b.dir = rand(Math.PI * 2); falling.push(b); G.shake(1.1, b); G.sfx.play('collapse', b, 1.5); for (let i = 0; i < 12; i++) G.debris.chunk(b.x + rand(-b.w, b.w) * 0.5, b.y + rand(2, Math.min(20, b.h)), b.z + rand(-b.d, b.d) * 0.5, rand(0.6, 2), 0xb9ae9f); }
}
function partsXf(b, m) { for (const p of b.parts) { M2.multiplyMatrices(m, p.m); p.inst.setM(p.id, M2); } }
const T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), ax = new THREE.Vector3();
const about = (b, ang, dx, dy, dz) => { ax.set(Math.cos(b.dir || 0), 0, Math.sin(b.dir || 0)); return M1.makeTranslation(b.x + dx, b.y + dy, b.z + dz).multiply(T1.makeRotationAxis(ax, ang)).multiply(T2.makeTranslation(-b.x, -b.y, -b.z)); };
export function updateCity(dt, p) {
  for (let i = falling.length - 1; i >= 0; i--) { const b = falling[i]; b.t += dt; const k = b.t / (1.5 + b.h * 0.035), sink = Math.pow(Math.min(k, 1), 1.7) * (b.h + 11); partsXf(b, about(b, k * k * 0.22, rand(-0.3, 0.3), -sink, rand(-0.3, 0.3))); if (Math.random() < dt * 40) G.particles.dust(V3(b.x + rand(-0.6, 0.6) * b.w, b.y + rand(0, 3), b.z + rand(-0.6, 0.6) * b.d), 2, 6); if (k >= 1) { for (const q of b.parts) q.inst.hide(q.id); falling.splice(i, 1); rubble(b); } }
  for (const h of houses) if (h.alive) { const dx = p.x - h.x, dz = p.z - h.z, c = Math.cos(h.yaw), s = Math.sin(h.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c, ins = Math.abs(lx) < h.w / 2 - 0.1 && Math.abs(lz) < h.d / 2 + 0.2 && p.y < h.y + 3.4; if (ins !== h.inside) { h.inside = ins; for (const q of h.roof) ins ? q.inst.hide(q.id) : q.inst.setM(q.id, q.m); } }
  G.houseGlass.emissiveIntensity = U.night.value * 1.6; G.signMat.emissiveIntensity = 0.12 + U.night.value * 1.1;
}
export const insideHouse = () => houses.some((h) => h.alive && h.inside);
const rub = []; function rubble(b) { for (let i = 0; i < 9; i++) { const l = []; const sc = rand(1.5, 4); part(l, pools.box, b.x + rand(-0.4, 0.4) * b.w, b.y + sc * 0.1, b.z + rand(-0.4, 0.4) * b.d, rand(-0.5, 0.5), rand(6), rand(-0.5, 0.5), sc * 1.4, sc * 0.5, sc, 0xa99e90); if (l[0]) rub.push(l[0]); } }
export function resetCity() { falling.length = 0; for (const r of rub) r.inst.release(r.id); rub.length = 0; for (const b of buildings) { if (b.alive && b.hp === b.maxHp && !b.inside) continue; b.alive = true; b.hp = b.maxHp; b.inside = false; for (const c of b.cols) c.setEnabled(true); for (const p of [...b.parts, ...(b.roof || [])]) p.inst.setM(p.id, p.m); } }
void paint; void xf;
