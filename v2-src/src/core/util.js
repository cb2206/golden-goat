import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrapAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const dampAng = (a, b, k, dt) => a + wrapAng(b - a) * (1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export const hyp = Math.hypot;

export function rng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(f.range(a, b + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// value noise
const P = new Uint8Array(512); { const r = rng(1337), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (a, b) => P[(P[(xi + a) & 255] + yi + b) & 255] / 127.5 - 1;
  return lerp(lerp(h(0, 0), h(1, 0), u), lerp(h(0, 1), h(1, 1), u), v);
}
export const fbm = (x, y, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s; };

export function canvasTex(w, h, draw, { repeat = false, srgb = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

const _c = new THREE.Color();
// Paint a geometry with one vertex colour, strip extras so everything merges.
export function paint(geo, color, { uv = false } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count, arr = new Float32Array(n * 3); _c.set(color);
  for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k) && !(uv && k === 'uv')) g.deleteAttribute(k);
  return g;
}
export const merge = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)), false);
export { mergeVertices };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function xf(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  geo.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz))); return geo;
}
export const boxG = (w, h, d, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => paint(xf(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), color);
export const cylG = (r1, r2, h, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 14) => paint(xf(new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, rx, ry, rz), color);
export const sphG = (r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 16) => paint(xf(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), x, y, z, 0, 0, 0, sx, sy, sz), color);

// rounded box: chamfered look catches highlights
export function rboxG(w, h, d, r, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 3) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1), p = g.attributes.position, nrm = g.attributes.normal;
  r = Math.min(r, w / 2, h / 2, d / 2);
  const snap = (v, half) => { // remap uniform grid so all segments sit in the corner arcs
    const t = (v / (half * 2) + 0.5) * (seg * 2 + 1), i = Math.round(t); return i <= seg ? { c: -half + r, o: -Math.cos((i / seg) * Math.PI / 2) } : { c: half - r, o: Math.sin(((i - seg - 1) / seg) * Math.PI / 2) };
  };
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const X = snap(p.getX(i), w / 2), Y = snap(p.getY(i), h / 2), Z = snap(p.getZ(i), d / 2);
    v.set(X.o, Y.o, Z.o); // direction in the corner
    const face = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)];
    // on a face, that axis is saturated at +-1 while the others trace the arc
    const n = v.clone(); if (Math.abs(face[0]) > 0.5) n.x = face[0]; if (Math.abs(face[1]) > 0.5) n.y = face[1]; if (Math.abs(face[2]) > 0.5) n.z = face[2];
    n.normalize(); p.setXYZ(i, X.c + n.x * r, Y.c + n.y * r, Z.c + n.z * r); nrm.setXYZ(i, n.x, n.y, n.z);
  }
  return paint(xf(g, x, y, z, rx, ry, rz), color);
}

// Lofted boat hull: bow towards +z, keel at y=0, open deck with a gunwale
export function hullG(L, w, h, color, { floor = h * 0.55, stern = 0.92 } = {}) {
  const N = 14, pos = [], ring = (i) => { const t = i / N, W = (w / 2) * (t < 0.5 ? lerp(stern, 1, t * 2) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.5) * 2, 2.3)), 0.62)) + 0.03, k = h * 0.75 * Math.pow(clamp((t - 0.62) / 0.38), 2), top = h * (1 + 0.32 * t * t), fl = Math.min(top - 0.02, Math.max(floor, k + 0.05)), z = (t - 0.5) * L, c = 0.74; return [[0, k], [c * W, k + 0.28 * (top - k)], [W, top], [0.86 * W, top], [0.8 * W, fl], [-0.8 * W, fl], [-0.86 * W, top], [-W, top], [-c * W, k + 0.28 * (top - k)]].map(([x, y]) => [x, y, z]); };
  const rs = []; for (let i = 0; i <= N; i++) rs.push(ring(i)); const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let i = 0; i < N; i++) for (let j = 0; j < 9; j++) { const a = rs[i][j], b = rs[i][(j + 1) % 9], c = rs[i + 1][j], d = rs[i + 1][(j + 1) % 9]; tri(a, b, c); tri(b, d, c); }
  const p = rs[0], cap = [p[0], p[1], p[2], p[7], p[8]]; for (let j = 1; j < 4; j++) tri(cap[0], cap[j + 1], cap[j]); const q = p.map(([x, y]) => [x, y, p[0][2] + 0.12]); tri(q[2], q[7], q[5]); tri(q[2], q[5], q[4]); // transom, both sides
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return paint(g, color);
}

