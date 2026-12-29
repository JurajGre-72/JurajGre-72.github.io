'use strict';
/* ---- Cars. Fictional makes. t runs from -1 (tail) to 1 (nose); heights in metres. ---- */
const CARS = [
  { id: 'pico', name: 'Pico RS', type: 'Hot hatch', price: 0, kw: 150, kg: 1180, top: 225, mu: 1.05, drive: 'FWD', gears: 6, off: .9, color: '#d8342a', note: 'Light, eager and hard to spin. A good place to start.',
    L: 4.05, W: .89, H: 1.44, wb: 2.52, wr: .32, gc: .17, zo: .03, waist: [[-1, .84], [-.5, .93], [.35, .86], [.8, .74], [1, .62]], deck: [[-1, .9], [-.6, .98], [.4, .98], [.8, .84], [1, .66]], cab: [-.98, -.72, .06, .46], wt: .66 },
  { id: 'hayami', name: 'Hayami S2', type: 'Tuner coupe', price: 18000, kw: 205, kg: 1290, top: 252, mu: 1.12, drive: 'RWD', gears: 6, off: .85, color: '#2a63c9', note: 'Balanced rear-drive coupe. Slides when you ask it to.',
    L: 4.4, W: .9, H: 1.27, wb: 2.56, wr: .325, gc: .14, zo: .0, waist: [[-1, .84], [-.6, .88], [.3, .8], [.8, .69], [1, .55]], deck: [[-1, .91], [-.62, .93], [.3, .88], [.8, .74], [1, .58]], cab: [-.7, -.25, .02, .38], wt: .62 },
  { id: 'norrland', name: 'Norrland R4', type: 'Rally saloon', price: 32000, kw: 235, kg: 1420, top: 250, mu: 1.12, drive: 'AWD', gears: 6, off: .55, color: '#1f7a4d', note: 'All-wheel drive with long travel. At home on snow and gravel.',
    L: 4.5, W: .91, H: 1.45, wb: 2.63, wr: .335, gc: .19, zo: .0, waist: [[-1, .87], [-.5, .93], [.3, .88], [.8, .77], [1, .63]], deck: [[-1, .98], [-.65, 1.0], [.3, .97], [.8, .84], [1, .67]], cab: [-.7, -.36, .06, .42], wt: .66 },
  { id: 'brute', name: 'Brute 427', type: 'Muscle', price: 45000, kw: 345, kg: 1690, top: 278, mu: 1.06, drive: 'RWD', gears: 6, off: .95, color: '#f08a12', note: 'Huge torque, long bonnet, little patience.',
    L: 4.85, W: .97, H: 1.34, wb: 2.78, wr: .35, gc: .15, zo: .1, waist: [[-1, .9], [-.5, .94], [.2, .86], [.85, .81], [1, .7]], deck: [[-1, .99], [-.6, 1.0], [.2, .96], [.85, .88], [1, .75]], cab: [-.74, -.36, -.08, .24], wt: .66 },
  { id: 'ridge', name: 'Ridgeback X', type: 'Off-road', price: 38000, kw: 290, kg: 2120, top: 212, mu: .98, drive: 'AWD', gears: 6, off: .25, color: '#7c6f4f', note: 'Tall, heavy and nearly unstoppable in mud.',
    L: 4.75, W: 1.0, H: 1.86, wb: 2.85, wr: .43, gc: .36, zo: .05, waist: [[-1, 1.13], [-.4, 1.17], [.4, 1.15], [.9, 1.11], [1, 1.02]], deck: [[-1, 1.19], [-.4, 1.24], [.4, 1.25], [.9, 1.19], [1, 1.07]], cab: [-.985, -.9, .1, .36], wt: .8 },
  { id: 'falkner', name: "Falkner '68", type: 'Classic', price: -1, kw: 310, kg: 1380, top: 262, mu: 1.04, drive: 'RWD', gears: 5, off: .8, color: '#0f3b2e', note: 'A barn find, restored. It cannot be bought.',
    L: 4.6, W: .9, H: 1.3, wb: 2.7, wr: .34, gc: .16, zo: .12, waist: [[-1, .84], [-.5, .9], [.2, .86], [.8, .82], [1, .72]], deck: [[-1, .88], [-.6, .95], [.2, .93], [.8, .88], [1, .76]], cab: [-.86, -.3, -.06, .2], wt: .62 },
  { id: 'vanta', name: 'Vanta E', type: 'Electric saloon', price: 85000, kw: 420, kg: 1960, top: 272, mu: 1.18, drive: 'AWD', gears: 1, off: .85, color: '#e9ecef', note: 'Silent, instant and heavy. One gear is enough.',
    L: 4.95, W: .97, H: 1.4, wb: 2.95, wr: .36, gc: .15, zo: .02, waist: [[-1, .88], [-.5, .92], [.3, .85], [.8, .73], [1, .57]], deck: [[-1, .98], [-.7, 1.0], [.3, .95], [.8, .79], [1, .6]], cab: [-.86, -.18, .08, .55], wt: .66 },
  { id: 'corsaro', name: 'Corsaro V10', type: 'Supercar', price: 165000, kw: 455, kg: 1470, top: 328, mu: 1.32, drive: 'RWD', gears: 7, off: 1.1, color: '#f2c200', note: 'Mid-engined, ten cylinders, screams past 8,000 rpm.',
    L: 4.5, W: .99, H: 1.14, wb: 2.62, wr: .35, gc: .11, zo: -.08, waist: [[-1, .86], [-.5, .87], [.1, .76], [.7, .7], [1, .44]], deck: [[-1, .93], [-.55, .94], [.1, .82], [.7, .68], [1, .47]], cab: [-.62, -.12, .1, .56], wt: .58 },
  { id: 'zenith', name: 'Zenith One', type: 'Hypercar', price: 420000, kw: 790, kg: 1560, top: 405, mu: 1.45, drive: 'AWD', gears: 7, off: 1.15, color: '#3d2a63', note: 'The fastest thing in the valley. Respect it.',
    L: 4.62, W: 1.02, H: 1.13, wb: 2.72, wr: .36, gc: .1, zo: -.06, waist: [[-1, .9], [-.55, .9], [.05, .74], [.65, .73], [1, .4]], deck: [[-1, .95], [-.55, .97], [.05, .8], [.7, .67], [1, .43]], cab: [-.74, -.08, .16, .6], wt: .54 }
];
const CAR = Object.fromEntries(CARS.map(c => [c.id, c]));

