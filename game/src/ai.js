// Emberfall Tactics — enemy AI. Each foe scores every tile it can reach by the best
// attack (or, for a hexer with no shot, the approach) it could make from there, then
// the main loop animates the chosen move and strike. Bosses hold their ground until
// a hero comes within reach, so the fort and throne fights happen on their doorstep.
import { dist, forecast, reachable, targetsFrom, terrainAt } from './engine.js';

function attackValue(state, foe, target, x, y) {
  const f = forecast(state, foe, target, x, y);
  const expected = f.att.dmg * f.attStrikes * (f.att.hit / 100);
  let value = expected * 10;
  if (expected >= target.hp) value += 400;                 // secure the kill
  value += (target.maxHp - target.hp) * 1.5;               // finish the wounded
  if (target.heal) value += 60;                            // hunt the cleric
  if (target.cls === 'mage' || target.cls === 'archer') value += 35;
  if (f.def) value -= f.def.dmg * f.defStrikes * (f.def.hit / 100) * 7; // fear the counter
  value += terrainAt(state, x, y).def * 12 + terrainAt(state, x, y).avo * 0.4; // take cover
  return value;
}

/**
 * Plan one foe's activation: { path, target } where target may be null (just advance).
 * Returns null when the foe should stay put (a boss with nobody in reach).
 */
export function planFoe(state, foe) {
  const reach = reachable(state, foe);
  const heroes = state.units.filter((u) => u.alive && u.side === 'player');
  if (!heroes.length) return null;
  let best = null;
  for (const tile of reach.values()) {
    const targets = targetsFrom(state, foe, tile.x, tile.y);
    for (const target of targets) {
      const value = attackValue(state, foe, target, tile.x, tile.y) - tile.cost;
      if (!best || value > best.value) best = { value, x: tile.x, y: tile.y, target };
    }
  }
  if (best && best.value > -50) return best;
  if (foe.boss) return null; // bosses wait on their ground
  // No shot anywhere: advance toward the nearest hero, preferring cover on the way.
  let advance = null;
  for (const tile of reach.values()) {
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    const value = -nearest * 10 + terrainAt(state, tile.x, tile.y).def * 6
      + terrainAt(state, tile.x, tile.y).avo * 0.2 - tile.cost * 0.1;
    if (!advance || value > advance.value) advance = { value, x: tile.x, y: tile.y, target: null };
  }
  // Already as close as it gets and still no target: hold position rather than shuffle.
  if (advance && advance.x === foe.x && advance.y === foe.y) return null;
  return advance;
}

/** Order foes act in: fastest first, matching the turn-order strip. */
export function foeOrder(state) {
  return state.units
    .filter((u) => u.alive && u.side === 'enemy' && !u.acted)
    .sort((a, b) => b.spd - a.spd || a.id - b.id);
}

export { dist };