// Instanced mesh with slot allocation
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, -500, 0);
// Instances far from the camera and outside its view are skipped in both the colour and shadow pass.
const CULLED = [], _fr = new THREE.Frustum(), _pm = new THREE.Matrix4();
export function cullInstances(cam, near = 75) {
  _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const P = _fr.planes, cx = cam.position.x, cz = cam.position.z, n2 = near * near;
  for (const I of CULLED) {
    const s = I.mesh.instanceMatrix.array, o = I.view.instanceMatrix.array, sc = I.mesh.instanceColor?.array, oc = I.view.instanceColor?.array, r = I.rad; let n = 0;
    for (let i = 0; i < I.top; i++) {
      const k = i * 16; if (s[k] === 0 && s[k + 1] === 0 && s[k + 2] === 0) continue; const x = s[k + 12], y = s[k + 13], z = s[k + 14];
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) > n2) { let out = false; for (let p = 0; p < 6; p++) { const N = P[p].normal; if (N.x * x + N.y * y + N.z * z + P[p].constant < -r) { out = true; break; } } if (out) continue; }
      const j = n * 16; for (let q = 0; q < 16; q++) o[j + q] = s[k + q]; if (oc) { oc[n * 3] = sc[i * 3]; oc[n * 3 + 1] = sc[i * 3 + 1]; oc[n * 3 + 2] = sc[i * 3 + 2]; } n++;
    }
    I.view.count = n; I.view.visible = n > 0; const im = I.view.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true; if (oc) { const ic = I.view.instanceColor; ic.clearUpdateRanges(); ic.addUpdateRange(0, n * 3); ic.needsUpdate = true; }
  }
}
export class Inst {
  constructor(scene, geo, mat, cap, { cast = true, receive = true, color = true, cull = false, rad = 7 } = {}) {
    const m = (this.mesh = new THREE.InstancedMesh(geo, mat, cap)); this.cap = cap; this.free = []; this.top = 0;
    m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false; m.count = 0;
    if (color) { m.setColorAt(0, _c.set(0xffffff)); m.instanceColor.array.fill(1); }
    for (let i = 0; i < cap; i++) m.setMatrixAt(i, HIDE);
    if (cull) { const v = (this.view = new THREE.InstancedMesh(geo, mat, cap)); v.castShadow = cast; v.receiveShadow = receive; v.frustumCulled = false; v.count = 0; v.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (color) { v.setColorAt(0, _c.set(0xffffff)); v.instanceColor.setUsage(THREE.DynamicDrawUsage); } this.rad = rad; CULLED.push(this); scene.add(v); } else scene.add(m);
  }
  alloc() { const i = this.free.length ? this.free.pop() : this.top < this.cap ? this.top++ : -1; if (i < 0) return -1; this.mesh.count = this.top; return i; }
  release(i) { if (i < 0) return; this.hide(i); this.free.push(i); }
  hide(i) { if (i >= 0) { this.mesh.setMatrixAt(i, HIDE); this.mesh.instanceMatrix.needsUpdate = true; } }
  setM(i, m) { if (i >= 0) { this.mesh.setMatrixAt(i, m); this.mesh.instanceMatrix.needsUpdate = true; } }
  set(i, p, q, sx = 1, sy = sx, sz = sx) { if (i >= 0) { this.mesh.setMatrixAt(i, _m.compose(p, q, _s.set(sx, sy, sz))); this.mesh.instanceMatrix.needsUpdate = true; } }
  color(i, c) { if (i >= 0) { this.mesh.setColorAt(i, _c.set(c)); this.mesh.instanceColor.needsUpdate = true; } }
}
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const yawQ = (y, out = new THREE.Quaternion()) => out.set(0, Math.sin(y / 2), 0, Math.cos(y / 2));