/* Grip by tyre and surface. Wet tarmac is blended in with the wetness of the road. */
const TYRES = {
  street: { name: 'Street', price: 0, note: 'All-round road tyre', asphalt: 1, wet: .77, snowroad: .45, snow: .38, mud: .46, bog: .4, dirt: .64, grass: .56, sand: .5 },
  sport: { name: 'Track', price: 6000, note: 'Best on dry tarmac', asphalt: 1.14, wet: .66, snowroad: .35, snow: .3, mud: .38, bog: .34, dirt: .56, grass: .48, sand: .44 },
  rain: { name: 'Rain', price: 3500, note: 'Cuts through standing water', asphalt: .97, wet: .95, snowroad: .54, snow: .45, mud: .5, bog: .44, dirt: .66, grass: .6, sand: .5 },
  winter: { name: 'Studded winter', price: 4000, note: 'Made for snow and ice', asphalt: .89, wet: .8, snowroad: .84, snow: .72, mud: .55, bog: .5, dirt: .68, grass: .62, sand: .54 },
  mud: { name: 'Mud', price: 4500, note: 'Deep tread for mud, dirt and sand', asphalt: .86, wet: .75, snowroad: .63, snow: .6, mud: .87, bog: .8, dirt: .9, grass: .84, sand: .8 }
};
const DRAG = { asphalt: .12, snowroad: .5, snow: 2.4, mud: 1.1, bog: 2.8, dirt: .45, grass: 1.7, sand: 2.4 };
const SURF_NAME = { asphalt: 'Tarmac', wet: 'Wet tarmac', snowroad: 'Snow', snow: 'Deep snow', mud: 'Mud', bog: 'Bog', dirt: 'Dirt', grass: 'Grass', sand: 'Sand' };
const UPG = {
  engine: { name: 'Engine', max: 4, base: 2500, d: '+7% power per level' }, turbo: { name: 'Turbo', max: 3, base: 3500, d: '+8% power per level' },
  gearbox: { name: 'Gearbox', max: 3, base: 2000, d: 'Faster shifts, shorter gears' }, brakes: { name: 'Brakes', max: 3, base: 1500, d: '+12% stopping power per level' },
  susp: { name: 'Suspension', max: 3, base: 2000, d: '+4% grip and less drag off-road' }, weight: { name: 'Weight', max: 3, base: 3000, d: '-4% mass per level' },
  nitro: { name: 'Nitro', max: 3, base: 2500, d: 'Bigger bottle, stronger push' }
};
const PAINTS = ['#d8342a', '#8c1118', '#f08a12', '#f2c200', '#a7c814', '#1f7a4d', '#0f3b2e', '#12a5a0', '#2a63c9', '#14284f', '#3d2a63', '#c23a83', '#e9ecef', '#9aa3ab', '#4a5057', '#101215', '#7c6f4f', '#5a2f1b'];
const LOOKS = {
  finish: ['Gloss', 'Metallic', 'Pearl', 'Matte', 'Chrome'], rim: ['Five-spoke', 'Ten-spoke', 'Mesh', 'Turbine', 'Split', 'Classic', 'Factory'], rimc: ['Silver', 'Graphite', 'Black', 'Gold', 'White', 'Red'],
  spoiler: ['None', 'Lip', 'Ducktail', 'GT wing'], kit: ['Stock', 'Street', 'Widebody'], stripe: ['None', 'Twin stripes', 'Centre band', 'Side blade', 'Two-tone roof'],
  tint: ['Clear', 'Smoke', 'Black', 'Blue', 'Gold'], neon: ['Off', 'Cyan', 'Magenta', 'Lime', 'Amber', 'Red', 'White'], ride: ['Slammed', 'Low', 'Stock', 'Raised']
};
const LOOK_COST = { color: 500, finish: 900, rim: 1200, rimc: 300, spoiler: 1000, kit: 3500, stripe: 600, stripec: 200, tint: 400, neon: 1500, ride: 700 };
const RIMC = ['#9da2a7', '#4b5056', '#111315', '#b08a3c', '#eef0f2', '#b3221f'], NEONC = [0, '#18e0ff', '#ff2bd0', '#7dff2b', '#ffb02b', '#ff2b2b', '#dfe8ff'], TINTC = ['#20262b', '#0c0f12', '#040506', '#0b1a33', '#2b2008'];
const newLook = c => ({ color: c.color, finish: 1, rim: 6, rimc: 0, spoiler: 0, kit: 0, stripe: 0, stripec: '#f4f4f2', tint: 1, neon: 0, ride: 2 });
const newCar = id => ({ id, look: newLook(CAR[id]), upg: { engine: 0, turbo: 0, gearbox: 0, brakes: 0, susp: 0, weight: 0, nitro: 0 }, tyre: 'street', tyres: ['street'] });
/* Everything the physics needs, worked out from the car and its parts */
function carStats(o) {
  const c = CAR[o.id], u = o.upg, pw = (1 + u.engine * .07) * (1 + u.turbo * .08), low = [.02, .012, 0, -.03][o.look.ride], sp = [0, .005, .01, .025][o.look.spoiler];
  const s = { kw: c.kw * pw, kg: c.kg * (1 - u.weight * .04), top: c.top * Math.cbrt(pw) * (1 - sp * .5), mu: c.mu * (1 + u.susp * .04 + low + sp), brake: 1 + u.brakes * .12, shift: .26 - u.gearbox * .06, gearbox: u.gearbox, off: clamp(c.off - u.susp * .12 + low * 3, .15, 1.3), nitro: 1 + u.nitro * .35, nitroF: 1 + u.nitro * .14, drive: c.drive, gears: c.gears, wr: c.wr, wb: c.wb, tyre: o.tyre };
  s.pi = Math.round(100 + s.kw / s.kg / .5 * 340 + (s.top - 180) / 230 * 250 + (s.mu - .9) / .6 * 250 + u.gearbox * 5 + u.brakes * 5); return s;
}
const piClass = p => p < 340 ? 'D' : p < 440 ? 'C' : p < 560 ? 'B' : p < 720 ? 'A' : 'S';
