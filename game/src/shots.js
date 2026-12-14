// Deterministic screenshot autopilot. Each ?shot= pose is staged from
// a fresh world with the real map, units, reachability and forecast
// math — only positions, HP and the activation pointer are arranged —
// then warmed up with fixed dt steps so particles and floating text
// settle identically on every machine. No wall clock, no unseeded
// randomness: the same seed always photographs the same battle.

import { BOONS } from './world.js';
import { tileCenterX, tileCenterY } from './config.js';

function place(world, cls, x, y, hp) {
  const unit = world.units.find(u => u.cls === cls && u.alive &&
    !world._placed.has(u.id));
  if (!unit) return null;
  world._placed.add(unit.id);
  unit.x = x;
  unit.y = y;
  unit.px = tileCenterX(x);
  unit.py = tileCenterY(y);
  if (hp !== undefined) unit.hp = hp;
  return unit;
}

function stage(world, mapIndex, round, time) {
  world.screen = 'battle';
  world.paused = false;
  world.loadMap(mapIndex, true);
  world._placed = new Set();
  world.round = round;
  world.time = time;
  world.banner = null;
  world.pathPreview = null;
  world.forecastLocked = false;
  world.log = [];
}

function activate(world, unit, actedUnits) {
  world.buildOrder();
  for (const u of actedUnits || []) if (u) u.acted = true;
  world.active = unit;
  world.orderIdx = Math.max(0, world.order.indexOf(unit.id));
  world.hasMoved = false;
  world.phase = 'move';
  world.forecastTarget = null;
  world.cursor = { x: unit.x, y: unit.y };
  world.hover = { x: unit.x, y: unit.y };
  world.refreshReachable();
}

function warmUp(world, steps) {
  for (let i = 0; i < steps; i++) world.update(1 / 60);
}

// Cover: Map 2, Round 3. The Longbow on the hill has the far-bank
// Slinger in a 100% forecast, the Brute holds the bridge inside the
// red ring, move tiles and a golden path fill the near bank.
function shotBattle(world) {
  stage(world, 1, 3, 2.35);
  const longbow = place(world, 'longbow', 5, 2, 18);
  const warden = place(world, 'warden', 6, 3, 24);
  const mender = place(world, 'mender', 3, 4, 18);
  const pyre = place(world, 'pyre', 5, 7, 13);
  const rider = place(world, 'rider', 3, 6, 19);
  const brute = place(world, 'brute', 7, 4, 31);
  place(world, 'brute', 9, 5, 38);
  const slinger = place(world, 'slinger', 9, 2, 14);
  place(world, 'slinger', 11, 4, 11);
  const raiderA = place(world, 'raider', 9, 3, 13);
  place(world, 'raider', 10, 6, 20);
  place(world, 'raider', 11, 7, 20);
  place(world, 'raider', 12, 2, 17);
  void warden; void mender; void pyre; void brute;

  activate(world, longbow, [rider, raiderA]);
  world.forecastTarget = slinger;
  world.forecastLocked = true;
  world.hover = { x: slinger.x, y: slinger.y };
  world.cursor = { x: slinger.x, y: slinger.y };
  world.pathPreview = [{ x: 5, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 3 }];
  world.addLog('Rider charges the riverbank.');
  world.addLog('Raider hits Warden for 5.');
  world.addLog('Longbow takes the high ground.');
  warmUp(world, 6);
}

// Village: Map 1, Round 1. The Rider opens the campaign with a huge
// cavalry move overlay and a long golden path toward the raiders.
function shotVillage(world) {
  stage(world, 0, 1, 1.2);
  const warden = place(world, 'warden', 4, 4, 30);
  place(world, 'longbow', 1, 3, 18);
  place(world, 'pyre', 1, 7, 16);
  place(world, 'mender', 3, 2, 18);
  const rider = place(world, 'rider', 3, 6, 24);
  place(world, 'raider', 10, 2, 20);
  place(world, 'raider', 11, 4, 20);
  place(world, 'raider', 10, 6, 20);
  place(world, 'raider', 12, 3, 20);
  place(world, 'slinger', 12, 5, 14);
  place(world, 'raider', 9, 3, 20);

  activate(world, warden, [rider]);
  world.hover = { x: 7, y: 4 };
  world.cursor = { x: 7, y: 4 };
  world.pathPreview = [{ x: 4, y: 4 }, { x: 5, y: 4 }, { x: 6, y: 4 }, { x: 7, y: 4 }];
  world.addLog('Ember Village — Rout all raiders.');
  world.addLog('Raiders sighted on the east road!');
  warmUp(world, 6);
}

