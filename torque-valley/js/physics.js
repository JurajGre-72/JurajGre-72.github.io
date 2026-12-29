'use strict';
/* Vehicle dynamics: slip-angle tyres with a friction circle, gears, load transfer, jumps, collisions. */
const G = 9.81, set = { damage: 2, assist: 1 }; // damage: 0 off, 1 cosmetic, 2 moderate, 3 realistic
const DMG_K = [0, 0, .45, 1], pac = a => Math.sin(1.45 * Math.atan(9.5 * a));
const bCells = new Map(); // buildings by 60 m cell
function indexBuildings() { for (const b of buildings) for (let u = Math.floor((b.x0 - 3) / 60); u <= Math.floor((b.x1 + 3) / 60); u++) for (let v = Math.floor((b.z0 - 3) / 60); v <= Math.floor((b.z1 + 3) / 60); v++) { const k = u * 4096 + v; if (!bCells.has(k)) bCells.set(k, []); bCells.get(k).push(b); } }
class Vehicle {
  constructor(own, o = {}) {
    this.own = own; this.c = CAR[own.id]; this.st = carStats(own); this.m = this.st.kg; this.iz = this.m * (this.c.L ** 2 + 3) / 12 * .95; this.L = this.c.L; this.W = this.c.W; this.a = this.c.wb / 2 + this.c.zo; this.b = this.c.wb / 2 - this.c.zo;
    this.x = this.y = this.z = this.vx = this.vy = this.vz = this.yaw = this.r = 0; this.ctl = { steer: 0, gas: 0, brake: 0, hand: false, nitro: false }; this.steer = 0; this.gear = 1; this.rpm = .15; this.shiftT = 0; this.nitro = 1; this.nOn = false; this.air = 0; this.ground = true; this.pitch = this.roll = this.bp = this.br = this.bv = 0; this.by = 0; this.spin = 0; this.wh = [0, 0, 0, 0]; this.surf = 'asphalt'; this.slip = 0; this.sr = 0;
    this.dmg = { f: 0, b: 0, l: 0, r: 0 }; this.pow = 1; this.puncture = 0; this.model = null; this.hp = 100; this.player = !!o.player; this.ghost = 0; this.gt = []; const n = this.st.gears, t0 = 62 - this.st.gearbox * 3; for (let i = 0; i < n; i++) this.gt.push((n === 1 ? this.st.top * 1.12 : t0 * Math.pow(this.st.top * 1.07 / t0, i / (n - 1))) / 3.6); this.cd = this.st.kw * 1000 * .9 / (this.st.top / 3.6) ** 3;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get kmh() { return this.speed * 3.6; }
  get total() { const d = this.dmg; return clamp((d.f + d.b + d.l + d.r) / 2.2, 0, 1); }
  place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.y = heightAt(x, z); this.vx = this.vy = this.vz = this.r = 0; this.gear = 1; this.ground = true; this.stuck = 0; this.pg = undefined; this.steer = 0; }
  grip(s) { const t = TYRES[this.st.tyre]; let g = t[s]; if (s === 'asphalt') g = lerp(g, t.wet, clamp(wx.wet, 0, 1)); return g * this.st.mu * (this.puncture > 0 ? .62 : 1) * (1 - .14 * DMG_K[set.damage] * (this.player ? this.total : 0)); }
  step(dt) {
    const c = this.ctl, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = fz, lz = -fx, K = this.player ? DMG_K[set.damage] : 0; let vl = this.vx * fx + this.vz * fz, vs = this.vx * lx + this.vz * lz; const sp = Math.abs(vl);
    /* ground under each wheel */
    const hw = this.W * .82, H = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) { const u = i < 2 ? this.a : -this.b, w = i % 2 ? -hw : hw; H[i] = heightAt(this.x + fx * u + lx * w, this.z + fz * u + lz * w); } this.wh = H; heightAt(this.x, this.z); this.surf = surfaceAt(this.x, this.z); this.onRoad = RQ.road && RQ.d < RQ.road.half + 1; const g = (H[0] + H[1] + H[2] + H[3]) / 4;
    const gp = ((H[0] + H[1]) - (H[2] + H[3])) / 2 / (this.a + this.b), gr = ((H[0] + H[2]) - (H[1] + H[3])) / 2 / (hw * 2);
    const vg = clamp(vl * gp + vs * gr, -30, 30); this.vy -= G * 1.15 * dt; const ny = this.y + this.vy * dt; if (this.ground ? ny <= g + .1 : ny <= g) { if (!this.ground) { const im = vg - this.vy; this.bv -= clamp(im * .35, 0, 4); if (im > 9 && this.player && K) this.hurt('f', im * .006 * K), this.hurt('b', im * .006 * K); if (this.onLand) this.onLand(this.air, im); this.air = 0; } this.ground = true; this.y = g; this.vy = vg; } else { this.ground = false; this.y = ny; this.air += dt; }
    if (this.y < g) this.y = g;
    const mu = this.grip(this.surf), N = this.m * G, off = this.surf !== 'asphalt';
    /* gearbox */
    const pull = this.pow * (1 - K * .5 * clamp(this.dmg.f, 0, 1)), top = this.gt[this.gear - 1]; let x = sp / top; this.shiftT -= dt; if (this.gear < this.gt.length && x > .965 && this.shiftT < -.12 && vl > 0) { this.gear++; this.shiftT = this.st.shift; } else if (this.gear > 1 && sp < this.gt[this.gear - 2] * .66 && this.shiftT < -.12) { this.gear--; this.shiftT = this.st.shift * .5; } x = clamp(sp / this.gt[this.gear - 1], 0, 1.05);
    const rx = Math.max(x, c.gas > .1 ? .32 + (this.slip > .3 ? .2 : 0) : .13); this.rpm = damp(this.rpm, this.shiftT > 0 ? rx * .8 : rx, 14, dt);
    let Fx = 0; const rev = c.brake > 0 && vl < 1.2 && !c.gas;
    if (c.gas > 0 && this.shiftT <= 0 && !this.dead) { const e = Math.max(x, .36), P = this.st.kw * 1000 * pull * e * (1.9 - .9 * e * e) * (x > 1 ? 0 : 1); Fx = c.gas * P / Math.max(sp, this.gt[this.gear - 1] * e, 3); if (this.st.gears === 1) Fx = c.gas * Math.min(P * 1 / Math.max(sp, 1), this.m * 9.5); }
    this.nOn = c.nitro && this.nitro > 0 && c.gas > 0 && vl > 5 && !this.dead; if (this.nOn) { Fx += this.m * 3.1 * this.st.nitroF * clamp(1.25 - sp / (this.st.top / 3.6 * 1.22), 0, 1); this.nitro = Math.max(0, this.nitro - dt / (3.2 * this.st.nitro)); if (!this.nitro) c.nitro = false; } else this.nitro = Math.min(1, this.nitro + dt * (.022 + clamp(this.slip, 0, 1) * .12));
    const dr = this.st.drive === 'FWD' ? 1 : this.st.drive === 'RWD' ? 0 : .42, tr = clamp((this.ax || 0) * .055, -.16, .16), Nf = N * (this.b / (this.a + this.b) - tr), Nr = N * (this.a / (this.a + this.b) + tr);
    let Ff = Fx * dr, Fr = Fx * (1 - dr); const mul = mu * (this.st.drive === 'AWD' ? 1 : 1.32), wantF = Math.abs(Ff) / (mul * Nf), wantR = Math.abs(Fr) / (mul * Nr); const tc = set.assist && this.player || !this.player; const tn = Math.min(1, Math.abs(c.steer)) * smooth(4, 14, sp), lf = tc ? lerp(.92, .5, tn) : .86, sliding = this.player && this.driftT > 0, lr = sliding ? .96 : tc ? lerp(.8, .55, tn) : .88; if (wantF > (tc ? lf : .95)) Ff *= lf / wantF; if (wantR > (tc ? lr : 1)) Fr *= lr / wantR; this.spinup = Math.max(wantF, wantR);
    if (rev) { Fr = -c.brake * this.m * 3.2 * (vl < -9 ? 0 : 1); } else if (c.brake > 0) { const B = c.brake * Math.min(this.st.brake * 1.02, 1.3) * mu * (tc ? lerp(.94, .72, tn) : .94) * Math.sign(vl) * Math.min(1, sp / .8); Ff -= B * Nf; Fr -= B * Nr * .86; }
    let mr = sliding && !c.hand && c.gas > .2 && Math.abs(this.beta || 0) > .14 ? .78 : 1; if (c.hand) { mr = .5; Fr -= Math.sign(vl) * mu * Nr * .42 * Math.min(1, sp); }
    /* steering: the lock shrinks with speed so the front tyres stay near peak grip */
    const beta = sp > 4 && vl > 0 ? Math.atan2(vs, vl) : 0, dm = Math.min(.56, 1.15 * this.c.wb * mu * G / Math.max(sp * sp, 1) + .13), as = this.player ? (sliding ? .45 : set.assist ? .75 : .4) : .7, rd = tc && !sliding && !c.hand && vl > 0 ? clamp((this.r - c.steer * mu * G / Math.max(sp, 8)) * .13 * smooth(18, 50, sp), -.12, .12) : 0, tgt = clamp(c.steer * dm + clamp(beta * as, -.4, .4) - rd, -.62, .62) + K * .05 * clamp(this.dmg.l - this.dmg.r, -1, 1) * clamp(sp / 20, 0, 1); this.steer = damp(this.steer, tgt, this.player ? 11 : 14, dt); const d = this.steer;
    if (this.ground) {
      const den = Math.max(sp, 3), af = Math.atan2(vs + this.a * this.r, den) - d * (vl < -.5 ? -1 : 1), ar = Math.atan2(vs - this.b * this.r, den), cf = Math.sqrt(Math.max(.16, 1 - (Ff / (mul * Nf)) ** 2)), cr = Math.sqrt(Math.max(.14, 1 - (Fr / (mul * Nr * 1.02)) ** 2)), df = 1 + (this.st.mu - 1) * .5 * (sp / 70) ** 2; // downforce
      let Yf = -mu * Nf * df * pac(af) * cf, Yr = -mu * Nr * df * 1.05 * pac(ar) * cr * mr;
      const lim = this.m * .42 / dt; Yf = clamp(Yf, -lim * Math.abs(vs + this.a * this.r - sp * Math.sin(d)) - 200, lim * Math.abs(vs + this.a * this.r - sp * Math.sin(d)) + 200); Yr = clamp(Yr, -lim * Math.abs(vs - this.b * this.r) - 200, lim * Math.abs(vs - this.b * this.r) + 200);
      const r0 = (DRAG[this.surf] * (off ? this.st.off : 1) + .12) * this.m * clamp(sp, 0, 1) * Math.sign(vl) * (off && this.surf !== 'snowroad' && this.surf !== 'dirt' ? 1 + sp * .045 : 1), rc = mu * N * lerp(.28, 9, smooth(4, 10, sp)), rr = off ? clamp(r0, -rc, rc) : r0, F = Ff * Math.cos(d) + Fr - Yf * Math.sin(d) - rr - this.cd * vl * sp - this.m * G * gp * .9, S = Yf * Math.cos(d) + Yr + Ff * Math.sin(d) - this.m * G * gr * .45 * clamp(sp / 3, 0, 1);
      this.ax = damp(this.ax || 0, (F + rr) / this.m, 10, dt); this.ay = damp(this.ay || 0, S / this.m, 10, dt); this.vx += (fx * F + lx * S) / this.m * dt; this.vz += (fz * F + lz * S) / this.m * dt; this.r += (this.a * (Yf * Math.cos(d) + Ff * Math.sin(d)) - this.b * Yr) / this.iz * dt; this.r *= Math.exp(-dt * (this.player && !set.assist ? .5 : 1.3)); if (sp < 1.5) this.r *= Math.exp(-dt * 8); if (c.hand) this.driftT = 1.2; else if (this.driftT > 0) this.driftT -= dt * (Math.abs(beta) > .15 && (c.gas > .2 || Math.abs(c.steer) > .2) ? .12 : 1); if (tc && !c.hand && beta) { const lim = !this.player ? .09 : this.driftT > 0 ? .62 : .12; this.r += Math.sign(beta) * Math.max(0, Math.abs(beta) - lim) * 9 * dt; }
      if (!c.gas && !rev && this.speed < .6) { this.vx *= .85; this.vz *= .85; } this.slip = damp(this.slip, clamp(Math.max(Math.abs(ar) * 3.2 - .3, wantR > 1.05 || wantF > 1.1 ? .5 : 0, c.brake > .9 && sp > 8 ? .35 : 0, c.hand && sp > 4 ? .8 : 0), 0, 1), 12, dt); if (sp < 3 && !c.gas) this.slip = 0; this.beta = Math.abs(ar);
    } else { this.ax = this.ay = 0; this.slip = 0; this.r *= Math.exp(-dt * .3); this.vx *= 1 - dt * .02; this.vz *= 1 - dt * .02; }
    this.x += this.vx * dt; this.z += this.vz * dt; this.yaw += this.r * dt; this.spin += vl / this.c.wr * dt; if (this.puncture > 0) this.puncture -= dt; this.ghost = Math.max(0, this.ghost - dt);
    /* body motion, only for the eyes */
    this.pitch = this.ground ? damp(this.pitch, -Math.atan(gp), 14, dt) : this.pitch + clamp(-Math.atan2(this.vy, Math.max(sp, 8)) * .8 - this.pitch, -1, 1) * dt; this.roll = damp(this.roll, this.ground ? Math.atan(gr) : this.roll * .8, 14, dt); const soft = 1.15 - .12 * (this.own.upg.susp || 0); this.bp = damp(this.bp, clamp(-this.ax * .0052 * soft, -.06, .06), 7, dt); this.br = damp(this.br, clamp(-this.ay * .0062 * soft, -.075, .075), 7, dt);
    const rough = this.surf === 'asphalt' ? .05 : this.surf === 'snowroad' ? .2 : .6; this.bv += (-this.by * 190 - this.bv * 15 + (this.ground ? (noise(this.x * .7, this.z * .7)) * rough * clamp(sp, 0, 25) : 0)) * dt; this.by = clamp(this.by + this.bv * dt, -.12, .12);
    this.collide();
  }
  hurt(side, a) { this.dmg[side] = clamp(this.dmg[side] + a, 0, 1.2); }
  /* push out of something solid. n points away from it, (px,pz) is the contact */
  contact(nx, nz, depth, px, pz, bounce = .25, soft = 1) {
    this.x += nx * depth; this.z += nz * depth; const ax = px - this.x, az = pz - this.z, vx = this.vx + this.r * az, vz = this.vz - this.r * ax, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const cr = az * nx - ax * nz, j = -(1 + bounce) * vn / (1 / this.m + cr * cr / this.iz) * soft, tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * this.m * .25, -j * .28, j * .28); this.vx += (nx * j + tx * jt) / this.m; this.vz += (nz * j + tz * jt) / this.m; this.r = clamp(this.r + cr * j / this.iz * .7, -5, 5); this.impact(-vn * soft, px, pz, nx, nz); return -vn;
  }
  impact(v, px, pz, nx, nz) {
    if (v < 2.2) return; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), ax = px - this.x, az = pz - this.z, f = ax * fx + az * fz, l = ax * fz - az * fx, k = clamp((v - 2) / 24, 0, 1), s = Math.abs(f) / this.L * 2 > Math.abs(l) / this.W * .9 ? (f > 0 ? 'f' : 'b') : l > 0 ? 'l' : 'r'; if (this.player) { if (set.damage > 1) this.hurt(s, k * (set.damage === 3 ? 1.25 : .7)); } else this.hp -= k * 130;
    if (this.model && set.damage > 0 && v > 3) this.model.dent(v1.set(clamp(l, -this.W, this.W), .5, clamp(f, -this.L / 2, this.L / 2)).clone(), new T.Vector3(nx * fz - nz * fx, 0, nx * fx + nz * fz), (set.damage === 1 ? .16 : .1) + k * (set.damage === 3 ? .5 : .3), .55 + k * .75);
    if (this.onHit) this.onHit(v, px, pz, s);
  }
  collide() {
    if (this.y - heightAt(this.x, this.z) > 6) return; const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    for (const e of [.3, -.3]) {
      let x = this.x + fx * this.L * e, z = this.z + fz * this.L * e; const R = this.W * 1.02;
      const l = bCells.get(Math.floor(x / 60) * 4096 + Math.floor(z / 60)); if (l) for (const b of l) { const qx = clamp(x, b.x0, b.x1), qz = clamp(z, b.z0, b.z1), dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz); if (d < R) { if (d > .001) this.contact(dx / d, dz / d, R - d, qx, qz); else { const m = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], i = m.indexOf(Math.min(...m)); this.contact([-1, 1, 0, 0][i], [0, 0, -1, 1][i], m[i] + R, x, z); } x = this.x + fx * this.L * e; z = this.z + fz * this.L * e; } }
      const cu = Math.floor(x / COLC), cv = Math.floor(z / COLC); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const L = colliders.get((cu + u) * 4096 + cv + v); if (!L) continue; for (const o of L) { const dx = x - o.x, dz = z - o.z, q = R + o.r; if (dx * dx + dz * dz < q * q) { const d = Math.hypot(dx, dz) || 1; this.contact(dx / d, dz / d, q - d, o.x + dx / d * o.r, o.z + dz / d * o.r, .2, o.soft ? .35 : 1); x = this.x + fx * this.L * e; z = this.z + fz * this.L * e; } } }
      const q = nearRoad(x, z); if (q && q.road.railAt[q.i] && q.road.railAt[q.i + 1]) { const o = q.road.half + 1.35, sgn = Math.sign(q.lat) || 1, al = Math.abs(q.lat), nx = q.dz * sgn, nz = -q.dx * sgn, rel = this.y - q.h; if (rel < 1.1 && rel > -2) { const inside = al < o ? al > o - R : false, outside = al >= o && al < o + R; const was = this.railIn !== false; if (inside || (outside && was && al < o + .8)) this.contact(-nx, -nz, al - (o - R), x + nx * R, z + nz * R, .12); else if (outside) this.contact(nx, nz, o + R - al, x - nx * R, z - nz * R, .12); } if (e < 0) this.railIn = al < o; } else if (e < 0) this.railIn = q ? Math.abs(q.lat) < q.road.half + 1.35 : false;
    }
    const B = HALF - 60; if (Math.abs(this.x) > B) this.contact(-Math.sign(this.x), 0, Math.abs(this.x) - B, this.x, this.z, 0); if (Math.abs(this.z) > B) this.contact(0, -Math.sign(this.z), Math.abs(this.z) - B, this.x, this.z, 0);
  }
  repair() { this.dmg = { f: 0, b: 0, l: 0, r: 0 }; this.puncture = 0; this.dead = false; this.hp = 100; if (this.model) this.model.repair(); }
  /* copy the simulation onto the 3D model */
  sync(cam) {
    const m = this.model; if (!m) return; m.root.position.set(this.x, this.y, this.z); m.root.rotation.set(0, this.yaw, 0, 'YXZ'); m.root.rotateX(this.pitch); m.root.rotateZ(this.roll); m.body.rotation.set(this.bp, 0, this.br); m.body.position.y = m.ride + this.by;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); m.wheels.forEach((w, i) => { w.sp.rotation.x = this.spin % TAU; if (w.f) w.st.rotation.y = this.steer; const base = this.y - Math.sin(this.pitch) * w.z + Math.sin(this.roll) * w.x; w.st.position.y = m.c.wr + (this.ground ? clamp(this.wh[i] - base, -.12, .14) : -.1); if (this.puncture > 0) w.st.position.y -= .05; });
    m.blob.visible = this.y - (this.wh[0] + this.wh[3]) / 2 < .6; const back = cam && (cam.position.x - this.x) * fx + (cam.position.z - this.z) * fz < 0; for (const s of m.gF) s.visible = !back; for (const s of m.gR) s.visible = back; for (const s of m.flames) { s.material.opacity = this.nOn && back ? .55 + Math.random() * .45 : 0; s.scale.setScalar(.7 + Math.random() * .5); }
  }
}
/* Two cars touching: each is two circles */
function carHit(A, B) {
  const dx = A.x - B.x, dz = A.z - B.z; if (dx * dx + dz * dz > 36 || Math.abs(A.y - B.y) > 1.8 || A.ghost > 0 || B.ghost > 0) return 0; let best = null, bd = 0;
  for (const a of [.27, -.27]) for (const b of [.27, -.27]) { const ax = A.x + Math.sin(A.yaw) * A.L * a, az = A.z + Math.cos(A.yaw) * A.L * a, bx = B.x + Math.sin(B.yaw) * B.L * b, bz = B.z + Math.cos(B.yaw) * B.L * b, R = A.W + B.W + .12, d = Math.hypot(ax - bx, az - bz); if (d < R && R - d > bd) { bd = R - d; best = [(ax - bx) / (d || 1), (az - bz) / (d || 1), bx + (ax - bx) * B.W / R, bz + (az - bz) * B.W / R]; } }
  if (!best) return 0; const [nx, nz, px, pz] = best, w = B.m / (A.m + B.m); A.x += nx * bd * w; A.z += nz * bd * w; B.x -= nx * bd * (1 - w); B.z -= nz * bd * (1 - w); const vn = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz; if (vn >= 0) return 0;
  const j = -1.3 * vn / (1 / A.m + 1 / B.m); A.vx += nx * j / A.m; A.vz += nz * j / A.m; B.vx -= nx * j / B.m; B.vz -= nz * j / B.m; const ca = (pz - A.z) * nx - (px - A.x) * nz, cb = (pz - B.z) * nx - (px - B.x) * nz; A.r = clamp(A.r + ca * j / (A.m * 5), -3, 3); B.r = clamp(B.r - cb * j / (B.m * 4), -3.5, 3.5); A.impact(-vn * w, px, pz, nx, nz); B.impact(-vn * (1 - w), px, pz, -nx, -nz); return -vn;
}
/* ---- Computer drivers ---- */
function speedPlan(st, route, skill = .84) { // fastest speed at each route point for this car
  const p = route.p, n = p.length, t = TYRES[st.tyre], mu = p.map(q => (q.surf === 'asphalt' ? lerp(t.asphalt, t.wet, Math.max(q.wet, wx.wet)) : t[q.surf]) * st.mu), v = p.map((q, i) => Math.min(st.top / 3.6, Math.sqrt(mu[i] * G * skill / Math.max(q.k, .0006)))); for (let r = 0; r < (route.closed ? 2 : 1); r++) for (let i = n - 1; i >= 0; i--) { const j = i + 1 < n ? i + 1 : route.closed ? 0 : i; v[i] = Math.min(v[i], Math.sqrt(v[j] * v[j] + 2 * mu[i] * G * .62 * skill * route.st)); } return v;
}
function planTime(st, route, laps = 1, skill = .84) { const v = speedPlan(st, route, skill), t = TYRES[st.tyre]; let s = 0, T_ = 0; for (let l = 0; l < laps; l++) route.p.forEach((q, i) => { const a = Math.min(st.kw * 1000 * .82 / st.kg / Math.max(s, 6), (t[q.surf] || .5) * st.mu * G * (st.drive === 'AWD' ? .85 : .64)) - st.kw * 900 / st.kg * (s / (st.top / 3.6)) ** 3 / (st.top / 3.6); s = Math.min(v[i], Math.sqrt(Math.max(s * s + 2 * a * route.st, 4))); T_ += route.st / Math.max(s, 2); }); return T_; }
function locate(route, x, z, i0, back = 4, fwd = 16) { let b = i0, m = 1e12; for (let k = i0 - back; k <= i0 + fwd; k++) { const i = route.closed ? (k + route.n) % route.n : k; if (i < 0 || i >= route.n) continue; const q = route.p[i], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < m) { m = d; b = k; } } return [b, Math.sqrt(m)]; }
class Driver {
  constructor(v, route, skill, lane = 0) { this.v = v; this.route = route; this.plan = speedPlan(v.st, route, skill); this.i = 0; this.lane = lane; this.want = lane; this.stuck = this.off = 0; this.ease = 1; }
  get dist() { return this.i * this.route.st; }
  update(dt, others) {
    const v = this.v, R = this.route, c = v.ctl, at = i => R.p[R.closed ? ((i % R.n) + R.n) % R.n : clamp(i, 0, R.n - 1)]; const [i, d] = locate(R, v.x, v.z, this.i); this.i = i; const sp = v.speed, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    let block = 0; this.want = damp(this.want, this.lane, .4, dt); for (const o of others || []) { if (o === v) continue; const dx = o.x - v.x, dz = o.z - v.z, f = dx * fx + dz * fz, l = dx * fz - dz * fx; if (f > 1 && f < 9 + sp * .55 && Math.abs(l) < 2.6) { const cl = v.vx * fx + v.vz * fz - (o.vx * fx + o.vz * fz); if (cl > -1) { this.want = clamp(this.want + (l > 0 ? -1 : 1) * dt * 7, -at(i).half * .62, at(i).half * .62); if (f < 7 + cl * .5) block = 1; } } }
    const la = i + 1.3 + sp * .062, k = Math.floor(la), q = at(k), n = at(k + 1), t = la - k, hx = Math.sin(q.yaw), hz = Math.cos(q.yaw), w = this.want * (1 - smooth(.004, .02, at(i + 3).k)), tx = lerp(q.lx, n.lx, t) + hz * w, tz = lerp(q.lz, n.lz, t) - hx * w, e = angDiff(Math.atan2(tx - v.x, tz - v.z) - v.yaw); c.steer = clamp(e * (2.6 + 12 / Math.max(sp, 5)), -1, 1);
    let vm = this.plan[R.closed ? ((i + 1) % R.n + R.n) % R.n : clamp(i + 1, 0, R.n - 1)]; vm *= this.ease; if (d > at(i).half + 2) vm = Math.min(vm, 17); this.off = d > at(i).half + 3 ? this.off + dt : 0; if (Math.abs(e) > .9) vm = Math.min(vm, 9); if (block) vm = Math.min(vm, Math.max(sp - 1.5, 4)); c.gas = sp < vm - .3 ? 1 : sp < vm + .4 ? .35 : 0; c.brake = sp > vm + 1.2 ? clamp((sp - vm) / 4, .2, 1) : 0; if (Math.abs(c.steer) > .95 && sp > 12) c.gas = Math.min(c.gas, .25); c.hand = false; c.nitro = this.useN && v.nitro > .5 && at(i + 18).k < .002 && sp < v.st.top / 3.6 * .85 || c.nitro && v.nitro > .1 && at(i + 10).k < .003;
    this.stuck = sp < 2 ? this.stuck + dt : 0; if (this.stuck > 2.6 || this.off > 5) { this.stuck = this.off = 0; this.reset(); }
  }
  reset() { const R = this.route, i = clamp(R.closed ? ((this.i % R.n) + R.n) % R.n : this.i, 0, R.n - 2), q = R.p[i]; this.v.place(q.x, q.z, q.yaw); this.v.ghost = 2; }
}
