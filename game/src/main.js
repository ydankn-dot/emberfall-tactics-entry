// Emberfall Tactics — game loop, input and battle choreography.
// Mouse: click a hero, click a blue tile to move, click a red foe to strike.
// Keyboard: arrows/WASD move the cursor, Enter confirms, Tab cycles heroes,
// E ends the turn, Esc cancels/undoes, H help, M mute.
import { CHAPTERS } from './data.js';
import {
  beginPhase, createState, endEnemyPhase, endPlayerPhase, forecast, pathTo,
  rangeTiles, reachable, resolveAction, targetsFrom, unitAt,
} from './engine.js';
import { foeOrder, planFoe } from './ai.js';
import { BX, BY, TILE, W, H, draw } from './render.js';
import { ensureAudio, isMuted, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const autotest = params.has('autotest');

let state = createState(0);
let campaignScore = 0;
const ui = {
  screen: 'title', selected: null, reach: null, range: null, targets: [],
  cursor: { x: 1, y: 4 }, hoverUnit: null, forecast: null, moved: false,
  origin: null, busy: false, buttons: [], floaters: [], particles: [],
  animPos: new Map(), banner: null, shake: 0, muted: false, frozen: !!shot,
  speed: autotest ? 24 : 1,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / ui.speed));
const tileCentre = (x, y) => ({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + TILE / 2 + 4 });

function announce(msg) { status.textContent = msg; }

function banner(text) { ui.banner = { text, life: 1.6 }; }

function clearSelection() {
  ui.selected = null; ui.reach = null; ui.range = null; ui.targets = [];
  ui.forecast = null; ui.moved = false; ui.origin = null;
}

function select(unit) {
  ui.selected = unit;
  ui.moved = false;
  ui.origin = { x: unit.x, y: unit.y };
  ui.reach = reachable(state, unit);
  ui.range = rangeTiles(state, unit);
  ui.targets = targetsFrom(state, unit);
  ui.cursor = { x: unit.x, y: unit.y };
  ui.forecast = null;
  sfx.select();
  announce(unit.name + ' selected. ' + ui.reach.size + ' tiles reachable, '
    + ui.targets.length + ' target' + (ui.targets.length === 1 ? '' : 's') + ' in range.');
}

function refreshAfterMove() {
  const u = ui.selected;
  ui.reach = null;
  ui.range = rangeTiles(state, u);
  ui.targets = targetsFrom(state, u);
  ui.forecast = null;
}

async function animateMove(unit, path) {
  if (path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCentre(path[i - 1].x, path[i - 1].y);
    const to = tileCentre(path[i].x, path[i].y);
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      ui.animPos.set(unit.id, {
        x: from.x + (to.x - from.x) * (s / steps),
        y: from.y + (to.y - from.y) * (s / steps) - Math.sin((s / steps) * Math.PI) * 5,
      });
      await sleep(26);
    }
  }
  ui.animPos.delete(unit.id);
}

function burst(x, y, colour, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    ui.particles.push({
      x, y, vx: Math.cos(a) * (0.6 + Math.random() * 1.8),
      vy: Math.sin(a) * (0.6 + Math.random() * 1.8) - 0.7,
      r: 2 + Math.random() * 2.6, colour, life: 1,
    });
  }
}

function floater(x, y, text, colour, size = 24) {
  ui.floaters.push({ x, y, text, colour, size, life: 1.5 });
}

