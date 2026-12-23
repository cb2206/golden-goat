// Tiny SDF sculptor: smooth-union of capsules/ellipsoids -> surface nets -> smooth coloured (optionally skinned) mesh.
import * as THREE from 'three';
const col = new THREE.Color();
// prim: {t:'c',a:[x,y,z],b:[..],r,r2} | {t:'e',c:[..],s:[rx,ry,rz],q?:[rx,ry,rz euler]} + {col, k, bone, sub, m(mirror x)}
export const cap = (a, b, r, r2, col, o = {}) => ({ t: 'c', a, b, r, r2, col, k: 0.05, bone: 0, ...o });
export const ell = (c, s, col, o = {}) => ({ t: 'e', c, s, col, k: 0.05, bone: 0, ...o });
const e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3();
function dist(p, x, y, z) {
  if (p.t === 'c') {
    const bx = p.b[0] - p.a[0], by = p.b[1] - p.a[1], bz = p.b[2] - p.a[2], ax = x - p.a[0], ay = y - p.a[1], az = z - p.a[2];
    let h = (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz); h = h < 0 ? 0 : h > 1 ? 1 : h;
    return Math.hypot(ax - bx * h, ay - by * h, az - bz * h) - (p.r + (p.r2 - p.r) * h);
  }
  let dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
  if (p.iq) { v.set(dx, dy, dz).applyQuaternion(p.iq); dx = v.x; dy = v.y; dz = v.z; }
  const k0 = Math.hypot(dx / p.s[0], dy / p.s[1], dz / p.s[2]), k1 = Math.hypot(dx / (p.s[0] * p.s[0]), dy / (p.s[1] * p.s[1]), dz / (p.s[2] * p.s[2]));
  return k1 < 1e-6 ? -Math.min(...p.s) : (k0 * (k0 - 1)) / k1;
}
export function sculpt(prims, { res = 0.05, skin = false, ao = 0.5, noise = null, sharp = 14 } = {}) {
  const P = [];
  for (const p of prims) {
    const add = (pr) => { if (pr.q) { pr.iq = q.setFromEuler(e.set(...pr.q)).clone().invert(); } pr.c3 = new THREE.Color(pr.col); P.push(pr); };
    add({ ...p });
    if (p.m) add(p.t === 'c' ? { ...p, a: [-p.a[0], p.a[1], p.a[2]], b: [-p.b[0], p.b[1], p.b[2]], bone: p.boneM ?? p.bone } : { ...p, c: [-p.c[0], p.c[1], p.c[2]], q: p.q && [p.q[0], -p.q[1], -p.q[2]], bone: p.boneM ?? p.bone });
  }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of P) { if (p.sub) continue; const pts = p.t === 'c' ? [[p.a, p.r], [p.b, p.r2]] : [[p.c, Math.max(...p.s)]]; for (const [c, r] of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] - r); hi[i] = Math.max(hi[i], c[i] + r); } }
  const N = [0, 0, 0]; for (let i = 0; i < 3; i++) { lo[i] -= res * 2.5; hi[i] += res * 2.5; N[i] = Math.ceil((hi[i] - lo[i]) / res) + 1; }
  const f = (x, y, z) => {
    let d = 1e9;
    for (const p of P) { const di = dist(p, x, y, z), k = p.k; if (p.sub) { const h = Math.max(k - Math.abs(-di - d), 0) / k; d = Math.max(d, -di) + h * h * k * 0.25; } else { const h = Math.max(k - Math.abs(di - d), 0) / k; d = Math.min(d, di) - h * h * k * 0.25; } }
    return noise ? d + noise(x, y, z) : d;
  };
  const [nx, ny, nz] = N, val = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++) val[i] = f(lo[0] + l * res, lo[1] + j * res, lo[2] + k * res);
  const idx = new Int32Array(nx * ny * nz).fill(-1), pos = [], ind = [], sx = 1, sy = nx, sz = nx * ny;
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
    const b = l + j * sy + k * sz; let mask = 0; for (let c = 0; c < 8; c++) if (val[b + corner[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let X = 0, Y = 0, Z = 0, n = 0;
    for (const [a, c] of E) { if (((mask >> a) & 1) === ((mask >> c) & 1)) continue; const va = val[b + corner[a]], vc = val[b + corner[c]], t = va / (va - vc); X += lerp1(a & 1, c & 1, t); Y += lerp1((a >> 1) & 1, (c >> 1) & 1, t); Z += lerp1(a >> 2, c >> 2, t); n++; }
    idx[b] = pos.length / 3; pos.push(lo[0] + (l + X / n) * res, lo[1] + (j + Y / n) * res, lo[2] + (k + Z / n) * res);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) {
    const b = l + j * sy + k * sz, s0 = val[b] < 0;
    const quad = (o, u, w) => { const s1 = val[b + o] < 0; if (s0 === s1) return; const a = idx[b - u - w], c = idx[b - w], d = idx[b], g = idx[b - u]; if (s0) ind.push(a, c, d, a, d, g); else ind.push(a, d, c, a, g, d); };
    quad(sx, sy, sz); quad(sy, sz, sx); quad(sz, sx, sy);
  }
  const n = pos.length / 3, nor = new Float32Array(n * 3), colr = new Float32Array(n * 3), si = skin && new Uint16Array(n * 4), sw = skin && new Float32Array(n * 4), h = res * 0.6;
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let gx = f(x + h, y, z) - f(x - h, y, z), gy = f(x, y + h, z) - f(x, y - h, z), gz = f(x, y, z + h) - f(x, y, z - h); const L = Math.hypot(gx, gy, gz) || 1; gx /= L; gy /= L; gz /= L;
    nor.set([gx, gy, gz], i * 3);
    let r = 0, g = 0, bl = 0, W = 0; const bw = new Map();
    for (const p of P) { if (p.sub && !p.paintSub) continue; const d = dist(p, x, y, z) * (p.sub ? -1 : 1); const w = Math.exp(-Math.max(d, 0) * (sharp / res) * 0.12 * (p.cs || 1)) + 1e-9; r += p.c3.r * w; g += p.c3.g * w; bl += p.c3.b * w; W += w; if (skin) { const ws = Math.exp(-Math.max(d, 0) * 16) + 1e-9; bw.set(p.bone, Math.max(bw.get(p.bone) || 0, ws)); } }
    let a = 1; if (ao) { let o = 0; for (const s of [0.05, 0.12, 0.25]) o += Math.max(0, s - f(x + gx * s, y + gy * s, z + gz * s)) / s; a = 1 - ao * Math.min(1, o / 2); }
    colr.set([(r / W) * a, (g / W) * a, (bl / W) * a], i * 3);
    if (skin) { const l = [...bw].sort((A, B) => B[1] - A[1]).slice(0, 4), t = l.reduce((s, b) => s + b[1] ** 2, 0); l.forEach(([b, w], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = w ** 2 / t; }); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  if (skin) { geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
  geo.setIndex(ind); return geo;
}
const lerp1 = (a, b, t) => a + (b - a) * t;
void col;
