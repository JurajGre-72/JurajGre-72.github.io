'use strict';
/* Career events. via: named points on the road network. Medals: gold 3, silver 2, bronze 1. */
const TIERS = [{ name: 'Newcomer', need: 0, pi: 295, base: 3500 }, { name: 'Local name', need: 6, pi: 375, base: 6500 }, { name: 'Contender', need: 15, pi: 470, base: 11000 }, { name: 'Headliner', need: 26, pi: 590, base: 19000 }, { name: 'Legend', need: 40, pi: 730, base: 32000 }];
const EV = [
  { id: 'e1', t: 0, type: 'circuit', name: 'City Lights', via: ['c11', 'c31', 'c33', 'c13'], laps: 3, tod: 21.5, wx: 'clear', text: 'Three laps of the downtown blocks.' },
  { id: 'e2', t: 0, type: 'sprint', name: 'Ring Warm-up', via: ['N', 'NE', 'E', 'SE'], tod: 16.5, wx: 'clear', text: 'Flat out along the eastern ring.' },
  { id: 'e3', t: 0, type: 'time', name: 'Milk Run', via: ['W', 'SW', 'S', 'c24'], tod: 7, wx: 'cloudy', text: 'Alone against the clock, back into the city.' },
  { id: 'e4', t: 0, type: 'sprint', name: 'Dust Line', via: ['D2', 'D5', 'D1', 'E'], tod: 17.6, wx: 'clear', text: 'Loose dirt across the canyon floor, then home on tarmac.' },
  { id: 'e5', t: 0, type: 'drift', name: 'Harbour Slide', via: ['c10', 'c13', 'c33', 'c30'], laps: 9, time: 75, goal: [800, 1800, 3500], tod: 20.4, wx: 'rain', text: 'Score by sliding. The streets are wet, so the tail comes easily.' },
  { id: 'e6', t: 1, type: 'sprint', name: 'Timber Rally', via: ['W', 'MA', 'M1', 'M4', 'M5', 'MB'], tod: 10, wx: 'cloudy', text: 'Deep mud through the western forest.' },
  { id: 'e7', t: 1, type: 'sprint', name: 'Frost Pass', via: ['N', 'SA', 'A', 'F1', 'TOP'], tod: 11, wx: 'cloudy', text: 'Tarmac turns to snow as the road climbs.' },
  { id: 'e8', t: 1, type: 'circuit', name: 'Storm Circuit', via: ['S', 'C1', 'C5', 'CA', 'SE'], laps: 1, tod: 14, wx: 'storm', text: 'One long lap of the coast in heavy rain.' },
  { id: 'e9', t: 1, type: 'escape', name: 'First Contact', via: ['c22', 'c23'], heat: 2.2, tod: 22, wx: 'clear', text: 'The police already have your plate. Lose them.' },
  { id: 'e10', t: 1, type: 'duel', boss: 'Rasto "Ring" Kovar', name: 'King of the Ring', via: ['N', 'E', 'S', 'W'], laps: 1, tod: 18.2, wx: 'clear', text: 'One lap of the whole ring. Win, or go home.' },
  { id: 'e11', t: 2, type: 'circuit', name: 'Glacier Circuit', via: ['SA', 'A', 'TOP', 'B2'], laps: 2, tod: 9, wx: 'clear', text: 'Two laps on packed snow. Winter tyres pay for themselves.' },
  { id: 'e12', t: 2, type: 'circuit', name: 'Bog Circuit', via: ['MA', 'M1', 'M4', 'M5', 'MB'], laps: 1, tod: 15, wx: 'rain', text: 'The forest floor after rain.' },
  { id: 'e13', t: 2, type: 'sprint', name: 'Canyon Sprint', via: ['E', 'D1', 'D3', 'D4', 'D2', 'SE'], tod: 16.8, wx: 'clear', text: 'Fast sweepers between red cliffs.' },
  { id: 'e14', t: 2, type: 'drift', name: 'Canyon Drift', via: ['D1', 'D3', 'D4', 'D2', 'D5'], laps: 4, time: 100, goal: [5000, 11000, 19000], tod: 17.4, wx: 'clear', text: 'Long corners, long slides.' },
  { id: 'e15', t: 2, type: 'duel', boss: 'Mara Frost', name: 'The Ice Queen', via: ['N', 'A', 'TOP', 'B', 'NE'], tod: 8.2, wx: 'storm', text: 'The full pass in a blizzard, against the woman who grew up on it.' },
  { id: 'e16', t: 3, type: 'time', name: 'Whiteout', via: ['B', 'TOP', 'A', 'M1'], tod: 6.6, wx: 'storm', text: 'Against the clock, from snow down into mud.' },
  { id: 'e17', t: 3, type: 'circuit', name: 'Downtown Grand Prix', via: ['c00', 'c40', 'c44', 'c04'], laps: 3, tod: 13, wx: 'rain', text: 'Four long straights and four hard stops, in the wet.' },
  { id: 'e18', t: 3, type: 'sprint', name: 'Outer Rim', via: ['W', 'M1', 'A', 'TOP', 'B', 'D1', 'E'], tod: 15.5, wx: 'cloudy', text: 'Mud, snow and desert in one run. Pick tyres carefully.' },
  { id: 'e19', t: 3, type: 'escape', name: 'Dead Heat', via: ['E', 'NE'], heat: 4.1, tod: 23, wx: 'rain', text: 'Roadblocks, spike strips and every unit on shift.' },
  { id: 'e20', t: 3, type: 'duel', boss: 'Captain Oro', name: 'Storm Front', via: ['M3', 'C0', 'C1', 'CA', 'C2', 'D2'], tod: 20.2, wx: 'storm', text: 'The whole coast road at night, in a storm.' },
  { id: 'e21', t: 4, type: 'sprint', name: 'Valley Marathon', via: ['S', 'C0', 'M3', 'MB', 'MA', 'M1', 'A', 'TOP', 'B', 'NE'], tod: 12, wx: 'rain', text: 'Coast, mud, snow and highway. Around eight minutes.' },
  { id: 'e22', t: 4, type: 'circuit', name: 'Midnight Ring', via: ['N', 'E', 'S', 'W'], laps: 2, tod: 0.5, wx: 'clear', text: 'Two laps of the ring with nothing held back.' },
  { id: 'e23', t: 4, type: 'escape', name: 'Most Wanted', via: ['c02', 'c12'], heat: 5, tod: 21, wx: 'storm', text: 'Heat five. Nobody has walked away from this.' },
  { id: 'e24', t: 4, type: 'duel', boss: 'Zora Valent', name: 'Crown of the Valley', via: ['c22', 'N', 'A', 'TOP', 'B', 'D1', 'D4', 'D2', 'SE'], tod: 18.4, wx: 'cloudy', text: 'City to snow to desert, one on one, for the title.' }
];
const TYPE = { circuit: 'Circuit', sprint: 'Sprint', time: 'Time trial', drift: 'Drift', escape: 'Escape', duel: 'Boss duel' };
/* Side jobs, one step after another */
const JOBS = [
  { id: 'cold', who: 'Dr. Lena, pharmacist', name: 'The cold chain', at: 'c12', pay: 6000, steps: [
    { say: 'The snowed-in village at the Summit is out of vaccines. They have to stay cold and in one piece. Drive smoothly.', go: 'TOP', t: 1.7, cargo: 1 }, { say: 'The coast clinic needs insulin before the storm closes the road.', go: 'C1', t: 1.7, cargo: 1 }, { say: 'Last one: antiserum for a bitten mare at the Dust Line ranch. The vet is waiting.', go: 'D5', t: 1.6, cargo: 1 }] },
  { id: 'barn', who: 'Old Tomas, mechanic', name: 'Barn finds', at: 'M3', pay: 4000, car: 'falkner', steps: [
    { say: 'I hid three crates of Falkner parts all over the valley and forgot to fetch them. The first is in the forest, off the Bog Run.', find: [-1975, 60] }, { say: 'The gearbox is up in the snow, above the Glacier Cut.', find: [215, -2080] }, { say: 'The engine sits in the desert, east of the Dust Line.', find: [2130, 330] }] },
  { id: 'photo', who: 'Ivo, photographer', name: 'One good frame', at: 'S', pay: 5000, steps: [
    { say: 'I need a car at speed on the north ring. 140 km/h past my lens.', go: 'NW', kmh: 140 }, { say: 'Now the canyon. 145 at the eastern bend.', go: 'D3', kmh: 145 }, { say: 'The cover shot: 155 on the south ring.', go: 'SE', kmh: 155 }] },
  { id: 'rescue', who: 'Jana, mountain rescue', name: 'Whiteout call', at: 'N', pay: 7000, steps: [
    { say: 'A family is stuck at the old quarry on the pass. Get to them before dark.', go: 'F1', t: 1.45, wx: 'storm' }, { say: 'One of them is hurt. Hospital in the city, quickly but gently.', go: 'c22', t: 1.6, cargo: 1 }] },
  { id: 'pack', who: 'Dex, courier', name: 'No questions', at: 'c31', pay: 9000, steps: [
    { say: 'Pick up a bag at the lighthouse. Do not open it.', go: 'CA', t: 1.7 }, { say: 'Someone talked. Lose the police, then bring it to the mill at the forest gate.', heat: 2.4 }, { say: 'Clear. Now the mill, before they set up again.', go: 'MA', t: 1.7 }] },
  { id: 'tyre', who: 'Hana, tyre engineer', name: 'Rubber science', at: 'SW', pay: 6000, steps: [
    { say: 'I need clean data. Hold 120 km/h on wet tarmac for 12 seconds. The coast road is always damp.', hold: ['wet', 120, 12] }, { say: 'Now snow. Hold 90 for 10 seconds.', hold: ['snowroad', 90, 10] }, { say: 'And mud. 80 for 8 seconds, if you can keep it straight.', hold: ['mud', 80, 8] }] }
];
const TRAPS = [['Valley Ring', .06, [170, 215, 260]], ['Valley Ring', .31, [170, 215, 260]], ['Valley Ring', .57, [170, 215, 260]], ['Valley Ring', .82, [170, 215, 260]], ['Meridian Avenue', .5, [120, 155, 190]], ['Frost Pass', .62, [90, 120, 150]], ['Storm Coast Road', .45, [130, 165, 200]], ['Canyon Road', .3, [140, 180, 220]], ['Eagle Road', .5, [140, 180, 220]], ['Timber Trail', .4, [90, 115, 140]]];
const RAMPS = [['Canyon Road', .22], ['Canyon Road', .72], ['Eagle Road', .35], ['Dust Line', .5], ['Timber Trail', .25], ['Timber Trail', .8], ['Lighthouse Road', .4], ['Harbour Road', .5], ['Glacier Cut', .5], ['Wolf Track', .5]];
const traps = [], tokens = [];
function buildSpots() {
  for (const [n, f, w] of RAMPS) { const r = roads.find(r => r.name === n); let b = -1, m = 1e9; for (let i = Math.floor(r.p.length * (f - .1)); i < r.p.length * (f + .1); i++) { if (i < 6 || i > r.p.length - 18 || r.railAt[i]) continue; let k = 0; for (let j = i - 2; j < i + 12; j++) k += Math.abs(angDiff(Math.atan2(r.nx[j + 1], r.nz[j + 1]) - Math.atan2(r.nx[j], r.nz[j]))) + Math.abs(r.p[j + 1].y - r.p[j].y) * .02; if (Object.values(r.names).some(q => Math.hypot(nodes[q].x - r.p[i + 5].x, nodes[q].z - r.p[i + 5].z) < 60 && nodes[q].junction)) continue; if (k < m) { m = k; b = i; } } if (b < 0) continue; const q = r.p[b], o = r.half + 6.6, x = q.x + r.nx[b] * o, z = q.z + r.nz[b] * o, yaw = Math.atan2(-r.nz[b], r.nx[b]); ramps.push({ id: ramps.length, x, z, yaw, sin: Math.sin(yaw), cos: Math.cos(yaw), len: 10, w: 5, h: 1.9, y: terrainAt(x, z) }); }
  TRAPS.forEach(([n, f, goal], id) => { const r = roads.find(r => r.name === n), i = Math.floor(r.p.length * f), q = r.p[i]; traps.push({ id, name: n, goal, x: q.x, y: q.y, z: q.z, half: r.half, nx: r.nx[i], nz: r.nz[i] }); });
  const R = rng(99); for (let t = 0; tokens.length < 24 && t < 4000; t++) { const r = roads[Math.floor(R() * roads.length)], i = Math.floor(R() * r.p.length), o = (r.half + 9 + R() * 34) * (R() < .5 ? -1 : 1), x = r.p[i].x + r.nx[i] * o, z = r.p[i].z + r.nz[i] * o, q = nearRoad(x, z), y = terrainAt(x, z); if (r.railAt[i] || (q && q.d - q.road.half < 7) || y < 2 || Math.max(Math.abs(x), Math.abs(z)) < 440 || Math.abs(terrainAt(x + 4, z) - y) > 1.6 || Math.abs(terrainAt(x, z + 4) - y) > 1.6 || tokens.some(k => Math.hypot(k.x - x, k.z - z) < 300)) continue; tokens.push({ id: tokens.length, x, y, z }); }
  /* crates: the gentlest spot 45 to 75 m off a road, as near as possible to where the story says it is */
  for (const s of JOBS[1].steps) { let b = null, m = 1e9; const [fx, fz] = s.find; for (const r of roads) for (let i = 2; i < r.p.length - 2; i += 2) { if (r.railAt[i] || Math.hypot(r.p[i].x - fx, r.p[i].z - fz) > 650) continue; for (const o of [-75, -60, -45, 45, 60, 75]) { const at = k => [r.p[i].x + r.nx[i] * k, r.p[i].z + r.nz[i] * k], [x, z] = at(o), q = nearRoad(x, z), y = terrainAt(x, z); if (y < 2 || (q && q.d < 38)) continue; let g = 0, u = r.p[i].y; for (let k = 1; k <= Math.abs(o) / 5; k++) { const e = at(Math.sign(o) * k * 5), h = terrainAt(...e); g = Math.max(g, Math.abs(h - u) / 5); u = h; } const c = g * 900 + Math.hypot(x - fx, z - fz) * .3; if (g < .3 && c < m) { m = c; b = [x, z]; } } } if (b) s.find = b; }
}
/* keep trees off run-ups, landings and pickups */
const keepClear = (x, z) => ramps.some(r => { const dx = x - r.x, dz = z - r.z, f = dx * r.sin + dz * r.cos, l = dx * r.cos - dz * r.sin; return f > -45 && f < 110 && Math.abs(l) < 6; }) || tokens.some(t => Math.hypot(t.x - x, t.z - z) < 7) || JOBS[1].steps.some(s => Math.hypot(s.find[0] - x, s.find[1] - z) < 9);