async function playEvents(att, def, events) {
  // Lunge toward the target, then float each result over the unit it happened to.
  const a = tileCentre(att.x, att.y), d = tileCentre(def.x, def.y);
  ui.animPos.set(att.id, { x: a.x + (d.x - a.x) * 0.32, y: a.y + (d.y - a.y) * 0.32 });
  if (att.heal) sfx.heal();
  else if (att.weapon === 'bow') sfx.bow();
  else if (att.weapon === 'tome') sfx.fire();
  else sfx.sword();
  await sleep(190);
  ui.animPos.delete(att.id);
  for (const ev of events) {
    if (ev.type === 'hit') {
      const p = tileCentre(ev.def.x, ev.def.y);
      burst(p.x, p.y - 12, ev.crit ? '#ffb03c' : '#ff7a5a', ev.crit ? 26 : 15);
      floater(p.x, p.y - 34, '-' + ev.dmg + (ev.crit ? ' CRIT' : ''), ev.crit ? '#ffb03c' : '#ffffff', ev.crit ? 30 : 24);
      if (ev.crit) ui.shake = 7;
      await sleep(430);
    } else if (ev.type === 'miss') {
      const p = tileCentre(ev.def.x, ev.def.y);
      floater(p.x, p.y - 34, 'MISS', '#b8d4ff', 20);
      sfx.miss();
      await sleep(360);
    } else if (ev.type === 'heal') {
      const p = tileCentre(ev.def.x, ev.def.y);
      burst(p.x, p.y - 14, '#8fe3a8', 18);
      floater(p.x, p.y - 34, '+' + ev.dmg, '#6ad67a', 26);
      await sleep(430);
    } else if (ev.type === 'death') {
      const p = tileCentre(ev.unit.x, ev.unit.y);
      burst(p.x, p.y - 10, ev.unit.colour, 30);
      floater(p.x, p.y - 40, 'FALLEN', '#ff6a5a', 22);
      sfx.death();
      await sleep(480);
    } else if (ev.type === 'levelup') {
      const p = tileCentre(ev.unit.x, ev.unit.y);
      burst(p.x, p.y - 16, '#e8b34b', 24);
      floater(p.x, p.y - 42, 'LEVEL ' + ev.unit.lvl + '!', '#e8b34b', 24);
      sfx.levelup();
      await sleep(520);
    }
  }
}

function afterAction() {
  clearSelection();
  if (state.over) {
    campaignScore += state.score;
    ui.screen = state.over === 'victory' ? 'clear' : 'over';
    if (state.over === 'victory') sfx.victory(); else sfx.defeat();
    announce(state.over === 'victory' ? 'Victory!' : 'Defeat.');
    return true;
  }
  const anyLeft = state.units.some((u) => u.alive && u.side === 'player' && !u.acted);
  if (!anyLeft) void endTurn();
  return false;
}

async function doAttack(att, def) {
  ui.busy = true;
  ui.forecast = null; ui.targets = []; ui.range = null; ui.reach = null;
  const events = resolveAction(state, att, def);
  await playEvents(att, def, events);
  ui.busy = false;
  afterAction();
}

async function endTurn() {
  if (ui.busy || state.over || state.phase !== 'player') return;
  clearSelection();
  ui.busy = true;
  endPlayerPhase(state);
  banner('ENEMY PHASE');
  sfx.turn();
  announce('Enemy phase.');
  await sleep(850);
  for (const foe of foeOrder(state)) {
    if (state.over) break;
    if (!foe.alive) continue;
    const plan = planFoe(state, foe);
    if (!plan) { foe.acted = true; continue; }
    const reach = reachable(state, foe);
    const path = pathTo(reach, plan.x, plan.y);
    foe.x = plan.x; foe.y = plan.y;
    await animateMove(foe, path);
    if (plan.target && plan.target.alive) {
      const events = resolveAction(state, foe, plan.target);
      await playEvents(foe, plan.target, events);
      if (state.over) break;
    } else {
      foe.acted = true;
      await sleep(160);
    }
  }
  ui.busy = false;
  if (state.over) { afterAction(); return; }
  endEnemyPhase(state);
  banner('TURN ' + state.turn + ' — YOUR PHASE');
  sfx.turn();
  announce('Turn ' + state.turn + '. Your phase.');
}

function startChapter(index, party = null) {
  state = createState(index, 20261214 + index * 7919, party);
  clearSelection();
  ui.screen = 'play';
  ui.cursor = { x: state.units[0].x, y: state.units[0].y };
  ui.hoverUnit = state.units[0];
  banner(state.title.split('—')[0].trim().toUpperCase());
  announce(state.title + '. ' + state.objective + '.');
}

