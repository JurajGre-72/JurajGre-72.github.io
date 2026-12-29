'use strict';
/* Car bodies are lofted from cross-sections, so arches, glass, lights and trim all follow the same curved surface. */
function bodyShape(c, look) {
  const hl = c.L / 2, top = curve(c.deck), waist = curve(c.waist), zf = c.wb / 2 + c.zo, zr = -c.wb / 2 + c.zo, ar = c.wr + .055, kit = look.kit, fl = [.012, .03, .085][kit] + (c.id === 'ridge' ? .05 : 0), gc = c.gc - [0, .025, .035][kit];
  const f = c.H, cab = c.cab.map(t => t * hl), roof = curve([[cab[0] - .01, 0], [lerp(cab[0], cab[1], .5), .62], [cab[1], .955], [lerp(cab[1], cab[2], .55), 1], [cab[2], .95], [lerp(cab[2], cab[3], .5), .55], [cab[3] + .01, 0]]);
  const yb = z => { let y = gc; for (const w of [zf, zr]) { const d = Math.abs(z - w); if (d < ar) y = Math.max(y, c.wr + Math.sqrt(ar * ar - d * d)); } const e = hl - Math.abs(z); const o = z > 0 ? .5 : .62; return e < o ? Math.max(y, gc + (1 - e / o) ** (z > 0 ? 2 : 1.2) * (z > 0 ? .06 : .17)) : y; };
  const flare = z => { let v = 0; for (const w of [zf, zr]) v = Math.max(v, Math.exp(-(((z - w) / (ar * 1.15)) ** 4))); return v * fl; };
  const plan = z => { const e = clamp((hl - Math.abs(z)) / (z > 0 ? .62 : .42), 0, 1); return (z > 0 ? .72 : .84) + (z > 0 ? .28 : .16) * Math.sqrt(1 - (1 - e) ** 2); };
  /* s: 0 sill .. 9 centre line */
  const body = (z, s) => {
    const t = z / hl, W = c.W * plan(z), b = yb(z), w = Math.max(waist(t), b + .05), d = Math.max(top(t), w + .012), h = w - b, q = flare(z), tuck = c.id === 'falkner' || c.id === 'brute' ? .03 : 0;
    const P = [[W * .955 + q, b], [W * .985 + q, b + h * .1], [W * (.985 - tuck) + q * .95, b + h * .38], [W * 1.0 + q * .75, b + h * .74], [W * .985 + q * .35, w - h * .06], [W * .945, w + (d - w) * .12], [W * .8, w + (d - w) * .5], [W * .56, w + (d - w) * .8], [W * .28, w + (d - w) * .96], [0, d]];
    const i = Math.min(8, Math.floor(s)), k = s - i; return [lerp(P[i][0], P[i + 1][0], k), lerp(P[i][1], P[i + 1][1], k), z];
  };
  const Wb = c.W * .9, Wr = c.W * c.wt / .9 * .92;
  /* s: 0 belt line .. 1 centre of the roof */
  const house = (z, s) => {
    const b = waist(z / hl) - .015, r = roof(z), h = Math.max(.004, (f - b) * r), wr = lerp(Wb, Wr, Math.pow(r, .8)), tail = z < cab[1] ? lerp(1, .93, clamp((cab[1] - z) / (cab[1] - cab[0]), 0, 1)) : 1;
    const P = [[Wb, 0], [lerp(Wb, wr, .48) + .018, .5], [wr + .012, .86], [wr * .9, .965], [wr * .5, .995], [0, 1]], u = s * 5, i = Math.min(4, Math.floor(u)), k = u - i;
    return [lerp(P[i][0], P[i + 1][0], k) * tail * (z > cab[2] ? lerp(1, .95, (z - cab[2]) / (cab[3] - cab[2])) : 1), b + h * lerp(P[i][1], P[i + 1][1], k), z];
  };
  return { c, hl, zf, zr, ar, gc, cab, body, house, yb, top: z => top(z / hl), waist: z => waist(z / hl), W: c.W, flare: fl };
}
/* Skin a surface F(z,s) over station lists; mirrored across the centre when it reaches it */
function skin(F, zs, ss, o = {}) {
  const off = o.off || 0, pos = [], uv = [], idx = [], full = o.full, ns = ss.length, N = full ? ns * 2 - 1 : ns;
  const at = (z, s) => {
    const p = F(z, s); if (!off) return p; const e = .012, sm = o.smax || 9, a = F(z + e, s), b = F(z - e, s), c = F(z, Math.min(sm, s + .02 * sm / 9)), d = F(z, Math.max(0, s - .02 * sm / 9));
    const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2]; let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; const l = Math.hypot(nx, ny, nz) || 1; return [p[0] + nx / l * off, p[1] + ny / l * off, p[2] + nz / l * off];
  };
  const put = m => {
    const base = pos.length / 3;
    zs.forEach((z, i) => { for (let j = 0; j < N; j++) { const mir = j >= ns, p = at(z, ss[mir ? 2 * ns - 2 - j : j]); pos.push(p[0] * (mir ? -1 : 1) * m, p[1], p[2]); uv.push(i / (zs.length - 1), j / (N - 1)); } });
    for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < N - 1; j++) { const a = base + i * N + j, b = a + 1, c = a + N, d = c + 1; if (m > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  };
  put(1); if (!full && !o.single) put(-1);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
/* End cap for nose (dir 1) or tail (dir -1) */
function cap(S, dir) {
  const z = S.hl * dir, pos = [], idx = [], n = 18;
  for (let i = 0; i <= n; i++) { const p = S.body(z, 9 * i / n); for (let k = -3; k <= 3; k++) { const u = k / 3; pos.push(p[0] * u, p[1], z + dir * (.05 * (1 - u * u))); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { const a = i * 7 + k, b = a + 1, c = a + 7, d = c + 1; if (dir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/* Slightly curved panel on the nose or tail */
function facePanel(S, dir, x0, x1, y0, y1, off = .012, r = 0) {
  const pos = [], idx = [], N = 10, z = S.hl * dir, hw = S.body(z, 3)[0];
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= N; i++) { const v = j / 4, u = i / N, y = lerp(y0, y1, v), sh = r * (1 - Math.sqrt(1 - (2 * v - 1) ** 2 * .99)), x = lerp(x0 + sh, x1 - sh, u); pos.push(x, y, z + dir * (.05 * (1 - (x / hw) ** 2) + off)); }
  for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if (dir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const COL = { black: hex('#0b0c0e'), rubber: hex('#111214'), dark: hex('#1b1d20'), grey: hex('#3a3e43'), silver: hex('#b9bec4'), red: hex('#a81414') };
function carGeometry(c, look) {
  const S = bodyShape(c, look), { hl, zf, zr, ar, cab, body, house } = S, e = 1e-4;
  let zs = range(-hl, hl, 44); for (const w of [zf, zr]) { zs = zs.filter(z => Math.abs(z - w) > ar + .015); zs.push(w - ar - e, w + ar + e); for (let i = 0; i <= 18; i++) zs.push(w - (ar - e) * Math.cos(Math.PI * i / 18)); }
  for (const s of [-1, 1]) for (const d of [.015, .04, .08, .13, .19]) zs.push(s * (hl - d)); zs.sort((a, b) => a - b); zs = zs.filter((z, i) => !i || z - zs[i - 1] > 5e-5);
  const ss = [0, .5, 1, 1.5, 2, 2.5, 3, 3.4, 3.8, 4, 4.3, 4.7, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
  const paint = [skin(body, zs, ss, { full: true }), cap(S, 1), cap(S, -1)], trim = [], glass = [], lf = [], lr = [], acc = [];
  const T_ = (g, col = COL.black) => trim.push([g, col]), H = { off: .006, smax: 1 };
  const roofZ = range(cab[0], cab[3], 44);
  glass.push(skin(house, roofZ, range(0, 1, 20), { full: true }));
  /* roof, pillars */
  const roofPart = skin(house, range(cab[1] - .02, cab[2] + .03, 14), [.62, .7, .8, .9, 1], { ...H, full: true }); (look.stripe === 4 ? acc : paint).push(roofPart);
  const lean = (z0, z1, s0, s1) => skin((q, s) => house(z0 + (z1 - z0) * q, s), range(0, 1, 10), range(s0, s1, 4), { off: 0 });
  const pil = (z0, z1, s0, s1) => skin(house, range(z0, z1, 10), range(s0, s1, 5), H);
  paint.push(pil(cab[2] - .02, cab[3], .5, .7), pil(cab[0], cab[1] + .03, .5, .7));
  const bz = lerp(cab[1], cab[2], c.L > 4.42 && (c.id === 'norrland' || c.id === 'vanta') ? .56 : .22), sedan = c.id === 'norrland' || c.id === 'vanta' || c.id === 'ridge';
  trim.push([pil(bz - .045, bz + .045, 0, .64), COL.black]); if (sedan) trim.push([pil(cab[1] - .03, cab[1] + .03, 0, .62), COL.black]);
  paint.push(skin((q, s) => { const z0 = lerp(cab[0], cab[1], sedan ? .15 : .1), z1 = lerp(cab[1], bz, sedan ? .02 : .3); return house(lerp(z0, lerp(z1, cab[1], s / .7), q), s); }, range(0, 1, 12), range(0, .68, 8), { off: .005, smax: 1 }));
  T_(skin(house, range(cab[0] + .1, cab[3] - .1, 30), [0, .035], { off: .01, smax: 1 }));
  /* shut lines, handles, sills */
  const seam = (z, s0, s1) => T_(skin(body, [z - .007, z + .007], range(s0, s1, 14), { off: .009 })), row = (z0, z1, s) => T_(skin(body, range(z0, z1, 20), [s - .035, s + .035], { off: .009 }));
  const d0 = Math.max(zr + ar + .06, bz - (sedan ? .02 : .2)), d1 = zf - ar - .1; seam(d1, .7, 5.2); seam(d0, .7, 5.2); if (sedan) seam(Math.max(zr + ar * .72, cab[1] - .2), 3.2, 5.2); row(d0, d1, .75);
  seam(cab[3] + .05, 5.4, 9); row(cab[3] + .05, hl - .3, 5.45); row(-hl + .12, cab[0] - .02, 5.45);
  paint.push(skin(body, range(d0 + .07, d0 + .24, 3), [3.9, 4.12], { off: .02 }));
  T_(skin(body, range(zr + ar + .02, zf - ar - .02, 12), [0, .3, .62], { off: look.kit ? .03 : .008 }));
  /* floor and wheel wells */
  T_(box(c.W * 1.15, .1, c.L * .93, 0, S.gc + .1, 0)); T_(box(c.W * 1.05, .38, c.wb - ar * 2 - .06, 0, S.gc + .28, c.zo));
  for (const w of [zf, zr]) { const g = new T.CylinderGeometry(ar + .02, ar + .02, c.W * 1.72, 20, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateY(Math.PI / 2); g.scale(1, 1, 1); g.translate(0, c.wr, w); T_(g); T_(box(c.W * 1.08, ar * 1.4, ar * 1.9, 0, c.wr + .05, w)); }
  /* nose */
  const nt = S.body(hl, 9)[1], nb = S.body(hl, 0)[1], nh = nt - nb, nw = S.body(hl, 3)[0], old = c.id === 'falkner' || c.id === 'brute', mid = c.id === 'corsaro' || c.id === 'zenith', ev = c.id === 'vanta';
  if (old) { T_(facePanel(S, 1, -nw * .92, nw * .92, nb + nh * .5, nb + nh * .86, .012, .05)); T_(facePanel(S, 1, -nw * .7, nw * .7, nb + nh * .1, nb + nh * .28, .012, .04)); T_(facePanel(S, 1, -nw * .95, nw * .95, nb + nh * .36, nb + nh * .46, .035), COL.silver); }
  else if (mid) { for (const s of [-1, 1]) T_(facePanel(S, 1, s > 0 ? nw * .3 : -nw * .95, s > 0 ? nw * .95 : -nw * .3, nb + nh * .08, nb + nh * .62, .012, .08)); }
  else if (ev) { T_(facePanel(S, 1, -nw * .8, nw * .8, nb + nh * .08, nb + nh * .24, .012, .05)); }
  else { T_(facePanel(S, 1, -nw * .62, nw * .62, nb + nh * .56, nb + nh * .82, .012, .05)); T_(facePanel(S, 1, -nw * .8, nw * .8, nb + nh * .08, nb + nh * .4, .012, .08)); for (let i = 1; i < 4; i++) T_(facePanel(S, 1, -nw * .6, nw * .6, nb + nh * (.56 + i * .065) - .004, nb + nh * (.56 + i * .065) + .004, .02), COL.grey); }
  T_(skin(body, range(hl - .62, hl, 10), [0, .25, .55], { off: .012 }));
  /* lights wrap round the corners */
  const hs = old ? [3.3, 4.6] : c.id === 'ridge' ? [2.7, 4.4] : [4.25, 5.6], hz = mid || ev ? .62 : .4;
  T_(skin(body, range(hl - hz, hl - .035, 10), range(hs[0], hs[1], 6), { off: .004 }), COL.dark);
  if (old) for (const s of [-1, 1]) { const g = new T.SphereGeometry(.095, 18, 10, 0, TAU, 0, Math.PI / 2); g.rotateX(Math.PI / 2); g.scale(1, 1, .4); g.translate(s * nw * .74, nb + nh * .68, hl + .035); lf.push(g); }
  else { lf.push(skin(body, range(hl - hz + .06, hl - .05, 10), [hs[0] + .12, hs[0] + .42], { off: .009 })); lf.push(skin(body, range(hl - hz * .55, hl - .07, 5), range(hs[0] + .6, hs[1] - .15, 3), { off: .009 })); if (ev) lf.push(facePanel(S, 1, -nw * .9, nw * .9, nb + nh * .74, nb + nh * .78)); }
  /* tail */
  const tt = S.body(-hl, 9)[1], tb = S.body(-hl, 0)[1], th = tt - tb, tw = S.body(-hl, 3)[0];
  T_(facePanel(S, -1, -tw * .97, tw * .97, tb + th * .56, tb + th * .84, .008, .03), COL.dark);
  if (old) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) lr.push(facePanel(S, -1, s * tw * (.5 + i * .15) - .045, s * tw * (.5 + i * .15) + .045, tb + th * .6, tb + th * .8, .016));
  else if (ev || mid) lr.push(facePanel(S, -1, -tw * .94, tw * .94, tb + th * .68, tb + th * .75, .016)); else for (const s of [-1, 1]) lr.push(facePanel(S, -1, s > 0 ? tw * .52 : -tw * .95, s > 0 ? tw * .95 : -tw * .52, tb + th * .6, tb + th * .8, .016, .02));
  lr.push(skin(body, range(-hl + .03, -hl + .24, 5), [3.55, 4.05], { off: .008 }));
  T_(facePanel(S, -1, -tw * .75, tw * .75, tb - .01, tb + th * .24, .02, .04)); T_(facePanel(S, -1, -.26, .26, tb + th * .34, tb + th * .5, .014), hex('#d8dadc'));
  for (let i = -2; i <= 2; i++) T_(box(.012, th * .2, .16, i * tw * .24, tb + th * .1, -hl - .02));
  if (!ev) for (const s of mid ? [-.16, .16] : c.id === 'pico' ? [.5] : [-.55, .55]) { const g = new T.CylinderGeometry(.045, .045, .12, 14, 1, true); g.rotateX(Math.PI / 2); g.translate(s * tw * (mid ? .8 : 1), tb + th * (mid ? .4 : .12), -hl - .07); T_(g, COL.silver); const k = new T.CircleGeometry(.04, 12); k.rotateY(Math.PI); k.translate(s * tw * (mid ? .8 : 1), tb + th * (mid ? .4 : .12), -hl - .1); T_(k); }
  /* mirrors */
  for (const s of [-1, 1]) { const g = new T.SphereGeometry(1, 12, 8); g.scale(.1, .065, .055); g.translate(s * (c.W + .08), S.waist(cab[3] - .3) + .09, cab[3] - .32); paint.push(g); T_(box(.1, .02, .04, s * (c.W - .0), S.waist(cab[3] - .3) + .04, cab[3] - .32)); }
  /* side intakes, bonnet vents, roof rack */
  if (mid) { T_(skin((q, s) => body(lerp(zr + ar + .1, zr + ar + .5, q * (1 - (s - 1.2) / 5)), s), range(0, 1, 8), range(1.2, 3.9, 8), { off: .006 })); T_(skin(body, range(-hl + .25, cab[0] + .25, 6), range(7.2, 8.6, 3), { off: .012 })); }
  if (c.id === 'brute' || c.id === 'norrland') { const g = new T.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2); g.scale(.24, .075, .36); g.translate(0, S.top(hl * .58) - .012, hl * .58); paint.push(g); T_(box(.32, .04, .02, 0, S.top(hl * .58) + .025, hl * .58 + .31)); }
  if (c.id === 'ridge') { for (const s of [-1, 1]) T_(box(.04, .05, 1.7, s * .55, c.H + .05, -.45)); for (let i = 0; i < 4; i++) T_(box(1.1, .03, .05, 0, c.H + .06, -1.15 + i * .47)); for (let i = -2; i <= 2; i++) if (i) lf.push(box(.14, .09, .04, i * .22, c.H + .07, cab[2] + .02)); T_(cyl(.35, .35, .2, 18).rotateX(Math.PI / 2).translate(0, .98, -hl - .12), COL.rubber); T_(box(1.5, .14, .12, 0, .55, hl + .07), COL.dark); }
  /* body kit and wings */
  if (look.kit) { T_(box(c.W * 1.62, .02, .3, 0, S.gc + .03, hl - .02)); for (const s of [-1, 1]) T_(box(.02, .1, .26, s * c.W * .8, S.gc + .07, hl - .04)); }
  const ty = S.top(-hl + .16);
  if (look.spoiler === 1) paint.push(box(tw * 1.8, .025, .12, 0, tt + .03, -hl + .05, .25)); if (look.spoiler === 2) paint.push(box(tw * 1.86, .03, .26, 0, tt + .07, -hl + .06, .45));
  if (look.spoiler === 3) { const y = Math.max(ty + .3, 0); T_(box(c.W * 1.75, .025, .3, 0, y, -hl + .1, .12)); for (const s of [-1, 1]) { T_(box(.02, .16, .34, s * c.W * .875, y, -hl + .1)); T_(box(.025, .34, .1, s * c.W * .5, y - .16, -hl + .16, -.15)); } }
  /* stripes */
  const A = (a, b) => { acc.push(skin(body, range(cab[3] + .08, hl - .05, 16), range(a, b, 3), { off: .004 })); acc.push(skin(body, range(-hl + .05, cab[0] - .02, 8), range(a, b, 3), { off: .004 })); const k = v => .6 + (v - 6.5) * .16; acc.push(skin(house, range(cab[1], cab[2], 10), range(clamp(k(a), .62, 1), clamp(k(b), .62, 1), 2), { off: .011, smax: 1 })); };
  if (look.stripe === 1) A(8, 8.75); if (look.stripe === 2) A(8.1, 9); if (look.stripe === 3) acc.push(skin((q, s) => body(lerp(zr + ar + .05, zf - ar - .05 - (s - 1.2) * .22, q), s), range(0, 1, 16), range(1.2, 2.3, 4), { off: .005 }));
  return { S, paint: merge(paint), trim: merge(trim), glass: merge(glass), lf: merge(lf), lr: merge(lr), acc: acc.length ? merge(acc) : null };
}
/* Wheel facing +x */
const wheelCache = {};
function wheelGeometry(r, style, rc) {
  const k = [r, style, rc].join(); if (wheelCache[k]) return wheelCache[k];
  const w = r > .4 ? .29 : .25, rr = r * (r > .4 ? .62 : .72), P = [[rr, -w / 2], [r * .9, -w / 2 - .008], [r * .975, -w / 2 + .025], [r, -w / 4], [r, w / 4], [r * .975, w / 2 - .025], [r * .9, w / 2 + .008], [rr, w / 2]].map(p => new T.Vector2(p[0], p[1]));
  const X = g => { g.rotateZ(-Math.PI / 2); return g; }, tyre = [[X(new T.LatheGeometry(P, 40)), COL.rubber]], n = r > .4 ? 26 : 0;
  for (let i = 0; i < n; i++) { const g = box(w * .94, .035, .05, 0, r - .006, 0); g.rotateX(TAU * i / n); tyre.push([g, COL.rubber]); }
  const rc_ = hex(RIMC[rc]), rim = [], lip = [[rr * 1.02, w / 2 + .004], [rr * .97, w / 2 + .006], [rr * .93, w / 2 - .02], [rr * .9, 0], [rr * .9, -w / 2]].map(p => new T.Vector2(p[0], p[1]));
  const lg = X(new T.LatheGeometry(lip.reverse(), 40)); rim.push([lg, rc_]);
  const back = X(new T.CircleGeometry(rr * .92, 28).rotateX(-Math.PI / 2)); back.translate(-.03, 0, 0); tyre.push([back, COL.black]);
  const disc = X(new T.CylinderGeometry(rr * .72, rr * .72, .02, 28)); disc.translate(.0, 0, 0); rim.push([disc, COL.grey]); const cal = box(.05, rr * .5, rr * .28, .02, 0, rr * .56); tyre.push([cal, COL.red]);
  const spoke = (a, w0, w1, tw = 0, x0 = w / 2 - .055, x1 = w / 2 - .018) => { // tapered blade from hub to rim
    const g = new T.BoxGeometry(.03, 1, 1, 1, 3, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) + .5, y = lerp(rr * .1, rr * .95, v); p.setXYZ(i, p.getX(i) + lerp(x0, x1, v * v), y, p.getZ(i) * lerp(w0, w1, v) + tw * v * rr); } g.rotateX(a); g.computeVertexNormals(); rim.push([g, rc_]); };
  if (style === 0) for (let i = 0; i < 5; i++) spoke(TAU * i / 5, .075, .1); if (style === 1) for (let i = 0; i < 10; i++) spoke(TAU * i / 10, .035, .035); if (style === 2) for (let i = 0; i < 10; i++) { spoke(TAU * i / 10, .02, .02, .3); spoke(TAU * i / 10, .02, .02, -.3); }
  if (style === 3) for (let i = 0; i < 14; i++) spoke(TAU * i / 14, .03, .06, .25); if (style === 4) for (let i = 0; i < 5; i++) { spoke(TAU * i / 5 - .13, .03, .035); spoke(TAU * i / 5 + .13, .03, .035); }
  const hub = X(new T.CylinderGeometry(rr * .2, rr * .22, .05, 20)); hub.translate(w / 2 - .035, 0, 0); rim.push([hub, rc_]); for (let i = 0; i < 5; i++) { const b = X(new T.CylinderGeometry(.009, .009, .02, 6)); b.translate(w / 2 - .005, Math.cos(TAU * i / 5) * rr * .14, Math.sin(TAU * i / 5) * rr * .14); rim.push([b, COL.dark]); }
  return wheelCache[k] = { tyre: merge(tyre), rim: merge(rim) };
}
const carMats = {
  trim: new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .15, side: T.DoubleSide }), tyre: new T.MeshStandardMaterial({ vertexColors: true, roughness: .88 }), rim: new T.MeshStandardMaterial({ vertexColors: true, roughness: .26, metalness: .85 })
};
function paintMat(look, color = look.color) {
  const f = look.finish, m = new T.MeshPhysicalMaterial({ color: hex(color), roughness: [.32, .36, .3, .62, .06][f], metalness: [.0, .55, .35, .1, 1][f], clearcoat: f === 3 ? 0 : 1, clearcoatRoughness: .04, envMapIntensity: 1.35 }); if (f === 4) m.color.lerp(new T.Color(.8, .8, .8), .55);
  if (f === 1 || f === 2) { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n float fr = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0); diffuseColor.rgb = mix(diffuseColor.rgb, ${f === 2 ? 'diffuseColor.rgb.brg * .8 + .12' : 'diffuseColor.rgb * .45'}, fr);`); }; m.customProgramCacheKey = () => 'paint' + f; }
  return m;
}
let glowTex = null; const glow = () => glowTex = glowTex || canvasTex(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.38)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, { repeat: false });
/* A complete, drivable-looking car */
class CarModel {
  constructor(id, look, simple) {
    const c = CAR[id]; this.c = c; this.look = look; this.root = new T.Group(); this.body = new T.Group(); this.root.add(this.body);
    const g = this.g = carGeometry(c, look); this.S = g.S; this.ride = [-.045, -.025, 0, .06][look.ride];
    this.mPaint = paintMat(look); this.mGlass = new T.MeshPhysicalMaterial({ color: hex(TINTC[look.tint]), roughness: .04, metalness: .2, clearcoat: 1, clearcoatRoughness: .02 });
    this.mF = new T.MeshStandardMaterial({ color: 0xdfe6ee, emissive: 0xfff4dd, emissiveIntensity: .4, roughness: .15 }); this.mR = new T.MeshStandardMaterial({ color: hex('#5a0606'), emissive: 0xff1408, emissiveIntensity: .25, roughness: .2 });
    const add = (geo, mat, sh) => { const m = new T.Mesh(geo, mat); m.castShadow = !!sh; m.receiveShadow = !simple; this.body.add(m); return m; };
    this.parts = [add(g.paint, this.mPaint, 1), add(g.trim, carMats.trim, !simple), add(g.glass, this.mGlass, 1), add(g.lf, this.mF), add(g.lr, this.mR)]; if (g.acc) this.parts.push(add(g.acc, this.mAcc = paintMat({ finish: look.finish === 4 ? 0 : look.finish }, look.stripec)));
    const wg = wheelGeometry(c.wr, look.rim, look.rimc), track = c.W - .138 + (look.kit === 2 ? .06 : 0) + (id === 'ridge' ? .03 : 0); this.wheels = [];
    for (const [z, f] of [[g.S.zf, 1], [g.S.zr, 0]]) for (const s of [1, -1]) { const st = new T.Group(), sp = new T.Group(), a = new T.Mesh(wg.tyre, carMats.tyre), b = new T.Mesh(wg.rim, carMats.rim); a.castShadow = !simple; if (s < 0) { a.rotation.y = b.rotation.y = Math.PI; } sp.add(a, b); st.add(sp); st.position.set(s * track, c.wr, z); this.root.add(st); this.wheels.push({ st, sp, f, s, z, x: s * track }); }
    const sh = new T.Mesh(new T.PlaneGeometry(c.W * 2 + 1.1, c.L + 1.1), CarModel.shadowMat()); sh.rotation.x = -Math.PI / 2; sh.position.y = .03; sh.renderOrder = 1; this.root.add(sh); this.blob = sh;
    if (look.neon) { const n = new T.Mesh(new T.PlaneGeometry(c.W * 2 + 1.7, c.L + 1.5), new T.MeshBasicMaterial({ map: glow(), color: hex(NEONC[look.neon]), transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .5 })); n.rotation.x = -Math.PI / 2; n.position.y = .05; n.renderOrder = 2; this.root.add(n); this.neon = n; }
    const spr = (x, y, z, col, s) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glow(), color: col, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0 })); m.position.set(x, y, z); m.scale.setScalar(s); this.body.add(m); return m; }, S = g.S;
    this.gF = [1, -1].map(s => spr(s * c.W * .72, S.waist(S.hl * .96) - .04, S.hl + .12, 0xfff0d0, .8)); this.gR = [1, -1].map(s => spr(s * c.W * .7, S.waist(-S.hl) - .06, -S.hl - .12, 0xff1a0a, .62));
    this.flames = [1, -1].map(s => spr(s * c.W * .45, .35, -S.hl - .45, 0x4a8cff, .9)); this.dents = 0;
  }
  static shadowMat() { return CarModel._s = CarModel._s || new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .8, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -10, map: canvasTex(64, 128, (x, w, h) => { x.filter = 'blur(7px)'; x.fillStyle = '#000'; x.fillRect(13, 13, w - 26, h - 26); }, { repeat: false }) }); }
  lights(on, brake, rev) { this.mF.emissiveIntensity = on ? 5 : .35; this.mR.emissiveIntensity = brake ? 7 : on ? 1.6 : .2; for (const s of this.gF) s.material.opacity = on ? .5 : 0; for (const s of this.gR) s.material.opacity = brake ? .6 : on ? .22 : 0; }
  /* Push the metal in around a hit. p, d: hit point and direction in car space */
  dent(p, d, depth, rad) {
    if (this.dents > 60) return; this.dents++; const v = new T.Vector3();
    for (const m of this.parts) {
      const a = m.geometry.attributes.position, o = m.geometry.userData.o || (m.geometry.userData.o = a.array.slice()); let ch = false;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i); const q = v.distanceTo(p); if (q > rad) continue;
        const f = (1 - (q / rad) ** 2) * depth * (.8 + .4 * hash2(Math.round(v.x * 14), Math.round(v.y * 14 + v.z * 9))); v.addScaledVector(d, f); v.y += (hash2(Math.round(v.z * 17), Math.round(v.x * 17)) - .5) * f * .28;
        const mx = v.x - o[i * 3], my = v.y - o[i * 3 + 1], mz = v.z - o[i * 3 + 2], l = Math.hypot(mx, my, mz), M = .34; if (l > M) v.set(o[i * 3] + mx * M / l, o[i * 3 + 1] + my * M / l, o[i * 3 + 2] + mz * M / l);
        a.setXYZ(i, v.x, v.y, v.z); ch = true;
      }
      if (ch) { a.needsUpdate = true; m.geometry.computeVertexNormals(); }
    }
  }
  repair() { this.dents = 0; for (const m of this.parts) { const o = m.geometry.userData.o; if (o) { m.geometry.attributes.position.array.set(o); m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals(); m.geometry.userData.o = null; } } }
  dispose() { this.root.parent && this.root.parent.remove(this.root); for (const m of this.parts) m.geometry.dispose(); }
}
