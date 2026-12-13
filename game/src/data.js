// Emberfall Tactics — static game data: terrain, unit classes and the three campaign maps.
// Everything here is original: names, places and numbers were invented for this game.

export const COLS = 15;
export const ROWS = 10;

// Terrain table. `cost` is movement points to enter (Infinity = impassable), `def` is bonus
// defence, `avo` is bonus avoid (hit-chance reduction), `heal` restores that fraction of max
// HP at the start of the owner's phase, `range` extends a ranged unit's maximum range.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0, avo: 0, blurb: 'Open grass. No cover.' },
  '=': { name: 'Old Road', cost: 1, def: 0, avo: 0, blurb: 'Packed earth. Fast going.' },
  'F': { name: 'Pinewood', cost: 2, def: 1, avo: 20, blurb: '+1 DEF, +20 avoid. Slow to cross.' },
  'H': { name: 'High Hill', cost: 2, def: 1, avo: 10, range: 1, blurb: '+1 DEF, +10 avoid. Archers and mages reach +1 tile.' },
  '~': { name: 'River', cost: Infinity, def: 0, avo: 0, blurb: 'Too deep to ford. Use a bridge.' },
  'B': { name: 'Stone Bridge', cost: 1, def: 0, avo: 0, blurb: 'The only dry crossing.' },
  '#': { name: 'Watchfort', cost: 2, def: 2, avo: 20, heal: 0.2, blurb: '+2 DEF, +20 avoid, heals 20% each turn.' },
  'V': { name: 'Village', cost: 1, def: 1, avo: 10, heal: 0.15, blurb: '+1 DEF, +10 avoid, heals 15% each turn.' },
  'M': { name: 'Cinder Peak', cost: Infinity, def: 0, avo: 0, blurb: 'Scree and ash. Impassable.' },
  'A': { name: 'Ash Flats', cost: 1, def: 0, avo: -10, blurb: 'Exposed ash. -10 avoid: easy to hit.' },
};

// Unit classes. `range` is [min, max] attack distance in tiles (Manhattan). `weapon` drives
// the triangle sword > axe > lance > sword; `magic` ignores half of defence; `heal` is the
// amount a cleric restores instead of attacking; `antiCav` triples might against cavalry.
export const CLASSES = {
  knight:  { label: 'Knight',   weapon: 'sword', hp: 33, atk: 11, def: 8, spd: 5, move: 4, range: [1, 1], colour: '#3f6fd8', trim: '#cfe0ff' },
  lancer:  { label: 'Lancer',   weapon: 'lance', hp: 27, atk: 10, def: 6, spd: 7, move: 5, range: [1, 1], colour: '#2e9e8f', trim: '#d2fff4', antiCav: true },
  archer:  { label: 'Archer',   weapon: 'bow',   hp: 22, atk: 10, def: 4, spd: 8, move: 5, range: [2, 3], colour: '#57a047', trim: '#e4ffd8' },
  mage:    { label: 'Pyromancer', weapon: 'tome', hp: 21, atk: 13, def: 3, spd: 7, move: 5, range: [1, 2], colour: '#8a4fd0', trim: '#f0dcff', magic: true },
  cleric:  { label: 'Cleric',   weapon: 'staff', hp: 25, atk: 4,  def: 5, spd: 7, move: 5, range: [1, 2], colour: '#e8e3d5', trim: '#ffd98a', heal: 14 },
  cavalry: { label: 'Cavalry',  weapon: 'sword', hp: 28, atk: 11, def: 6, spd: 9, move: 7, range: [1, 1], colour: '#d08a2e', trim: '#ffe9c4', mounted: true },
  brigand: { label: 'Brigand',  weapon: 'axe',   hp: 26, atk: 10, def: 5, spd: 6, move: 5, range: [1, 1], colour: '#b03a3a', trim: '#ffd2c4' },
  raider:  { label: 'Ash Raider', weapon: 'lance', hp: 26, atk: 10, def: 5, spd: 8, move: 7, range: [1, 1], colour: '#a03a5a', trim: '#ffc4d8', mounted: true },
  hexer:   { label: 'Hexer',    weapon: 'tome',  hp: 20, atk: 11, def: 3, spd: 6, move: 5, range: [1, 2], colour: '#5a3a8a', trim: '#d8c4ff', magic: true },
  bowman:  { label: 'Ash Bowman', weapon: 'bow', hp: 21, atk: 9,  def: 4, spd: 7, move: 5, range: [2, 3], colour: '#8a5a2e', trim: '#ffe2b8' },
  warden:  { label: 'Gate Warden', weapon: 'axe', hp: 36, atk: 12, def: 9, spd: 4, move: 3, range: [1, 1], colour: '#6e2a2a', trim: '#ffb08a', boss: true },
  tyrant:  { label: 'Cinder Tyrant', weapon: 'tome', hp: 40, atk: 14, def: 8, spd: 8, move: 5, range: [1, 3], colour: '#3a2a4a', trim: '#ff9a5a', magic: true, boss: true },
};

