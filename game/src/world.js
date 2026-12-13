// RIDGEFALL world state: the three-map campaign, per-unit activation
// order, combat resolution with damage forecasts, boons between maps,
// floating combat text and particles. Rendering and input read this
// state; only this file (plus the shot autopilot) mutates it.

import { MAPS, TERRAIN } from './maps.js';
import { CLASSES, PARTY_ORDER, makeUnit } from './units.js';
import { reachableTiles, pathTo, inRangeFrom, terrainAt, terrainChar, manhattan, key } from './grid.js';
import { makeRng } from './random.js';
import { tileCenterX, tileCenterY } from './config.js';
import { planEnemyActivation } from './ai.js';
import { sfx } from './sound.js';

export const BOONS = [
  { id: 'vigor', title: 'Vigor of the Pass', text: '+4 max HP for the whole party, and heal 4.' },
  { id: 'edge', title: 'Sharpened Edge', text: '+1 damage for every defender.' },
  { id: 'swift', title: 'Swift Hooves', text: 'The Rider gains +1 Move and +2 Charge damage.' },
  { id: 'rest', title: 'Village Rest', text: 'The party is healed to full.' },
  { id: 'aim', title: 'True Aim', text: '+10% hit chance for the whole party.' },
];

export class World {
  constructor(seed) {
    this.seed = seed || 7;
    this.rng = makeRng(this.seed);
    this.screen = 'title';        // title | battle | boon | victory | gameover
    this.paused = false;
    this.mapIndex = 0;
    this.map = MAPS[0];
    this.units = [];
    this.party = [];              // persistent defender records
    this.round = 1;
    this.order = [];              // unit ids in activation order
    this.orderIdx = 0;
    this.active = null;
    this.phase = 'move';          // move | target | anim | enemyWait
    this.reachable = new Map();
    this.hover = { x: 3, y: 4 };
    this.cursor = { x: 3, y: 4 };
    this.forecastTarget = null;   // enemy/ally shown in the forecast panel
    this.hasMoved = false;
    this.floaters = [];           // floating combat text
    this.particles = [];
    this.projectiles = [];
    this.log = [];
    this.banner = null;           // {text, sub, t}
    this.animQueue = [];          // scheduled animation steps
    this.animTimer = 0;
    this.time = 0;
    this.boonChoices = [];
    this.mods = { dmg: 0, hit: 0, riderMove: 0, riderCharge: 0 };
    this.bestMap = 0;
    try {
      const saved = window.localStorage.getItem('ridgefall-best');
      if (saved) this.bestMap = parseInt(saved, 10) || 0;
    } catch (e) { /* storage is a nicety, never a requirement */ }
    this.resetParty();
    this.loadMap(0, true);
  }

  resetParty() {
    this.party = PARTY_ORDER.map(cls => ({
      cls, hp: CLASSES[cls].hp, maxHp: CLASSES[cls].hp,
    }));
    this.mods = { dmg: 0, hit: 0, riderMove: 0, riderCharge: 0 };
  }

  startCampaign() {
    this.rng = makeRng(this.seed);
    this.resetParty();
    this.mapIndex = 0;
    this.loadMap(0);
    this.screen = 'battle';
  }

  loadMap(index, silent) {
    this.mapIndex = index;
    this.map = MAPS[index];
    this.units = [];
    for (const rec of this.party) {
      const spot = this.map.partySpots[rec.cls];
      const u = makeUnit(rec.cls, spot[0], spot[1]);
      u.maxHp = rec.maxHp;
      u.hp = Math.min(rec.hp, rec.maxHp);
      if (rec.cls === 'rider') u.moveBonus = this.mods.riderMove;
      u.px = tileCenterX(u.x); u.py = tileCenterY(u.y);
      this.units.push(u);
    }
    for (const [cls, x, y] of this.map.enemies) {
      const u = makeUnit(cls, x, y);
      u.px = tileCenterX(u.x); u.py = tileCenterY(u.y);
      this.units.push(u);
    }
    this.round = 1;
    this.floaters = []; this.particles = []; this.projectiles = [];
    this.animQueue = []; this.forecastTarget = null; this.hasMoved = false;
    this.log = [];
    this.addLog(this.map.name + ' — ' + this.map.banner + '.');
    this.buildOrder();
    if (!silent) {
      this.banner = { text: this.map.name, sub: this.map.banner, t: 2.6 };
      this.beginActivation();
    } else {
      this.active = this.unitById(this.order[0]);
      this.refreshReachable();
    }
    if (index + 1 > this.bestMap) {
      this.bestMap = index + 1;
      try { window.localStorage.setItem('ridgefall-best', String(this.bestMap)); } catch (e) {}
    }
  }

