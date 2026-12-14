// RIDGEFALL screenshot autopilot (v4): four frozen, deterministic
// moments staged through the real world state — a Longbow forecast on
// the bridge map, the village at first light, Emberfall breaking over
// the Warlord, and the boon choice between maps. Same seed, same frame,
// every machine: positions, HP, turn order and floaters are set here,
// never rolled.

import { BOONS } from './world.js';
import { tileCenterX, tileCenterY } from './config.js';

function place(world, cls, side, x, y, hp) {
  const u = world.units.find(unit =>
    unit.cls === cls && unit.side === side && !unit.placed);
  if (!u) return null;
  u.placed = true;
  u.x = x;
  u.y = y;
  u.px = tileCenterX(x);
  u.py = tileCenterY(y);
  if (hp !== undefined) u.hp = hp;
  return u;
}

function activate(world, unit) {
  world.buildOrder();
  const idx = world.order.indexOf(unit.id);
  world.orderIdx = idx;
  world.order.forEach((id, i) => {
    const u = world.unitById(id);
    if (u) u.acted = i < idx;
  });
  world.active = unit;
  world.hasMoved = false;
  world.phase = 'move';
  world.forecastTarget = null;
  world.forecastLocked = false;
  world.cursor = { x: unit.x, y: unit.y };
  world.hover = { x: unit.x, y: unit.y };
  world.refreshReachable();
}

function stage(world, mapIndex, round, time) {
  world.screen = 'battle';
  world.paused = false;
  world.loadMap(mapIndex);
  world.banner = null;
  world.round = round;
  world.time = time;
  world.floaters = [];
  world.particles = [];
  world.projectiles = [];
  world.animQueue = [];
  for (const u of world.units) u.placed = false;
}

function coverShot(world) {
  // Map 2, round 3: the Longbow holds the hill above the bridge and
  // draws on the Slinger across the river — 9 damage, certain hit.
  stage(world, 1, 3, 2.4);
  const warden = place(world, 'warden', 'player', 6, 4, 24);
  const longbow = place(world, 'longbow', 'player', 5, 2, 18);
  place(world, 'pyre', 'player', 4, 7, 13);
  place(world, 'mender', 'player', 2, 4, 18);
  place(world, 'rider', 'player', 2, 6, 19);
  const brute = place(world, 'brute', 'enemy', 7, 4, 31);
  place(world, 'brute', 'enemy', 9, 5, 38);
  const slinger = place(world, 'slinger', 'enemy', 9, 2, 14);
  place(world, 'raider', 'enemy', 9, 3, 13);
  place(world, 'raider', 'enemy', 11, 3, 20);
  place(world, 'slinger', 'enemy', 11, 6, 11);
  place(world, 'raider', 'enemy', 12, 5, 17);
  place(world, 'raider', 'enemy', 10, 7, 20);
  void warden;
  void brute;
  activate(world, longbow);
  world.forecastTarget = slinger;
  world.forecastLocked = true;
  // hovered destination shows the dashed movement path as well
  world.hover = { x: 4, y: 3 };
  world.cursor = { x: 4, y: 3 };
  world.log = [
    'Rider charges the riverbank.',
    'Raider hits Warden for 5.',
    'Longbow takes the high ground.',
  ];
}

function villageShot(world) {
  // Map 1, round 1: the Rider leads the line out of the village while
  // raiders close in from the east fields.
  stage(world, 0, 1, 1.2);
  place(world, 'warden', 'player', 4, 4, 30);
  place(world, 'longbow', 'player', 1, 2, 18);
  place(world, 'pyre', 'player', 1, 7, 16);
  place(world, 'mender', 'player', 2, 3, 18);
  const rider = place(world, 'rider', 'player', 3, 6, 24);
  place(world, 'raider', 'enemy', 10, 2, 20);
  place(world, 'raider', 'enemy', 11, 4, 20);
  place(world, 'raider', 'enemy', 10, 6, 20);
  place(world, 'raider', 'enemy', 12, 3, 20);
  place(world, 'slinger', 'enemy', 12, 5, 14);
  place(world, 'raider', 'enemy', 9, 4, 20);
  activate(world, rider);
  world.hover = { x: 6, y: 5 };
  world.cursor = { x: 6, y: 5 };
  world.log = [
    'Ember Village — Rout all raiders.',
    'Dawn watch: raiders in the east fields.',
    'Rider leads the line out.',
  ];
}

function keepShot(world) {
  // Map 3, round 4: Emberfall breaks over the Warlord and the guards
  // beside him, while a sling stone whistles past the Longbow's trees.
  stage(world, 2, 4, 3.1);
  place(world, 'warden', 'player', 6, 5, 22);
  const longbow = place(world, 'longbow', 'player', 4, 2, 14);
  const pyre = place(world, 'pyre', 'player', 9, 4, 16);
  place(world, 'mender', 'player', 5, 6, 15);
  place(world, 'rider', 'player', 3, 7, 20);
  const warlord = place(world, 'warlord', 'enemy', 11, 4, 55);
  place(world, 'brute', 'enemy', 10, 4, 33);
  place(world, 'raider', 'enemy', 11, 5, 20);
  place(world, 'raider', 'enemy', 9, 2, 20);
  place(world, 'slinger', 'enemy', 12, 2, 14);
  place(world, 'slinger', 'enemy', 12, 6, 9);
  place(world, 'raider', 'enemy', 10, 7, 18);
  activate(world, pyre);
  // the real combat pipeline: splash, floaters, ember projectile
  world.performAttack(pyre, warlord, { forceHit: true });
  world.addFloater(longbow, 'MISS — forest cover!', '#ffd97a', true);
  world.addLog('Slinger misses Longbow — forest cover!');
  world.floaters = world.floaters.filter(f => f.text !== 'counter misses');
  const lifts = [46, 46, 8, 46];
  world.floaters.forEach((f, i) => { f.t = 0.12; f.y -= lifts[i] || 30; });
  for (const u of world.units) u.flash = 0;
  for (const p of world.projectiles) p.t = p.dur * 0.45;
  world.forecastTarget = warlord;
  world.forecastLocked = true;
  world.hover = { x: 11, y: 4 };
  world.cursor = { x: 11, y: 4 };
}

function boonShot(world) {
  // Between maps: the village is safe, the party patched up, and three
  // boons wait on the table.
  stage(world, 0, 5, 1.8);
  place(world, 'warden', 'player', 4, 4, 26);
  place(world, 'longbow', 'player', 3, 2, 15);
  place(world, 'pyre', 'player', 3, 6, 12);
  place(world, 'mender', 'player', 5, 3, 18);
  const rider = place(world, 'rider', 'player', 5, 5, 21);
  for (const u of world.units) {
    if (u.side === 'enemy') u.alive = false;
  }
  activate(world, rider);
  world.screen = 'boon';
  world.boonChoices = [BOONS[0], BOONS[1], BOONS[4]];
  world.hoverCard = 1;
  world.log = ['Ember Village is safe.'];
}

export function setupShot(world, name) {
  if (name === 'battle') { coverShot(world); return true; }
  if (name === 'village') { villageShot(world); return true; }
  if (name === 'keep') { keepShot(world); return true; }
  if (name === 'boon') { boonShot(world); return true; }
  return false;
}
