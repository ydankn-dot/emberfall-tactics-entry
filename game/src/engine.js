// Emberfall Tactics — rules engine: state, movement, combat forecasts and resolution.
// Pure logic with a seeded RNG, so a staged screenshot scene is the same frame every time
// and the headless self-test can replay a whole battle deterministically.
import { CHAPTERS, CLASSES, COLS, ROWS, TERRAIN, TRIANGLE } from './data.js';

let nextId = 1;

export function makeUnit(cls, name, side, x, y, levelBonus = 0) {
  const c = CLASSES[cls];
  const b = levelBonus;
  return {
    id: nextId++, cls, name, side, x, y,
    label: c.label, weapon: c.weapon, colour: c.colour, trim: c.trim,
    maxHp: c.hp + b * 3, hp: c.hp + b * 3,
    atk: c.atk + b, def: c.def + Math.floor(b / 2), spd: c.spd + Math.floor(b / 2),
    move: c.move, range: [...c.range], magic: !!c.magic, heal: c.heal || 0,
    mounted: !!c.mounted, antiCav: !!c.antiCav, boss: !!c.boss,
    lvl: 1 + b, xp: 0, acted: false, alive: true,
  };
}

/** A fresh battle state for a chapter. `party` carries surviving heroes between chapters. */
export function createState(chapterIndex, seed = 20261214, party = null) {
  const ch = CHAPTERS[chapterIndex];
  const units = [];
  ch.party.forEach(([cls, name, x, y], i) => {
    const carried = party && party[i];
    const u = makeUnit(cls, name, 'player', x, y, carried ? carried.lvl - 1 : chapterIndex);
    if (carried) { u.xp = carried.xp; }
    units.push(u);
  });
  ch.foes.forEach(([cls, name, x, y]) => {
    units.push(makeUnit(cls, name, 'enemy', x, y, 0));
  });
  return {
    chapter: chapterIndex, title: ch.title, objective: ch.objective, intro: ch.intro,
    map: ch.map, units, turn: 1, phase: 'player', rngState: seed >>> 0,
    log: [ch.objective + '.'], score: 0, kills: 0, over: null,
  };
}

