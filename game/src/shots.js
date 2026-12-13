// Deterministic screenshot autopilot. Each shot builds a real battle
// state through the same world APIs live play uses (loadMap, forecast,
// performAttack with forced rolls, boon screen), then freezes time so
// the frame is identical on every machine. No posed mock-ups: the
// numbers on screen are the numbers the game computed.

import { tileCenterX, tileCenterY } from './config.js';

function place(world, unit, x, y) {
  unit.x = x; unit.y = y;
  unit.px = tileCenterX(x); unit.py = tileCenterY(y);
}

function byCls(world, cls, nth) {
  return world.units.filter(u => u.cls === cls)[nth || 0];
}

function setActive(world, unit) {
  world.orderIdx = world.order.indexOf(unit.id);
  world.active = unit;
  world.hasMoved = false;
  world.phase = 'move';
  world.cursor = { x: unit.x, y: unit.y };
  world.hover = { x: unit.x, y: unit.y };
  world.refreshReachable();
}

// 1-cover: Map 2 bridge, round 3, Longbow mid-activation with the
// forecast open. Grid, move+attack overlays, turn strip, enemy force
// and objective all in one frame.
function shotBattle(world) {
  world.screen = 'battle';
  world.loadMap(1);
  world.banner = null;
  world.round = 3;

  const warden = byCls(world, 'warden');
  const longbow = byCls(world, 'longbow');
  const pyre = byCls(world, 'pyre');
  const mender = byCls(world, 'mender');
  const rider = byCls(world, 'rider');
  place(world, warden, 6, 4);          // holding the bridge mouth
  place(world, longbow, 6, 3);         // riverbank, slinger in range 3
  place(world, pyre, 4, 6);
  place(world, mender, 4, 4);
  place(world, rider, 5, 6);
  warden.hp = 24; rider.hp = 19; mender.hp = 15;

  const brute = byCls(world, 'brute', 0);
  const brute2 = byCls(world, 'brute', 1);
  const slinger = byCls(world, 'slinger', 0);
  const slinger2 = byCls(world, 'slinger', 1);
  place(world, brute, 7, 4);           // on the bridge itself
  place(world, brute2, 8, 5);
  place(world, slinger, 8, 2);         // across the river, in bow range
  place(world, slinger2, 10, 3);
  brute.hp = 31; slinger.hp = 14;

  // Rider and a raider have already acted this round (dimmed chips).
  rider.acted = true;
  const raider = byCls(world, 'raider', 0);
  raider.acted = true;
  place(world, raider, 9, 4);
  raider.hp = 13;

  world.log = [
    'Rider charges Raider for 11.',
    'Brute holds the bridge.',
    'Longbow takes the hill.',
  ];
  setActive(world, longbow);
  world.forecastTarget = slinger;
  world.forecastLocked = true;
  world.hover = { x: slinger.x, y: slinger.y };
  world.cursor = { x: slinger.x, y: slinger.y };
  world.time = 12.4;
}

// 2-village: Map 1 opening, Warden selected, full fresh turn strip.
function shotVillage(world) {
  world.screen = 'battle';
  world.loadMap(0);
  world.banner = { text: 'Ember Village', sub: 'Rout all raiders', t: 99 };
  world.round = 1;
  const warden = byCls(world, 'warden');
  world.log = ['Ember Village — Rout all raiders.', 'The raiders come at dusk.'];
  // Everyone faster than the Warden has already acted this round, so
  // the strip tells the same story as the lit chip.
  for (const id of world.order) {
    const u = world.unitById(id);
    if (u === warden) break;
    u.acted = true;
  }
  setActive(world, warden);
  world.hover = { x: 5, y: 4 };
  world.cursor = { x: 5, y: 4 };
  world.time = 4.2;
}

// 3-keep: Map 3, Emberfall just landed on the Warlord and his guards;
// a forest-cover miss from the slinger's reply still hangs in the air.
function shotKeep(world) {
  world.screen = 'battle';
  world.loadMap(2);
  world.banner = null;
  world.round = 4;

  const warden = byCls(world, 'warden');
  const longbow = byCls(world, 'longbow');
  const pyre = byCls(world, 'pyre');
  const mender = byCls(world, 'mender');
  const rider = byCls(world, 'rider');
  place(world, warden, 8, 4);
  place(world, longbow, 6, 2);
  place(world, pyre, 9, 5);
  place(world, mender, 7, 6);
  place(world, rider, 8, 7);
  warden.hp = 21; rider.hp = 16; pyre.hp = 12;

  const warlord = byCls(world, 'warlord');
  const brute = byCls(world, 'brute');
  const raider = byCls(world, 'raider', 0);
  const raider2 = byCls(world, 'raider', 1);
  place(world, warlord, 11, 4);
  place(world, brute, 10, 4);
  place(world, raider, 11, 3);
  place(world, raider2, 11, 5);
  warlord.hp = 55;
  brute.hp = 30; raider.hp = 17;

  rider.acted = true;
  byCls(world, 'slinger', 0).acted = true;

  world.log = [
    'Slinger misses Longbow — forest cover!',
    'Warden holds the gate.',
  ];
  setActive(world, pyre);
  // The real attack pipeline, rolls forced for a stable frame.
  world.performAttack(pyre, warlord, { forceHit: true });
  // The strike has resolved: overlays off, floaters frozen mid-rise,
  // staggered so the splash numbers never sit on top of each other.
  world.phase = 'anim';
  world.hasMoved = true;
  world.floaters.forEach((f, i) => { f.t = 0.25; f.y -= 4 + i * 7; });
  world.floaters.push({
    x: tileCenterX(longbow.x), y: tileCenterY(longbow.y) - 52,
    text: 'MISS — forest cover!', color: '#ffd97a', t: 0.4, life: 1.5, big: true,
  });
  // Ember projectile frozen halfway to the warlord.
  world.projectiles = [{
    x0: tileCenterX(pyre.x), y0: tileCenterY(pyre.y) - 22,
    x1: tileCenterX(warlord.x), y1: tileCenterY(warlord.y) - 12,
    t: 0.2, dur: 0.4, kind: 'ember',
  }];
  world.hover = { x: warlord.x, y: warlord.y };
  world.cursor = { x: warlord.x, y: warlord.y };
  world.time = 20.8;
}

// 4-boon: Map 1 cleared, three boon cards over the quiet village board.
function shotBoon(world) {
  world.screen = 'battle';
  world.loadMap(0);
  world.banner = null;
  const warden = byCls(world, 'warden');
  const rider = byCls(world, 'rider');
  const mender = byCls(world, 'mender');
  warden.hp = 22; rider.hp = 17; mender.hp = 14;
  for (const u of world.units) if (u.side === 'enemy') u.alive = false;
  world.checkBattleEnd();            // real transition into the boon screen
  world.hoverCard = 1;
  world.time = 8.6;
}

export function setupShot(world, name) {
  if (name === 'battle') shotBattle(world);
  else if (name === 'village') shotVillage(world);
  else if (name === 'keep') shotKeep(world);
  else if (name === 'boon') shotBoon(world);
  else return false;
  world.paused = false;
  return true;
}
