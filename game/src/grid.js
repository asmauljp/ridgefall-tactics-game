// Grid math: Dijkstra movement over terrain costs, attack-range rings,
// and line-of-sight. Enemy tiles block movement entirely; ally tiles may
// be passed through but never stopped on. Rivers are walls with one door.

import { COLS, ROWS } from './config.js';
import { TERRAIN } from './maps.js';

export function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
export function manhattan(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
export function key(x, y) { return x + ',' + y; }

export function terrainAt(map, x, y) {
  if (!inBounds(x, y)) return TERRAIN['~'];
  return TERRAIN[map.rows[y][x]] || TERRAIN['.'];
}
export function terrainChar(map, x, y) {
  return inBounds(x, y) ? map.rows[y][x] : '~';
}

// Dijkstra from the unit's tile. Returns Map key -> {x, y, cost, prev}
// for every tile the unit can END its move on (including staying put).
export function reachableTiles(map, units, unit) {
  const occupied = new Map();
  for (const u of units) if (u.alive && u !== unit) occupied.set(key(u.x, u.y), u);
  const dist = new Map();
  const start = key(unit.x, unit.y);
  dist.set(start, { x: unit.x, y: unit.y, cost: 0, prev: null });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    let bestI = 0;
    for (let i = 1; i < frontier.length; i++) if (frontier[i].cost < frontier[bestI].cost) bestI = i;
    const cur = frontier.splice(bestI, 1)[0];
    const curRec = dist.get(key(cur.x, cur.y));
    if (cur.cost > curRec.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(map, nx, ny).moveCost;
      if (!isFinite(step)) continue;
      const blocker = occupied.get(key(nx, ny));
      if (blocker && blocker.side !== unit.side) continue; // enemies block
      const cost = cur.cost + step;
      if (cost > unit.def.move + (unit.moveBonus || 0)) continue;
      const k = key(nx, ny);
      const old = dist.get(k);
      if (!old || cost < old.cost) {
        dist.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot stop on an ally's tile.
  for (const [k, rec] of [...dist]) {
    const occ = occupied.get(k);
    if (occ && !(rec.x === unit.x && rec.y === unit.y)) dist.delete(k);
  }
  return dist;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let rec = reachable.get(key(x, y));
  if (!rec) return path;
  while (rec) {
    path.unshift({ x: rec.x, y: rec.y });
    rec = rec.prev ? reachable.get(rec.prev) : null;
  }
  return path;
}

// Effective range from a tile: hills extend ranged weapons by one.
export function rangeFrom(map, unit, x, y) {
  let max = unit.def.rangeMax;
  if (max > 1 && terrainChar(map, x, y) === 'H') max += 1;
  return { min: unit.def.rangeMin, max };
}

export function inRangeFrom(map, unit, x, y, tx, ty) {
  const r = rangeFrom(map, unit, x, y);
  const d = manhattan(x, y, tx, ty);
  return d >= r.min && d <= r.max;
}

// Tiles the unit could strike from where it stands (the red ring).
export function attackRing(map, unit, x, y) {
  const r = rangeFrom(map, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = manhattan(x, y, tx, ty);
    if (d >= r.min && d <= r.max) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

// Simple line of sight: forest and fort tiles between shooter and target
// do not block (arcs fly over), but the target's own forest grants evade.
// Kept as a named step so the rule is explicit, not accidental.
export function hasLineOfSight(map, ax, ay, bx, by) {
  return inBounds(ax, ay) && inBounds(bx, by);
}
