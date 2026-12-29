'use strict';
/* Torque Valley: shared helpers. Plain scripts, loaded in order; everything lives in the global scope. */
const T = THREE, TAU = Math.PI * 2, $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angDiff = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const hex = h => new T.Color(h).convertSRGBToLinear();
const rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const fmtTime = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
const money = n => '$' + Math.round(n).toLocaleString('en-US');

/* 2D value noise, about -1..1 */
function hash2(x, z) { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v) * 2 - 1;
}
function fbm(x, z, o) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, z); a *= .5; const t = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6; x = t; } return s; }

/* Smooth curve through [t, y] points without overshoot */
function curve(p) {
  const n = p.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return t => {
    if (t <= p[0][0]) return p[0][1]; if (t >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (t > p[i + 1][0]) i++;
    const h = p[i + 1][0] - p[i][0], s = (t - p[i][0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * p[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * p[i + 1][1] + (s3 - s2) * h * m[i + 1];
  };
}
/* Merge geometries into one; each entry is a geometry or [geometry, linearColor] */
function merge(list) {
  let nv = 0, ni = 0;
  list = list.filter(Boolean).map(e => Array.isArray(e) ? e : [e, null]);
  for (const [g] of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3).fill(1), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, k = 0;
  for (const [g, c] of list) {
    const a = g.attributes, n = a.position.count;
    P.set(a.position.array.subarray(0, n * 3), v * 3); N.set(a.normal.array.subarray(0, n * 3), v * 3);
    if (a.uv) U.set(a.uv.array.subarray(0, n * 2), v * 2);
    if (c) for (let i = 0; i < n; i++) { C[(v + i) * 3] = c.r; C[(v + i) * 3 + 1] = c.g; C[(v + i) * 3 + 2] = c.b; } else if (a.color) C.set(a.color.array, v * 3);
    if (g.index) for (let i = 0; i < g.index.count; i++) I[k++] = g.index.array[i] + v; else for (let i = 0; i < n; i++) I[k++] = v + i;
    v += n;
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3));
  o.setAttribute('uv', new T.BufferAttribute(U, 2)); o.setAttribute('color', new T.BufferAttribute(C, 3)); o.setIndex(new T.BufferAttribute(I, 1));
  return o;
}
const box = (w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
const cyl = (r1, r2, h, n, x = 0, y = 0, z = 0) => { const g = new T.CylinderGeometry(r1, r2, h, n); g.translate(x, y, z); return g; };

/* Canvas textures */
function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new T.CanvasTexture(c); if (o.repeat !== false) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = o.aniso || 8; if (!o.linear) t.encoding = T.sRGBEncoding; t.canvas = c; return t;
}
/* Tileable noise field 0..1 */
function tileNoise(n, freq, oct, seed) {
  const a = new Float32Array(n * n);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, freq *= 2, amp *= .55) {
    tot += amp;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const fx = x / n * freq, fy = y / n * freq, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), k = (p, q) => hash2((p % freq) + seed * 57 + o * 131, (q % freq) + seed * 91);
      a[y * n + x] += amp * lerp(lerp(k(i, j), k(i + 1, j), su), lerp(k(i, j + 1), k(i + 1, j + 1), su), sv);
    }
  }
  for (let i = 0; i < a.length; i++) a[i] /= tot;
  return a;
}
function normalTex(f, n, str) {
  return canvasTex(n, n, x => {
    const im = x.createImageData(n, n), d = im.data;
    for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) {
      const dx = (f[y * n + (i + 1) % n] - f[y * n + (i + n - 1) % n]) * str, dy = (f[((y + 1) % n) * n + i] - f[((y + n - 1) % n) * n + i]) * str, l = 1 / Math.hypot(dx, dy, 1), k = (y * n + i) * 4;
      d[k] = (-dx * l * .5 + .5) * 255; d[k + 1] = (dy * l * .5 + .5) * 255; d[k + 2] = (l * .5 + .5) * 255; d[k + 3] = 255;
    }
    x.putImageData(im, 0, 0);
  }, { linear: true });
}
