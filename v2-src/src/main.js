import './ui/style.css';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { G } from './core/ctx.js';
import { save } from './core/save.js';
import { cullInstances, clamp } from './core/util.js';
import { t } from './core/i18n.js';
import { input, initInput, pollInput, endInput } from './core/input.js';
import { vol, suspend } from './core/audio.js';
import { initRenderer, updateSky, shadowFollow, render, adapt, setQuality, FX, forceEnv } from './gfx/renderer.js';
import { buildTerrain, U } from './world/terrain.js';
import { buildCity, updateCity } from './world/city.js';
import { buildProps, updateProps } from './world/props.js';
import { buildLandmarks, updateLandmarks } from './world/landmarks.js';
import { initParticles, updateParticles, debris } from './gfx/particles.js';
import { initLoot, updateLoot } from './gfx/loot.js';
import { initGoat, updateGoat, renderGoat, goat } from './entities/goat.js';
import { initPeople, updatePeople } from './entities/people.js';
import { initCars, initParking, updateCars } from './entities/cars.js';
import { initBoss, updateBoss, boss } from './entities/boss.js';
import { initCombat, buildPickups, updateCombat, power } from './game/combat.js';
import { initGame, updateGame, updateCamera, toMenu, start, S } from './game/game.js';
import { initWeather, updateWeather } from './world/weather.js';
import { buildIsles, updateIsles } from './world/isles.js';
import { initKids, updateKids } from './entities/kids.js';
import { ui } from './ui/ui.js';

const bar = document.querySelector('.lb u'), msg = document.querySelector('#load p'); let st = 0; const step = async (f) => { bar.style.width = `${(++st / 14) * 100}%`; msg.textContent = t('loading')[Math.min(3, Math.floor(st / 3.4))] + '...'; await new Promise((r) => setTimeout(r, 0)); await f(); };
async function boot() {
  const q = new URLSearchParams(location.search); G.lowFx = q.has('low') || matchMedia('(pointer: coarse)').matches; vol.sfx = save.sfx; vol.music = save.music; G.colMap = new Map(); G.heat = 0; G.combo = 0; G.slow = 1; G.hitstop = 0;
  await step(async () => { await RAPIER.init(); G.R = RAPIER; G.world = new RAPIER.World({ x: 0, y: -24, z: 0 }); await document.fonts.load('50px "Lilita One"').catch(() => {}); }); const canvas = document.getElementById('game');
  await step(() => initRenderer(canvas)); await step(buildTerrain); await step(buildCity); await step(() => { initParticles(); buildProps(); }); await step(buildLandmarks); await step(initGoat); await step(() => { buildIsles(); initKids(); initLoot(); initWeather(); }); await step(initPeople); await step(() => { initCars(); initParking(); }); await step(initBoss); await step(() => { initCombat(); buildPickups(); }); await step(() => { initInput(canvas); initGame(); ui.init(); setQuality(save.quality); });
  await step(() => { toMenu(); G.camera.position.set(-85, 8, -60); for (let i = 0; i < 3; i++) frame(1 / 60, 1 / 60); }); document.getElementById('load').classList.add('done'); setTimeout(() => document.getElementById('load').remove(), 700);
  let last = performance.now(); const loop = (now) => { requestAnimationFrame(loop); if (G.manual) return; const raw = clamp((now - last) / 1000, 0, 0.25); last = now; adapt(raw); frame(Math.min(raw, 1 / 30), Math.min(raw, 1 / 20)); }; requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => { suspend(document.hidden); if (document.hidden) G.emit('blur'); });
}
function frame(dt, raw) {
  pollInput(raw); if (G.state !== 'pause') {
    if (G.hitstop > 0) { G.hitstop -= raw; dt *= 0.06; } dt *= G.slow; G.dt = dt; G.time += dt; updateGame(dt, raw); if (S.cine) { input.x = input.y = 0; for (const k in input.down) input.down[k] = false; for (const k in input.pressed) input.pressed[k] = false; }
    updateGoat(dt); updateCars(dt); updatePeople(dt); updateBoss(dt); updateCombat(dt); updateProps(dt, goat.pos); updateCity(dt, goat.inCar ? { x: 1e5, y: 0, z: 0 } : goat.pos); updateLandmarks(dt, goat.pos); updateIsles(dt); if (dt > 1e-4) { G.world.timestep = dt; G.world.step(); } debris.update(dt); renderGoat(dt); updateKids(dt); updateLoot(dt); updateParticles(dt); updateWeather(dt); updateSky(dt); updateCamera(dt, raw); ui.update(raw); }
  const p = goat.g.grp.position; U.player.value.copy(p); U.bend.value.set(p.x, p.y, p.z, 1.5 * goat.scale); const f = G.camera.getWorldDirection(new THREE.Vector3()); shadowFollow(new THREE.Vector3(G.camera.position.x + f.x * 45, p.y, G.camera.position.z + f.z * 45)); G.camera.updateMatrixWorld(); cullInstances(G.camera); render(raw); endInput();
}
window.__gg = { G, S, goat, start, frame, FX, input, THREE, toMenu, env: forceEnv, boss, power };
boot().catch((e) => { console.error(e); msg.textContent = String(e?.message || e); });
