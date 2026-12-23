// Ten lost kid goats. Find one and it trots after you forever, in a conga line (or stacked on your car roof).
// Also the dolphins, because they too just want to follow you around.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { V3, merge, sphG, xf, paint, hyp, damp, dampAng, rand, clamp } from '../core/util.js';
import { save, persist } from '../core/save.js';
import { goat, makeGoat, poseGoat, wear } from './goat.js';
import { groundY } from '../world/city.js';
import { heightAt, WATER, ISLES, FARM, FAIR, LAKE, MOUNT } from '../world/terrain.js';

export const kids = []; const trail = [], pods = []; let podMat;
const SK = ['cow', 'zebra', 'gold', 'rainbow', 'cow', 'diamond', 'zebra', 'galaxy', 'lava', 'cow'], HT = ['party', 'none', 'cowboy', 'propeller', 'chef', 'tophat', 'traffic', 'viking', 'pirate', 'crown'];
const AT = [[14, 26], [-128, -100], [FAIR.x - 24, FAIR.z - 14], [FARM.x + 22, FARM.z + 24], [60, 350], [LAKE.x - 86, LAKE.z + 20], [MOUNT.x + 5, MOUNT.z + 5], [ISLES.disco.x - 16, ISLES.disco.z + 14], [ISLES.volcano.x + 30, ISLES.volcano.z + 12], [ISLES.pirate.x + 2, ISLES.pirate.z + 18]];
export function initKids() {
  AT.forEach(([x, z], i) => { const g = makeGoat(true); wear(g, HT[i], SK[i]); g.grp.scale.setScalar(0.52); G.scene.add(g.grp); kids.push({ i, g, a: { ph: i, speed: 0 }, home: [x, z], pos: V3(x, 0, z), yaw: i, vy: 0, on: false, bl: rand(3, 9) }); });
  podMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 }); const d = merge([sphG(0.55, 0x4f7f9f, 0, 0, 0, 0.8, 0.85, 2.5, 20), sphG(0.42, 0xdfeef2, 0, -0.16, 0.15, 0.85, 0.8, 2.6, 16), sphG(0.2, 0x4f7f9f, 0, -0.05, 1.5, 0.8, 0.6, 1.7), xf(paint(new THREE.ConeGeometry(0.22, 0.65, 8), 0x436d8a), 0, 0.6, -0.1, -0.5, 0, 0, 0.4, 1, 1), xf(paint(new THREE.SphereGeometry(0.5, 12, 8), 0x436d8a), 0, 0.02, -1.5, 0, 0, 0, 1.2, 0.14, 0.5), ...[-1, 1].map((s) => xf(paint(new THREE.SphereGeometry(0.4, 10, 8), 0x436d8a), s * 0.5, -0.25, 0.5, 0, s * 0.5, s * -0.5, 1, 0.16, 0.5))]);
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(d, podMat); m.visible = false; m.castShadow = true; G.scene.add(m); pods.push({ m, t: 9, i }); }
}
export function resetKids(mode) { trail.length = 0; for (const k of kids) { k.on = mode && mode !== 'boss' && save.kids.includes(k.i); k.pos.set(k.home[0], groundY(...k.home), k.home[1]); k.vy = 0; k.fresh = true; } }
export function updateKids(dt) {
  const g = goat, car = g.inCar, p = car ? car.pos : g.pos, play = G.state === 'play'; const last = trail[0];
  if (!last || hyp(p.x - last.x, p.y - last.y, p.z - last.z) > 0.4) { if (last && hyp(p.x - last.x, p.z - last.z) > 25) trail.length = 0; trail.unshift(p.clone()); if (trail.length > 80) trail.pop(); } let n = 0;
  for (const k of kids) {
    const o = k.pos, d = hyp(p.x - o.x, p.z - o.z); k.g.grp.visible = G.state !== 'menu' && d < 170; if (!k.g.grp.visible && !k.on) continue; let sp = 0, air = false;
    if (k.on) { const slot = n++;
      if (car) { const h = (car.d.seat ? 2.6 : 1.9) + slot * 0.78, s = Math.sin(G.time * 3 + slot * 0.5) * 0.05 * slot; o.set(p.x + Math.cos(car.yaw) * s, damp(o.y, p.y + h, 20, dt), p.z - Math.sin(car.yaw) * s); if (Math.abs(o.y - p.y - h) > 4) o.y = p.y + h; k.yaw = car.yaw; k.vy = 0; }
      else { const w = trail[Math.min(trail.length - 1, 3 + Math.round(slot * 2.6))] || p, dx = w.x - o.x, dz = w.z - o.z, D = hyp(dx, dz); if (k.fresh || D > 30) { o.set(w.x, w.y + 3, w.z); k.fresh = false; } else if (D > 0.25) { sp = Math.min(D * 11, 38); const s = Math.min(D, sp * dt); o.x += (dx / D) * s; o.z += (dz / D) * s; k.yaw = dampAng(k.yaw, Math.atan2(dx, dz), 9, dt); }
        const gy = Math.max(groundY(o.x, o.z), WATER - 0.35), fl = w.y - 1 > gy + 1.2 ? w.y - 1 : gy; k.vy -= 26 * dt; o.y += k.vy * dt; if (o.y <= fl) { o.y = damp(o.y, fl, 25, dt); k.vy = sp > 6 && Math.random() < dt * 3 ? 6 : 0; } air = o.y > fl + 0.3; } }
    else { o.y = groundY(o.x, o.z); if (play && d < 26) k.yaw = dampAng(k.yaw, Math.atan2(p.x - o.x, p.z - o.z), 4, dt); if (play && (k.bl -= dt) < 0) { k.bl = rand(3, 6); k.a.sing = 1; G.sfx.play('kid', o, 1.2); } o.y += Math.abs(Math.sin(G.time * 5 + k.i)) * (d < 26 ? 0.35 : 0); if (play && d < 3 && Math.abs(p.y - o.y) < 4.5) { k.on = true; const first = !save.kids.includes(k.i); if (first) { save.kids.push(k.i); persist(); } G.particles.confetti(o, 24, [0xff5fd0, 0xffd23a, 0x5fe0ff], 7); G.sfx.play('kid', null, 1.6); G.emit('kid', k.i, first); } }
    k.a.speed = sp; k.a.air = air; k.a.vy = k.vy; k.g.grp.position.copy(o); k.g.grp.rotation.set(0, k.yaw, 0); poseGoat(k.g, k.a, dt);
  }
  const fast = car?.d.boat && play && car.sp > 12 && heightAt(p.x, p.z) < -5;
  for (const q of pods) { q.t += dt; if (q.t > 1.7) { q.m.visible = false; if (fast && Math.random() < dt * 1.2) { const s = Math.random() < 0.5 ? 1 : -1, f = rand(4, 12), r = rand(5, 10); q.t = 0; q.yaw = car.yaw; q.v = car.sp * rand(0.95, 1.1); q.x = p.x + Math.sin(car.yaw) * f + Math.cos(car.yaw) * s * r; q.z = p.z + Math.cos(car.yaw) * f - Math.sin(car.yaw) * s * r; q.wet = false; if (heightAt(q.x, q.z) < -4) { q.m.visible = true; G.particles.splash(V3(q.x, WATER, q.z), 8, 1); G.sfx.play('dolphin', q, 0.7); } } continue; } if (!q.m.visible) continue; q.x += Math.sin(q.yaw) * q.v * dt; q.z += Math.cos(q.yaw) * q.v * dt; const a = q.t / 1.5; q.m.position.set(q.x, Math.sin(clamp(a) * Math.PI) * 3.4 - 0.8 - Math.max(0, a - 1) * 20, q.z); q.m.rotation.set((a - 0.5) * 1.9, q.yaw, 0, 'YXZ'); if (a > 0.93 && !q.wet) { q.wet = true; G.particles.splash(V3(q.x, WATER, q.z), 10, 1.1); } }
}