  unitById(id) { return this.units.find(u => u.id === id) || null; }
  unitAt(x, y) { return this.units.find(u => u.alive && u.x === x && u.y === y) || null; }
  living(side) { return this.units.filter(u => u.alive && (!side || u.side === side)); }

  buildOrder() {
    // Activation order: Speed descending; defenders win ties so the
    // player opens each round, then stable by id.
    this.order = this.living()
      .sort((a, b) => (b.def.speed - a.def.speed) ||
        (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
      .map(u => u.id);
    this.orderIdx = 0;
    for (const u of this.units) u.acted = false;
  }

  refreshReachable() {
    this.reachable = this.active && this.active.side === 'player' && !this.hasMoved
      ? reachableTiles(this.map, this.units, this.active)
      : new Map();
  }

  beginActivation() {
    // Advance to the next living unit; wrap into a new round when done.
    while (this.orderIdx < this.order.length) {
      const u = this.unitById(this.order[this.orderIdx]);
      if (u && u.alive && !u.acted) break;
      this.orderIdx++;
    }
    if (this.orderIdx >= this.order.length) {
      this.round++;
      this.buildOrder();
      this.addLog('— Round ' + this.round + ' —');
      sfx.turn();
    }
    this.active = this.unitById(this.order[this.orderIdx]);
    if (!this.active) return;
    this.hasMoved = false;
    this.forecastTarget = null;
    this.cursor = { x: this.active.x, y: this.active.y };
    this.hover = { x: this.active.x, y: this.active.y };
    // Village / fort recovery at the start of activation.
    const heal = terrainAt(this.map, this.active.x, this.active.y).heal;
    if (heal > 0 && this.active.hp < this.active.maxHp) {
      const amount = Math.min(heal, this.active.maxHp - this.active.hp);
      this.active.hp += amount;
      this.addFloater(this.active, '+' + amount + ' rest', '#7fe0a8');
      this.addLog(this.active.name + ' recovers ' + amount + ' HP.');
    }
    this.refreshReachable();
    if (this.active.side === 'enemy') {
      this.phase = 'enemyWait';
      this.animTimer = 0.55;
    } else {
      this.phase = 'move';
      sfx.select();
    }
  }

  endActivation() {
    if (this.active) this.active.acted = true;
    this.forecastTarget = null;
    if (this.checkBattleEnd()) return;
    this.orderIdx++;
    this.beginActivation();
  }

  checkBattleEnd() {
    if (this.screen !== 'battle') return true;
    const foesLeft = this.living('enemy').length;
    const partyLeft = this.living('player').length;
    if (partyLeft === 0) {
      this.screen = 'gameover';
      sfx.defeat();
      return true;
    }
    if (foesLeft === 0) {
      // Carry survivors (and the fallen, at half health) to the next map.
      for (const rec of this.party) {
        const u = this.units.find(x => x.cls === rec.cls && x.side === 'player');
        rec.maxHp = u.maxHp;
        rec.hp = u.alive ? u.hp : Math.ceil(u.maxHp / 2);
      }
      if (this.mapIndex >= MAPS.length - 1) {
        this.screen = 'victory';
        sfx.fanfare();
      } else {
        const pool = [...BOONS];
        this.boonChoices = [];
        for (let i = 0; i < 3; i++) {
          this.boonChoices.push(pool.splice(this.rng.int(pool.length), 1)[0]);
        }
        this.screen = 'boon';
        sfx.boon();
      }
      return true;
    }
    return false;
  }

  chooseBoon(boon) {
    if (boon.id === 'vigor') for (const r of this.party) { r.maxHp += 4; r.hp += 4; }
    if (boon.id === 'edge') this.mods.dmg += 1;
    if (boon.id === 'swift') { this.mods.riderMove += 1; this.mods.riderCharge += 2; }
    if (boon.id === 'rest') for (const r of this.party) r.hp = r.maxHp;
    if (boon.id === 'aim') this.mods.hit += 10;
    this.screen = 'battle';
    this.loadMap(this.mapIndex + 1);
  }

  retryMap() {
    for (const rec of this.party) rec.hp = Math.max(rec.hp, Math.ceil(rec.maxHp / 2));
    this.screen = 'battle';
    this.loadMap(this.mapIndex);
  }

  // ---- combat math ----------------------------------------------------

  defenseOf(unit) {
    let def = unit.def.armor + terrainAt(this.map, unit.x, unit.y).defense;
    // Shieldwall: a living Warden beside you is a wall of his own.
    const warden = this.units.find(u => u.alive && u.cls === 'warden' &&
      u.side === unit.side && u !== unit && manhattan(u.x, u.y, unit.x, unit.y) === 1);
    if (warden) def += 2;
    return def;
  }

  forecast(attacker, defender, fromX, fromY) {
    const fx = fromX === undefined ? attacker.x : fromX;
    const fy = fromY === undefined ? attacker.y : fromY;
    const magic = attacker.cls === 'pyre';
    let dmg = attacker.def.dmg + (attacker.side === 'player' ? this.mods.dmg : 0);
    if (attacker.cls === 'rider' && attacker.movedTiles >= 4) dmg += 4 + this.mods.riderCharge;
    if (!magic) dmg -= this.defenseOf(defender);
    dmg = Math.max(1, dmg);

    let hit = 85 + (attacker.side === 'player' ? this.mods.hit : 0);
    if (terrainChar(this.map, fx, fy) === 'H') {
      hit += 10;
      if (attacker.cls === 'longbow') hit += 5; // High Ground: +15 total
    }
    hit -= terrainAt(this.map, defender.x, defender.y).evade;
    hit = Math.max(5, Math.min(100, hit));

    // Counterattack: half damage back, if the defender survives and the
    // attacker stands inside the defender's own range.
    let counterDmg = 0, counterHit = 0;
    const dist = manhattan(fx, fy, defender.x, defender.y);
    if (defender.def.dmg > 0 && dist >= defender.def.rangeMin &&
        dist <= defender.def.rangeMax && dmg < defender.hp) {
      counterDmg = Math.max(1, Math.ceil((defender.def.dmg -
        (defender.cls === 'pyre' ? 0 : attacker.def.armor)) / 2));
      counterHit = Math.max(5, 75 - terrainAt(this.map, fx, fy).evade);
    }
    return { dmg, hit, counterDmg, counterHit, magic };
  }

  addLog(text) {
    this.log.push(text);
    if (this.log.length > 30) this.log.shift();
  }

  addFloater(unit, text, color, big) {
    this.floaters.push({
      x: tileCenterX(unit.x), y: tileCenterY(unit.y) - 34,
      text, color: color || '#ffffff', t: 0, life: 1.5, big: !!big,
    });
  }

  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = this.rng.next() * Math.PI * 2;
      const v = (speed || 90) * (0.35 + this.rng.next() * 0.85);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        t: 0, life: 0.45 + this.rng.next() * 0.5, color,
        size: 2 + this.rng.next() * 3.5,
      });
    }
  }

  // Resolve one attack (and its counter) with animation steps queued.
  // opts.forceHit / opts.forceMiss exist for the deterministic shot
  // autopilot; live play always rolls the seeded rng.
  performAttack(attacker, defender, opts) {
    opts = opts || {};
    const fc = this.forecast(attacker, defender);
    attacker.lunge = 0.32;
    attacker.lungeDx = Math.sign(defender.x - attacker.x);
    attacker.lungeDy = Math.sign(defender.y - attacker.y);
    if (attacker.cls === 'longbow' || attacker.cls === 'slinger') {
      sfx.bow();
      this.projectiles.push({
        x0: tileCenterX(attacker.x), y0: tileCenterY(attacker.y) - 18,
        x1: tileCenterX(defender.x), y1: tileCenterY(defender.y) - 14,
        t: 0, dur: 0.34, kind: 'arrow',
      });
    } else if (attacker.cls === 'pyre' || attacker.cls === 'warlord') {
      sfx.fire();
      this.projectiles.push({
        x0: tileCenterX(attacker.x), y0: tileCenterY(attacker.y) - 22,
        x1: tileCenterX(defender.x), y1: tileCenterY(defender.y) - 12,
        t: 0, dur: 0.4, kind: 'ember',
      });
    } else {
      sfx.swing();
    }

    const hit = opts.forceHit ? true : opts.forceMiss ? false : this.rng.chance(fc.hit);
    if (hit) {
      this.applyDamage(defender, fc.dmg, attacker);
      this.addLog(attacker.name + ' hits ' + defender.name + ' for ' + fc.dmg + '.');
      // Emberfall: splash half damage to enemies beside the target.
      if (attacker.cls === 'pyre') {
        for (const u of this.units) {
          if (u.alive && u.side !== attacker.side && u !== defender &&
              manhattan(u.x, u.y, defender.x, defender.y) === 1) {
            const splash = Math.max(1, Math.floor(fc.dmg / 2));
            this.applyDamage(u, splash, attacker, true);
            this.addLog('Emberfall splashes ' + u.name + ' for ' + splash + '.');
          }
        }
      }
    } else {
      const cover = terrainChar(this.map, defender.x, defender.y) === 'F';
      this.addFloater(defender, cover ? 'MISS — forest cover!' : 'MISS', '#ffd97a', cover);
      this.addLog(attacker.name + ' misses ' + defender.name +
        (cover ? ' — forest cover!' : '.'));
      sfx.miss();
    }

    // Counterattack if the defender still stands and can reach back.
    if (defender.alive && fc.counterDmg > 0) {
      const cHit = opts.forceCounterHit ? true : this.rng.chance(fc.counterHit);
      if (cHit) {
        this.applyDamage(attacker, fc.counterDmg, defender, true);
        this.addLog(defender.name + ' counters for ' + fc.counterDmg + '.');
      } else {
        this.addFloater(attacker, 'counter misses', '#ffd97a');
      }
    }
  }

  applyDamage(unit, amount, source, quiet) {
    unit.hp -= amount;
    unit.flash = 0.28;
    this.addFloater(unit, '-' + amount, unit.side === 'player' ? '#ff9a8a' : '#ffe9a8', amount >= 10);
    this.burst(tileCenterX(unit.x), tileCenterY(unit.y) - 14,
      unit.side === 'player' ? '#f08a7a' : '#ffd97a', 12, 110);
    sfx.hit();
    if (unit.hp <= 0 && unit.alive) {
      unit.hp = 0;
      unit.alive = false;
      this.addFloater(unit, unit.name + ' falls!', '#ffffff', true);
      this.addLog(unit.name + ' falls!');
      this.burst(tileCenterX(unit.x), tileCenterY(unit.y) - 10, '#cfd8ea', 26, 150);
      sfx.death();
    }
  }

  performHeal(mender, ally) {
    const amount = Math.min(mender.def.heal, ally.maxHp - ally.hp);
    ally.hp += amount;
    this.addFloater(ally, '+' + amount, '#7fe0a8', true);
    this.burst(tileCenterX(ally.x), tileCenterY(ally.y) - 20, '#7fe0a8', 16, 70);
    this.addLog(mender.name + ' heals ' + ally.name + ' for ' + amount + '.');
    sfx.heal();
  }

  // ---- player actions ---------------------------------------------------

  moveActiveTo(x, y) {
    const unit = this.active;
    const rec = this.reachable.get(key(x, y));
    if (!rec) return false;
    const path = pathTo(this.reachable, x, y);
    unit.movedTiles = Math.max(0, path.length - 1);
    this.hasMoved = true;
    this.phase = 'anim';
    this.animQueue.push({ kind: 'walk', unit, path, step: 0, t: 0 });
    this.refreshReachable();
    return true;
  }

  confirmForecast() {
    const unit = this.active;
    const target = this.forecastTarget;
    if (!unit || !target) return;
    this.forecastTarget = null;
    this.phase = 'anim';
    if (unit.cls === 'mender') this.performHeal(unit, target);
    else this.performAttack(unit, target);
    this.animQueue.push({ kind: 'pause', t: 0.75, then: 'end' });
  }

  waitActive() {
    if (!this.active || this.active.side !== 'player') return;
    this.addLog(this.active.name + ' holds position.');
    this.endActivation();
  }

  // ---- enemy activation ---------------------------------------------------

  runEnemyActivation() {
    const unit = this.active;
    const plan = planEnemyActivation(this, unit);
    this.phase = 'anim';
    const reach = reachableTiles(this.map, this.units, unit);
    const path = pathTo(reach, plan.moveTo.x, plan.moveTo.y);
    unit.movedTiles = Math.max(0, path.length - 1);
    if (path.length > 1) this.animQueue.push({ kind: 'walk', unit, path, step: 0, t: 0 });
    if (plan.target) {
      this.animQueue.push({ kind: 'strike', unit, target: plan.target, t: 0 });
    } else if (plan.retreating) {
      this.addLog(unit.name + ' falls back!');
    }
    this.animQueue.push({ kind: 'pause', t: 0.6, then: 'end' });
  }

  // ---- per-frame update ---------------------------------------------------

  update(dt) {
    this.time += dt;
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    for (const f of this.floaters) { f.t += dt; f.y -= dt * 34; }
    this.floaters = this.floaters.filter(f => f.t < f.life);
    for (const p of this.particles) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
    }
    this.particles = this.particles.filter(p => p.t < p.life);
    for (const pr of this.projectiles) pr.t += dt;
    this.projectiles = this.projectiles.filter(pr => pr.t < pr.dur);
    for (const u of this.units) {
      if (u.flash > 0) u.flash -= dt;
      if (u.lunge > 0) u.lunge -= dt;
    }
    if (this.paused || this.screen !== 'battle') return;

    if (this.phase === 'enemyWait') {
      this.animTimer -= dt;
      if (this.animTimer <= 0) this.runEnemyActivation();
      return;
    }
    if (this.phase !== 'anim') return;

    const step = this.animQueue[0];
    if (!step) {
      // Animation drained: player who just moved may still act.
      if (this.active && this.active.side === 'player' && !this.active.acted) {
        this.phase = 'move';
      }
      return;
    }
    if (step.kind === 'walk') {
      step.t += dt;
      const perTile = 0.13;
      const total = (step.path.length - 1) * perTile;
      const at = Math.min(step.t, total);
      const idx = Math.min(step.path.length - 2, Math.floor(at / perTile));
      const frac = total === 0 ? 1 : (at - idx * perTile) / perTile;
      const a = step.path[Math.max(0, idx)];
      const b = step.path[Math.min(step.path.length - 1, idx + 1)];
      step.unit.px = tileCenterX(a.x) + (tileCenterX(b.x) - tileCenterX(a.x)) * frac;
      step.unit.py = tileCenterY(a.y) + (tileCenterY(b.y) - tileCenterY(a.y)) * frac;
      if (step.t >= total) {
        const dest = step.path[step.path.length - 1];
        step.unit.x = dest.x; step.unit.y = dest.y;
        step.unit.px = tileCenterX(dest.x); step.unit.py = tileCenterY(dest.y);
        this.animQueue.shift();
        sfx.moveDone();
        if (this.active && this.active.side === 'player') this.phase = 'move';
      }
    } else if (step.kind === 'strike') {
      if (step.target.alive && step.unit.alive &&
          inRangeFrom(this.map, step.unit, step.unit.x, step.unit.y, step.target.x, step.target.y)) {
        this.performAttack(step.unit, step.target);
      }
      this.animQueue.shift();
    } else if (step.kind === 'pause') {
      step.t -= dt;
      if (step.t <= 0) {
        this.animQueue.shift();
        if (step.then === 'end') this.endActivation();
      }
    }
  }
}

export { TERRAIN };