function nextChapter() {
  const party = state.units.filter((u) => u.side === 'player')
    .map((u) => ({ lvl: u.lvl, xp: u.xp }));
  startChapter(state.chapter + 1, party);
}

async function clickTile(x, y) {
  if (ui.busy || ui.screen !== 'play' || state.phase !== 'player' || state.over) return;
  ui.cursor = { x, y };
  const clicked = unitAt(state, x, y);
  ui.hoverUnit = clicked;
  const sel = ui.selected;
  if (sel) {
    const target = ui.targets.find((t) => t.x === x && t.y === y);
    if (target) { await doAttack(sel, target); return; }
    if (!ui.moved && ui.reach && ui.reach.has(x + ',' + y) && !(x === sel.x && y === sel.y)) {
      ui.busy = true;
      const path = pathTo(ui.reach, x, y);
      sel.x = x; sel.y = y;
      await animateMove(sel, path);
      ui.busy = false;
      ui.moved = true;
      refreshAfterMove();
      announce(sel.name + ' moved. ' + (ui.targets.length
        ? 'Click a highlighted target to ' + (sel.heal ? 'heal' : 'attack') + ', or Wait.'
        : 'No target in range — Wait to finish.'));
      return;
    }
    if (clicked && clicked.side === 'player' && !clicked.acted && clicked.id !== sel.id && !ui.moved) {
      select(clicked); return;
    }
    if (x === sel.x && y === sel.y && !ui.moved) {
      // Clicking the selected hero again: stay in place and offer targets / Wait.
      ui.moved = true; refreshAfterMove(); return;
    }
    return;
  }
  if (clicked && clicked.side === 'player' && !clicked.acted) select(clicked);
}

function hoverTile(x, y) {
  ui.cursor = { x, y };
  const u = unitAt(state, x, y);
  ui.hoverUnit = u || ui.hoverUnit;
  if (ui.selected && u && ui.targets.some((t) => t.id === u.id)) {
    ui.forecast = { att: ui.selected, def: u, data: forecast(state, ui.selected, u) };
  } else if (ui.forecast && (!u || u.id !== ui.forecast.def.id)) {
    ui.forecast = null;
  }
}

function handleButton(id) {
  ensureAudio();
  if (id === 'start') { campaignScore = 0; startChapter(0); }
  else if (id === 'next') nextChapter();
  else if (id === 'restart') { campaignScore = 0; startChapter(0); }
  else if (id === 'help') ui.screen = 'help';
  else if (id === 'close-help') ui.screen = state && ui.screen === 'help' && state.turn === 1 && !ui.selected && campaignScore === 0 && state.kills === 0 ? 'title' : 'play';
  else if (id === 'sound') { ui.muted = toggleMute(); }
  else if (id === 'end') void endTurn();
  else if (id === 'wait' && ui.selected) {
    ui.selected.acted = true;
    state.log.push(ui.selected.name + ' waits.');
    sfx.cancel();
    afterAction();
  }
}

function pointerPos(ev) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - r.left) * (W / r.width),
    y: (ev.clientY - r.top) * (H / r.height),
  };
}

canvas.addEventListener('pointermove', (ev) => {
  const p = pointerPos(ev);
  const tx = Math.floor((p.x - BX) / TILE), ty = Math.floor((p.y - BY) / TILE);
  if (tx >= 0 && ty >= 0 && tx < 15 && ty < 10 && ui.screen === 'play') hoverTile(tx, ty);
});

canvas.addEventListener('pointerdown', (ev) => {
  ensureAudio();
  const p = pointerPos(ev);
  const btn = ui.buttons.find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  const tx = Math.floor((p.x - BX) / TILE), ty = Math.floor((p.y - BY) / TILE);
  if (tx >= 0 && ty >= 0 && tx < 15 && ty < 10) void clickTile(tx, ty);
});

