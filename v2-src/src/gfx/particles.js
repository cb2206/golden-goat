import * as THREE from 'three';
import { G, CG, groups } from '../core/ctx.js';
import { rand, pick, V3, clamp, Inst, rboxG } from '../core/util.js';
import { U, WATER } from '../world/terrain.js';
import { groundY, pools } from '../world/city.js';

class Cloud { // soft point sprites
  constructor(cap, additive) {
    this.cap = cap; this.i = 0; this.d = new Float32Array(cap * 12); // x y z vx vy vz life max size grow grav drag
    const g = (this.g = new THREE.BufferGeometry()); this.p = new THREE.BufferAttribute(new Float32Array(cap * 3), 3); this.c = new THREE.BufferAttribute(new Float32Array(cap * 4), 4); this.s = new THREE.BufferAttribute(new Float32Array(cap), 1); this.base = new Float32Array(cap * 4);
    g.setAttribute('position', this.p); g.setAttribute('c', this.c); g.setAttribute('s', this.s);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ph: { value: 600 }, sunCol: U.sunCol, night: U.night }, vertexShader: `attribute vec4 c; attribute float s; varying vec4 vc; varying float r; uniform float ph; void main(){ vc=c; r=fract(position.x*7.3+s); vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(s*ph/max(.5,-p.z),420.); if(s<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec4 vc; varying float r; uniform vec3 sunCol; uniform float night; void main(){ vec2 u=gl_PointCoord-.5; float d=length(u); ${additive ? 'float a=smoothstep(.5,0.,d); a*=a; gl_FragColor=vec4(vc.rgb*vc.a*a*2.6,1.);' : 'float w=sin(atan(u.y,u.x)*5.+r*40.)*.035; float a=smoothstep(.48,.22,d+w); vec3 l=vc.rgb*mix(.62,1.12,clamp(.5-u.y*1.1,0.,1.))*mix(vec3(1.),sunCol,.35)*mix(1.,.35,night); gl_FragColor=vec4(l,vc.a*a);'} }` });
    this.m = new THREE.Points(g, m); this.m.frustumCulled = false; this.m.renderOrder = additive ? 6 : 5; G.scene.add(this.m);
  }
  add(x, y, z, vx, vy, vz, life, size, r, g, b, a = 1, grow = 0, grav = 0, drag = 0) { const i = this.i; this.i = (i + 1) % this.cap; this.d.set([x, y, z, vx, vy, vz, life, life, size, grow, grav, drag], i * 12); this.base.set([r, g, b, a], i * 4); }
  update(dt) {
    const d = this.d; for (let i = 0, k = 0; i < this.cap; i++, k += 12) { if (d[k + 6] <= 0) { if (this.s.array[i]) this.s.array[i] = 0; continue; } d[k + 6] -= dt; const f = d[k + 6] / d[k + 7], dr = Math.exp(-d[k + 11] * dt); d[k + 3] *= dr; d[k + 5] *= dr; d[k + 4] = d[k + 4] * dr - d[k + 10] * dt; d[k] += d[k + 3] * dt; d[k + 1] += d[k + 4] * dt; d[k + 2] += d[k + 5] * dt; d[k + 8] += d[k + 9] * dt; this.p.array.set([d[k], d[k + 1], d[k + 2]], i * 3); this.s.array[i] = f > 0 ? d[k + 8] : 0; const b = i * 4; this.c.array[b] = this.base[b]; this.c.array[b + 1] = this.base[b + 1]; this.c.array[b + 2] = this.base[b + 2]; this.c.array[b + 3] = this.base[b + 3] * clamp(f * 1.8); }
    this.p.needsUpdate = this.c.needsUpdate = this.s.needsUpdate = true; this.m.material.uniforms.ph.value = (G.renderer.domElement.height * 0.5) / Math.tan((G.camera.fov * Math.PI) / 360);
  }
}
let smoke, glow, bits, rings = [], beams = [], skids, skI = 0; const bitL = [], Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), C = new THREE.Color();
export function initParticles() {
  smoke = new Cloud(1400, false); glow = new Cloud(1400, true);
  bits = new Inst(G.scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6 }), 420, { cast: false }); for (let i = 0; i < 420; i++) { bitL.push({ id: bits.alloc(), t: 0, p: V3(), v: V3(), r: V3(), w: V3(), s: 1 }); }
  const rm = new THREE.RingGeometry(0.86, 1, 64); rm.rotateX(-Math.PI / 2); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(rm, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.visible = false; m.renderOrder = 6; G.scene.add(m); rings.push({ m, t: 1, d: 1, r: 1 }); }
  const bg = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); bg.rotateX(Math.PI / 2); bg.translate(0, 0, 0.5); for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.renderOrder = 6; G.scene.add(m); beams.push({ m, t: 0, d: 1, w: 1 }); }
  const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2); skids = new Inst(G.scene, sg, new THREE.MeshBasicMaterial({ color: 0x14141a, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 900, { cast: false, receive: false, color: false }); for (let i = 0; i < 900; i++) skids.alloc();
  G.particles = particles; G.debris = debris;
}
let bi = 0;
export const particles = {
  dust(p, n = 6, s = 2, col = 0xd8c7a6) { C.set(col); for (let i = 0; i < n; i++) smoke.add(p.x + rand(-s, s) * 0.5, p.y + rand(0, s) * 0.4, p.z + rand(-s, s) * 0.5, rand(-s, s) * 1.6, rand(0.5, 2.4) * Math.sqrt(s), rand(-s, s) * 1.6, rand(0.6, 1.7), s * rand(0.5, 1), C.r, C.g, C.b, 0.5, s * 1.3, 0, 1.8); },
  smoke(p, s = 1, dark = 0.2, a = 0.5) { smoke.add(p.x + rand(-0.2, 0.2), p.y, p.z + rand(-0.2, 0.2), rand(-0.6, 0.6), rand(1.5, 3), rand(-0.6, 0.6), rand(0.8, 1.6), s, dark, dark, dark, a, s * 1.5, -1, 0.7); },
  splash(p, n = 10, s = 1) { for (let i = 0; i < n; i++) smoke.add(p.x + rand(-0.5, 0.5) * s, Math.max(p.y, WATER), p.z + rand(-0.5, 0.5) * s, rand(-3, 3) * s, rand(3, 9) * Math.sqrt(s), rand(-3, 3) * s, rand(0.4, 0.9), rand(0.25, 0.7) * s, 0.85, 0.95, 1, 0.75, 0.5, 16, 0.3); },
  bubbles(p, n = 4, s = 1) { for (let i = 0; i < n; i++) smoke.add(p.x + rand(-1, 1) * s, WATER + 0.05, p.z + rand(-1, 1) * s, rand(-0.6, 0.6), rand(0.8, 2.4), rand(-0.6, 0.6), rand(0.3, 0.8), rand(0.15, 0.5) * s, 0.8, 0.97, 1, 0.8, 0.5, 5, 0.5); },
  foam(p, s = 1.5) { smoke.add(p.x, p.y, p.z, rand(-0.5, 0.5), 0.12, rand(-0.5, 0.5), rand(1.2, 2.2), s * rand(0.7, 1.1), 0.93, 0.98, 1, 0.42, 1.1, 0, 1); },
  firework(p, r, g, b) { for (let i = 0; i < 70; i++) { const u = rand(-1, 1), a = rand(6.283), k = Math.sqrt(1 - u * u), v = rand(15, 19); glow.add(p.x, p.y, p.z, Math.cos(a) * k * v, u * v, Math.sin(a) * k * v, rand(1.2, 2), rand(0.8, 1.5), r, g, b, 1, -0.4, 5, 1.1); } },
  drop(x, y, z) { smoke.add(x, y, z, 0, 0.7, 0, 0.22, 0.12, 0.85, 0.92, 1, 0.45, 0.9, 3, 0); },
  plume(p, s) { smoke.add(p.x, p.y, p.z, rand(0.5, 2.5), rand(4, 7), rand(-1, 1), rand(5, 9), s, 0.3, 0.26, 0.27, 0.4, s * 0.45, -0.25, 0.25); },
  lava(p, s = 1) { glow.add(p.x + rand(-2, 2), p.y, p.z + rand(-2, 2), rand(-9, 9) * s, rand(16, 32) * s, rand(-9, 9) * s, rand(1, 2.2), rand(0.9, 2.2), 1, rand(0.22, 0.5), 0.05, 1, -0.3, 20, 0.1); },
  spray(p, vx, vy, vz) { smoke.add(p.x, p.y, p.z, vx + rand(-1, 1), vy * rand(0.6, 1), vz + rand(-1, 1), rand(0.35, 0.7), rand(0.35, 0.8), 0.88, 0.96, 1, 0.7, 1.4, 14, 0.2); },
  spark(p, n = 10, col = 0xffc040, sp = 9, size = 0.35) { C.set(col); for (let i = 0; i < n; i++) glow.add(p.x, p.y, p.z, rand(-sp, sp), rand(-0.2, 1) * sp, rand(-sp, sp), rand(0.25, 0.7), size * rand(0.5, 1.3), C.r, C.g, C.b, 1, -0.2, 14, 1); },
  glow(p, size, col, life = 0.3, vx = 0, vy = 0, vz = 0, grow = 0) { C.set(col); glow.add(p.x, p.y, p.z, vx, vy, vz, life, size, C.r, C.g, C.b, 1, grow, 0, 1); },
  fire(p, s = 1) { glow.add(p.x + rand(-0.3, 0.3) * s, p.y, p.z + rand(-0.3, 0.3) * s, rand(-1, 1), rand(1.5, 4.5), rand(-1, 1), rand(0.25, 0.55), s * rand(0.8, 1.4), 1, rand(0.25, 0.55), 0.06, 1, -s, 0, 0.5); },
  explode(p, s = 1) { for (let i = 0; i < 26; i++) { const a = rand(6.28), e = rand(-0.2, 1.3), v = rand(3, 14) * s; glow.add(p.x, p.y + 0.5, p.z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, rand(0.25, 0.7), rand(1.6, 3.8) * s, 1, rand(0.25, 0.6), 0.08, 0.9, -1.5, 0, 3); } for (let i = 0; i < 18; i++) smoke.add(p.x + rand(-1, 1) * s, p.y + rand(0, 1.5) * s, p.z + rand(-1, 1) * s, rand(-5, 5) * s, rand(2, 8) * s, rand(-5, 5) * s, rand(0.9, 2.3), rand(1.5, 3) * s, 0.16, 0.14, 0.13, 0.7, 2.6 * s, -0.5, 1.6); this.glow(V3(p.x, p.y + 1, p.z), 17 * s, 0xffb050, 0.16); this.spark(p, 24, 0xffb040, 17 * s, 0.45); this.ring(p, 9 * s, 0xffc070, 0.45); this.confetti(p, 14, [0x333333, 0x555555, 0xff7a20], 12 * s); },
  confetti(p, n, cols, sp = 7, size = 0.16) { for (let i = 0; i < n; i++) { const b = bitL[bi++ % bitL.length]; b.t = rand(1.2, 2.6); b.p.set(p.x, p.y + 0.4, p.z); b.v.set(rand(-1, 1) * sp, rand(0.3, 1.3) * sp, rand(-1, 1) * sp); b.r.set(rand(6), rand(6), rand(6)); b.w.set(rand(-14, 14), rand(-14, 14), rand(-14, 14)); b.s = size * rand(0.6, 1.5); b.f = rand(0.3, 1.4); bits.color(b.id, pick(cols)); } },
  coins(p, n = 6) { this.confetti(p, n, [0xffd23a, 0xffb800, 0xfff0a0], 6, 0.17); this.spark(p, n, 0xffd23a, 6, 0.3); },
  ring(p, r, col = 0xffffff, d = 0.5) { const o = rings.reduce((a, b) => (b.t / b.d > a.t / a.d ? b : a)); o.t = 0; o.d = d; o.r = r; o.m.material.color.set(col); o.m.position.set(p.x, groundY(p.x, p.z) + 0.35, p.z); if (Math.abs(p.y - o.m.position.y) > 3) o.m.position.y = p.y; o.m.visible = true; },
  beam(a, b, col, w = 0.06, d = 0.07) { const o = beams.reduce((x, y) => (y.t < x.t ? y : x)); o.t = o.d = d; o.w = w; o.m.material.color.set(col).multiplyScalar(2.2); o.m.position.copy(a); o.m.lookAt(b); o.m.scale.set(w, w, a.distanceTo(b)); o.m.visible = true; },
  skid(x, y, z, yaw, len, w = 0.3) { skids.set(skI++ % 900, P.set(x, y + 0.04, z), Q.setFromEuler(E.set(0, yaw, 0)), w, 1, len); },
  clear() { smoke.d.fill(0); glow.d.fill(0); for (const b of bitL) b.t = 0.001; for (let i = 0; i < 900; i++) skids.hide(i); for (const r of rings) { r.t = r.d; r.m.visible = false; } },
};
export function updateParticles(dt) {
  smoke.update(dt); glow.update(dt);
  for (const b of bitL) { if (b.t <= 0) continue; b.t -= dt; if (b.t <= 0) { bits.hide(b.id); continue; } b.v.y -= 20 * dt; b.v.multiplyScalar(Math.exp(-0.9 * dt)); b.p.addScaledVector(b.v, dt); const g = groundY(b.p.x, b.p.z) + 0.05; if (b.p.y < g) { b.p.y = g; b.v.y *= -0.4; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.6); } b.r.addScaledVector(b.w, dt); const s = b.s * clamp(b.t * 3); bits.set(b.id, b.p, Q.setFromEuler(E.set(b.r.x, b.r.y, b.r.z)), s, s * 0.35, s * b.f); }
  for (const r of rings) { if (!r.m.visible) continue; r.t += dt; const k = r.t / r.d; if (k >= 1) { r.m.visible = false; continue; } const e = 1 - (1 - k) ** 3; r.m.scale.setScalar(Math.max(0.01, r.r * e)); r.m.material.opacity = (1 - k) * 0.95; }
  for (const b of beams) { if (b.t <= 0) continue; b.t -= dt; if (b.t <= 0) b.m.visible = false; else { b.m.material.opacity = b.t / b.d; } }
}
// --- physical debris (capped) -------------------------------------------
const live = [], CAP = 130, S = new THREE.Vector3(), M = new THREE.Matrix4();
function spawn(o, p, q, s, v, ttl) {
  if (live.length >= CAP) kill(live.shift()); const R = G.R; const b = G.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(v.x, v.y, v.z).setAngvel({ x: rand(-5, 5), y: rand(-5, 5), z: rand(-5, 5) }).setAngularDamping(0.6));
  G.world.createCollider(R.ColliderDesc.cuboid(Math.max(0.06, s.x / 2), Math.max(0.06, s.y / 2), Math.max(0.06, s.z / 2)).setDensity(0.12).setFriction(0.8).setCollisionGroups(groups(CG.DEBRIS, CG.STATIC | CG.CAR)), b); live.push({ ...o, b, s: s.clone(), t: ttl });
}
function kill(d) { G.world.removeRigidBody(d.b); if (d.free) d.inst.release(d.id); else d.inst.hide(d.id); }
export const debris = {
  fromPart(p, v) { p.m.decompose(P, Q, S); spawn({ inst: p.inst, id: p.id }, P, Q, S, v, rand(4, 7)); },
  chunk(x, y, z, s, col) { const id = pools.box.alloc(); if (id < 0) return; pools.box.color(id, col); spawn({ inst: pools.box, id, free: true }, P.set(x, y, z), Q.setFromEuler(E.set(rand(6), rand(6), rand(6))), S.set(s, s * rand(0.4, 1), s * rand(0.5, 1.2)), V3(rand(-9, 9), rand(2, 12), rand(-9, 9)), rand(3, 5)); },
  update(dt) { for (let i = live.length - 1; i >= 0; i--) { const d = live[i]; d.t -= dt; if (d.t <= 0) { kill(d); live.splice(i, 1); continue; } const t = d.b.translation(), r = d.b.rotation(), k = clamp(d.t * 1.5); d.inst.setM(d.id, M.compose(P.set(t.x, t.y, t.z), Q.set(r.x, r.y, r.z, r.w), S.copy(d.s).multiplyScalar(k))); } },
  clear() { while (live.length) kill(live.pop()); },
};
void rboxG;
