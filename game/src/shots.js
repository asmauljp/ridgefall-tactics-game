// Deterministic screenshot autopilot. Each shot stages a real battle
// state through the same world pipeline live play uses (activation
// order, reachable-tile overlay, forecast, performAttack with forced
// rolls), then main.js renders one frozen frame. Fixed seeds and a
// fixed world clock make every screenshot byte-stable.
//
// Staging notes (v2): the cover is composed around one hero moment —
// Longbow drawn on the hill, gold forecast arc crossing the river to
// the Slinger, Brute on the bridge planks — with move overlay, attack
// ring, turn strip and objective all in the same frame. The keep
// shot freezes Emberfall mid-splash; hit-flash timers are cleared so
// the Warlord and his guard stay readable under their damage pills,
// and pill placement is left entirely to the renderer's lane system.

import { BOONS } from './world.js';
import { tileCenterX, tileCenterY } from './config.js';

function byCls(world, cls, nth) {
  const matches = world.units.filter(u => u.cls === cls);
  return matches[nth || 0];
}

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  unit.px = tileCenterX(x); unit.py = tileCenterY(y);
  if (hp !== undefined) unit.hp = hp;
  unit.flash = 0; unit.lunge = 0;
  return unit;
}

// Set the activation strip explicitly: who has acted, who is acting.
function arrangeOrder(world, unitsInOrder, active, acted) {
  world.order = unitsInOrder.map(u => u.id);
  world.orderIdx = unitsInOrder.indexOf(active);
  for (const u of world.units) u.acted = acted.includes(u);
  world.active = active;
}

function finish(world, opts) {
  world.screen = opts.screen || 'battle';
  world.phase = 'move';
  world.banner = opts.banner || null;
  world.time = opts.time;
  world.hover = opts.hover;
  world.cursor = opts.cursor || opts.hover;
  world.forecastTarget = opts.forecastTarget || null;
  world.forecastLocked = !!opts.forecastTarget;
  world.hasMoved = !!opts.hasMoved;
  world.log = opts.log;
  world.refreshReachable();
  return true;
}

// Cover: Map 2 bridge, round 3. Longbow on the hill, bow drawn, gold
// arc to the Slinger across the river; Brute holds the bridge planks.
function shotBattle(world) {
  world.loadMap(1);
  world.round = 3;
  const warden = place(byCls(world, 'warden'), 5, 4, 24);
  const longbow = place(byCls(world, 'longbow'), 5, 2, 18);
  const pyre = place(byCls(world, 'pyre'), 4, 5, 13);
  const mender = place(byCls(world, 'mender'), 3, 4, 18);
  const rider = place(byCls(world, 'rider'), 4, 6, 19);
  const bruteBridge = place(byCls(world, 'brute', 0), 7, 4, 29);
  const bruteFar = place(byCls(world, 'brute', 1), 9, 5, 38);
  const raiderA = place(byCls(world, 'raider', 0), 9, 3, 13);
  const raiderB = place(byCls(world, 'raider', 1), 10, 6, 20);
  const slingerTarget = place(byCls(world, 'slinger', 0), 9, 2, 14);
  const slingerFar = place(byCls(world, 'slinger', 1), 11, 4, 11);
  const raiderC = place(byCls(world, 'raider', 2), 11, 7, 20);
  const raiderD = place(byCls(world, 'raider', 3), 12, 2, 17);

  arrangeOrder(world,
    [rider, raiderA, longbow, slingerTarget, pyre, slingerFar, mender,
     raiderB, warden, raiderD, raiderC, bruteBridge, bruteFar],
    longbow, [rider, raiderA]);

  // A few drifting embers over the bridge from the Pyre Mage's last cast.
  world.particles = [
    { x: tileCenterX(7) - 18, y: tileCenterY(4) - 30, vx: 0, vy: 0, t: 0.1, life: 1, color: '#ffb35c', size: 3 },
    { x: tileCenterX(7) + 22, y: tileCenterY(4) - 44, vx: 0, vy: 0, t: 0.2, life: 1, color: '#ffd97a', size: 2.4 },
    { x: tileCenterX(6) + 10, y: tileCenterY(3) - 20, vx: 0, vy: 0, t: 0.15, life: 1, color: '#ffb35c', size: 2.2 },
  ];
  world.floaters = [];
  world.projectiles = [];

  return finish(world, {
    time: 14.2,
    hover: { x: 6, y: 3 },
    forecastTarget: slingerTarget,
    log: [
      'Rider charges the riverbank.',
      'Raider hits Warden for 5.',
      'Longbow takes the high ground.',
    ],
  });
}