// The triangle: each weapon beats the next for +2 might and +15 hit, and loses the reverse.
export const TRIANGLE = { sword: 'axe', axe: 'lance', lance: 'sword' };

// Three chapters. Maps are ROWS strings of COLS terrain characters. Rosters list
// [class, name, x, y] for the player's company and the enemy force; the last enemy of
// chapters 2 and 3 is a boss who must fall (chapter 1 is a rout).
export const CHAPTERS = [
  {
    title: 'Chapter 1 — The Ford at Larkspur',
    objective: 'Rout the brigands holding the ford',
    intro: 'Brigands have seized the Larkspur bridge and toll every cart that crosses. ' +
      'Captain Maren\'s company means to take it back before the harvest wagons arrive.',
    map: [
      '..F....~~..F...',
      '.F..H..~~....F.',
      '....F..~~.H....',
      '..V....BB....#.',
      '.F...F.~~..F...',
      '.....H.~~......',
      '..F....~~..F.H.',
      '....==.~~......',
      '.H...F.~~.V..F.',
      '...F...~~....F.',
    ],
    party: [
      ['knight', 'Maren', 1, 4], ['lancer', 'Tomas', 1, 5], ['archer', 'Wren', 0, 3],
      ['mage', 'Sable', 0, 6], ['cleric', 'Odile', 0, 4], ['cavalry', 'Bram', 1, 6],
    ],
    foes: [
      ['brigand', 'Hob', 8, 3], ['brigand', 'Rusk', 9, 5], ['bowman', 'Pell', 10, 2],
      ['brigand', 'Dagg', 11, 4], ['raider', 'Vex', 12, 6], ['hexer', 'Mora', 12, 3],
      ['brigand', 'Skarn', 12, 4],
    ],
  },
  {
    title: 'Chapter 2 — Ashes over the Watchfort',
    objective: 'Defeat the Gate Warden',
    intro: 'The old watchfort above the ash flats flies a black banner now. Its warden ' +
      'holds the gate road, and no supply train passes while he stands.',
    map: [
      'M..F...AA...F..',
      '..F....AA.H....',
      '....H.AA...F.#.',
      '.V....AA..F....',
      '..F...AA....H..',
      '.....AAA..F....',
      '.H...AA......V.',
      '...F.AA..F..F..',
      '..F..AA....H...',
      '....AA..F...M..',
    ],
    party: [
      ['knight', 'Maren', 1, 4], ['lancer', 'Tomas', 2, 5], ['archer', 'Wren', 0, 3],
      ['mage', 'Sable', 1, 6], ['cleric', 'Odile', 0, 5], ['cavalry', 'Bram', 2, 3],
    ],
    foes: [
      ['brigand', 'Hob II', 8, 3], ['bowman', 'Pell II', 10, 2], ['raider', 'Vex II', 9, 6],
      ['hexer', 'Mora II', 11, 4], ['brigand', 'Dagg II', 10, 5], ['raider', 'Kett', 12, 7],
      ['bowman', 'Ilsa', 12, 2], ['warden', 'Gate Warden', 12, 4],
    ],
  },
  {
    title: 'Chapter 3 — The Cinder Throne',
    objective: 'Defeat the Cinder Tyrant',
    intro: 'Beyond the flats the ash deepens and the peaks smoke. The Cinder Tyrant ' +
      'waits on his throne of slag, and the vale will not breathe free until he falls.',
    map: [
      'M.M..AA..M..#..',
      '..F.AAAA....F..',
      '.H..AA..H..AA..',
      '...AAAA..F.AA..',
      '.V.AA..##..AA#.',
      '..FAA..##..AA..',
      '...AAAA..F.AA..',
      '.H..AA..H..AA..',
      '..F.AAAA....F..',
      'M.M..AA..M..#..',
    ],
    party: [
      ['knight', 'Maren', 1, 4], ['lancer', 'Tomas', 2, 5], ['archer', 'Wren', 0, 3],
      ['mage', 'Sable', 1, 6], ['cleric', 'Odile', 0, 5], ['cavalry', 'Bram', 2, 3],
    ],
    foes: [
      ['raider', 'Kett II', 8, 2], ['hexer', 'Mora III', 9, 4], ['brigand', 'Skarn II', 8, 6],
      ['bowman', 'Ilsa II', 11, 2], ['raider', 'Vex III', 10, 7], ['warden', 'Gate Warden', 11, 5],
      ['hexer', 'Nix', 12, 7], ['tyrant', 'Cinder Tyrant', 12, 4],
    ],
  },
];

export const HOW_TO = [
  'Click a blue unit: blue tiles are where it can move, red tiles are its weapon range.',
  'Click a blue tile to move, then click a red enemy to attack (hover shows the forecast),',
  'or press Wait. Clerics click a wounded ally to heal instead.',
  'Forest and forts blunt attacks; hills extend archer and mage range; rivers and peaks',
  'cannot be crossed. Faster units strike twice. Defenders counterattack if in range.',
  'Keys: arrows/WASD cursor · Enter select · Tab next unit · E end turn · Esc cancel · H help',
];
