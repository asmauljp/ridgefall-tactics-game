// Unit class definitions. Five defenders hold the pass; four raider
// classes try to take it. Each class has a distinct silhouette (drawn in
// render.js), a clear battlefield job, and one named ability so that
// positioning and combos matter more than raw numbers.

export const CLASSES = {
  warden: {
    name: 'Warden', short: 'Warden', side: 'player',
    hp: 30, move: 4, rangeMin: 1, rangeMax: 1, dmg: 8, armor: 2, speed: 5,
    ability: 'Shieldwall', abilityText: 'Adjacent allies +2 defense',
    blurb: 'Tower shield and oath-blade. The wall the pass leans on.',
    value: 12,
  },
  longbow: {
    name: 'Longbow', short: 'Bow', side: 'player',
    hp: 18, move: 4, rangeMin: 2, rangeMax: 3, dmg: 9, armor: 0, speed: 8,
    ability: 'High Ground', abilityText: '+15% hit when shooting from a hill',
    blurb: 'Hooded archer. Deadly at range, fragile up close.',
    value: 22,
  },
  pyre: {
    name: 'Pyre Mage', short: 'Mage', side: 'player',
    hp: 16, move: 4, rangeMin: 1, rangeMax: 2, dmg: 10, armor: 0, speed: 6,
    ability: 'Emberfall', abilityText: 'Magic ignores armor; 50% splash beside target',
    blurb: 'Pointed hat, ember staff. Armor means nothing to fire.',
    value: 24,
  },
  mender: {
    name: 'Mender', short: 'Mend', side: 'player',
    hp: 18, move: 4, rangeMin: 1, rangeMax: 2, dmg: 0, armor: 0, speed: 6,
    heal: 10,
    ability: 'Field Dressing', abilityText: 'Heal an ally for 10 (range 1-2)',
    blurb: 'White robe, lantern cross. Keeps the line standing.',
    value: 30,
  },
  rider: {
    name: 'Rider', short: 'Rider', side: 'player',
    hp: 24, move: 7, rangeMin: 1, rangeMax: 1, dmg: 7, armor: 1, speed: 9,
    ability: 'Charge', abilityText: '+4 damage after moving 4+ tiles',
    blurb: 'Horse and lance. First to act, first to the breach.',
    value: 16,
  },
  raider: {
    name: 'Raider', short: 'Raid', side: 'enemy',
    hp: 20, move: 4, rangeMin: 1, rangeMax: 1, dmg: 7, armor: 0, speed: 7,
    ability: 'Axe Work', abilityText: 'No tricks. Just the axe.',
    blurb: 'Axe and looted mail, hungry for the village stores.',
    value: 10,
  },
  slinger: {
    name: 'Slinger', short: 'Sling', side: 'enemy',
    hp: 14, move: 4, rangeMin: 2, rangeMax: 3, dmg: 6, armor: 0, speed: 8,
    ability: 'Skirmish', abilityText: 'Falls back when badly hurt',
    blurb: 'Stones from the treeline, gone before you close in.',
    value: 14,
  },
  brute: {
    name: 'Brute', short: 'Brute', side: 'enemy',
    hp: 38, move: 3, rangeMin: 1, rangeMax: 1, dmg: 11, armor: 3, speed: 3,
    ability: 'Iron Hide', abilityText: 'Armor 3 shrugs off physical hits',
    blurb: 'A door with arms. Slow, armored, and in the way.',
    value: 18,
  },
  warlord: {
    name: 'Warlord', short: 'Lord', side: 'enemy',
    hp: 55, move: 4, rangeMin: 1, rangeMax: 2, dmg: 12, armor: 2, speed: 6,
    ability: 'Dread Banner', abilityText: 'Boss of the keep. Bring him down.',
    blurb: 'He took the keep at dusk. Take it back by dawn.',
    value: 40,
  },
};

export const PARTY_ORDER = ['warden', 'longbow', 'pyre', 'mender', 'rider'];

let nextUnitId = 1;

export function makeUnit(classKey, x, y) {
  const def = CLASSES[classKey];
  return {
    id: nextUnitId++,
    cls: classKey,
    def,
    name: def.name,
    side: def.side,
    x, y,
    hp: def.hp,
    maxHp: def.hp,
    alive: true,
    acted: false,
    movedTiles: 0,
    // pixel position for animation (tile center), eased toward x/y
    px: 0, py: 0,
    flash: 0,          // white hit-flash timer
    lunge: 0,          // attack lunge timer
    lungeDx: 0, lungeDy: 0,
    bobPhase: (nextUnitId * 1.37) % 6.28,
  };
}