export function rng(state) {
  // mulberry32 — small, fast, deterministic.
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (state, x, y) => TERRAIN[state.map[y][x]];
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Effective [min, max] range: standing on a hill stretches a ranged weapon by one tile. */
export function rangeOf(state, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = unit.range;
  const bonus = hi > 1 && terrainAt(state, x, y).range ? terrainAt(state, x, y).range : 0;
  return [lo, hi + bonus];
}

/**
 * Dijkstra over terrain costs. Returns a Map "x,y" -> {x, y, cost, from} of every tile the
 * unit can end its move on (its own tile included at cost 0). Allies may be passed through
 * but not stopped on; enemies block entirely; mounted units pay extra in pinewood.
 */
export function reachable(state, unit) {
  const key = (x, y) => x + ',' + y;
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (!Number.isFinite(t.cost)) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.side !== unit.side) continue;
      let step = t.cost;
      if (unit.mounted && state.map[y][x] === 'F') step += 1;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const prev = best.get(key(x, y));
      if (!prev || cost < prev.cost) {
        best.set(key(x, y), { x, y, cost, from: key(cur.x, cur.y) });
        frontier.push({ x, y, cost });
      }
    }
  }
  for (const [k, v] of best) {
    const occ = unitAt(state, v.x, v.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

/** The tile-by-tile path to a reachable tile, for the movement animation. */
export function pathTo(reach, x, y) {
  const path = [];
  let node = reach.get(x + ',' + y);
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.from ? reach.get(node.from) : null;
  }
  return path;
}

/** Every tile a unit could strike from (x, y): the red range ring. */
export function rangeTiles(state, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = rangeOf(state, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

function triangleBonus(att, def) {
  if (TRIANGLE[att.weapon] === def.weapon) return 1;
  if (TRIANGLE[def.weapon] === att.weapon) return -1;
  return 0;
}

/**
 * One strike's numbers: damage, hit chance and crit chance for `att` hitting `def`
 * while standing on (ax, ay). Terrain defence/avoid, the weapon triangle, anti-cavalry
 * lances and magic piercing half of defence all fold in here — the forecast panel and
 * the real resolution read the same numbers, so what you see is what you roll.
 */
export function strike(state, att, def, ax = att.x, ay = att.y) {
  const tri = triangleBonus(att, def);
  let might = att.atk + tri * 2;
  if (att.antiCav && def.mounted) might += 6;
  const guard = def.def + terrainAt(state, def.x, def.y).def;
  const effectiveGuard = att.magic ? Math.floor(guard / 2) : guard;
  const dmg = Math.max(0, might - effectiveGuard);
  const hit = Math.max(5, Math.min(100,
    88 + att.spd * 2 - def.spd * 2 + tri * 15 - terrainAt(state, def.x, def.y).avo));
  const crit = Math.max(0, Math.min(40, 5 + (att.spd - def.spd) * 2));
  return { dmg, hit, crit, tri };
}

export const doubles = (att, def) => att.spd >= def.spd + 4;

/** Full exchange forecast: attacker strikes, defender counters if able, faster side doubles. */
export function forecast(state, att, def, ax = att.x, ay = att.y) {
  const a = strike(state, att, def, ax, ay);
  const [lo, hi] = rangeOf(state, def);
  const d = Math.abs(def.x - ax) + Math.abs(def.y - ay);
  const canCounter = def.alive && !def.heal && d >= lo && d <= hi;
  const c = canCounter ? strike(state, def, att) : null;
  return {
    att: a, attStrikes: doubles(att, def) ? 2 : 1,
    def: c, defStrikes: c && doubles(def, att) ? 2 : (c ? 1 : 0),
  };
}

/** Targets `unit` could attack (or, for a cleric, heal) standing on (x, y). */
export function targetsFrom(state, unit, x = unit.x, y = unit.y) {
  const [lo, hi] = rangeOf(state, unit, x, y);
  return state.units.filter((u) => {
    if (!u.alive || u.id === unit.id) return false;
    const d = Math.abs(u.x - x) + Math.abs(u.y - y);
    if (d < lo || d > hi) return false;
    return unit.heal ? (u.side === unit.side && u.hp < u.maxHp) : u.side !== unit.side;
  });
}

function gainXp(state, unit, amount, events) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.lvl += 1;
    unit.maxHp += 3; unit.hp = Math.min(unit.maxHp, unit.hp + 3);
    unit.atk += 1; unit.def += unit.lvl % 2 ? 1 : 0; unit.spd += unit.lvl % 2 ? 0 : 1;
    events.push({ type: 'levelup', unit });
    state.log.push(unit.name + ' reached level ' + unit.lvl + '!');
  }
}

function oneStrike(state, att, def, events) {
  if (!att.alive || !def.alive) return;
  const s = strike(state, att, def);
  const roll = rng(state) * 100;
  if (roll > s.hit) {
    events.push({ type: 'miss', att, def });
    state.log.push(att.name + ' missed ' + def.name + '.');
    return;
  }
  const crit = rng(state) * 100 < s.crit;
  const dmg = crit ? s.dmg * 3 : s.dmg;
  def.hp = Math.max(0, def.hp - dmg);
  events.push({ type: 'hit', att, def, dmg, crit });
  state.log.push(att.name + ' hit ' + def.name + ' for ' + dmg + (crit ? ' (critical!)' : '') + '.');
  if (def.hp <= 0) {
    def.alive = false;
    events.push({ type: 'death', unit: def });
    state.log.push(def.name + ' has fallen.');
    if (att.side === 'player') { state.kills += 1; state.score += def.boss ? 500 : 100; }
    gainXp(state, att, def.boss ? 80 : 45, events);
  } else {
    gainXp(state, att, 12, events);
  }
}

/**
 * Resolve an attack (or a cleric's heal) and return the event list the animator plays:
 * hit/miss/death/levelup in order. Marks the attacker as acted and checks for the end.
 */
export function resolveAction(state, att, def) {
  const events = [];
  att.acted = true;
  if (att.heal) {
    const amount = Math.min(att.heal, def.maxHp - def.hp);
    def.hp += amount;
    events.push({ type: 'heal', att, def, dmg: amount });
    state.log.push(att.name + ' healed ' + def.name + ' for ' + amount + '.');
    gainXp(state, att, 20, events);
  } else {
    const f = forecast(state, att, def);
    oneStrike(state, att, def, events);
    if (f.def && def.alive && att.alive) oneStrike(state, def, att, events);
    if (f.attStrikes === 2 && att.alive && def.alive) oneStrike(state, att, def, events);
    if (f.defStrikes === 2 && def.alive && att.alive) oneStrike(state, def, att, events);
  }
  checkEnd(state);
  return events;
}

/** Win = boss slain (or rout on chapter 1); lose = the whole company fallen. */
export function checkEnd(state) {
  if (state.over) return state.over;
  const partyAlive = state.units.some((u) => u.alive && u.side === 'player');
  const foes = state.units.filter((u) => u.alive && u.side === 'enemy');
  // Chapter 2 ends when the Gate Warden falls; chapter 3 when the Cinder Tyrant
  // falls (the second warden there is a miniboss, not a second win condition).
  const bossAlive = state.chapter === 2
    ? foes.some((u) => u.cls === 'tyrant')
    : foes.some((u) => u.boss);
  if (!partyAlive) state.over = 'defeat';
  else if (state.chapter === 0 && foes.length === 0) state.over = 'victory';
  else if (state.chapter > 0 && !bossAlive) state.over = 'victory';
  if (state.over === 'victory') {
    state.score += Math.max(0, 600 - state.turn * 40)
      + state.units.filter((u) => u.alive && u.side === 'player').length * 50;
  }
  return state.over;
}

/** Start a side's phase: refresh its units and apply fort/village healing. */
export function beginPhase(state, side) {
  state.phase = side;
  for (const u of state.units) {
    if (!u.alive || u.side !== side) continue;
    u.acted = false;
    const heal = terrainAt(state, u.x, u.y).heal;
    if (heal && u.hp < u.maxHp) {
      const amount = Math.min(u.maxHp - u.hp, Math.ceil(u.maxHp * heal));
      u.hp += amount;
      state.log.push(u.name + ' recovered ' + amount + ' HP on the ' + terrainAt(state, u.x, u.y).name + '.');
    }
  }
  if (side === 'player') state.turn += 0; // turn increments when the enemy phase ends
}

export function endPlayerPhase(state) {
  beginPhase(state, 'enemy');
}

export function endEnemyPhase(state) {
  state.turn += 1;
  beginPhase(state, 'player');
}

/** Turn-order strip data: every living unit, fastest first, with acted flags. */
export function initiative(state) {
  return state.units.filter((u) => u.alive)
    .slice().sort((a, b) => b.spd - a.spd || a.id - b.id);
}
