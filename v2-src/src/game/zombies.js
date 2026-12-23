// Zombie apocalypse: survive long enough and the ground starts groaning. Slapstick only: a headbutt is the cure.
import { G } from '../core/ctx.js';
import { V3, rand, clamp, hyp } from '../core/util.js';
import { save, persist } from '../core/save.js';
import { t } from '../core/i18n.js';
import { sfx } from '../core/audio.js';
import { FX } from '../gfx/renderer.js';
import { goat, hurt } from '../entities/goat.js';
import { people, spawnPerson, zombify, cureAll, makeRoom, free, panic } from '../entities/people.js';
import { buildings, groundY } from '../world/city.js';
import { heightAt, isWater } from '../world/terrain.js';
import { ui } from '../ui/ui.js';

export const ZOMS = { auto: '🧟', soon: '🧟', off: '🌼' }, GREEN = [0x7dff5a, 0x3fae3a, 0xc8ff8a];
const SHORT = 35;
export const Z = { on: false, t: 0, dur: 0, run: 0, roll: 0, tries: 0, next: 0, inf: 0, cured: 0, waves: 0 }; let api;
export function resetZombies() { Object.assign(Z, { on: false, t: 0, run: 0, roll: 0, tries: 0, inf: 0, cured: 0, waves: 0 }); G.zombies = false; G.zombieGoat = 0; FX.zomT = 0; FX.zom = 0; }
export function stopZombies() { if (!Z.on && !(G.zombieGoat > 0)) return; Object.assign(Z, { on: false, run: 0, tries: 0, inf: 0 }); G.zombies = false; G.zombieGoat = 0; FX.zomT = 0; cureAll(); } // quiet end, no reward
const live = () => { let n = 0; for (const p of people) if (p.zom && !p.cure) n++; return n; };
// Somewhere a hand can break through the turf: dry, outdoors, not right under the goat.
function grave() {
  const c = goat.inCar, p = c ? c.pos : goat.pos, v = c ? c.vel : goat.vel; for (let i = 0; i < 14; i++) { const a = rand(6.283), r = rand(13, 30), x = p.x + clamp(v.x, -25, 25) * 1.4 + Math.sin(a) * r, z = p.z + clamp(v.z, -25, 25) * 1.4 + Math.cos(a) * r; if (hyp(x - p.x, z - p.z) < 10 || isWater(x, z) || heightAt(x, z) < 0.6 || !free(x, z) || buildings.some((b) => b.alive && Math.abs(x - b.x) < b.w / 2 + 1.5 && Math.abs(z - b.z) < b.d / 2 + 1.5)) continue; return [x, z]; } return null;
}
function rise() { const g = grave(); if (!g) return; makeRoom(6); const q = spawnPerson(g[0], g[1], { home: { x: g[0], z: g[1], r: 10 } }); if (!q) return; q.risen = true; q.rise = 1; zombify(q); q.turn = 0; const at = V3(g[0], groundY(...g), g[1]); G.particles.dust(at, 12, 1.6, 0x6b5236); G.particles.confetti(at, 8, [0x6b5236, 0x4f8a2e], 4, 0.2); sfx.play('groan', at, 1.3); }
export function begin() {
  Object.assign(Z, { on: true, t: 0, dur: G.mode === 'time' ? SHORT : 75, next: 0, inf: 0, cured: 0 }); Z.waves++; G.zombies = true; G.heat = 0; FX.zomT = 1; ui.big(t('zomb'), t('zombS')); sfx.play('alarm', null, 1); sfx.play('groan', null, 1.6); G.shake(0.6); ui.hint('zombie');
  const p = goat.pos; people.filter((q) => !q.zom && !q.scare && q.state !== 'rag' && q.state !== 'bubble' && q.pos.distanceTo(p) > 12 && q.pos.distanceTo(p) < 60).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p)).slice(0, 3).forEach((q) => zombify(q));
}
function finish() {
  const won = Z.cured >= 5, n = (won ? 250 : 50) + Z.cured * 10; // hiding on a roof is allowed, but heroes get the hat
  Z.on = false; Z.run = 0; Z.tries = 0; Z.inf = 0; G.zombies = false; G.zombieGoat = 0; FX.zomT = 0; cureAll(); api.S.score += n; api.S.stats.zombie = (api.S.stats.zombie || 0) + 1; if (won) save.zwins++; persist(); ui.big(t('zsurv'), `+${n}  💚 ${Z.cured}`); sfx.play('win'); const p = goat.pos; for (let i = 0; i < 5; i++) G.particles.confetti(V3(p.x + rand(-7, 7), p.y + 5, p.z + rand(-7, 7)), 22, [0xff5fd0, 0xffd23a, 0x5fe0ff, 0x7dff5a], 8, 0.25); api.unlocks();
}
export function initZombies(a) {
  api = a; const L = (e, f) => G.listen(e, (...x) => { if (!G.wild) f(...x); });
  L('person', (p) => { if (!p.zom || p.counted) return; p.counted = true; Z.cured++; G.award(10, p.pos); sfx.play('cure', p.pos); });
  L('zombieHit', (p) => { if (!Z.on || G.zombieGoat > 0 || !hurt(p.pos, 0.55, { stun: 0.3, up: 6 })) return; Z.inf += 0.25; G.particles.confetti(goat.pos, 16, GREEN, 6, 0.22); sfx.play('splat', goat.pos); if (Z.inf >= 1) { Z.inf = 0; G.zombieGoat = 7; api.penalty(100, 'zgoat'); G.hit(18, 'zombie'); sfx.play('groan', null, 1.8); panic(goat.pos, 30, 5); } else { api.penalty(10, 'slimed'); G.hit(16, 'zombie'); } });
  L('zombieCar', (p) => { const c = goat.inCar; if (!c || !Z.on) return; G.cars.damage(c, 1.6); c.body.applyImpulse({ x: 0, y: c.body.mass() * 1.6, z: 0 }, true); sfx.play('metal', p.pos, 0.6); G.shake(0.15); });
}
export function updateZombies(dt) {
  if (G.zombieGoat > 0 && (G.zombieGoat -= dt) <= 0) { G.zombieGoat = 0; goat.inv = 2; goat.a.sqv = 7; G.toast('zcure'); sfx.play('cure'); sfx.play('bleat'); G.particles.confetti(goat.pos, 30, GREEN, 9, 0.24); }
  if (Z.on && save.zom === 'off') { stopZombies(); return; }
  Z.run += dt; if (!Z.on) {
    if (G.mode === 'boss' || save.zom === 'off' || goat.hold || goat.drown > 0 || goat.fly > 0) return; const time = G.mode === 'time', soon = save.zom === 'soon' && !time, from = soon ? 15 : time ? 50 : 150; if ((time && api.S.time < SHORT + 4) || Z.run < from || (Z.roll -= dt) > 0) return;
    Z.roll = G.mode === 'time' ? 10 : 20; if (Math.random() < (soon ? 1 : G.mode === 'time' ? 0.12 : Math.min(0.5, 0.1 + 0.07 * Z.tries++))) begin(); return;
  }
  Z.t += dt; Z.inf = Math.max(0, Z.inf - dt * 0.015); const left = Z.dur - Z.t; if (left <= 0) { finish(); return; }
  if ((Z.next -= dt) <= 0) { Z.next = Z.t < 3 ? 0.45 : Math.max(0.9, 2.6 - Z.t * 0.025); if (left > 8 && live() < (G.lowFx ? 20 : 34)) rise(); }
}