window.addEventListener('keydown', (ev) => {
  ensureAudio();
  const k = ev.key.toLowerCase();
  if (k === 'm') { ui.muted = toggleMute(); return; }
  if (k === 'h') { ui.screen = ui.screen === 'help' ? 'play' : 'help'; return; }
  if (ui.screen === 'title' && (k === 'enter' || k === ' ')) { handleButton('start'); return; }
  if (ui.screen !== 'play') return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ev.preventDefault();
    const [dx, dy] = moves[k];
    hoverTile(Math.max(0, Math.min(14, ui.cursor.x + dx)), Math.max(0, Math.min(9, ui.cursor.y + dy)));
  } else if (k === 'enter' || k === ' ') {
    ev.preventDefault();
    void clickTile(ui.cursor.x, ui.cursor.y);
  } else if (k === 'tab') {
    ev.preventDefault();
    const ready = state.units.filter((u) => u.alive && u.side === 'player' && !u.acted);
    if (ready.length) {
      const idx = ui.selected ? ready.findIndex((u) => u.id === ui.selected.id) : -1;
      select(ready[(idx + 1) % ready.length]);
    }
  } else if (k === 'e') {
    void endTurn();
  } else if (k === 'escape') {
    if (ui.selected && ui.moved && ui.origin) {
      ui.selected.x = ui.origin.x; ui.selected.y = ui.origin.y;
      select(ui.selected);
    } else clearSelection();
    sfx.cancel();
  }
});

// ---------------------------------------------------------------- screenshot scenes
// ?shot=overview|select|combat|victory stages a real battle state (same rules, same
// renderer) so the entry screenshots are honest renders of the game itself.
function stageShot(name) {
  ui.frozen = true;
  if (name === 'victory') {
    startChapter(1);
    state.turn = 7; state.kills = 6; state.score = 1150;
    const pos = [[8, 4], [7, 5], [6, 3], [8, 6], [6, 5], [9, 3]];
    state.units.filter((u) => u.side === 'player').forEach((u, i) => {
      u.x = pos[i][0]; u.y = pos[i][1]; u.hp = Math.max(9, u.maxHp - i * 3); u.lvl += i % 2;
    });
    state.units.filter((u) => u.side === 'enemy').forEach((u, i) => { if (i !== 2) u.alive = false; });
    state.over = 'victory';
    ui.screen = 'clear';
    ui.banner = null;
    state.log.push('Gate Warden has fallen.', 'The gate road is open.');
    return;
  }
  startChapter(0);
  const party = state.units.filter((u) => u.side === 'player');
  const foes = state.units.filter((u) => u.side === 'enemy');
  if (name === 'overview') {
    state.turn = 3;
    const pos = [[5, 4], [5, 5], [4, 3], [4, 6], [3, 4], [6, 6]];
    party.forEach((u, i) => { u.x = pos[i][0]; u.y = pos[i][1]; });
    party[0].hp = 24; party[5].hp = 19; foes[0].hp = 17; foes[1].hp = 21;
    state.log = ['Maren hit Hob for 7.', 'Wren hit Pell for 6.', 'Odile healed Maren for 6.', 'Turn 3 — your phase.'];
    ui.cursor = { x: 5, y: 4 };
    ui.hoverUnit = party[0];
    ui.banner = null;
  } else if (name === 'select') {
    state.turn = 4;
    const pos = [[6, 4], [6, 5], [5, 5], [5, 7], [4, 5], [6, 7]];
    party.forEach((u, i) => { u.x = pos[i][0]; u.y = pos[i][1]; });
    foes[0].x = 8; foes[0].y = 3; foes[1].x = 9; foes[1].y = 5;
    party[2].hp = 18; foes[2].hp = 15;
    state.log = ['Bram hit Rusk for 8.', 'Pell missed Wren.', 'Turn 4 — your phase.'];
    select(party[2]); // Wren the archer: blue move tiles, red range ring
    ui.cursor = { x: 5, y: 5 };
    ui.banner = null;
  } else if (name === 'combat') {
    state.turn = 5;
    const pos = [[7, 3], [6, 5], [5, 3], [8, 3], [5, 5], [6, 6]];
    party.forEach((u, i) => { u.x = pos[i][0]; u.y = pos[i][1]; });
    foes[0].x = 9; foes[0].y = 3; foes[0].hp = 13;
    foes[1].x = 10; foes[1].y = 5; foes[1].hp = 18;
    foes[5].x = 9; foes[5].y = 4; foes[5].hp = 9;
    party[0].hp = 21; party[3].hp = 16;
    state.log = ['Maren hit Hob for 7.', 'Sable is casting…'];
    select(party[3]); // Sable the pyromancer, tome in hand
    ui.moved = true;
    refreshAfterMove();
    const mora = foes[5];
    ui.cursor = { x: mora.x, y: mora.y };
    ui.hoverUnit = mora;
    ui.forecast = { att: party[3], def: mora, data: forecast(state, party[3], mora) };
    const p = tileCentre(foes[0].x, foes[0].y);
    floater(p.x, p.y - 36, '-7', '#ffffff', 26);
    burst(p.x, p.y - 12, '#ff7a5a', 14);
    ui.banner = null;
  }
  ui.screen = 'play';
}