// Map 1 opening: village, forest and the full raider band approaching.
function shotVillage(world) {
  world.loadMap(0);
  world.round = 1;
  const warden = place(byCls(world, 'warden'), 3, 4, 30);
  const longbow = place(byCls(world, 'longbow'), 2, 2, 18);
  const pyre = place(byCls(world, 'pyre'), 2, 6, 16);
  const mender = place(byCls(world, 'mender'), 3, 3, 18);
  const rider = place(byCls(world, 'rider'), 3, 5, 24);
  const raiderA = place(byCls(world, 'raider', 0), 9, 2, 20);
  const raiderB = place(byCls(world, 'raider', 1), 10, 4, 20);
  const raiderC = place(byCls(world, 'raider', 2), 9, 6, 20);
  const raiderD = place(byCls(world, 'raider', 3), 11, 3, 20);
  const slinger = place(byCls(world, 'slinger', 0), 11, 5, 14);
  const raiderE = place(byCls(world, 'raider', 4), 8, 4, 20);

  arrangeOrder(world,
    [warden, rider, longbow, slinger, raiderA, pyre, mender,
     raiderB, raiderE, raiderC, raiderD],
    warden, []);
  world.floaters = [];
  world.particles = [];
  world.projectiles = [];

  return finish(world, {
    time: 6.5,
    hover: { x: 5, y: 4 },
    banner: { text: 'Ember Village', sub: 'Rout all raiders', t: 2.2 },
    log: [
      'Ember Village — Rout all raiders.',
      'Warden holds the village road.',
    ],
  });
}

// Map 3 keep: Emberfall splashes the Warlord and his guard while a
// forest-cover miss still hangs over the Warden.
function shotKeep(world) {
  world.loadMap(2);
  world.round = 4;
  const warden = place(byCls(world, 'warden'), 5, 4, 21);
  const longbow = place(byCls(world, 'longbow'), 3, 2, 14);
  const pyre = place(byCls(world, 'pyre'), 9, 4, 13);
  const mender = place(byCls(world, 'mender'), 7, 5, 16);
  const rider = place(byCls(world, 'rider'), 6, 6, 17);
  const warlord = place(byCls(world, 'warlord'), 11, 4, 41);
  const brute = place(byCls(world, 'brute', 0), 10, 4, 30);
  const raiderA = place(byCls(world, 'raider', 0), 11, 3, 16);
  const raiderB = place(byCls(world, 'raider', 1), 9, 6, 20);
  const slingerA = place(byCls(world, 'slinger', 0), 12, 2, 14);
  const slingerB = place(byCls(world, 'slinger', 1), 12, 6, 9);
  const raiderC = place(byCls(world, 'raider', 2), 10, 7, 20);

  arrangeOrder(world,
    [rider, longbow, slingerA, pyre, warlord, mender, slingerB,
     raiderA, warden, raiderB, raiderC, brute],
    pyre, [rider, longbow, slingerA]);

  // Real combat pipeline, forced hit: Emberfall on the Warlord,
  // splash onto the Brute and Raider beside him.
  const pyreHpBefore = pyre.hp;
  world.performAttack(pyre, warlord, { forceHit: true });
  // Keep the frame about the splash, not the counter-roll.
  pyre.hp = pyreHpBefore;
  pyre.flash = 0;
  world.log = world.log.filter(entry => !entry.includes('counters'));
  world.floaters = world.floaters.filter(f =>
    Math.abs(f.x - tileCenterX(pyre.x)) > 4 || f.text === 'MISS — forest cover!');
  // Freeze the ember mid-flight; clear hit-flash so sprites stay
  // readable, and let the renderer's lanes spread the damage pills.
  for (const pr of world.projectiles) pr.t = pr.dur * 0.72;
  for (const u of world.units) { u.flash = 0; u.lunge = 0; }
  world.floaters.forEach(f => { f.t = 0.22; });
  // The miss that explains forest cover, still visible over the Warden.
  world.addFloater(warden, 'MISS — forest cover!', '#ffd97a', true);
  const miss = world.floaters[world.floaters.length - 1];
  miss.t = 0.3;

  return finish(world, {
    time: 21.7,
    hover: { x: 11, y: 4 },
    hasMoved: true,
    log: [
      'Slinger misses Warden — forest cover!',
      'Pyre Mage hits Warlord for 10.',
      'Emberfall splashes Brute for 5.',
      'Emberfall splashes Raider for 5.',
    ],
  });
}

// Boon draft after Map 1: bright cards over the quiet village, the
// whole party standing in the foreground with HP showing.
function shotBoon(world) {
  world.loadMap(0);
  world.round = 5;
  const warden = place(byCls(world, 'warden'), 2, 8, 24);
  const longbow = place(byCls(world, 'longbow'), 4, 8, 15);
  const pyre = place(byCls(world, 'pyre'), 7, 8, 12);
  const mender = place(byCls(world, 'mender'), 9, 8, 18);
  const rider = place(byCls(world, 'rider'), 12, 8, 20);
  for (const u of world.units) {
    if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
  }
  arrangeOrder(world, [warden, longbow, pyre, mender, rider], warden, []);
  world.boonChoices = ['vigor', 'edge', 'aim']
    .map(id => BOONS.find(b => b.id === id));
  world.hoverCard = 1;
  world.floaters = [];
  world.particles = [];
  world.projectiles = [];

  return finish(world, {
    screen: 'boon',
    time: 9.3,
    hover: { x: 4, y: 2 },
    hasMoved: true,
    log: [
      'Ember Village — Rout all raiders.',
      'All raiders routed!',
      'Choose a boon before the bridge.',
    ],
  });
}

export function setupShot(world, shot) {
  if (shot === 'battle') return shotBattle(world);
  if (shot === 'village') return shotVillage(world);
  if (shot === 'keep') return shotKeep(world);
  if (shot === 'boon') return shotBoon(world);
  return false;
}
