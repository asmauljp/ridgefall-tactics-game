// Enemy decision-making. Deterministic given the battle seed: every
// reachable tile is scored against every defender it could strike.
// Healers and ranged units are worth more than the wall in front of them,
// a killing blow is worth most of all, and a wounded slinger would
// rather live to shoot tomorrow.

import { reachableTiles, inRangeFrom, manhattan, key } from './grid.js';

export function planEnemyActivation(world, unit) {
  const map = world.map;
  const reach = reachableTiles(map, world.units, unit);
  const foes = world.units.filter(u => u.alive && u.side === 'player');
  if (!foes.length) return { moveTo: { x: unit.x, y: unit.y }, target: null };

  // A badly hurt slinger breaks contact instead of trading shots.
  if (unit.cls === 'slinger' && unit.hp <= unit.maxHp * 0.4) {
    let best = null, bestScore = -Infinity;
    for (const rec of reach.values()) {
      const nearest = Math.min(...foes.map(f => manhattan(rec.x, rec.y, f.x, f.y)));
      const score = nearest * 10 - rec.cost;
      if (score > bestScore) { bestScore = score; best = rec; }
    }
    return { moveTo: { x: best.x, y: best.y }, target: null, retreating: true };
  }

  let bestPlan = null;
  let bestScore = -Infinity;
  for (const rec of reach.values()) {
    for (const foe of foes) {
      if (!inRangeFrom(map, unit, rec.x, rec.y, foe.x, foe.y)) continue;
      const fc = world.forecast(unit, foe, rec.x, rec.y);
      let score = fc.dmg * (fc.hit / 100) * 4 + foe.def.value;
      if (fc.dmg >= foe.hp) score += 120;              // killing blow
      if (foe.cls === 'mender') score += 26;           // silence the healer
      if (foe.def.rangeMax > 1) score += 12;          // pin the ranged units
      score -= fc.counterDmg * 1.6;                    // respect the reply
      score -= rec.cost * 0.4;
      score += world.rng.next() * 0.01;                // seeded tie-break
      if (score > bestScore) {
        bestScore = score;
        bestPlan = { moveTo: { x: rec.x, y: rec.y }, target: foe };
      }
    }
  }
  if (bestPlan) return bestPlan;

  // Nobody in reach: close the distance to the most valuable defender,
  // preferring tiles that keep the unit out of the whole party's range.
  const priority = [...foes].sort((a, b) => b.def.value - a.def.value)[0];
  let best = null;
  bestScore = -Infinity;
  for (const rec of reach.values()) {
    const d = manhattan(rec.x, rec.y, priority.x, priority.y);
    let score = -d * 10 - rec.cost * 0.3 + world.rng.next() * 0.01;
    if (score > bestScore) { bestScore = score; best = rec; }
  }
  return { moveTo: { x: best.x, y: best.y }, target: null };
}

export { key };
