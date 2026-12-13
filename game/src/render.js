// Emberfall Tactics — canvas renderer. Every pixel is drawn in code: terrain tiles with
// pines, peaks and river water; a distinct little soldier per class (knight's helm,
// archer's bow, pyromancer's tome, cavalry's horse); the side panel with unit card,
// terrain readout and combat forecast; the turn-order strip along the bottom.
import { COLS, HOW_TO, ROWS, TERRAIN } from './data.js';
import { initiative, terrainAt } from './engine.js';

export const W = 1280, H = 720;
export const TILE = 52;
export const BX = 24, BY = 84;                 // board origin
export const BW = COLS * TILE, BH = ROWS * TILE;
export const PX = BX + BW + 16, PW = W - PX - 24; // side panel

const INK = '#f3e9d2', DIM = '#b8a888', PANEL = '#241c14', PANEL2 = '#2e2418';
const GOLD = '#e8b34b', BLUE = '#5b8cff', RED = '#ff6a5a', GREEN = '#6ad67a';

const hash = (x, y, i) => {
  let h = (x * 374761393 + y * 668265263 + i * 1274126177) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, colour = INK, align = 'left', weight = '600') {
  ctx.fillStyle = colour;
  ctx.font = weight + ' ' + size + 'px Georgia, "Times New Roman", serif';
  ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function wrap(ctx, s, x, y, maxW, size, colour, lineH) {
  ctx.font = '400 ' + size + 'px Georgia, serif';
  const words = s.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, colour, 'left', '400'); yy += lineH; line = '';
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, colour, 'left', '400');
  return yy + lineH;
}

// ---------------------------------------------------------------- terrain
const BASE = {
  '.': ['#7fae56', '#76a34e'], '=': ['#c2a878', '#b89e6c'], 'F': ['#5d8a46', '#557f3f'],
  'H': ['#9aa05e', '#8f9455'], '~': ['#3a7ca8', '#35729c'], 'B': ['#a8895e', '#9c7f56'],
  '#': ['#8d8578', '#837b6e'], 'V': ['#86ac58', '#7ca251'], 'M': ['#6e6258', '#655a51'],
  'A': ['#8a7a6e', '#7f7064'],
};

function pine(ctx, cx, cy, s, dark) {
  ctx.fillStyle = '#5a4028';
  ctx.fillRect(cx - 1.5 * s, cy + 6 * s, 3 * s, 5 * s);
  ctx.fillStyle = dark ? '#2c5a34' : '#35703f';
  for (let i = 0; i < 3; i++) {
    const w = (11 - i * 3) * s, top = cy - (12 - i * 6) * s;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, top + 9 * s); ctx.lineTo(cx + w / 2, top + 9 * s); ctx.lineTo(cx, top);
    ctx.closePath(); ctx.fill();
  }
}

