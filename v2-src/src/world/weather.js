// Time of day and weather. Both can be fixed by the player or left on "auto", where the world cycles by itself.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { V3, clamp, damp, rand, pick, hyp } from '../core/util.js';
import { save, persist } from '../core/save.js';
import { FX, forceEnv } from '../gfx/renderer.js';
import { U } from './terrain.js';
import { groundY } from './city.js';

export const TIMES = { auto: '🌗', day: '☀️', sunset: '🌇', night: '🌙' }, HOUR = { day: 11, sunset: 18.5, night: 22.5 };
//                cloud rain snow fog
const W = { sun: [0, 0, 0, 0], cloud: [0.75, 0, 0, 0.05], rain: [0.9, 0.75, 0, 0.12], thunder: [1, 1, 0, 0.16], snow: [0.65, 0, 1, 0.14], fog: [0.7, 0, 0, 1] };
export const WEATHERS = { auto: '🌈', sun: '☀️', cloud: '☁️', rain: '🌧️', thunder: '⛈️', snow: '❄️', fog: '🌫️' };
export const wx = { cur: 'sun', t: 60, rain: 0, snow: 0, fall: 0, bow: 0, bolt: 6 }; let drops, flakes, lapse = false;

function field(n, geo, R, H, body, frag) { // particles in a box that wraps around the camera, animated on the GPU
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); const o = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) o[i] = Math.random(); g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time, night: U.night, k: { value: 0 } }, vertexShader: `attribute vec4 o; uniform float time,k; varying float a; varying vec2 q; void main(){ vec3 B=vec3(${R.toFixed(1)},${H.toFixed(1)},${R.toFixed(1)}); q=position.xy; ${body} gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); if(o.w>k) gl_Position=vec4(2.,2.,2.,1.); }`, fragmentShader: `uniform float night; varying float a; varying vec2 q; void main(){ ${frag} }` }));
  m.frustumCulled = false; m.renderOrder = 7; m.visible = false; G.scene.add(m); return m;
}
export function initWeather() {
  const quad = new THREE.PlaneGeometry(1, 1), wrap = 'vec3 p=mod(c-cameraPosition,B)-B*.5+cameraPosition; vec3 v=normalize(cameraPosition-p); float d=length(cameraPosition-p);';
  drops = field(G.lowFx ? 900 : 2600, quad, 44, 26, `vec3 c=o.xyz*B; c.y-=time*(30.+o.w*9.); c.x+=time*3.; ${wrap} vec3 s=normalize(cross(v,vec3(0,1,0))); p+=s*position.x*.022*(1.+d*.05)+vec3(-.1,1.,0.)*position.y*1.1; a=smoothstep(22.,8.,d)*smoothstep(2.,6.,d);`, 'gl_FragColor=vec4(vec3(.78,.87,1.)*mix(1.,.45,night),a*.42*(1.-abs(q.x)*1.6));');
  flakes = field(G.lowFx ? 1100 : 3200, quad, 46, 26, `vec3 c=o.xyz*B; c.y-=time*(2.2+o.w*1.8); c.x+=sin(time*.9+o.w*40.)*.9+time*.8; c.z+=cos(time*.7+o.x*40.)*.9; ${wrap} vec3 s=normalize(cross(v,vec3(0,1,0))),u=cross(s,v); p+=(s*position.x+u*position.y)*(.1+.1*o.x); a=smoothstep(23.,10.,d)*smoothstep(.4,1.8,d);`, 'float r=length(q); gl_FragColor=vec4(vec3(1.)*mix(1.05,.5,night),a*smoothstep(.5,.2,r)*.95);');
}
export function setTime(k) { save.tod = k; persist(); }
export function setWeather(k) { save.wx = k; persist(); go(k === 'auto' ? pick(['sun', 'cloud', 'rain', 'snow']) : k); }
export const cycle = (o, k) => { const a = Object.keys(o); return a[(a.indexOf(k) + 1) % a.length]; };
export const isNight = () => FX.tod < 6 || FX.tod > 19.8;
function go(k) { if ((wx.cur === 'rain' || wx.cur === 'thunder') && (k === 'sun' || k === 'cloud')) wx.bow = 55; wx.cur = k; wx.t = rand(70, 130); }
export function startWeather(mode) { // called when a round or the menu starts: snap instead of blending
  if (HOUR[save.tod]) FX.tod = HOUR[save.tod]; const k = save.wx !== 'auto' ? save.wx : mode === 'time' ? pick(['sun', 'sun', 'cloud', 'rain', 'snow']) : 'sun'; wx.cur = k; wx.t = rand(60, 100); wx.bow = 0; wx.bolt = 6; const w = W[k]; U.cloud.value = w[0]; wx.rain = w[1]; wx.fall = w[2]; U.snow.value = w[2]; G.wet = w[1] ? 1 : 0; U.fog.value = w[3]; U.bow.value = 0; forceEnv();
}
export function updateWeather(dt) {
  const h = HOUR[save.tod]; FX.hold = !!h; if (h) { const d = (h - FX.tod + 24) % 24; if (d > 0.02 && d < 23.98) { FX.tod = (FX.tod + Math.min(d, dt * 4.5)) % 24; lapse = true; } else if (lapse) { lapse = false; forceEnv(); } }
  if (save.wx === 'auto' && G.state === 'play' && !G.boss?.alive && (wx.t -= dt) < 0) { let k; do k = pick(['sun', 'sun', 'sun', 'cloud', 'rain', 'thunder', 'snow', 'fog']); while (k === wx.cur); go(k); G.toast('wxNow', k); }
  const w = W[wx.cur]; U.cloud.value = damp(U.cloud.value, w[0], 0.45, dt); wx.rain = damp(wx.rain, w[1], 0.5, dt); wx.fall = damp(wx.fall, w[2], 0.5, dt); U.fog.value = damp(U.fog.value, w[3], 0.4, dt); U.snow.value = clamp(U.snow.value + (w[2] ? (G.wet > 0.03 ? 0 : dt / 14) : -dt / 9)); wx.bow = Math.max(0, wx.bow - dt); U.bow.value = damp(U.bow.value, wx.bow > 0 && !isNight() ? 1 : 0, 0.5, dt); G.wet = clamp((G.wet || 0) + (wx.rain > 0.25 && U.snow.value < 0.02 ? dt / 9 : w[2] ? -dt / 3 : -dt / 22)); G.slick = Math.max(U.snow.value * 0.72, wx.rain * 0.3);
  const out = !G.cam.close; drops.material.uniforms.k.value = wx.rain; drops.visible = out && wx.rain > 0.02; flakes.material.uniforms.k.value = wx.fall; flakes.visible = out && wx.fall > 0.02; G.sfx.loop('rain', wx.rain > 0.02 && G.state !== 'menu' ? wx.rain * (out ? 0.16 : 0.06) : 0);
  const c = G.camera.position; if (wx.rain > 0.2) for (let i = 0; i < 3; i++) if (Math.random() < dt * 40 * wx.rain) { const x = c.x + rand(-16, 16), z = c.z + rand(-16, 16); G.particles.drop(x, Math.max(0, groundY(x, z)) + 0.05, z); }
  if (wx.cur === 'thunder' && G.state === 'play' && !G.boss?.alive && (wx.bolt -= dt) < 0) { wx.bolt = rand(5, 11); const g = G.goat, p = g.inCar ? g.inCar.pos : g.pos, a = rand(6.283), r = rand(16, 48), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = Math.max(0, groundY(x, z)); let o = V3(x + rand(-14, 14), y + 85, z + rand(-14, 14)); for (let i = 1; i <= 7; i++) { const n = i === 7 ? V3(x, y, z) : V3(o.x + (x - o.x) * 0.2 + rand(-5, 5), y + 85 * (1 - i / 7), o.z + (z - o.z) * 0.2 + rand(-5, 5)); G.particles.beam(o, n, 0xcfe0ff, 0.45, 0.28); o = n; } FX.lightning = 1; G.particles.explode(V3(x, y, z), 0.7); G.wild = true; G.smashArea(V3(x, y, z), 4.5, 1.4, { fire: true }); G.wild = false; G.sfx.play('thunder'); if (hyp(x - p.x, z - p.z) < 40) G.shake(0.6); }
}
