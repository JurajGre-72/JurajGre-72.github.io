'use strict';
/* The valley: biomes, road network, height field. One source of truth for both the graphics and the physics. */
const WORLD = 6144, HALF = WORLD / 2, CELL = 12, GN = WORLD / CELL + 1, SEA = 0;
/* ---- Road network. Named points can be shared by roads (junctions) and used as race waypoints. North is -z. ---- */
const PT = {
  N: [0, -1000], NE: [760, -760], E: [1060, 0], SE: [760, 760], S: [0, 1040], SW: [-760, 760], W: [-1060, 0], NW: [-760, -760],
  SA: [-50, -1700], A: [-700, -1950], F1: [-600, -2400], TOP: [100, -2620], B2: [650, -2350], B: [900, -1800],
  MA: [-1800, -500], M1: [-1900, -1200], M4: [-2400, -850], M5: [-2550, -150], MB: [-2100, 300], M3: [-1800, 1150], M6: [-2450, 850],
  C0: [-1000, 2150], C1: [-200, 2000], C5: [500, 2230], CA: [1150, 2050], C2: [1700, 1600],
  D1: [2000, -350], D3: [2550, 0], D4: [2450, 650], D2: [1700, 1000], D5: [1900, 250]
};
const G5 = [-320, -160, 0, 160, 320], cityP = (i, j) => 'c' + i + j;
G5.forEach((x, i) => G5.forEach((z, j) => { PT[cityP(i, j)] = [x, z]; }));
const ROAD_DEFS = [
  { name: 'Valley Ring', half: 12, kind: 'highway', closed: true, rail: true, pts: ['N', [400, -940], 'NE', [990, -400], 'E', [1000, 400], 'SE', [420, 980], 'S', [-420, 980], 'SW', [-990, 400], 'W', [-1000, -400], 'NW', [-400, -940]] },
  { name: 'Meridian Avenue', half: 8, kind: 'street', pts: ['N', [0, -660], 'c20', 'c21', 'c22', 'c23', 'c24', [0, 680], 'S'] },
  { name: 'Exchange Street', half: 8, kind: 'street', pts: ['W', [-690, 0], 'c02', 'c12', 'c22', 'c32', 'c42', [690, 0], 'E'] },
  ...[0, 1, 3, 4].map(i => ({ name: ['Foundry', 'Harbour', '', 'Station', 'Orchard'][i] + ' Street', half: 8, kind: 'street', pts: [0, 1, 2, 3, 4].map(j => cityP(i, j)) })),
  ...[0, 1, 3, 4].map(j => ({ name: ['First', 'Second', '', 'Fourth', 'Fifth'][j] + ' Avenue', half: 8, kind: 'street', pts: [0, 1, 2, 3, 4].map(i => cityP(i, j)) })),
  { name: 'Frost Pass', half: 6.5, kind: 'road', rail: true, pts: ['N', [150, -1350], 'SA', [-380, -1760], 'A', 'F1', [-250, -2620], 'TOP', [420, -2560], 'B2', [940, -2100], 'B', [1010, -1250], 'NE'] },
  { name: 'Glacier Cut', half: 6, kind: 'road', pts: ['SA', [330, -1900], [430, -2150], 'B2'] },
  { name: 'Timber Trail', half: 5.5, kind: 'dirt', pts: ['W', [-1450, -100], 'MA', [-1720, -850], 'M1', [-2150, -1180], 'M4', 'M5', [-2380, 180], 'MB', [-2420, 520], 'M6', [-2180, 1130], 'M3', [-1300, 950], 'SW'] },
  { name: 'Bog Run', half: 5.5, kind: 'dirt', pts: ['MA', [-2090, -170], 'MB'] },
  { name: 'Wolf Track', half: 5.5, kind: 'dirt', pts: ['A', [-1050, -1800], [-1450, -1650], 'M1'] },
  { name: 'Storm Coast Road', half: 6.5, kind: 'road', rail: true, pts: ['M3', [-1700, 1700], [-1420, 2080], 'C0', [-600, 1990], 'C1', [150, 2090], 'C5', [830, 2210], 'CA', [1500, 1930], 'C2', 'D2'] },
  { name: 'Harbour Road', half: 6.5, kind: 'road', pts: ['S', [90, 1500], 'C1'] },
  { name: 'Lighthouse Road', half: 6.5, kind: 'road', pts: ['SE', [1040, 1200], [980, 1680], 'CA'] },
  { name: 'Canyon Road', half: 6.5, kind: 'road', pts: ['E', [1550, 80], 'D1', [2330, -330], 'D3', [2600, 330], 'D4', [2120, 960], 'D2', [1250, 800], 'SE'] },
  { name: 'Dust Line', half: 5.5, kind: 'dirt', pts: ['D1', [1840, -60], 'D5', [1810, 640], 'D2'] },
  { name: 'Eagle Road', half: 6.5, kind: 'road', pts: ['D1', [2060, -950], [1680, -1500], 'B'] }
];
const BIOMES = ['meadow', 'snow', 'mud', 'coast', 'desert'], bw = [0, 0, 0, 0, 0];
/* Fills and returns the shared weights array `bw` */
function biome(x, z) {
  const r = Math.hypot(x, z) + 1, w = noise(x * .0021 + 9, z * .0021) * 130;
  const f = d => smooth(1040, 1420, d + w), q = d => d > 0 ? Math.pow(d / r, 4) : 0;
  const a = f(-z), b = f(-x), c = f(z), e = f(x), p = a * q(-z), s = b * q(-x), t = c * q(z), u = e * q(x), sum = p + s + t + u, S = Math.max(a, b, c, e);
  if (sum < 1e-6) { bw[0] = 1; bw[1] = bw[2] = bw[3] = bw[4] = 0; return bw; }
  bw[0] = 1 - S; bw[1] = S * p / sum; bw[2] = S * s / sum; bw[3] = S * t / sum; bw[4] = S * u / sum; return bw;
}
function mainBiome(x, z) { const w = biome(x, z); let m = 0; for (let i = 1; i < 5; i++) if (w[i] > w[m]) m = i; return m; }
function rawHeight(x, z) {
  const w = biome(x, z), n = fbm(x * .0022, z * .0022, 4);
  let h = w[0] * (16 + n * 26);
  if (w[1] > 0) h += w[1] * (24 + (1 - Math.abs(fbm(x * .0011 + 5, z * .0011 + 3, 5)) * 2.4) * 250 * smooth(1050, 2450, -z) + n * 30);
  if (w[2] > 0) h += w[2] * (24 + n * 62);
  if (w[3] > 0) h += w[3] * (18 + n * 34);
  if (w[4] > 0) { const m = fbm(x * .0017 + 31, z * .0017, 4) * 5 + .6, k = Math.floor(m); h += w[4] * (20 + Math.max(0, k + smooth(.55, .95, m - k)) * 38 + n * 10); }
  const fall = smooth(2370, 2800, z); h = h * (1 - fall) - 16 * fall;
  h += smooth(2720, 3040, Math.max(-z, Math.abs(x))) * 210 * (1 - smooth(1900, 2500, z)) * (.75 + n);
  return lerp(12, Math.max(h, z > 2300 ? -16 : 6), smooth(430, 780, Math.max(Math.abs(x), Math.abs(z))));
}
const grid = new Float32Array(GN * GN), roads = [], nodes = {}, segCell = new Map(), SC = 40;
/* Terrain only; matches the triangles that are drawn */
function terrainAt(x, z) {
  const u = clamp((x + HALF) / CELL, 0, GN - 1.001), v = clamp((z + HALF) / CELL, 0, GN - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * GN + i, a = grid[k], d = grid[k + GN + 1];
  return f > g ? a + (grid[k + 1] - a) * f + (d - grid[k + 1]) * g : a + (grid[k + GN] - a) * g + (d - grid[k + GN]) * f;
}
/* Nearest road piece within about 30 m. Returns one shared object: copy what you need to keep. */
const RQ = { road: null, d: 1e9, lat: 0, h: 0, i: 0, t: 0, dx: 0, dz: 1 };
function nearRoad(x, z) {
  const L = segCell.get(Math.floor(x / SC) * 4096 + Math.floor(z / SC)); RQ.road = null; RQ.d = 1e9;
  if (!L) return null;
  let best = 1e9;
  for (let k = 0; k < L.length; k += 2) {
    const r = roads[L[k]], i = L[k + 1], a = r.p[i], b = r.p[i + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
    const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / l2, 0, 1), px = x - a.x - ex * t, pz = z - a.z - ez * t, d = Math.hypot(px, pz);
    if (d - r.half < best) { best = d - r.half; const il = 1 / Math.sqrt(l2); RQ.road = r; RQ.d = d; RQ.i = i; RQ.t = t; RQ.h = a.y + (b.y - a.y) * t; RQ.dx = ex * il; RQ.dz = ez * il; RQ.lat = px * ez * il - pz * ex * il; }
  }
  return RQ.road ? RQ : null;
}
const ramps = [];           // {x,z,yaw,len,w,h,y}
const SHOULDER = 3.5;
/* What a wheel stands on. Also leaves the road query in RQ for surfaceAt. */
function heightAt(x, z) {
  const t = terrainAt(x, z), q = nearRoad(x, z);
  let h = t;
  if (q) { const o = q.d - q.road.half; if (o <= 0) h = q.h; else if (o < SHOULDER) h = lerp(q.h, t, o / SHOULDER); }
  for (const r of ramps) {
    const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 200) continue;
    const f = dx * r.sin + dz * r.cos, l = dx * r.cos - dz * r.sin;
    if (f > 0 && f < r.len && Math.abs(l) < r.w / 2) h = Math.max(h, r.y + r.h * Math.pow(f / r.len, 1.35));
  }
  return h;
}
/* Surface under the last heightAt/nearRoad point */
function surfaceAt(x, z) {
  const w = biome(x, z), q = RQ.road && RQ.d < RQ.road.half + .6 ? RQ.road : null;
  if (q) { if (w[1] > .5) return 'snowroad'; if (q.kind !== 'dirt') return 'asphalt'; return w[2] > .45 ? 'mud' : 'dirt'; }
  if (Math.abs(x) < 400 && Math.abs(z) < 400) return 'asphalt';
  return w[1] > .5 ? 'snow' : w[2] > .5 ? 'bog' : w[4] > .5 || (w[3] > .4 && z > 2300) ? 'sand' : 'grass';
}
function buildWorld() {
  /* 1. natural height */
  for (let j = 0, k = 0; j < GN; j++) for (let i = 0; i < GN; i++) grid[k++] = rawHeight(i * CELL - HALF, j * CELL - HALF);
  /* 2. roads: smooth curves, resampled about every 7 m; every control point lands exactly on a sample */
  ROAD_DEFS.forEach((d, id) => {
    const names = d.pts.map(p => typeof p === 'string' ? p : 'x' + p.join('_')), xz = d.pts.map(p => typeof p === 'string' ? PT[p] : p), n = xz.length;
    const at = i => d.closed ? xz[(i + n) % n] : i < 0 ? [2 * xz[0][0] - xz[1][0], 2 * xz[0][1] - xz[1][1]] : i >= n ? [2 * xz[n - 1][0] - xz[n - 2][0], 2 * xz[n - 1][1] - xz[n - 2][1]] : xz[i];
    const p = [], ctl = [], segs = d.closed ? n : n - 1;
    for (let s = 0; s < segs; s++) {
      const V = q => new T.Vector3(q[0], 0, q[1]), c = new T.CatmullRomCurve3([V(at(s - 1)), V(at(s)), V(at(s + 1)), V(at(s + 2))], false, 'centripetal');
      const fine = []; for (let i = 0; i <= 240; i++) fine.push(c.getPoint((1 + i / 240) / 3));
      const len = [0]; for (let i = 1; i <= 240; i++) len.push(len[i - 1] + fine[i].distanceTo(fine[i - 1]));
      const m = Math.max(2, Math.round(len[240] / 7)); ctl.push(p.length);
      for (let i = 0, k = 0; i < m; i++) { const t = len[240] * i / m; while (len[k + 1] < t) k++; p.push(fine[k].clone().lerp(fine[k + 1], (t - len[k]) / (len[k + 1] - len[k]))); }
    }
    ctl.push(p.length); p.push(new T.Vector3(at(segs)[0], 0, at(segs)[1]));
    const r = { id, name: d.name, half: d.half, kind: d.kind, closed: !!d.closed, rail: !!d.rail, p, ctl, names: d.closed ? names.concat(names[0]) : names };
    r.s = [0]; for (let i = 1; i < p.length; i++) r.s.push(r.s[i - 1] + p[i].distanceTo(p[i - 1])); r.len = r.s[p.length - 1];
    let y = p.map(q => terrainAt(q.x, q.z)); const c = d.closed, N = p.length;
    for (let k = 0; k < 260; k++) { const o = y.slice(); for (let i = 0; i < N; i++) { const a = i ? o[i - 1] : c ? o[N - 2] : o[1], b = i < N - 1 ? o[i + 1] : c ? o[1] : o[N - 2]; y[i] = (a + 2 * o[i] + b) / 4; } if (c) y[N - 1] = y[0]; }
    p.forEach((q, i) => { q.y = Math.max(y[i], 5); }); roads.push(r);
    r.names.forEach((nm, i) => { (nodes[nm] = nodes[nm] || { name: nm, x: xz[i % n][0], z: xz[i % n][1], at: [], adj: [] }).at.push([r, ctl[i]]); });
  });
  /* 3. junction heights agree, and roads are level for a few metres around them */
  for (const k in nodes) {
    const nd = nodes[k]; nd.y = nd.at.reduce((s, [r, i]) => s + r.p[i].y, 0) / nd.at.length; if (k[0] === 'c' && k.length === 3) nd.y = 12;
    nd.junction = new Set(nd.at.map(a => a[0])).size > 1;
  }
  const GR = .085, FLAT = 22, js = new Map();
  for (const r of roads) js.set(r, r.names.map((n, i) => ({ n: nodes[n], s: r.s[r.ctl[i]], i: r.ctl[i] })).filter(a => a.n.junction));
  for (let k = 0; k < 300; k++) for (const r of roads) { // junctions must be reachable from each other at a drivable grade
    const l = js.get(r); for (let i = 1; i < l.length; i++) {
      const a = l[i - 1].n, b = l[i].n, m = GR * .85 * Math.max(0, l[i].s - l[i - 1].s - 2 * FLAT), e = b.y - a.y, ex = Math.abs(e) - m, fa = a.name[0] === 'c', fb = b.name[0] === 'c';
      if (ex > 0 && !(fa && fb)) { const c = ex * Math.sign(e); if (!fa) a.y += c * (fb ? 1 : .5); if (!fb) b.y -= c * (fa ? 1 : .5); }
    }
  }
  for (const r of roads) {
    const l = js.get(r), y = r.p.map(q => q.y), y0 = l.map(j => y[j.i]), N = y.length;
    const dist = (i, s) => { const d = Math.abs(r.s[i] - s); return r.closed ? Math.min(d, r.len - d) : d; };
    for (let i = 0; i < N; i++) {
      let num = 0, den = 0, near = 0;
      l.forEach((j, k) => { const w = 1 - smooth(0, 260, dist(i, j.s)); num += w * w * (j.n.y - y0[k]); den += w * w; near = Math.max(near, w); });
      if (den) y[i] += num / den * near;
    }
    const cone = i => { for (const j of l) { const m = GR * Math.max(0, dist(i, j.s) - FLAT); y[i] = clamp(y[i], j.n.y - m, j.n.y + m); } };
    for (let k = 0; k < 14; k++) { // smooth, stay in reach of every junction, limit the grade
      const o = y.slice(); for (let i = 1; i < N - 1; i++) y[i] = (o[i - 1] + 2 * o[i] + o[i + 1]) / 4;
      for (let i = 0; i < N; i++) cone(i);
      for (let i = 1; i < N; i++) { const m = GR * (r.s[i] - r.s[i - 1]); y[i] = clamp(y[i], y[i - 1] - m, y[i - 1] + m); }
      for (let i = N - 2; i >= 0; i--) { const m = GR * (r.s[i + 1] - r.s[i]); y[i] = clamp(y[i], y[i + 1] - m, y[i + 1] + m); }
      if (r.closed) y[0] = y[N - 1] = (y[0] + y[N - 1]) / 2;
    }
    r.p.forEach((q, i) => { q.y = y[i]; });
    /* left-hand normals */
    r.nx = []; r.nz = [];
    r.p.forEach((q, i) => { const a = i ? r.p[i - 1] : r.closed ? r.p[r.p.length - 2] : q, b = i < r.p.length - 1 ? r.p[i + 1] : r.closed ? r.p[1] : q, l = Math.hypot(b.x - a.x, b.z - a.z); r.nx.push((b.z - a.z) / l); r.nz.push(-(b.x - a.x) / l); });
    /* guard rails, with gaps at junctions */
    r.railAt = r.p.map((q, i) => r.rail && !l.some(({ n }) => Math.hypot(n.x - q.x, n.z - q.z) < 46));
  }
  /* 4. lookup cells */
  roads.forEach((r, ri) => { for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1], m = 30; for (let u = Math.floor((Math.min(a.x, b.x) - m) / SC); u <= Math.floor((Math.max(a.x, b.x) + m) / SC); u++) for (let v = Math.floor((Math.min(a.z, b.z) - m) / SC); v <= Math.floor((Math.max(a.z, b.z) + m) / SC); v++) { const k = u * 4096 + v; let l = segCell.get(k); if (!l) segCell.set(k, l = []); l.push(ri, i); } } });
  /* 5. press the terrain to the roads */
  const W = new Float32Array(GN * GN), Y = new Float32Array(GN * GN), M = new Float32Array(GN * GN), dm = new Float32Array(GN * GN), hy = new Float32Array(GN * GN);
  for (const r of roads) {
    const touched = [], BL = r.kind === 'street' ? 45 : 80, R = r.half + 20 + BL;
    for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
      for (let v = Math.max(0, Math.floor((a.z - R + HALF) / CELL)); v <= Math.min(GN - 1, (a.z + R + HALF) / CELL); v++) for (let u = Math.max(0, Math.floor((a.x - R + HALF) / CELL)); u <= Math.min(GN - 1, (a.x + R + HALF) / CELL); u++) {
        const x = u * CELL - HALF, z = v * CELL - HALF, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / l2, 0, 1), d = Math.hypot(x - a.x - ex * t, z - a.z - ez * t), k = v * GN + u;
        if (d < R && (!dm[k] || d < dm[k])) { if (!dm[k]) touched.push(k); dm[k] = Math.max(d, .01); hy[k] = a.y + (b.y - a.y) * t; }
      }
    }
    for (const k of touched) { const w = 1 - smooth(0, BL, dm[k] - r.half - 20), q = w / (1.0002 - w); W[k] += q; Y[k] += q * (hy[k] - .4); M[k] = Math.max(M[k], w); dm[k] = 0; }
  }
  for (let k = 0; k < grid.length; k++) if (W[k]) grid[k] = lerp(grid[k], Y[k] / W[k], M[k]);
  /* 6. graph for routes */
  for (const r of roads) for (let i = 0; i < r.names.length - 1; i++) { const a = nodes[r.names[i]], b = nodes[r.names[i + 1]], len = r.s[r.ctl[i + 1]] - r.s[r.ctl[i]]; a.adj.push({ to: b, r, i0: r.ctl[i], i1: r.ctl[i + 1], len }); b.adj.push({ to: a, r, i0: r.ctl[i + 1], i1: r.ctl[i], len }); }
}
/* Shortest way through the graph; returns the list of edges */
function findPath(a, b) {
  const dist = new Map([[a, 0]]), prev = new Map(), open = new Set([a]);
  while (open.size) {
    let u = null, m = 1e9; for (const n of open) if (dist.get(n) < m) { m = dist.get(n); u = n; }
    if (u === b) break; open.delete(u);
    for (const e of u.adj) { const d = m + e.len * (e.r.kind === 'dirt' ? 1.5 : 1); if (d < (dist.has(e.to) ? dist.get(e.to) : 1e9)) { dist.set(e.to, d); prev.set(e.to, [u, e]); open.add(e.to); } }
  }
  const out = []; for (let n = b; n !== a;) { const p = prev.get(n); if (!p) return []; out.unshift(p[1]); n = p[0]; } return out;
}
const edgePts = e => { const o = [], d = e.i1 > e.i0 ? 1 : -1; for (let i = e.i0; i !== e.i1 + d; i += d) o.push({ x: e.r.p[i].x, y: e.r.p[i].y, z: e.r.p[i].z, half: e.r.half, r: e.r, i }); return o; };
/* Race route through named points. Gives an even polyline with a smoothed racing line. */
function makeRoute(names, closed) {
  let raw = []; const ns = closed ? names.concat(names[0]) : names;
  for (let i = 0; i < ns.length - 1; i++) for (const e of findPath(nodes[ns[i]], nodes[ns[i + 1]])) raw = raw.concat(raw.length ? edgePts(e).slice(1) : edgePts(e));
  return finishRoute(raw, closed);
}
function finishRoute(raw, closed) {
  const p = []; let carry = 0; const ST = 6;
  for (let i = 0; i < raw.length - 1; i++) { const a = raw[i], b = raw[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z); let t = carry; for (; t < l; t += ST) { const k = t / l; p.push({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), half: Math.min(a.half, b.half) }); } carry = t - l; }
  const n = p.length, lx = p.map(q => q.x), lz = p.map(q => q.z);
  const wrap = i => closed ? (i + n) % n : clamp(i, 0, n - 1);
  for (let k = 0; k < 90; k++) for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const a = wrap(i - 1), b = wrap(i + 1), c = wrap(i - 2), d = wrap(i + 2);
    let x = (lx[a] + lx[b]) * .4 + (lx[c] + lx[d]) * .1, z = (lz[a] + lz[b]) * .4 + (lz[c] + lz[d]) * .1;
    const ex = x - p[i].x, ez = z - p[i].z, l = Math.hypot(ex, ez), m = p[i].half * .52; if (l > m) { x = p[i].x + ex * m / l; z = p[i].z + ez * m / l; } lx[i] = x; lz[i] = z;
  }
  p.forEach((q, i) => { q.lx = lx[i]; q.lz = lz[i]; });
  p.forEach((q, i) => {
    const a = p[wrap(i - 2)], b = p[wrap(i + 2)], A = Math.atan2(q.lx - a.lx, q.lz - a.lz), B = Math.atan2(b.lx - q.lx, b.lz - q.lz);
    q.yaw = Math.atan2(b.lx - a.lx, b.lz - a.lz); q.k = Math.abs(angDiff(B - A)) / (Math.hypot(b.lx - a.lx, b.lz - a.lz) / 2 || 1);
    heightAt(q.x, q.z); q.surf = surfaceAt(q.x, q.z); const w = biome(q.x, q.z); q.wet = clamp(w[3] * 1.3 + w[2] * .5, 0, 1);
  });
  return { p, n, closed, len: n * ST, st: ST };
}
function nearestNode(x, z) { let b = null, m = 1e12; for (const k in nodes) { const n = nodes[k], d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < m) { m = d; b = n; } } return b; }
