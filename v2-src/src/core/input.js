import { G } from './ctx.js';
import { clamp, hyp } from './util.js';
export const input = { x: 0, y: 0, lookX: 0, lookY: 0, down: {}, pressed: {}, mouseT: -9, locked: false, touch: false, pad: false, zoom: 0, lockLostAt: 0 };
const KEY = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'mega', ShiftRight: 'mega', KeyE: 'car', Enter: 'car', KeyF: 'shoot', KeyQ: 'swap', KeyG: 'tongue', KeyB: 'bleat', KeyR: 'flop', KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyN: 'night', KeyT: 'weather' };
const held = {}, touch = {}, pad = {}; let jx = 0, jy = 0, px = 0, py = 0;
const press = (a, src) => { if (!src[a]) input.pressed[a] = true; src[a] = true; };
export function clearInput() { for (const o of [held, touch, pad, input.pressed, input.down]) for (const k in o) o[k] = false; jx = jy = px = py = 0; }
export function initInput(canvas) {
  addEventListener('keydown', (e) => { const a = KEY[e.code]; if (!a) return; if (G.state === 'play' && !e.metaKey && !e.ctrlKey) e.preventDefault(); if (e.repeat && !(G.state === 'play' && /fwd|back|left|right/.test(a) && !held[a])) return; if (a === 'pause') { G.emit('pauseKey', e.code); return; } if (a === 'mute' || a === 'night' || a === 'weather') { if (!e.repeat) G.emit(a); } else if (G.state === 'play') press(a, held); });
  addEventListener('keyup', (e) => { const a = KEY[e.code]; if (a) held[a] = false; }); addEventListener('blur', () => { clearInput(); G.emit('blur'); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || G.state !== 'play') return; if (!input.locked && performance.now() - input.lockLostAt > 1300) { try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* denied */ } if (e.button === 0) return; } press(e.button === 2 ? 'tongue' : 'shoot', held); input.mouseBtn = true; });
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') return; if (e.button === 2) held.tongue = false; else held.shoot = false; });
  document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === canvas; if (input.locked && !l) { input.lockLostAt = performance.now(); if (G.state === 'play') G.emit('lockLost'); } input.locked = l; });
  addEventListener('mousemove', (e) => { if (!input.locked || Math.abs(e.movementX) > 400) return; input.lookX += e.movementX * 0.0026; input.lookY += e.movementY * 0.0022; input.mouseT = G.time; }); addEventListener('wheel', (e) => { if (G.state === 'play') input.zoom = clamp(input.zoom + e.deltaY * 0.0012, -0.45, 0.9); }, { passive: true });
  if (matchMedia('(pointer: coarse)').matches) enableTouch(canvas); else addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !input.touch) enableTouch(canvas); }, true); 
}
function enableTouch(canvas) {
  input.touch = true; document.body.classList.add('touch'); const joy = document.getElementById('joy'), nub = document.getElementById('nub'); let id = null, cx = 0, cy = 0;
  joy.addEventListener('pointerdown', (e) => { id = e.pointerId; joy.setPointerCapture(id); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; mv(e); }); const mv = (e) => { if (e.pointerId !== id) return; let x = (e.clientX - cx) / 55, y = (e.clientY - cy) / 55; const l = hyp(x, y); if (l > 1) { x /= l; y /= l; } jx = x; jy = -y; nub.style.transform = `translate(${x * 42}px,${y * 42}px)`; }; joy.addEventListener('pointermove', mv); const up = (e) => { if (e.pointerId !== id) return; id = null; jx = jy = 0; nub.style.transform = ''; }; joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);
  let lk = null, lx = 0, ly = 0; canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; lk = e.pointerId; lx = e.clientX; ly = e.clientY; }); canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== lk) return; input.lookX += (e.clientX - lx) * 0.006; input.lookY += (e.clientY - ly) * 0.004; lx = e.clientX; ly = e.clientY; input.mouseT = G.time; }); const end = (e) => { if (e.pointerId === lk) lk = null; }; canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  document.querySelectorAll('[data-act]').forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); press(b.dataset.act, touch); b.classList.add('on'); }); const u = () => { touch[b.dataset.act] = false; b.classList.remove('on'); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); });
}
const PB = { 0: 'jump', 1: 'mega', 2: 'shoot', 3: 'car', 4: 'swap', 5: 'tongue', 6: 'tongue', 7: 'shoot', 10: 'bleat', 11: 'flop' }; let startDown = false;
let navHeld = false, navLock = false;
function padMenu(gp) { // d-pad / stick moves through menu buttons, A clicks
  const b = gp.buttons, up = b[12]?.pressed || b[14]?.pressed || gp.axes[1] < -0.6, dn = b[13]?.pressed || b[15]?.pressed || gp.axes[1] > 0.6, ok = b[0]?.pressed, any = up || dn || ok; if (!any) { navHeld = false; return; } if (navHeld) return; navHeld = true;
  const L = [...document.querySelectorAll('#ui button:not(.lock)')]; if (!L.length) return; let i = L.indexOf(document.activeElement); if (ok) { L[Math.max(0, i)].click(); return; } i = i < 0 ? 0 : (i + (dn ? 1 : -1) + L.length) % L.length; L[i].focus({ focusVisible: true });
}
export function pollInput(dt) {
  const gp = [...(navigator.getGamepads?.() || [])].find((g) => g && g.mapping === 'standard'); px = py = 0;
  if (gp && G.state !== 'play') { padMenu(gp); navLock = true; for (const a in pad) pad[a] = false; const st = gp.buttons[9]?.pressed; if (st && !startDown) G.emit('pauseKey', 'pad'); startDown = st; }
  else if (gp && navLock && gp.buttons[0]?.pressed) { /* wait for the menu click to be released */ }
  else if (gp) { navLock = false; const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v); px = dz(gp.axes[0]); py = -dz(gp.axes[1]); const rx = dz(gp.axes[2]), ry = dz(gp.axes[3]); if (rx || ry) { input.lookX += rx * dt * 3.2; input.lookY += ry * dt * 2; input.mouseT = G.time; } const now = {}; for (const b in PB) if (gp.buttons[b]?.pressed) now[PB[b]] = true; if (Object.keys(now).length || px || py) input.pad = true; for (const a of new Set(Object.values(PB))) now[a] ? press(a, pad) : (pad[a] = false); const st = gp.buttons[9]?.pressed; if (st && !startDown) G.emit('pauseKey', 'pad'); startDown = st; }
  for (const a of ['fwd', 'back', 'left', 'right', 'jump', 'mega', 'car', 'shoot', 'swap', 'tongue', 'bleat', 'flop']) input.down[a] = !!(held[a] || touch[a] || pad[a]);
  let x = (held.right ? 1 : 0) - (held.left ? 1 : 0) + jx + px, y = (held.fwd ? 1 : 0) - (held.back ? 1 : 0) + jy + py; const l = hyp(x, y); if (l > 1) { x /= l; y /= l; } input.x = x; input.y = y; input.analog = !!(jx || jy || px || py);
}
export const endInput = () => { for (const k in input.pressed) input.pressed[k] = false; input.lookX = input.lookY = 0; input.mouseBtn = false; };
export function rumble(s = 0.5, ms = 120) { if (input.pad) for (const g of navigator.getGamepads?.() || []) g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(s), weakMagnitude: clamp(s * 0.7) }).catch?.(() => {}); if (input.touch) navigator.vibrate?.(Math.min(60, ms * s)); }