function drawTile(ctx, state, x, y, time) {
  const ch = state.map[y][x];
  const px = BX + x * TILE, py = BY + y * TILE;
  ctx.fillStyle = BASE[ch][(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  // Deterministic speckle so meadows and ash never look flat.
  for (let i = 0; i < 7; i++) {
    const sx = px + 4 + hash(x, y, i) * (TILE - 8);
    const sy = py + 4 + hash(x, y, i + 40) * (TILE - 8);
    ctx.fillStyle = ch === 'A' ? 'rgba(255,150,80,0.5)' : 'rgba(0,0,0,0.10)';
    ctx.fillRect(sx, sy, ch === 'A' ? 2 : 3, 2);
  }
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === 'F') {
    pine(ctx, px + 15, py + 20, 1.05, true);
    pine(ctx, px + 37, py + 17, 0.85, false);
    pine(ctx, cx, py + 36, 1.2, true);
  } else if (ch === 'H') {
    ctx.fillStyle = '#7c8148';
    ctx.beginPath(); ctx.moveTo(px + 5, py + 42); ctx.quadraticCurveTo(cx, py + 4, px + 47, py + 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a8ad6e';
    ctx.beginPath(); ctx.moveTo(px + 16, py + 42); ctx.quadraticCurveTo(cx, py + 12, px + 40, py + 42); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,64,32,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 12, py + 36); ctx.quadraticCurveTo(cx, py + 20, px + 42, py + 36); ctx.stroke();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(210,240,255,0.75)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 13 + i * 13, off = Math.sin(time / 700 + x + i * 2) * 3;
      ctx.beginPath();
      ctx.moveTo(px + 7 + off, wy); ctx.quadraticCurveTo(px + 18 + off, wy - 4, px + 29 + off, wy);
      ctx.quadraticCurveTo(px + 38 + off, wy + 3, px + 46 + off, wy);
      ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#3a7ca8'; ctx.fillRect(px, py, TILE, 7); ctx.fillRect(px, py + TILE - 7, TILE, 7);
    ctx.fillStyle = '#9a7a52'; ctx.fillRect(px, py + 7, TILE, TILE - 14);
    ctx.strokeStyle = '#6e5638'; ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + i * 13, py + 7); ctx.lineTo(px + i * 13, py + TILE - 7); ctx.stroke(); }
    ctx.fillStyle = '#7a5f3e'; ctx.fillRect(px, py + 5, TILE, 4); ctx.fillRect(px, py + TILE - 9, TILE, 4);
  } else if (ch === '#') {
    ctx.fillStyle = '#7d7568'; rr(ctx, px + 6, py + 10, 40, 34, 3); ctx.fill();
    ctx.fillStyle = '#948b7c'; rr(ctx, px + 6, py + 10, 40, 9, 3); ctx.fill();
    ctx.fillStyle = '#6a6257';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 10, py + 4, 6, 8);
    ctx.fillStyle = '#3d3428'; rr(ctx, cx - 6, py + 28, 12, 16, 5); ctx.fill();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(cx, py + 2); ctx.lineTo(cx + 11, py + 6); ctx.lineTo(cx, py + 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, py + 2); ctx.lineTo(cx, py + 16); ctx.stroke();
  } else if (ch === 'V') {
    ctx.fillStyle = '#e6d7b8'; ctx.fillRect(px + 12, py + 24, 28, 20);
    ctx.fillStyle = '#a84f35';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 25); ctx.lineTo(cx, py + 9); ctx.lineTo(px + 44, py + 25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a4028'; ctx.fillRect(cx - 4, py + 32, 8, 12);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(px + 16, py + 29, 6, 6); ctx.fillRect(px + 31, py + 29, 6, 6);
  } else if (ch === 'M') {
    ctx.fillStyle = '#574c44';
    ctx.beginPath(); ctx.moveTo(px + 3, py + 46); ctx.lineTo(cx, py + 5); ctx.lineTo(px + 49, py + 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e6055';
    ctx.beginPath(); ctx.moveTo(cx, py + 5); ctx.lineTo(px + 49, py + 46); ctx.lineTo(cx + 6, py + 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e2d8';
    ctx.beginPath(); ctx.moveTo(cx - 7, py + 17); ctx.lineTo(cx, py + 5); ctx.lineTo(cx + 7, py + 17); ctx.lineTo(cx + 2, py + 21); ctx.lineTo(cx - 3, py + 18); ctx.closePath(); ctx.fill();
  } else if (ch === '=') {
    ctx.fillStyle = 'rgba(120,96,60,0.55)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + hash(x, y, i + 9) * 38, py + 8 + i * 11, 5, 3);
  }
  ctx.strokeStyle = 'rgba(30,24,16,0.22)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---------------------------------------------------------------- unit sprites
export function drawUnit(ctx, u, cx, cy, scale = 1, time = 0, dimmed = false) {
  const s = scale * (u.boss ? 1.18 : 1);
  const bob = Math.sin(time / 480 + u.id * 1.7) * 1.2 * s;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s, s);
  if (dimmed) ctx.globalAlpha = 0.55;
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 19, u.mounted ? 19 : 13, 5, 0, 0, Math.PI * 2); ctx.fill();

  if (u.mounted) {
    // Horse: body, neck, head, legs, tail, saddle blanket in the rider's colour.
    ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (const lx of [-11, -6, 8, 13]) { ctx.beginPath(); ctx.moveTo(lx, 8); ctx.lineTo(lx + (lx < 0 ? -2 : 2), 19); ctx.stroke(); }
    ctx.fillStyle = u.side === 'player' ? '#8a6238' : '#5e4630';
    ctx.beginPath(); ctx.ellipse(0, 3, 17, 8.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(11, -2); ctx.lineTo(20, -13); ctx.lineTo(26, -10); ctx.lineTo(17, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3d2b18';
    ctx.beginPath(); ctx.moveTo(-16, -2); ctx.quadraticCurveTo(-23, 6, -20, 15); ctx.lineTo(-14, 8); ctx.closePath(); ctx.fill();
    ctx.fillRect(14, -14, 5, 6);
    ctx.fillStyle = u.colour; rr(ctx, -8, -4, 15, 10, 2); ctx.fill();
    ctx.fillStyle = u.trim; ctx.fillRect(-8, 3, 15, 2.4);
  }
  const baseY = u.mounted ? -6 : 18;
  // Cloak / tunic
  ctx.fillStyle = u.colour;
  ctx.beginPath();
  ctx.moveTo(-9, baseY); ctx.quadraticCurveTo(-10, baseY - 16, -5, baseY - 21);
  ctx.lineTo(5, baseY - 21); ctx.quadraticCurveTo(10, baseY - 16, 9, baseY);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.moveTo(2, baseY); ctx.quadraticCurveTo(9, baseY - 12, 5, baseY - 21); ctx.lineTo(9, baseY); ctx.closePath(); ctx.fill();
  // Belt and chest trim
  ctx.fillStyle = '#3d2b18'; ctx.fillRect(-7, baseY - 9, 14, 3);
  ctx.fillStyle = GOLD; ctx.fillRect(-2, baseY - 9, 4, 3);
  ctx.strokeStyle = u.trim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-5, baseY - 20); ctx.lineTo(0, baseY - 13); ctx.lineTo(5, baseY - 20); ctx.stroke();
  // Head
  const hy = baseY - 27;
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, hy, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2118';
  ctx.beginPath(); ctx.arc(-2.2, hy + 0.4, 1, 0, Math.PI * 2); ctx.arc(2.2, hy + 0.4, 1, 0, Math.PI * 2); ctx.fill();
  // Headgear per class
  if (u.cls === 'knight' || u.cls === 'warden') {
    ctx.fillStyle = '#b9c2cc';
    ctx.beginPath(); ctx.arc(0, hy - 1, 7, Math.PI, 0); ctx.fill();
    ctx.fillRect(-7, hy - 2, 14, 3);
    ctx.fillStyle = u.side === 'player' ? BLUE : RED;
    ctx.beginPath(); ctx.moveTo(0, hy - 8); ctx.quadraticCurveTo(8, hy - 12, 10, hy - 5); ctx.quadraticCurveTo(4, hy - 6, 0, hy - 5); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'mage' || u.cls === 'hexer' || u.cls === 'tyrant') {
    ctx.fillStyle = u.colour;
    ctx.beginPath(); ctx.moveTo(-8, hy - 3); ctx.lineTo(2, hy - 17); ctx.lineTo(8, hy - 3); ctx.closePath(); ctx.fill();
    ctx.fillRect(-9, hy - 4.5, 18, 3);
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(2, hy - 17, 2, 0, Math.PI * 2); ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.fillStyle = '#f6f0dd';
    ctx.beginPath(); ctx.arc(0, hy - 1, 7.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(-7.4, hy - 3, 3.4, 11); ctx.fillRect(4, hy - 3, 3.4, 11);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, hy - 8, 4.6, Math.PI, 0); ctx.stroke();
  } else if (u.cls === 'archer' || u.cls === 'bowman') {
    ctx.fillStyle = u.cls === 'archer' ? '#3f7038' : '#6e4a26';
    ctx.beginPath(); ctx.arc(0, hy - 1.5, 7, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5, hy - 7); ctx.lineTo(12, hy - 12); ctx.lineTo(8, hy - 4); ctx.closePath(); ctx.fill();
  } else if (u.boss) {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(-6, hy - 5); ctx.lineTo(-6, hy - 11); ctx.lineTo(-3, hy - 7); ctx.lineTo(0, hy - 12);
    ctx.lineTo(3, hy - 7); ctx.lineTo(6, hy - 11); ctx.lineTo(6, hy - 5); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = u.side === 'player' ? '#5a4028' : '#33241c';
    ctx.beginPath(); ctx.arc(0, hy - 2, 6.6, Math.PI, 0); ctx.fill();
    ctx.fillRect(-6.6, hy - 3, 13.2, 2.6);
  }
  // Weapon in the right hand
  ctx.lineCap = 'round';
  const hx = 10, hyy = baseY - 12;
  if (u.weapon === 'sword') {
    ctx.strokeStyle = '#d7dee8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx, hyy); ctx.lineTo(hx + 9, hyy - 15); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(hx - 3, hyy - 3); ctx.lineTo(hx + 4, hyy + 2); ctx.stroke();
  } else if (u.weapon === 'lance') {
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(hx - 4, hyy + 12); ctx.lineTo(hx + 8, hyy - 20); ctx.stroke();
    ctx.fillStyle = '#d7dee8';
    ctx.beginPath(); ctx.moveTo(hx + 8, hyy - 20); ctx.lineTo(hx + 13, hyy - 26); ctx.lineTo(hx + 11, hyy - 17); ctx.closePath(); ctx.fill();
    ctx.fillStyle = u.trim;
    ctx.beginPath(); ctx.moveTo(hx + 7, hyy - 18); ctx.lineTo(hx + 15, hyy - 15); ctx.lineTo(hx + 8, hyy - 12); ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'axe') {
    ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(hx - 2, hyy + 9); ctx.lineTo(hx + 7, hyy - 13); ctx.stroke();
    ctx.fillStyle = '#b9c2cc';
    ctx.beginPath(); ctx.moveTo(hx + 7, hyy - 15); ctx.quadraticCurveTo(hx + 17, hyy - 11, hx + 14, hyy - 2);
    ctx.quadraticCurveTo(hx + 9, hyy - 5, hx + 6, hyy - 6); ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(hx + 3, hyy - 4, 12, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,210,0.9)'; ctx.lineWidth = 1.1;
    const a1 = -Math.PI * 0.42, a2 = Math.PI * 0.42;
    ctx.beginPath();
    ctx.moveTo(hx + 3 + Math.cos(a1) * 12, hyy - 4 + Math.sin(a1) * 12);
    ctx.lineTo(hx + 3 + Math.cos(a2) * 12, hyy - 4 + Math.sin(a2) * 12); ctx.stroke();
  } else if (u.weapon === 'tome') {
    ctx.fillStyle = '#5a2e6e'; rr(ctx, hx - 2, hyy - 9, 11, 13, 1.5); ctx.fill();
    ctx.fillStyle = '#f3e9d2'; ctx.fillRect(hx, hyy - 7, 7, 9);
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.arc(hx + 3.5, hyy - 2.5, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,154,60,0.35)';
    ctx.beginPath(); ctx.arc(hx + 3.5, hyy - 2.5, 5 + Math.sin(time / 300 + u.id) * 1.2, 0, Math.PI * 2); ctx.fill();
  } else if (u.weapon === 'staff') {
    ctx.strokeStyle = '#c9a85e'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(hx + 2, hyy + 12); ctx.lineTo(hx + 2, hyy - 18); ctx.stroke();
    ctx.fillStyle = '#8fe3ff';
    ctx.beginPath(); ctx.arc(hx + 2, hyy - 21, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(143,227,255,0.35)';
    ctx.beginPath(); ctx.arc(hx + 2, hyy - 21, 6.4 + Math.sin(time / 340 + u.id) * 1.2, 0, Math.PI * 2); ctx.fill();
  }
  // Shield for the knightly classes, on the left arm.
  if (u.cls === 'knight' || u.cls === 'warden') {
    ctx.fillStyle = u.side === 'player' ? '#33549e' : '#7a2e2e';
    ctx.beginPath();
    ctx.moveTo(-15, baseY - 18); ctx.lineTo(-6, baseY - 18); ctx.lineTo(-6, baseY - 7);
    ctx.quadraticCurveTo(-10.5, baseY - 2, -15, baseY - 7); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(-10.5, baseY - 12, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function hpBar(ctx, u, px, py, w) {
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(10,8,6,0.75)'; rr(ctx, px - 1, py - 1, w + 2, 7, 3); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? GREEN : frac > 0.25 ? GOLD : RED;
  if (frac > 0) { rr(ctx, px, py, Math.max(4, w * frac), 5, 2); ctx.fill(); }
}

// ---------------------------------------------------------------- panels
function button(ctx, ui, id, x, y, w, h, label, enabled = true, accent = false) {
  ctx.fillStyle = accent ? '#7a5320' : PANEL2;
  rr(ctx, x, y, w, h, 7); ctx.fill();
  ctx.strokeStyle = enabled ? GOLD : '#5a4c38'; ctx.lineWidth = 1.6; rr(ctx, x, y, w, h, 7); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5, 15, enabled ? INK : DIM, 'center', '700');
  if (enabled) ui.buttons.push({ id, x, y, w, h });
}

function unitCard(ctx, state, u, x, y, w, time) {
  ctx.fillStyle = PANEL2; rr(ctx, x, y, w, 148, 9); ctx.fill();
  ctx.strokeStyle = u.side === 'player' ? BLUE : RED; ctx.lineWidth = 2; rr(ctx, x, y, w, 148, 9); ctx.stroke();
  // Portrait backdrop: a slice of meadow and sky.
  const grad = ctx.createLinearGradient(x + 10, y + 10, x + 10, y + 138);
  grad.addColorStop(0, u.side === 'player' ? '#37506e' : '#5e3038');
  grad.addColorStop(1, '#4a6a3a');
  ctx.fillStyle = grad; rr(ctx, x + 10, y + 10, 92, 128, 7); ctx.fill();
  drawUnit(ctx, u, x + 56, y + 88, 1.55, time);
  const tx = x + 116;
  text(ctx, u.name, tx, y + 32, 23, INK, 'left', '700');
  text(ctx, u.label + '  ·  Lv ' + u.lvl + (u.boss ? '  ·  BOSS' : ''), tx, y + 54, 15, GOLD);
  text(ctx, 'HP ' + u.hp + ' / ' + u.maxHp, tx, y + 78, 15, INK);
  hpBar(ctx, u, tx, y + 86, 150);
  const stats = [
    ['ATK', u.atk], ['DEF', u.def], ['SPD', u.spd],
    ['MOV', u.move], ['RNG', u.range[0] + '–' + u.range[1]], ['XP', u.xp],
  ];
  stats.forEach(([k, v], i) => {
    const sx = tx + (i % 3) * 82, sy = y + 116 + Math.floor(i / 3) * 24;
    text(ctx, k, sx, sy, 12, DIM, 'left', '700');
    text(ctx, String(v), sx + 36, sy, 15, INK, 'left', '700');
  });
  const t = terrainAt(state, u.x, u.y);
  text(ctx, 'on ' + t.name, x + w - 12, y + 32, 13, DIM, 'right', '400');
}

function forecastBox(ctx, state, ui, x, y, w) {
  const f = ui.forecast;
  if (!f) return y;
  const { att, def } = f;
  ctx.fillStyle = '#33241a'; rr(ctx, x, y, w, 104, 9); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, x, y, w, 104, 9); ctx.stroke();
  text(ctx, att.heal ? 'HEAL FORECAST' : 'COMBAT FORECAST', x + 14, y + 24, 13, GOLD, 'left', '700');
  if (att.heal) {
    text(ctx, att.name + ' restores ' + Math.min(att.heal, def.maxHp - def.hp) + ' HP to ' + def.name,
      x + 14, y + 52, 17, GREEN);
    text(ctx, def.name + ': ' + def.hp + ' → ' + Math.min(def.maxHp, def.hp + att.heal) + ' HP',
      x + 14, y + 80, 15, DIM, 'left', '400');
    return y + 116;
  }
  const line = (who, s, strikes, yy, colour) => {
    text(ctx, who.name, x + 14, yy, 16, colour, 'left', '700');
    text(ctx, s.dmg + ' dmg' + (strikes === 2 ? ' ×2' : '') + '   ' + s.hit + '% hit   ' + s.crit + '% crit',
      x + w - 14, yy, 16, INK, 'right');
  };
  line(att, f.data.att, f.data.attStrikes, y + 52, BLUE);
  if (f.data.def) line(def, f.data.def, f.data.defStrikes, y + 80, RED);
  else text(ctx, def.name + ' cannot counter', x + 14, y + 80, 15, DIM, 'left', '400');
  if (f.data.att.tri !== 0) {
    text(ctx, f.data.att.tri > 0 ? 'weapon advantage ▲' : 'weapon disadvantage ▼',
      x + w - 14, y + 24, 12, f.data.att.tri > 0 ? GREEN : RED, 'right', '700');
  }
  return y + 116;
}

// ---------------------------------------------------------------- main draw
export function draw(ctx, state, ui, time) {
  ui.buttons = [];
  ctx.save();
  if (ui.shake > 0) ctx.translate((Math.random() - 0.5) * ui.shake, (Math.random() - 0.5) * ui.shake);
  // Backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#241a12'); bg.addColorStop(1, '#17110c');
  ctx.fillStyle = bg; ctx.fillRect(-12, -12, W + 24, H + 24);

  // Top bar
  text(ctx, 'EMBERFALL TACTICS', 24, 36, 26, GOLD, 'left', '700');
  text(ctx, state.title, 24, 60, 15, DIM, 'left', '400');
  const phaseLabel = state.over ? 'Battle over'
    : state.phase === 'player' ? 'Your phase' : 'Enemy phase';
  text(ctx, 'Turn ' + state.turn + '   ·   ' + phaseLabel,
    PX + PW, 36, 19, state.phase === 'player' && !state.over ? BLUE : RED, 'right', '700');
  text(ctx, 'Score ' + state.score + '   ·   Foes felled ' + state.kills, PX + PW, 60, 14, DIM, 'right', '400');

  // Board frame + terrain
  ctx.fillStyle = '#100c08'; rr(ctx, BX - 5, BY - 5, BW + 10, BH + 10, 8); ctx.fill();
  ctx.strokeStyle = '#6a5638'; ctx.lineWidth = 2; rr(ctx, BX - 5, BY - 5, BW + 10, BH + 10, 8); ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);

  // Movement / range highlights
  if (ui.reach) {
    for (const t of ui.reach.values()) {
      ctx.fillStyle = 'rgba(70,130,255,0.42)';
      ctx.fillRect(BX + t.x * TILE + 1, BY + t.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(160,195,255,0.8)'; ctx.lineWidth = 1;
      ctx.strokeRect(BX + t.x * TILE + 1.5, BY + t.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
  }
  if (ui.range) {
    for (const t of ui.range) {
      if (ui.reach && ui.reach.has(t.x + ',' + t.y)) continue;
      ctx.fillStyle = ui.selected && ui.selected.heal ? 'rgba(90,220,130,0.42)' : 'rgba(255,80,60,0.42)';
      ctx.fillRect(BX + t.x * TILE + 1, BY + t.y * TILE + 1, TILE - 2, TILE - 2);
    }
  }
  // Target markers
  for (const t of ui.targets || []) {
    const pulse = 2 + Math.sin(time / 220) * 1.4;
    ctx.strokeStyle = ui.selected && ui.selected.heal ? GREEN : RED;
    ctx.lineWidth = 2.6;
    rr(ctx, BX + t.x * TILE + pulse, BY + t.y * TILE + pulse, TILE - pulse * 2, TILE - pulse * 2, 6);
    ctx.stroke();
  }
  // Cursor
  if (ui.cursor && ui.screen === 'play') {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.6;
    const cxp = BX + ui.cursor.x * TILE, cyp = BY + ui.cursor.y * TILE, L = 13;
    for (const [ox, oy, dx, dy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cxp + ox + dx * L, cyp + oy); ctx.lineTo(cxp + ox, cyp + oy); ctx.lineTo(cxp + ox, cyp + oy + dy * L);
      ctx.stroke();
    }
  }

  // Units (sorted by row so southern units overlap northern ones)
  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const anim = ui.animPos.get(u.id);
    const cx = anim ? anim.x : BX + u.x * TILE + TILE / 2;
    const cy = anim ? anim.y : BY + u.y * TILE + TILE / 2 + 4;
    if (ui.selected && ui.selected.id === u.id) {
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(cx, cy + 18, 19, 7, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // Side pennant
    ctx.fillStyle = u.side === 'player' ? BLUE : RED;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 24); ctx.lineTo(cx - 9, cy - 20); ctx.lineTo(cx - 20, cy - 16);
    ctx.closePath(); ctx.fill();
    drawUnit(ctx, u, cx, cy, 1, time, u.acted && u.side === state.phase && !state.over);
    hpBar(ctx, u, cx - 17, cy + 22, 34);
    if (u.acted && u.side === state.phase && !state.over) {
      text(ctx, '✓', cx + 15, cy - 14, 15, DIM, 'center', '700');
    }
  }

  // Particles and floating numbers
  for (const p of ui.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of ui.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    text(ctx, f.text, f.x, f.y, f.size, f.colour, 'center', '700');
  }
  ctx.globalAlpha = 1;

  // Turn-order strip under the board
  const stripY = BY + BH + 16;
  text(ctx, 'TURN ORDER', BX, stripY + 16, 12, DIM, 'left', '700');
  text(ctx, 'fastest acts first · ✓ = done this phase', BX + 104, stripY + 16, 12, DIM, 'left', '400');
  initiative(state).forEach((u, i) => {
    const cx = BX + 26 + i * 54, cy = stripY + 52;
    ctx.fillStyle = u.side === 'player' ? '#2c4470' : '#6e2f2f';
    ctx.beginPath(); ctx.arc(cx, cy, 23, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ui.selected && ui.selected.id === u.id ? GOLD
      : u.side === state.phase && !u.acted ? INK : '#5a4c38';
    ctx.lineWidth = ui.selected && ui.selected.id === u.id ? 3 : 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, 23, 0, Math.PI * 2); ctx.stroke();
    drawUnit(ctx, u, cx, cy + 8, 0.62, time, u.acted && u.side === state.phase);
    text(ctx, u.name.split(' ')[0], cx, cy + 40, 11, u.acted && u.side === state.phase ? DIM : INK, 'center', '600');
    if (u.acted && u.side === state.phase) text(ctx, '✓', cx + 17, cy - 14, 14, GREEN, 'center', '700');
  });

  // Side panel
  ctx.fillStyle = PANEL; rr(ctx, PX, BY - 5, PW, BH + 10, 10); ctx.fill();
  ctx.strokeStyle = '#6a5638'; ctx.lineWidth = 2; rr(ctx, PX, BY - 5, PW, BH + 10, 10); ctx.stroke();
  let y = BY + 22;
  text(ctx, 'OBJECTIVE', PX + 16, y, 12, GOLD, 'left', '700');
  y = wrap(ctx, state.objective, PX + 16, y + 22, PW - 32, 17, INK, 21) + 6;
  const alive = (side) => state.units.filter((u) => u.alive && u.side === side).length;
  text(ctx, 'Company ' + alive('player') + ' standing   ·   Foes ' + alive('enemy') + ' remaining',
    PX + 16, y, 13.5, DIM, 'left', '400');
  y += 18;

  const focus = ui.forecast ? ui.forecast.def : (ui.selected || ui.hoverUnit);
  if (focus) { unitCard(ctx, state, focus, PX + 14, y, PW - 28, time); y += 160; }
  y = forecastBox(ctx, state, ui, PX + 14, y, PW - 28);

  // Terrain readout for the cursor tile (skipped when the forecast box needs the room)
  if (ui.cursor && y + 56 < BY + BH - 118) {
    const t = terrainAt(state, ui.cursor.x, ui.cursor.y);
    text(ctx, t.name, PX + 16, y + 16, 15, GOLD, 'left', '700');
    y = wrap(ctx, t.blurb, PX + 16, y + 36, PW - 32, 13.5, DIM, 17) + 4;
  }

  // Battle log (latest lines)
  const logY = BY + BH - 118;
  ctx.strokeStyle = '#4a3c2a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(PX + 14, logY - 12); ctx.lineTo(PX + PW - 14, logY - 12); ctx.stroke();
  state.log.slice(-4).forEach((line, i) => {
    text(ctx, '· ' + line, PX + 16, logY + 8 + i * 19, 13.5, i === 3 ? INK : DIM, 'left', '400');
  });

  // Buttons row
  const btnY = BY + BH - 40;
  const canAct = ui.screen === 'play' && state.phase === 'player' && !state.over && !ui.busy;
  button(ctx, ui, 'end', PX + 14, btnY, 128, 34, 'End Turn  (E)', canAct, true);
  button(ctx, ui, 'wait', PX + 150, btnY, 104, 34, 'Wait', canAct && !!ui.selected && ui.moved);
  button(ctx, ui, 'help', PX + 262, btnY, 76, 34, 'Help (H)', true);
  button(ctx, ui, 'sound', PX + 346, btnY, 76, 34, ui.muted ? 'Muted' : 'Sound', true);

  // Phase banner
  if (ui.banner && ui.banner.life > 0) {
    ctx.globalAlpha = Math.min(1, ui.banner.life);
    ctx.fillStyle = 'rgba(16,12,8,0.78)';
    rr(ctx, BX + BW / 2 - 190, BY + BH / 2 - 42, 380, 84, 12); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    rr(ctx, BX + BW / 2 - 190, BY + BH / 2 - 42, 380, 84, 12); ctx.stroke();
    text(ctx, ui.banner.text, BX + BW / 2, BY + BH / 2 + 10, 32, INK, 'center', '700');
    ctx.globalAlpha = 1;
  }

  if (ui.screen === 'title') drawTitle(ctx, ui, time);
  if (ui.screen === 'help') drawHelp(ctx, ui);
  if (ui.screen === 'clear' || ui.screen === 'over') drawEnd(ctx, state, ui, time);
  ctx.restore();
}

function overlay(ctx) {
  ctx.fillStyle = 'rgba(12,9,6,0.58)';
  ctx.fillRect(0, 0, W, H);
}

function drawTitle(ctx, ui, time) {
  overlay(ctx);
  const cx = W / 2;
  text(ctx, 'EMBERFALL', cx, 208, 84, GOLD, 'center', '700');
  text(ctx, 'T A C T I C S', cx, 262, 40, INK, 'center', '700');
  text(ctx, 'The Ashen Vale — a three-chapter campaign of grid, steel and fire', cx, 300, 18, DIM, 'center', '400');
  const lines = [
    'Command six heroes across the ford, the watchfort and the cinder throne.',
    'Blue tiles are movement, red tiles are weapon range. Mind the terrain,',
    'the weapon triangle, and who strikes twice — the forecast never lies.',
  ];
  lines.forEach((l, i) => text(ctx, l, cx, 348 + i * 26, 17, INK, 'center', '400'));
  button(ctx, ui, 'start', cx - 130, 452, 260, 56, 'Begin Chapter 1', true, true);
  button(ctx, ui, 'help', cx - 90, 524, 180, 40, 'How to play (H)', true);
  text(ctx, 'Mouse or keyboard · sound on first click (M mutes) · works fully offline',
    cx, 612, 14, DIM, 'center', '400');
  void time;
}

function drawHelp(ctx, ui) {
  overlay(ctx);
  const x = W / 2 - 430, y = 130, w = 860, h = 440;
  ctx.fillStyle = PANEL; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 14); ctx.stroke();
  text(ctx, 'How to play', x + 36, y + 56, 32, GOLD, 'left', '700');
  HOW_TO.forEach((l, i) => text(ctx, l, x + 36, y + 104 + i * 30, 17.5, INK, 'left', '400'));
  const extra = [
    'Weapon triangle: sword beats axe, axe beats lance, lance beats sword (+2 might, +15 hit).',
    'Lancers deal +6 might to cavalry. Magic ignores half of defence. Clerics heal, never fight.',
    'Heroes gain XP and levels, and carry them into the next chapter. If the whole company',
    'falls, the campaign ends. Win by routing chapter 1, then felling each boss.',
  ];
  extra.forEach((l, i) => text(ctx, l, x + 36, y + 104 + (HOW_TO.length + i) * 30 + 12, 17.5, DIM, 'left', '400'));
  button(ctx, ui, 'close-help', W / 2 - 90, y + h - 66, 180, 42, 'Back', true, true);
}

function drawEnd(ctx, state, ui, time) {
  overlay(ctx);
  const cx = W / 2;
  const won = state.over === 'victory';
  const finalChapter = state.chapter >= 2;
  text(ctx, won ? (finalChapter ? 'THE VALE IS FREE' : 'VICTORY') : 'THE COMPANY FALLS',
    cx, 240, 58, won ? GOLD : RED, 'center', '700');
  const sub = won
    ? (finalChapter ? 'The Cinder Tyrant is ash. Larkspur bells ring again.'
      : state.title.split('—')[1].trim() + ' is yours. The company marches on.')
    : 'Ash settles over the vale. Another company will have to try.';
  text(ctx, sub, cx, 282, 18, INK, 'center', '400');
  // Star rating from speed and survivors.
  if (won) {
    const survivors = state.units.filter((u) => u.alive && u.side === 'player').length;
    const stars = 1 + (survivors >= 5 ? 1 : 0) + (state.turn <= 8 ? 1 : 0);
    for (let i = 0; i < 3; i++) {
      text(ctx, '★', cx - 64 + i * 64, 356, 52, i < stars ? GOLD : '#5a4c38', 'center', '700');
    }
  }
  const stats = [
    'Turns taken: ' + state.turn,
    'Foes felled: ' + state.kills,
    'Heroes standing: ' + state.units.filter((u) => u.alive && u.side === 'player').length + ' / 6',
    'Score: ' + state.score,
  ];
  stats.forEach((l, i) => text(ctx, l, cx, 404 + i * 28, 18, DIM, 'center', '400'));
  if (won && !finalChapter) button(ctx, ui, 'next', cx - 140, 532, 280, 54, 'Next Chapter', true, true);
  else button(ctx, ui, 'restart', cx - 140, 532, 280, 54, won ? 'Play Again' : 'Try Again', true, true);
  void time;
}

export { TERRAIN };