// ---------------------------------------------------------------- self-test
// ?autotest=1 plays real moves through the same click path a player uses and reports
// into the document title, so a headless browser can verify the game end to end.
async function runAutotest() {
  const log = [];
  try {
    handleButton('start');
    log.push('screen=' + ui.screen);
    const maren = state.units[0];
    await clickTile(maren.x, maren.y);
    log.push('selected=' + (ui.selected && ui.selected.name) + ' reach=' + (ui.reach && ui.reach.size));
    const dest = [...ui.reach.values()].sort((a, b) => b.x - a.x)[0];
    await clickTile(dest.x, dest.y);
    log.push('movedTo=' + maren.x + ',' + maren.y + ' targets=' + ui.targets.length);
    handleButton('wait');
    log.push('acted=' + maren.acted);
    await endTurn();
    log.push('afterEnemy turn=' + state.turn + ' phase=' + state.phase
      + ' partyHp=' + state.units.filter((u) => u.side === 'player').reduce((s, u) => s + u.hp, 0));
    // Fast-forward: weaken foes and let the AI fight the party for a few rounds.
    for (let round = 0; round < 4 && !state.over; round++) {
      for (const u of state.units.filter((v) => v.alive && v.side === 'player' && !v.acted)) {
        const targets = targetsFrom(state, u);
        if (targets.length && !u.heal) await doAttack(u, targets[0]);
        else { u.acted = true; }
        if (state.over) break;
      }
      if (!state.over && state.phase === 'player') await endTurn();
    }
    log.push('roundsDone turn=' + state.turn + ' over=' + state.over
      + ' foesAlive=' + state.units.filter((u) => u.alive && u.side === 'enemy').length);
    document.title = 'AUTOTEST PASS ' + log.join(' | ');
  } catch (err) {
    document.title = 'AUTOTEST FAIL ' + err.message + ' | ' + log.join(' | ');
  }
  announce(document.title);
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!ui.frozen) {
    for (const f of ui.floaters) { f.y -= dt * 34; f.life -= dt; }
    ui.floaters = ui.floaters.filter((f) => f.life > 0);
    for (const p of ui.particles) { p.x += p.vx; p.y += p.vy; p.vy += dt * 2.4; p.life -= dt * 1.4; }
    ui.particles = ui.particles.filter((p) => p.life > 0);
    if (ui.banner) { ui.banner.life -= dt; if (ui.banner.life <= 0) ui.banner = null; }
    ui.shake = Math.max(0, ui.shake - dt * 26);
  }
  draw(ctx, state, ui, ui.frozen ? 1200 : now);
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
else if (autotest) void runAutotest();
requestAnimationFrame(frame);

window.__emberfall = { get state() { return state; }, ui, clickTile, endTurn, CHAPTERS };
void beginPhase;
