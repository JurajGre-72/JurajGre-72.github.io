'use strict';
/* Car bodies are artist-made models (see CREDITS.md), packed into cars/models.bin.
   Each has a detailed version for your own car and a light one for everyone else. */
const MODELS = { cars: {}, rims: {}, buf: null, tex: {} };
async function loadCars(tick) {
  const r = await fetch('cars/models.bin'); if (!r.ok) throw new Error('cars/models.bin ' + r.status); const b = MODELS.buf = await r.arrayBuffer(), n = new Uint32Array(b, 4, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n)));
  MODELS.cars = h.cars; MODELS.rims = h.rims; MODELS.off = 8 + n; const L = new T.TextureLoader(), names = ['lamps', 'lamps-service']; for (const k in h.cars) { if (h.cars[k].tex) names.push(k); if (h.cars[k].dtex) names.push(k + '-decal'); } let done = 0;
  const pic = k => new Promise((ok, no) => { const i = new Image(); i.onload = () => { MODELS.tex[k] = i; ok(); }; i.onerror = () => no(new Error(k)); i.src = `img/${k}.webp`; }); await Promise.all([pic('ground'), pic('grass')]);
  await Promise.all(names.map(k => new Promise((ok, no) => L.load(`cars/${k}.webp`, t => { t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); if (k.startsWith('lamps') || k === 'corsaro' || k.endsWith('decal')) t.encoding = T.sRGBEncoding; MODELS.tex[k] = t; tick && tick(++done / names.length); ok(); }, undefined, () => no(new Error('cars/' + k + '.webp'))))));
}
/* One packed mesh part -> geometry. The file stores small integers; damage needs plain metres. */
function unpack(h) {
  const b = MODELS.buf, o = MODELS.off, P = new Int16Array(b, o + h.p, h.n * 3), N = new Int8Array(b, o + h.m, h.n * 3), g = new T.BufferGeometry(), p = new Float32Array(h.n * 3), q = new Float32Array(h.n * 3); for (let i = 0; i < p.length; i++) { p[i] = P[i] / 8000; q[i] = N[i] / 127; }
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(q, 3)); g.setIndex(new T.BufferAttribute(h.n > 65535 ? new Uint32Array(b, o + h.x, h.i) : new Uint16Array(b, o + h.x, h.i), 1));
  if (h.u) { const u = new Int16Array(b, o + h.u, h.n * 2), f = new Float32Array(h.n * 2); for (let i = 0; i < f.length; i++) f[i] = u[i] / 8000; g.setAttribute('uv', new T.BufferAttribute(f, 2)); }
  if (h.c) { const c = new Uint8Array(b, o + h.c, h.n * 5), f = new Float32Array(h.n * 3), m = new Float32Array(h.n * 2); for (let i = 0; i < h.n; i++) { f.set([c[i * 5] / 255, c[i * 5 + 1] / 255, c[i * 5 + 2] / 255], i * 3); m[i * 2] = c[i * 5 + 3] / 255; m[i * 2 + 1] = c[i * 5 + 4] / 255; } g.setAttribute('color', new T.BufferAttribute(f, 3)); g.setAttribute('aRM', new T.BufferAttribute(m, 2)); }
  g.userData.shared = true; return g;
}
const bodyCache = {};
function bodyParts(mesh, lo) { const k = mesh + (lo ? '-' : '+'); if (bodyCache[k]) return bodyCache[k]; const d = MODELS.cars[mesh], s = lo && d.lo || d.hi, o = {}; for (const p in s) if (s[p]) o[p] = unpack(s[p]); if (o.glass) { o.glass.computeBoundingBox(); } return bodyCache[k] = o; }
/* Handy measurements of a body, all in metres */
function bodyShape(mesh) {
  const d = MODELS.cars[mesh]; if (d.S) return d.S; const hl = d.L / 2, N = d.top.length - 1, at = A => z => { const u = clamp((z + hl) / d.L * N, 0, N), i = Math.min(N - 1, Math.floor(u)); return lerp(A[i], A[i + 1], u - i); }, gb = bodyParts(mesh).glass.boundingBox || { min: { y: d.H * .6 }, max: { y: d.H } };
  let zt = 0, m = 0; d.top.forEach((y, i) => { if (y > m) { m = y; zt = -hl + d.L * i / N; } }); return d.S = { d, hl, W: d.W / 2, H: d.H, top: at(d.top), wide: at(d.wid), low: at(d.low), zf: d.hub[0][1], zr: d.hub[2][1], zt, belt: gb.min.y, roof: gb.max.y, r: d.r };
}
/* ---- Materials ---- */
const RM_V = '#include <common>\nattribute vec2 aRM; varying vec2 vRM;', carMats = {};
{ const m = carMats.trim = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: T.DoubleSide, envMapIntensity: 1.1 });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', RM_V).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRM.x, .08, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;'); }; m.customProgramCacheKey = () => 'cartrim'; }
/* Paint: clear coat over colour. In the packed texture red is baked shade, green marks painted areas, blue is gloss. */
function paintMat(look, color = look.color, tex = null, S = null) {
  const f = look.finish, m = new T.MeshPhysicalMaterial({ color: hex(color), roughness: [.3, .27, .23, .6, .05][f], metalness: [.0, .6, .45, .1, 1][f], clearcoat: f === 3 ? 0 : 1, clearcoatRoughness: .03, envMapIntensity: 1.45, map: tex, side: T.DoubleSide }); if (f === 4) m.color.lerp(new T.Color(.8, .8, .8), .55);
  const u = m.userData.u = { uStr: { value: S ? look.stripe : 0 }, uStrC: { value: hex(look.stripec) }, uB: { value: S ? new T.Vector4(S.belt, S.roof, S.zf - S.r * 1.25, S.zr + S.r * 1.25) : new T.Vector4(9, 10, 0, 0) }, uCop: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vN0 = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vN0; uniform float uStr, uCop; uniform vec3 uStrC; uniform vec4 uB;')
      .replace('#include <map_fragment>', `vec3 dt = vec3(1.,1.,.7);
#ifdef USE_MAP
 dt = texture2D(map, vUv).rgb;
#endif
 float ax = abs(vP.x), px = fwidth(vP.x) + .002, py = fwidth(vP.y) + .002, st = 0.;
 if (uStr == 1.) st = smoothstep(.07-px,.07+px,ax) * smoothstep(.27+px,.27-px,ax);
 else if (uStr == 2.) st = smoothstep(.2+px,.2-px,ax);
 else if (uStr == 3.) { float t = clamp((vP.z-uB.w)/max(.1,uB.z-uB.w),0.,1.), y0 = uB.x*.34, y1 = uB.x*mix(.62,.5,t); st = smoothstep(.45,.6,abs(vN0.x)) * smoothstep(y0-py,y0+py,vP.y) * smoothstep(y1+py,y1-py,vP.y) * step(uB.w,vP.z) * step(vP.z,uB.z+.05); }
 else if (uStr == 4.) { float y = mix(uB.x,uB.y,.3); st = smoothstep(y-py,y+py,vP.y); }
 vec3 pc = mix(diffuseColor.rgb, uStrC, st);
 float shade = dt.r; pc *= mix(.12, 1., smoothstep(.12, .95, shade)) * mix(.5, 1., smoothstep(.12, .5, vP.y));
 ${f === 1 || f === 2 ? `float fr = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.); pc = mix(pc, ${f === 2 ? 'pc.brg * .8 + .1' : 'pc * .42'}, fr);` : ''}
 diffuseColor.rgb = mix(vec3(pow(shade, 2.2)) * .8, pc, dt.g);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(1. - dt.b * .8, .15, 1.), roughness, dt.g);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * dt.g;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= dt.g;');
  }; m.customProgramCacheKey = () => 'paint' + f; return m;
}
let glowTex = null; const glow = () => glowTex = glowTex || canvasTex(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.38)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, { repeat: false });
/* ---- Wheels ---- */
const RIM_OF = ['vanta', 'corsaro', 'hayami', 'norrland', 'zenith', 'falkner'], RIM_STOCK = { pico: 'norrland', hayami: 'hayami', norrland: 'norrland', brute: 'vanta', ridge: 'vanta', falkner: 'falkner', vanta: 'vanta', corsaro: 'corsaro', zenith: 'zenith' };
/* merge parts given as [geometry, colour, roughness, metalness] into one mesh for the trim material */
function trimMerge(list) {
  const P = [], N = [], C = [], M = [], I = []; for (const [g, c, r, m] of list) { const a = g.attributes, b = P.length / 3, n = a.position.count; for (let i = 0; i < n; i++) { P.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); N.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); C.push(c.r, c.g, c.b); M.push(r, m); } if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (let i = 0; i < n; i++) I.push(b + i); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('aRM', new T.Float32BufferAttribute(M, 2)); g.setIndex(I); return g;
}
const COL = { black: hex('#0b0c0e'), rubber: hex('#17181a'), dark: hex('#1b1d20'), silver: hex('#b9bec4'), steel: hex('#8a8d90') }, wheelCache = {};
/* Wheel facing +x, centred on the hub */
function wheelGeometry(r, w, name, rc, lo, chunky) {
  const k = [r, w, name, rc, lo, chunky].join(); if (wheelCache[k]) return wheelCache[k]; const h = w / 2, rr = r * (chunky ? .6 : name === 'falkner' ? .64 : .74), n = lo ? 26 : 48, gr = lo || chunky ? [] : [-.3, -.1, .1, .3], X = g => { g.rotateZ(-Math.PI / 2); return g; };
  const pr = [[rr, -h * .86], [rr * 1.05, -h * .98], [lerp(rr, r, .5), -h], [r * .955, -h * .93], [r * .988, -h * .8]]; for (const g of gr) pr.push([r, (g - .045) * w], [r * .972, (g - .035) * w], [r * .972, (g + .035) * w], [r, (g + .045) * w]); if (!gr.length) pr.push([r, -h * .5], [r, h * .5]); pr.push([r * .988, h * .8], [r * .955, h * .93], [lerp(rr, r, .5), h], [rr * 1.05, h * .98], [rr, h * .86]);
  const list = [[X(new T.LatheGeometry(pr.map(p => new T.Vector2(p[0], p[1])), n)), COL.rubber, .86, 0]]; if (chunky) for (let i = 0; i < 22; i++) for (const s of [-1, 1]) { const g = box(h * .8, .035, .06, s * h * .52, r - .004, 0, 0); g.rotateX(TAU * (i + (s > 0 ? .5 : 0)) / 22); list.push([g, COL.rubber, .9, 0]); }
  const inner = X(new T.CylinderGeometry(rr * 1.005, rr * 1.005, w * .84, n, 1, true)); inner.index.array.reverse(); { const q = inner.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, -q.getX(i), -q.getY(i), -q.getZ(i)); } list.push([inner, COL.dark, .5, .6]); const back = X(new T.CircleGeometry(rr, n).rotateX(-Math.PI / 2)); back.translate(-h * .5, 0, 0); list.push([back, COL.black, .9, 0]);
  const disc = X(new T.CylinderGeometry(rr * .74, rr * .74, .022, lo ? 18 : 32)); disc.translate(-h * .12, 0, 0); list.push([disc, COL.steel, .34, .9]); const g = trimMerge(list), R = unpack(MODELS.rims[name][lo ? 'lo' : 'hi']), a = R.attributes, col = hex(RIMC[rc]), hiL = MODELS.rims[name].w;
  /* library rims have radius 1 and their outer face at x = 0 */
  const dx = h * .84, sx = Math.min(rr, w * .7 / hiL), P = a.position.array; for (let i = 0; i < P.length; i += 3) { P[i] = P[i] * sx + dx; P[i + 1] *= rr; P[i + 2] *= rr; } const cc = a.color.array, rm = a.aRM.array; for (let i = 0; i < a.position.count; i++) { const on = cc[i * 3] > .5; if (on) { cc[i * 3] = col.r; cc[i * 3 + 1] = col.g; cc[i * 3 + 2] = col.b; } rm[i * 2] = on ? .24 : .6; rm[i * 2 + 1] = on ? .85 : .1; }
  const parts = [g, R], N = parts.reduce((s, q) => s + q.attributes.position.count, 0), out = new T.BufferGeometry(); for (const [k2, sz] of [['position', 3], ['normal', 3], ['color', 3], ['aRM', 2]]) { const f = new Float32Array(N * sz); let o = 0; for (const q of parts) { f.set(q.attributes[k2].array, o); o += q.attributes[k2].array.length; } out.setAttribute(k2, new T.BufferAttribute(f, sz)); } const I = []; let b = 0; for (const q of parts) { for (const i of q.index.array) I.push(b + i); b += q.attributes.position.count; } out.setIndex(I); return wheelCache[k] = out;
}
/* ---- Bolt-on parts, shaped to the body they go on ---- */
function strip(F, zs, n = 6) { const pos = [], idx = []; zs.forEach(z => { for (let j = 0; j <= n; j++) pos.push(...F(z, j / n)); }); for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
/* wing section: chord c, thickness t, swept across half width w */
function blade(w, c, t, y, z, tilt, rise = 0) { const sec = range(0, 1, 14).map(u => { const a = u * TAU, x = (Math.cos(a) + 1) / 2; return [(x - .5) * c, Math.sin(a) * t * (.35 + Math.sqrt(x) * (1 - x) * 2.4)]; }); return strip((x, v) => { const s = sec[Math.round(v * 14)], e = Math.abs(x / w), co = Math.cos(tilt), si = Math.sin(tilt); return [x, y + rise * e * e + s[1] * co - s[0] * si, z + (1 - Math.sqrt(1 - Math.min(.96, e * e * .5))) * .3 + s[1] * si + s[0] * co]; }, range(-w, w, 18), 14); }
function boltOns(S, look) {
  const paint = [], trim = [], hl = S.hl, W = S.W, T_ = (g, c = COL.black, r = .42, m = .1) => trim.push([g, c, r, m]);
  if (look.spoiler) { const ze = -hl + .1, z = ze + .06, y = S.top(z), w = Math.min(S.wide(ze + .1), W) * .84; if (look.spoiler === 1) paint.push(blade(w, .16, .02, y + .02, z, -.3, -.02)); if (look.spoiler === 2) paint.push(blade(w * 1.02, .3, .045, y + .055, z + .06, -.42, -.03));
    if (look.spoiler === 3) { const h = Math.min(y + .3, S.H + .12); T_(blade(W * .92, .3, .03, h, z + .05, -.16), COL.dark, .3); for (const s of [-1, 1]) { T_(box(.014, .17, .36, s * W * .92, h - .02, z + .08)); T_(box(.022, h - y + .06, .13, s * W * .45, (h + y) / 2 - .02, z + .1, -.12)); } } }
  if (look.kit) { const y = Math.max(.07, S.low(hl - .3) - .01), pl = z => Math.min(S.wide(z - .05), W) * .97; T_(strip((z, v) => [lerp(-1, 1, v) * (pl(z) + .03), y, z + .05], range(S.zf + S.r * 1.12, hl, 8), 8), COL.black, .75); T_(strip((z, v) => [lerp(-1, 1, v) * (pl(z) + .03), y - .025, z + .05], range(S.zf + S.r * 1.12, hl, 8), 8), COL.black, .35);
    for (const s of [-1, 1]) { const z0 = S.zr + S.r * 1.12, z1 = S.zf - S.r * 1.12; T_(strip((z, v) => { const e = Math.min(1, (z - z0) / .18, (z1 - z) / .18), a = v * Math.PI * 1.2; return [s * (S.wide(z) - .06 + (.035 + .05 * Math.max(0, e)) * Math.sin(a)), S.low((z0 + z1) / 2) + .02 - Math.cos(a) * .045, z]; }, range(z0, z1, 14), 6)); }
    for (let i = -2; i <= 2; i++) T_(box(.014, .12, .34, i * W * .26, Math.max(.16, S.low(-hl + .3) + .03), -hl + .16, .12)); }
  if (look.kit === 2) for (const [i, z] of [[0, S.zf], [1, S.zr]]) for (const s of [-1, 1]) { const R = S.r * 1.13, x0 = Math.max(S.wide(z), S.W * .94) - .05; paint.push(strip((a, v) => { const q = v * Math.PI, e = Math.sin(clamp((a + .12) / (Math.PI + .24), 0, 1) * Math.PI), b = .05 + .05 * Math.sqrt(Math.max(0, e)), rad = R + .015 + (1 - Math.cos(q)) * .05; return [s * (x0 + Math.sin(q * .85) * b), S.r + Math.sin(a) * rad, z + Math.cos(a) * rad]; }, range(-.12, Math.PI + .12, 22), 6)); }
  return { paint: paint.length ? merge(paint) : null, trim: trim.length ? trimMerge(trim) : null };
}
/* A complete, drivable-looking car. mesh picks another body for traffic and police. */
class CarModel {
  constructor(id, look, simple, mesh = id) {
    const c = CAR[id]; this.c = c; this.look = look; this.root = new T.Group(); this.body = new T.Group(); this.root.add(this.body); const S = this.S = bodyShape(mesh), d = S.d, B = bodyParts(mesh, simple), tx = MODELS.tex; this.ride = [-.045, -.025, 0, .06][look.ride]; this.wy = S.r;
    const own = mesh === 'corsaro' ? tx.corsaro : mesh === 'police' || mesh === 'taxi' ? tx['lamps-service'] : tx.lamps, tl = B.lf && B.lf.attributes.uv ? own : null; this.mPaint = paintMat(look, look.color, d.tex && mesh !== 'corsaro' ? tx[mesh] : null, S);
    this.mGlass = new T.MeshPhysicalMaterial({ color: hex(TINTC[look.tint]), roughness: .05, metalness: .1, clearcoat: 1, clearcoatRoughness: .01, envMapIntensity: 1.2, side: T.DoubleSide });
    this.mF = new T.MeshStandardMaterial({ color: tl ? 0xffffff : 0xdfe6ee, emissive: 0xfff4dd, emissiveIntensity: .1, roughness: .12, metalness: tl ? 0 : .35, map: tl, emissiveMap: tl, side: T.DoubleSide }); this.mR = new T.MeshStandardMaterial({ color: tl ? 0xffffff : hex('#7a0808'), emissive: tl ? 0xffb0a0 : 0xff1408, emissiveIntensity: .25, roughness: .15, map: tl, emissiveMap: tl, side: T.DoubleSide });
    const add = (geo, mat, sh) => { if (!geo) return null; const m = new T.Mesh(geo, mat); m.castShadow = !!sh; m.receiveShadow = !simple; this.body.add(m); this.parts.push(m); return m; }; this.parts = [];
    add(B.paint, this.mPaint, 1); add(B.trim, carMats.trim, !simple); add(B.glass, this.mGlass, 1); add(B.lf, this.mF); add(B.lr, this.mR); if (B.dtl) add(B.dtl, CarModel.detail(own), !simple); if (B.dec) add(B.dec, CarModel.decal(tx[mesh + '-decal']));
    if (look.spoiler || look.kit) { const x = boltOns(S, look); add(x.paint, this.mExtra = paintMat({ ...look, stripe: 0 }), 1); add(x.trim, carMats.trim, !simple); }
    const tw = clamp(d.tw, .19, id === 'ridge' && mesh === id ? .3 : .3) + (look.kit === 2 ? .03 : 0), rim = look.rim > 5 || look.rim == null ? RIM_STOCK[mesh] || 'norrland' : RIM_OF[look.rim], wg = wheelGeometry(S.r, tw, rim, look.rimc, !!simple, mesh === 'ridge'); this.wheels = [];
    d.hub.forEach(([hx, z], i) => { const s = i % 2 ? -1 : 1, st = new T.Group(), sp = new T.Group(), a = new T.Mesh(wg, carMats.trim), x = Math.abs(hx) + (look.kit === 2 ? .035 : 0); a.castShadow = !simple; a.receiveShadow = !simple; if (s < 0) a.rotation.y = Math.PI; sp.add(a); st.add(sp); st.position.set(s * x, S.r, z); this.root.add(st); this.wheels.push({ st, sp, f: i < 2 ? 1 : 0, s, z, x: s * x }); });
    const sh = new T.Mesh(new T.PlaneGeometry(d.W + .95, d.L + .95), CarModel.shadowMat()); sh.rotation.x = -Math.PI / 2; sh.position.y = .03; sh.renderOrder = 1; this.root.add(sh); this.blob = sh;
    if (look.neon) { const n = new T.Mesh(new T.PlaneGeometry(d.W + 1.7, d.L + 1.5), new T.MeshBasicMaterial({ map: glow(), color: hex(NEONC[look.neon]), transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .5 })); n.rotation.x = -Math.PI / 2; n.position.y = .05; n.renderOrder = 2; this.root.add(n); this.neon = n; }
    const spr = (x, y, z, col, s) => { const m = new T.Sprite(new T.SpriteMaterial({ map: glow(), color: col, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0 })); m.position.set(x, y, z); m.scale.setScalar(s); this.body.add(m); return m; }, F = d.lf || [.6, .7, S.hl], R = d.lr || [.6, .8, -S.hl];
    this.gF = [1, -1].map(s => spr(s * F[0], F[1], F[2] + .22, 0xfff0d0, .75)); this.gR = [1, -1].map(s => spr(s * R[0], R[1], R[2] - .22, 0xff1a0a, .6)); this.flames = [1, -1].map(s => spr(s * S.W * .45, Math.max(.3, S.low(-S.hl + .1) + .06), -S.hl - .35, 0x4a8cff, .9)); this.dents = 0;
  }
  static detail(t) { return CarModel._d = CarModel._d || new T.MeshStandardMaterial({ map: t, roughness: .38, metalness: .25, side: T.DoubleSide }); }
  static decal(t) { const c = CarModel._t = CarModel._t || new Map(); if (!c.has(t)) c.set(t, new T.MeshStandardMaterial({ map: t, transparent: true, roughness: .35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); return c.get(t); }
  static shadowMat() { return CarModel._s = CarModel._s || new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .92, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -10, map: canvasTex(64, 128, (x, w, h) => { x.filter = 'blur(6px)'; x.fillStyle = '#000'; x.fillRect(12, 12, w - 24, h - 24); }, { repeat: false }) }); }
  lights(on, brake) { this.mF.emissiveIntensity = on ? 4 : .08; this.mR.emissiveIntensity = brake ? 6 : on ? 1.5 : .12; for (const s of this.gF) s.material.opacity = on ? .5 : 0; for (const s of this.gR) s.material.opacity = brake ? .6 : on ? .22 : 0; }
  /* Push the metal in around a hit. p, d: hit point and direction in car space */
  dent(p, d, depth, rad) {
    if (this.dents > 60) return; this.dents++; const v = new T.Vector3();
    for (const m of this.parts) {
      let g = m.geometry; const near = g.attributes.position.array; if (g.userData.shared) { let hit = false; for (let i = 0; i < near.length && !hit; i += 3) hit = (near[i] - p.x) ** 2 + (near[i + 1] - p.y) ** 2 + (near[i + 2] - p.z) ** 2 < rad * rad; if (!hit) continue; const o = g; g = new T.BufferGeometry(); for (const k in o.attributes) g.setAttribute(k, k === 'position' || k === 'normal' ? o.attributes[k].clone() : o.attributes[k]); g.setIndex(o.index); g.userData = { src: o }; m.geometry = g; }
      const a = g.attributes.position, src = g.userData.src || (g.userData.src = { attributes: { position: a.clone(), normal: g.attributes.normal.clone() } }), o = src.attributes.position.array, mv = g.userData.mv || (g.userData.mv = new Uint8Array(a.count)); let ch = false;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i); const q = v.distanceTo(p); if (q > rad) continue;
        const f = (1 - (q / rad) ** 2) * depth * (.8 + .4 * hash2(Math.round(o[i * 3] * 14), Math.round(o[i * 3 + 1] * 14 + o[i * 3 + 2] * 9))); v.addScaledVector(d, f); v.y += (hash2(Math.round(o[i * 3 + 2] * 17), Math.round(o[i * 3] * 17)) - .5) * f * .28;
        const mx = v.x - o[i * 3], my = v.y - o[i * 3 + 1], mz = v.z - o[i * 3 + 2], l = Math.hypot(mx, my, mz), M = .34; if (l > M) v.set(o[i * 3] + mx * M / l, o[i * 3 + 1] + my * M / l, o[i * 3 + 2] + mz * M / l);
        a.setXYZ(i, v.x, v.y, v.z); mv[i] = 1; ch = true;
      }
      if (ch) { a.needsUpdate = true; bendNormals(g, src, mv); }
    }
  }
  repair() { this.dents = 0; for (const m of this.parts) { const s = m.geometry.userData.src; if (!s) continue; if (s.isBufferGeometry) { m.geometry.dispose(); m.geometry = s; } else { for (const k of ['position', 'normal']) { m.geometry.attributes[k].array.set(s.attributes[k].array); m.geometry.attributes[k].needsUpdate = true; } m.geometry.userData.mv.fill(0); } } }
  dispose() { this.root.parent && this.root.parent.remove(this.root); for (const m of this.parts) if (!m.geometry.userData.shared) m.geometry.dispose(); for (const m of [this.mPaint, this.mGlass, this.mF, this.mR, this.mExtra]) m && m.dispose(); }
}
/* Tilt the original smooth normals by however much the metal around them has turned, so seams never open up */
function bendNormals(g, src, mv) {
  const P = g.attributes.position.array, O = src.attributes.position.array, N = g.attributes.normal.array, N0 = src.attributes.normal.array, I = g.index.array, n = mv.length; let gid = src.gid; if (!gid) { gid = src.gid = new Uint32Array(n); const M = new Map(); for (let i = 0; i < n; i++) { const k = Math.round(O[i * 3] * 500) * 73856093 ^ Math.round(O[i * 3 + 1] * 500) * 19349663 ^ Math.round(O[i * 3 + 2] * 500) * 83492791; let q = M.get(k); if (q === undefined) { q = i; M.set(k, i); } gid[i] = q; } }
  const D = new Float32Array(n * 3), t = new Uint8Array(n); for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; if (!(mv[a] | mv[b] | mv[c])) continue; for (const [A, s] of [[P, 1], [O, -1]]) { const ux = A[b * 3] - A[a * 3], uy = A[b * 3 + 1] - A[a * 3 + 1], uz = A[b * 3 + 2] - A[a * 3 + 2], vx = A[c * 3] - A[a * 3], vy = A[c * 3 + 1] - A[a * 3 + 1], vz = A[c * 3 + 2] - A[a * 3 + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; for (const q of [a, b, c]) { const e = gid[q] * 3; D[e] += x / l * s; D[e + 1] += y / l * s; D[e + 2] += z / l * s; t[gid[q]]++; } } }
  for (let i = 0; i < n; i++) { const e = gid[i], c = t[e] / 2; if (!c) continue; const x = N0[i * 3] + D[e * 3] / c, y = N0[i * 3 + 1] + D[e * 3 + 1] / c, z = N0[i * 3 + 2] + D[e * 3 + 2] / c, l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; } g.attributes.normal.needsUpdate = true;
}
