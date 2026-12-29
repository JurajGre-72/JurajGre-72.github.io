'use strict';
/* All sound is synthesised on the device. */
const sfx = {
  ac: null, vol: .8, music: true,
  init() {
    if (this.ac) { if (this.ac.state !== 'running') this.ac.resume(); return; }
    try {
      const a = this.ac = new (window.AudioContext || window.webkitAudioContext)(), M = this.master = a.createGain(); M.gain.value = this.vol; const comp = a.createDynamicsCompressor(); M.connect(comp).connect(a.destination);
      const nb = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = nb;
      const loop = (type, f, q) => { const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = nb; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(M); s.start(); return { b, g }; };
      this.wind = loop('bandpass', 700, .4); this.tyre = loop('bandpass', 1500, 5); this.gravel = loop('lowpass', 600, .5); this.rain = loop('highpass', 2600, .3); this.nit = loop('bandpass', 2400, .8);
      const e = this.eng = { o: [], g: a.createGain(), f: a.createBiquadFilter() }; e.f.type = 'lowpass'; e.f.Q.value = 1.5; e.g.gain.value = 0; const ws = a.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.6); } ws.curve = cv; for (const [t, m, v] of [['sawtooth', 1, .34], ['square', .5, .3], ['sawtooth', 1.503, .14], ['triangle', 2.01, .2]]) { const o = a.createOscillator(), g = a.createGain(); o.type = t; g.gain.value = v; o.connect(g).connect(ws); o.start(); e.o.push([o, m]); } ws.connect(e.f).connect(e.g).connect(M);
      const si = this.siren = { o: a.createOscillator(), g: a.createGain() }; si.o.type = 'triangle'; si.g.gain.value = 0; si.o.connect(si.g).connect(M); si.o.start(); this.mg = a.createGain(); this.mg.gain.value = .22; this.mg.connect(M); this.next = 0; this.beat = 0;
    } catch (e) { this.ac = null; }
  },
  setVol(v) { this.vol = v; if (this.ac) this.master.gain.setTargetAtTime(v, this.ac.currentTime, .05); },
  frame(v, on, sirenD) {
    const a = this.ac; if (!a || a.state !== 'running') return; const t = a.currentTime, S = (p, x) => p.setTargetAtTime(x, t, .04); if (!on || !v) { for (const n of [this.wind, this.tyre, this.gravel, this.rain, this.nit]) S(n.g.gain, 0); S(this.eng.g.gain, 0); S(this.siren.g.gain, 0); this.tune(t, false); return; }
    const ev = v.st.gears === 1, cyl = { corsaro: 1.55, zenith: 1.35, brute: .72, falkner: .74, ridge: .68, pico: 1.05 }[v.c.id] || 1, f = ev ? 90 + v.kmh * 5 : (34 + v.rpm * 172) * cyl; for (const [o, m] of this.eng.o) S(o.frequency, f * m); const ld = .35 + v.ctl.gas * .65; S(this.eng.f.frequency, ev ? 900 : 260 + v.rpm * 2700 * ld + (v.nOn ? 900 : 0)); S(this.eng.g.gain, v.dead ? 0 : (ev ? .05 : .13) * ld * (1 + v.rpm * .5));
    const s = v.speed; S(this.wind.g.gain, clamp(s / 75, 0, 1) ** 2 * .34); S(this.wind.b.frequency, 380 + s * 13); const hard = v.surf === 'asphalt'; S(this.tyre.g.gain, hard && v.ground ? v.slip * clamp(s / 9, 0, 1) * .36 * (1 - wx.wet * .6) : 0); S(this.tyre.b.frequency, 900 + s * 13); S(this.gravel.g.gain, v.ground ? clamp(s / 32, 0, 1) * (hard ? .05 + wx.wet * .16 : .32) : 0); S(this.gravel.b.frequency, hard ? 1500 : 420 + s * 12); S(this.rain.g.gain, wx.rain * .1); S(this.nit.g.gain, v.nOn ? .16 : 0); S(this.siren.g.gain, sirenD < 260 ? .055 * (1 - sirenD / 260) : 0); this.siren.o.frequency.setTargetAtTime(860 + 360 * Math.sin(t * (sirenD < 60 ? 15 : 4.2)), t, .01); this.tune(t, this.music);
  },
  tune(t, on) { // a small driving loop in A minor
    if (!on) { this.next = 0; return; } if (this.next < t) this.next = t + .05; while (this.next < t + .25) { const b = this.beat++, s = 60 / 124 / 4, n = this.next, ch = [45, 45, 41, 43][(b >> 5) % 4], q = b % 16; if (q % 4 === 0) this.tone(120, n, .16, .5, 'sine', 42, this.mg); if (q % 8 === 4) this.noise(n, .1, .22, 1800, this.mg); if (q % 2) this.noise(n, .03, .09, 7500, this.mg); if ([0, 3, 6, 8, 11, 14].includes(q)) this.tone(440 * 2 ** ((ch - 69) / 12), n, .15, .28, 'sawtooth', 0, this.mg, 620); if ((b >> 6) % 2 && [0, 6, 10].includes(q)) this.tone(440 * 2 ** ((ch + 24 + [0, 7, 3][q % 3] - 69) / 12), n, .3, .09, 'square', 0, this.mg, 1800); this.next += s; }
  },
  tone(f, t, d, v, type = 'sine', to = 0, out, lp) { const a = this.ac; if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); let n = o; if (lp) { const b = a.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = lp; o.connect(b); n = b; } n.connect(g).connect(out || this.master); o.start(t); o.stop(t + d); },
  noise(t, d, v, f, out, type = 'highpass') { const a = this.ac; if (!a) return; const s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.nb; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(b).connect(g).connect(out || this.master); s.start(t, Math.random()); s.stop(t + d); },
  crash(v) { if (!this.ac) return; const t = this.ac.currentTime, k = clamp(v / 22, .1, 1); this.noise(t, .12 + k * .4, k * .9, 500 + k * 600, null, 'lowpass'); this.noise(t + .02, .3 * k + .06, k * .35, 3200); this.tone(95, t, .2, k * .6, 'sine', 38); },
  ui(up = 1) { if (this.ac) this.tone(up ? 660 : 420, this.ac.currentTime, .07, .14, 'triangle'); },
  beep(hi) { if (this.ac) this.tone(hi ? 880 : 440, this.ac.currentTime, hi ? .5 : .18, .3, 'square', 0, null, 2200); },
  win() { if (this.ac) [523, 659, 784, 1047].forEach((f, i) => this.tone(f, this.ac.currentTime + i * .11, .35, .22, 'triangle')); },
  thunder() { if (this.ac) { const t = this.ac.currentTime; this.noise(t, 2.6, .55, 170, null, 'lowpass'); this.noise(t + .1, .5, .16, 900, null, 'lowpass'); } }
};
