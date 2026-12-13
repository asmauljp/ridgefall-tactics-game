// Seeded randomness. The whole game (combat rolls, AI tie-breaks,
// screenshot autopilot) draws from mulberry32 streams so a given seed
// always replays the same battle. Nothing here touches the clock.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(this.next() * n); },
    range(lo, hi) { return lo + this.next() * (hi - lo); },
    pick(list) { return list[this.int(list.length)]; },
    chance(pct) { return this.next() * 100 < pct; },
  };
}

// Stable per-tile hash for decoration (grass tufts, tree placement).
// Same tile -> same decoration on every frame and every machine.
export function tileHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 974634211) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
