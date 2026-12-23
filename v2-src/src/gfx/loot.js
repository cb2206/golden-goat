// Everything that happens when the goat finds something shiny: bursting coins that chase the goat, sunbursts, rising trophies.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { V3, Inst, rand, pick, clamp, smooth, merge, cylG, sphG, boxG, xf, paint, hyp } from '../core/util.js';
import { U, WATER } from '../world/terrain.js';
import { groundY } from '../world/city.js';
import { makeGoat, poseGoat } from '../entities/goat.js';
import { ui } from '../ui/ui.js';

const GEMS = [0xff3b5c, 0x2fd6ff, 0x5dff7a, 0xc26bff, 0xff9a2a], CAP = 170, bits = []; let coins, gems, bursts = [], shows = [], ghost, chain = 0, chainT = 0; const Q = new THREE.Quaternion(), E = new THREE.Euler();
function burstMat() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(0xffd23a) }, k: { value: 0 }, time: U.time }, vertexShader: 'varying vec2 q; uniform float k; void main(){ q=uv-.5; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.); p.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 c; uniform float k,time; varying vec2 q; void main(){ float r=length(q)*2., a=atan(q.y,q.x); float ray=pow(.5+.5*sin(a*11.+time*1.7),3.)*.75+pow(.5+.5*sin(a*7.-time*1.1+1.),4.)*.6; float f=smoothstep(1.,.05,r); float core=exp(-r*r*26.); gl_FragColor=vec4((c*ray*f*f*.42+mix(c,vec3(1.),.4)*core*.4)*k,1.); }' });
}
export function initLoot() {
  const coin = merge([cylG(0.2, 0.2, 0.05, 0xffc21e, 0, 0, 0, Math.PI / 2, 0, 0, 18), xf(paint(new THREE.TorusGeometry(0.185, 0.03, 6, 20), 0xffe27a), 0, 0, 0), sphG(0.075, 0xffe89a, 0, 0, 0.022, 1, 1.25, 0.35, 8), sphG(0.075, 0xffe89a, 0, 0, -0.022, 1, 1.25, 0.35, 8)]);
  coins = new Inst(G.scene, coin, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.2, emissive: 0xff9a00, emissiveIntensity: 0.32 }), CAP); const g = new THREE.OctahedronGeometry(0.2); g.scale(1, 1.25, 1);
  gems = new Inst(G.scene, g, new THREE.MeshPhysicalMaterial({ roughness: 0.04, metalness: 0.1, clearcoat: 1, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.12 }), CAP);
  for (let i = 0; i < CAP; i++) bits.push({ c: coins.alloc(), g: gems.alloc(), t: 0, p: V3(), v: V3(), r: rand(6), w: 1 });
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), burstMat()); m.visible = false; m.frustumCulled = false; m.renderOrder = 9; G.scene.add(m); bursts.push({ m, t: 0, d: 1, s: 1 }); }
  G.loot = loot; G.sunburst = sunburst; G.trophy = trophy; G.openChest = openChest;
}
export function sunburst(p, s = 7, col = 0xffd23a, d = 1.2) { const b = bursts.reduce((a, c) => (c.t < a.t ? c : a)); b.t = b.d = d; b.s = s; b.m.position.copy(p); b.m.material.uniforms.c.value.set(col); b.m.visible = true; return b; }
let bi = 0; export function loot(p, n = 20, { gem = 0, up = 9, sp = 4, wait = 0.55 } = {}) {
  if (G.lowFx) n = Math.ceil(n * 0.65); for (let i = 0; i < n; i++) { const b = bits[bi++ % CAP], a = rand(6.283), s = rand(0.3, 1) * sp; b.isG = Math.random() < gem; b.t = 4; b.age = -i * 0.012; b.wait = wait + rand(0.45) + i * 0.01; b.p.copy(p); b.v.set(Math.cos(a) * s, up * rand(0.7, 1.25), Math.sin(a) * s); b.w = rand(8, 16) * (Math.random() < 0.5 ? -1 : 1); b.s = rand(0.8, 1.25) * (b.isG ? 1 : 0.95); if (b.isG) gems.color(b.g, pick(GEMS)); }
}
function trophy(mesh, from, { s = 1, icon, el, d = 1.5, col = 0xffd23a, rise = 2.6 } = {}) { const m = mesh.clone(); m.visible = true; m.position.copy(from); G.scene.add(m); shows.push({ m, t: 0, d, s, rise, y: from.y, icon, el, b: sunburst(from, 9, col, d + 0.2), n: 0 }); }
// The chest rattles, light leaks out, then the lid blows open.
export function openChest(c, done) { shows.push({ chest: c, t: 0, d: 0.62, done, y: c.g.position.y }); G.sfx.play('rattle', c.pos); }
export function soul(p) { // slapstick only: the goat's nap comes with a tiny flying goat
  if (!ghost) { ghost = { g: makeGoat(true), a: { ph: 0, speed: 0 } }; ghost.g.m.material = new THREE.MeshStandardMaterial({ color: 0xeaf6ff, emissive: 0x9fdcff, emissiveIntensity: 0.7, roughness: 0.6, transparent: true, opacity: 0.6, depthWrite: false }); ghost.g.m.castShadow = false; if (ghost.g.fur) ghost.g.fur.visible = false; const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffe15a })); halo.rotation.x = Math.PI / 2; halo.position.y = 0.42; ghost.g.hat.add(halo); ghost.wings = [-1, 1].map((k) => { const w = new THREE.Mesh(merge([0, 1, 2, 3].map((i) => sphG(0.2, 0xffffff, k * (0.35 + i * 0.22), 0.1 - i * 0.07, -0.1, 1.3, 0.28, 0.7 + (3 - i) * 0.25, 10))), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xcfeaff, emissiveIntensity: 0.5, transparent: true, opacity: 0.85 })); ghost.g.back.add(w); return { w, k }; }); G.scene.add(ghost.g.grp); }
  ghost.t = 4.2; ghost.p = p.clone(); ghost.g.grp.visible = true;
}
export function resetLoot() { for (const b of bits) { b.t = 0; coins.hide(b.c); gems.hide(b.g); } for (const b of bursts) { b.t = 0; b.m.visible = false; } for (const s of shows) { if (s.m) G.scene.remove(s.m); if (s.chest) { s.chest.g.position.y = s.y; s.chest.g.rotation.z = 0; s.chest.g.scale.setScalar(1); } } shows.length = 0; if (ghost) { ghost.t = 0; ghost.g.grp.visible = false; } }
export function updateLoot(dt) {
  const g = G.goat, car = g.inCar, tp = car ? car.pos : g.pos; if ((chainT -= dt) < 0) chain = 0;
  for (const b of bits) { if (b.t <= 0) continue; b.t -= dt; b.age += dt; const I = b.isG ? gems : coins, id = b.isG ? b.g : b.c, O = b.isG ? coins : gems, oid = b.isG ? b.c : b.g; if (b.age < 0) continue; let s = b.s * clamp(b.age * 8);
    if (b.age > b.wait) { const dx = tp.x - b.p.x, dy = tp.y + 0.4 - b.p.y, dz = tp.z - b.p.z, d = hyp(dx, dy, dz) || 1, k = 14 + (b.age - b.wait) * 60; b.v.multiplyScalar(Math.exp(-7 * dt)); b.v.x += (dx / d) * k * dt * 7; b.v.y += (dy / d) * k * dt * 7; b.v.z += (dz / d) * k * dt * 7; if (d < 1.3 || b.t <= 0.05) { b.t = 0; I.hide(id); if (d < 4) { chainT = 0.5; G.sfx.play('coinget', null, chain++); G.particles.spark(b.p, 3, b.isG ? 0xbfeaff : 0xffd23a, 4, 0.28); g.a.sqv = (g.a.sqv || 0) + 0.4; } continue; } if (Math.random() < dt * 25) G.particles.glow(b.p, 0.3, b.isG ? 0x9fdcff : 0xffc23a, 0.25); }
    else { b.v.y -= 22 * dt; const gy = Math.max(groundY(b.p.x, b.p.z), WATER) + 0.22; if (b.p.y + b.v.y * dt < gy && b.v.y < 0) { b.p.y = gy; b.v.y *= -0.5; b.v.x *= 0.7; b.v.z *= 0.7; } }
    b.p.addScaledVector(b.v, dt); b.r += b.w * dt; I.set(id, b.p, Q.setFromEuler(E.set(b.isG ? 0.3 : 0, b.r, 0)), s); O.hide(oid); }
  for (const b of bursts) { if (b.t <= 0) continue; b.t -= dt; if (b.t <= 0) { b.m.visible = false; continue; } const k = b.t / b.d; b.m.material.uniforms.k.value = Math.min(1, k * 2.2) * smooth(1, 0.88, k); b.m.scale.setScalar(b.s * (1.15 - 0.4 * k)); }
  for (let i = shows.length - 1; i >= 0; i--) { const s = shows[i]; s.t += dt;
    if (s.chest) { const c = s.chest, k = s.t / s.d; c.g.rotation.z = Math.sin(s.t * 55) * 0.09 * k; c.g.position.y = s.y + Math.abs(Math.sin(s.t * 21)) * 0.22 * k; c.l.rotation.x = -Math.abs(Math.sin(s.t * 27)) * 0.22 * k; const q = 1 + 0.14 * k; c.g.scale.set(q, 1 / q, q); if (Math.random() < dt * 60) G.particles.spark(V3(c.x, c.y + 0.9, c.z), 2, 0xffd23a, 5, 0.3); if (k >= 1) { shows.splice(i, 1); c.g.rotation.z = 0; c.g.position.y = s.y; c.g.scale.setScalar(1); c.pop = 1; c.open = 2; const at = V3(c.x, c.y + 1, c.z); G.hitstop = 0.06; G.shake(0.45); G.sfx.play('treasure', at); sunburst(V3(c.x, c.y + 1.6, c.z), 12, 0xffb52a, 2.2); loot(at, 46, { gem: 0.35, up: 13, sp: 5, wait: 0.95 }); G.particles.ring(at, 8, 0xffd23a, 0.7); G.particles.ring(at, 5, 0xffffff, 0.45); for (let j = 0; j < 3; j++) G.later(0.25 + j * 0.28, () => { const f = V3(at.x + rand(-6, 6), at.y + rand(8, 13), at.z + rand(-6, 6)), col = [[1, 0.8, 0.2], [0.4, 0.9, 1], [1, 0.4, 0.7]][j]; G.particles.firework(f, ...col); G.sfx.play('firework', f, 0.6); }); s.done(); } continue; }
    const k = s.t / s.d, pop = 1 + 1.1 * Math.sin(clamp(k * 2.6) * Math.PI * 0.5) - 0.0; s.m.position.set(s.m.position.x + (tp.x - s.m.position.x) * Math.min(1, dt * 5), Math.max(s.y, tp.y) + s.rise * smooth(0, 0.35, k), s.m.position.z + (tp.z - s.m.position.z) * Math.min(1, dt * 5)); s.m.rotation.y += dt * (18 * (1 - k) + 3); s.m.rotation.z = Math.sin(s.t * 16) * 0.35 * (1 - k); s.m.scale.setScalar(s.s * pop * (k > 0.86 ? clamp((1 - k) / 0.14) : 1)); s.b.m.position.copy(s.m.position); if (Math.random() < dt * 45) G.particles.glow(V3(s.m.position.x + rand(-0.8, 0.8), s.m.position.y + rand(-0.6, 0.8), s.m.position.z + rand(-0.8, 0.8)), rand(0.25, 0.6), 0xffe08a, 0.5, 0, 1.2, 0);
    if (s.t > s.n * 0.26 && s.n < 4 && s.icon === '🔔') { s.n++; G.particles.ring(s.m.position, 4 + s.n * 2, 0xffd23a, 0.55); } if (k >= 1) { if (s.icon) ui.fly(s.m.position, s.icon, s.el); G.scene.remove(s.m); shows.splice(i, 1); } }
  if (ghost?.t > 0) { ghost.t -= dt; const h = ghost.g, T = 4.2 - ghost.t; ghost.a.air = true; ghost.a.vy = 1; poseGoat(h, ghost.a, dt); h.grp.position.set(ghost.p.x + Math.sin(T * 2.2) * 0.8, ghost.p.y - 0.6 + T * 1.5, ghost.p.z + Math.cos(T * 2.2) * 0.8 - 0.8); h.grp.rotation.y = T * 1.3; h.grp.scale.setScalar(0.62 * clamp(T * 3)); for (const { w, k } of ghost.wings) w.rotation.z = Math.sin(T * 17) * 0.65 * k; if (Math.random() < dt * 14) G.particles.glow(h.grp.position, 0.5, 0xbfeaff, 0.7); if (ghost.t <= 0) h.grp.visible = false; }
}
void boxG;