// Keep: Map 3, Round 4. Emberfall has just splashed the Warlord and
// both his guards; the forecast for the next cast is open, and a
// forest-cover miss still hangs over the Longbow.
function shotKeep(world) {
  stage(world, 2, 4, 3.1);
  const longbow = place(world, 'longbow', 2, 3, 14);
  const warden = place(world, 'warden', 9, 4, 22);
  const pyre = place(world, 'pyre', 10, 5, 16);
  const mender = place(world, 'mender', 8, 5, 15);
  const rider = place(world, 'rider', 7, 7, 20);
  const warlord = place(world, 'warlord', 11, 4, 45);
  const brute = place(world, 'brute', 11, 3, 33);
  const guard = place(world, 'raider', 11, 5, 15);
  const raiderA = place(world, 'raider', 9, 2, 20);
  place(world, 'raider', 10, 7, 18);
  const slingerA = place(world, 'slinger', 12, 2, 14);
  place(world, 'slinger', 12, 6, 9);
  void warden; void mender;

  activate(world, pyre, [rider, raiderA, slingerA]);
  world.forecastTarget = warlord;
  world.forecastLocked = true;
  world.hover = { x: warlord.x, y: warlord.y };
  world.cursor = { x: warlord.x, y: warlord.y };

  // Damage numbers from the Emberfall that just landed, staggered by
  // the renderer and lifted clear of the Warlord's crown.
  world.addFloater(brute, '-5', '#ffe9a8', false);
  world.addFloater(warlord, '-10', '#ffe9a8', true);
  world.addFloater(guard, '-5', '#ffe9a8', false);
  world.addFloater(longbow, 'MISS — forest cover!', '#ffd97a', true);
  for (const f of world.floaters) f.t = 0.16;
  world.floaters[0].x -= 34; world.floaters[0].y -= 26;
  world.floaters[1].y -= 62;
  world.floaters[2].x += 30; world.floaters[2].y -= 6;
  world.floaters[3].x += 52; world.floaters[3].y -= 26;
  world.burst(tileCenterX(warlord.x), tileCenterY(warlord.y) - 30, '#ff9a3c', 18, 120);
  world.burst(tileCenterX(brute.x), tileCenterY(brute.y) - 24, '#ffd97a', 10, 90);

  world.addLog('Pyre Mage hits Warlord for 10.');
  world.addLog('Emberfall splashes Brute for 5.');
  world.addLog('Slinger misses Longbow — forest cover!');
  warmUp(world, 5);
}

// Boon: the village is quiet, the party stands at ease, and three
// gifts wait in a panel that leaves the board breathing around it.
function shotBoon(world) {
  stage(world, 0, 4, 1.7);
  place(world, 'warden', 4, 7, 24);
  place(world, 'longbow', 1, 2, 18);
  place(world, 'pyre', 7, 8, 11);
  place(world, 'mender', 2, 6, 16);
  const rider = place(world, 'rider', 11, 7, 19);
  for (const u of world.units) {
    if (u.side === 'enemy') u.alive = false;
  }
  activate(world, rider, []);
  world.screen = 'boon';
  world.boonChoices = [BOONS[0], BOONS[1], BOONS[4]];
  world.hoverCard = 1;
  world.addLog('The last raider falls!');
  world.addLog('Ember Village is safe.');
  warmUp(world, 4);
}

export function setupShot(world, name) {
  if (name === 'battle') { shotBattle(world); return true; }
  if (name === 'village') { shotVillage(world); return true; }
  if (name === 'keep') { shotKeep(world); return true; }
  if (name === 'boon') { shotBoon(world); return true; }
  return false;
}
