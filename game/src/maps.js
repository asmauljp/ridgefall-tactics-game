// The three campaign maps. Terrain legend:
//   . grass    F forest (+20% evade, move cost 2)
//   H hill (+10% hit, +1 ranged range, move cost 2)
//   ~ river (impassable)    = bridge (the only crossing)
//   V village (heal 5)      T fort (+2 defense, heal 5)
// Each map ends: rout the raiders, hold the bridge, break the warlord.

export const TERRAIN = {
  '.': { name: 'Grass', moveCost: 1, evade: 0, defense: 0, heal: 0,
         note: 'Open ground. No bonus, no cover.' },
  'F': { name: 'Forest', moveCost: 2, evade: 20, defense: 0, heal: 0,
         note: 'Forest: +20% evade, move cost 2' },
  'H': { name: 'Hill', moveCost: 2, evade: 0, defense: 0, heal: 0,
         note: 'Hill: +10% hit, +1 range for ranged, move cost 2' },
  '~': { name: 'River', moveCost: Infinity, evade: 0, defense: 0, heal: 0,
         note: 'River: impassable. Cross at the bridge.' },
  '=': { name: 'Bridge', moveCost: 1, evade: 0, defense: 0, heal: 0,
         note: 'Bridge: the only way across. Hold it.' },
  'V': { name: 'Village', moveCost: 1, evade: 0, defense: 0, heal: 5,
         note: 'Village: heal 5 at the start of activation' },
  'T': { name: 'Fort', moveCost: 1, evade: 0, defense: 2, heal: 5,
         note: 'Fort: +2 defense, heal 5 at activation start' },
};

export const MAPS = [
  {
    name: 'Ember Village',
    objective: 'Map 1/3 — Rout all raiders',
    banner: 'Rout all raiders',
    rows: [
      '..F....HH..F..',
      '.F..V....F..H.',
      '....V..F......',
      '..H.V.....FF..',
      '.....F........',
      '.F....V...H.F.',
      '....V....F....',
      '..F.....H...F.',
      '.....F....F...',
    ],
    party: [[1, 2], [0, 4], [1, 6], [0, 3], [2, 4]],
    // party order: warden, longbow, pyre, mender, rider -> remapped below
    partySpots: { warden: [3, 4], longbow: [1, 2], pyre: [1, 6], mender: [2, 3], rider: [2, 5] },
    enemies: [
      ['raider', 10, 2], ['raider', 11, 4], ['raider', 10, 6],
      ['raider', 12, 3], ['slinger', 12, 5], ['raider', 9, 4],
    ],
  },
  {
    name: 'The Bridge at Ridgefall',
    objective: 'Map 2/3 — Hold the bridge',
    banner: 'Hold the bridge',
    rows: [
      '..F...H~..F...',
      '.H.....~.F..H.',
      '...F.H.~....F.',
      '..H....~..F...',
      '....F..=..H...',
      '.F.....=...F..',
      '...H...~.H....',
      '..F..H.~...F..',
      '....F..~..F...',
    ],
    partySpots: { warden: [5, 4], longbow: [4, 2], pyre: [3, 6], mender: [3, 4], rider: [4, 6] },
    enemies: [
      ['brute', 7, 4], ['brute', 9, 5], ['raider', 9, 3], ['raider', 10, 6],
      ['slinger', 9, 2], ['slinger', 11, 4], ['raider', 11, 7], ['raider', 12, 2],
    ],
  },
  {
    name: 'The Taken Keep',
    objective: 'Map 3/3 — Defeat the Warlord',
    banner: 'Defeat the Warlord',
    rows: [
      '..F....HH.TT..',
      '.H..F.....TT..',
      '....F..F......',
      '..F.....H..F..',
      '.....F.....T..',
      '.F....H.......',
      '...F.....F.H..',
      '..H...F....TT.',
      '....F.....TT..',
    ],
    partySpots: { warden: [3, 4], longbow: [1, 2], pyre: [1, 6], mender: [2, 4], rider: [2, 7] },
    enemies: [
      ['warlord', 11, 4], ['brute', 10, 4], ['raider', 9, 2], ['raider', 9, 6],
      ['slinger', 12, 2], ['slinger', 12, 6], ['raider', 10, 7],
    ],
  },
];
