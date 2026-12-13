// RIDGEFALL rendering: a dusk mountain-pass scene drawn entirely with
// canvas shapes. Layered terrain (gradient ground, trees, houses, river
// foam), hand-built unit silhouettes per class, translucent range
// overlays under the units, floating combat text and particles.
// The cover frame is the product: board, overlays, units and enemies
// must read in two seconds, even shrunk.

import {
  VIEW_W, VIEW_H, TILE, COLS, ROWS, BOARD_X, BOARD_Y, BOARD_W, BOARD_H,
  COLORS, tileCenterX, tileCenterY, tileLeft, tileTop,
} from './config.js';
import { terrainChar, attackRing, pathTo, key } from './grid.js';
import { tileHash } from './random.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill();
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}

// ---- backdrop -----------------------------------------------------------

export function drawBackdrop(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#141b33');
  sky.addColorStop(0.45, '#27335c');
  sky.addColorStop(0.78, '#4a3a5e');
  sky.addColorStop(1, '#2a2138');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // stars, fixed by hash so they never twinkle-random
  for (let i = 0; i < 90; i++) {
    const x = tileHash(i, 3, 11) * VIEW_W;
    const y = tileHash(i, 7, 13) * 300;
    const r = 0.7 + tileHash(i, 5, 17) * 1.3;
    ctx.globalAlpha = 0.25 + tileHash(i, 9, 19) * 0.55;
    circle(ctx, x, y, r, '#dfe8ff');
  }
  ctx.globalAlpha = 1;

  // moon with halo, upper right behind the panel edge
  const moonGlow = ctx.createRadialGradient(1210, 46, 4, 1210, 46, 90);
  moonGlow.addColorStop(0, 'rgba(255,240,200,0.5)');
  moonGlow.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(1110, 0, 170, 150);
  circle(ctx, 1210, 46, 17, '#f6ead0');
  circle(ctx, 1203, 40, 14, '#e7d9ba');

  // far ridge silhouettes peeking around the board
  ctx.fillStyle = '#1c2547';
  ctx.beginPath();
  ctx.moveTo(0, 720);
  const peaks = [640, 560, 660, 540, 630, 580, 680, 560, 640, 590, 660, 570, 650];
  peaks.forEach((y, i) => ctx.lineTo((i / (peaks.length - 1)) * VIEW_W, y));
  ctx.lineTo(VIEW_W, 720);
  ctx.closePath(); ctx.fill();
}

// ---- terrain --------------------------------------------------------------

function drawGrassBase(ctx, x, y, tx, ty, warm) {
  const h = tileHash(tx, ty, 1);
  const g = ctx.createLinearGradient(x, y, x, y + TILE);
  if (warm) {
    g.addColorStop(0, h > 0.5 ? '#5d7a3c' : '#557238');
    g.addColorStop(1, h > 0.5 ? '#47612f' : '#405a2b');
  } else {
    g.addColorStop(0, h > 0.5 ? '#4e7046' : '#466841');
    g.addColorStop(1, h > 0.5 ? '#3a5738' : '#33502f');
  }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TILE, TILE);
  // light dapple + grass tufts
  ctx.globalAlpha = 0.16;
  circle(ctx, x + 14 + h * 38, y + 16 + tileHash(tx, ty, 2) * 34, 13, '#b9d98a');
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(160,205,110,0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const gx = x + 6 + tileHash(tx, ty, 10 + i) * 54;
    const gy = y + 12 + tileHash(tx, ty, 20 + i) * 46;
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 2.5, gy - 6);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4.5, gy - 7);
    ctx.stroke();
  }
}

function drawPine(ctx, cx, baseY, s, tone) {
  ctx.fillStyle = '#4a3524';
  ctx.fillRect(cx - 2.2 * s, baseY - 8 * s, 4.4 * s, 9 * s);
  const layers = [[15, 0], [12, 13], [8.5, 25]];
  for (const [w, lift] of layers) {
    poly(ctx, [
      [cx - w * s, baseY - (6 + lift) * s],
      [cx + w * s, baseY - (6 + lift) * s],
      [cx, baseY - (24 + lift) * s],
    ], tone);
  }
  ctx.strokeStyle = 'rgba(190,230,170,0.35)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath();
  ctx.moveTo(cx, baseY - 47 * s);
  ctx.lineTo(cx - 7 * s, baseY - 31 * s);
  ctx.stroke();
}

function drawTile(ctx, world, tx, ty) {
  const x = tileLeft(tx), y = tileTop(ty);
  const ch = terrainChar(world.map, tx, ty);
  const warm = world.mapIndex === 0;
  if (ch === '~') {
    const g = ctx.createLinearGradient(x, y, x + TILE, y);
    g.addColorStop(0, '#1d4e6e');
    g.addColorStop(0.5, '#2a6b94');
    g.addColorStop(1, '#1a4664');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,255,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = y + 12 + i * 20 + tileHash(tx, ty, 30 + i) * 8;
      const wx = x + 6 + tileHash(tx, ty, 40 + i) * 26;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 9, wy - 4, wx + 18, wy);
      ctx.stroke();
    }
    // foam at the banks
    ctx.fillStyle = 'rgba(220,242,255,0.35)';
    if (terrainChar(world.map, tx - 1, ty) !== '~') ctx.fillRect(x, y, 4, TILE);
    if (terrainChar(world.map, tx + 1, ty) !== '~') ctx.fillRect(x + TILE - 4, y, 4, TILE);
    return;
  }
  drawGrassBase(ctx, x, y, tx, ty, warm);
  if (ch === 'F') {
    drawPine(ctx, x + 18, y + 52, 0.92, '#24503a');
    drawPine(ctx, x + 47, y + 56, 1.05, '#1d4633');
    drawPine(ctx, x + 33, y + 40, 0.78, '#2c5c40');
    circle(ctx, x + 12, y + 58, 5, '#2f6b45');
    circle(ctx, x + 56, y + 60, 4, '#2f6b45');
  } else if (ch === 'H') {
    const g = ctx.createRadialGradient(x + 33, y + 26, 6, x + 33, y + 44, 40);
    g.addColorStop(0, '#9a8a68');
    g.addColorStop(0.65, '#7d7054');
    g.addColorStop(1, 'rgba(90,80,58,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x + 33, y + 42, 31, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    poly(ctx, [[x + 14, y + 50], [x + 26, y + 30], [x + 38, y + 50]], '#8d7d5e');
    poly(ctx, [[x + 30, y + 52], [x + 44, y + 34], [x + 54, y + 52]], '#7a6a4f');
    ctx.strokeStyle = 'rgba(240,230,200,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 20, y + 40); ctx.lineTo(x + 26, y + 31); ctx.lineTo(x + 33, y + 41);
    ctx.stroke();
  } else if (ch === 'V') {
    // cottage: walls, roof, chimney, lit window
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x + 33, y + 58, 24, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9c49a';
    ctx.fillRect(x + 14, y + 34, 38, 24);
    ctx.fillStyle = '#c4ab7e';
    ctx.fillRect(x + 14, y + 34, 38, 5);
    poly(ctx, [[x + 9, y + 36], [x + 33, y + 16], [x + 57, y + 36]], '#8a4a34');
    poly(ctx, [[x + 9, y + 36], [x + 33, y + 16], [x + 33, y + 36]], '#9c563c');
    ctx.fillStyle = '#6e6e78';
    ctx.fillRect(x + 43, y + 18, 7, 12);
    ctx.fillStyle = '#5a3a26';
    ctx.fillRect(x + 29, y + 44, 9, 14);
    const winGlow = ctx.createRadialGradient(x + 21, y + 44, 1, x + 21, y + 44, 12);
    winGlow.addColorStop(0, 'rgba(255,205,110,0.85)');
    winGlow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = winGlow;
    ctx.fillRect(x + 8, y + 31, 26, 26);
    ctx.fillStyle = '#ffd97a';
    ctx.fillRect(x + 18, y + 41, 6, 7);
    ctx.fillRect(x + 42, y + 41, 6, 7);
  } else if (ch === 'T') {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(x + 33, y + 60, 25, 6, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createLinearGradient(x + 12, y, x + 54, y);
    g.addColorStop(0, '#8b93a6'); g.addColorStop(0.5, '#a7afc2'); g.addColorStop(1, '#767f95');
    ctx.fillStyle = g;
    ctx.fillRect(x + 13, y + 24, 40, 36);
    ctx.strokeStyle = 'rgba(40,46,64,0.45)';
    ctx.lineWidth = 1.4;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(x + 13, y + 34 + r * 10); ctx.lineTo(x + 53, y + 34 + r * 10);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 12 + i * 11, y + 15, 8, 11);
    ctx.fillStyle = '#3a2c20';
    ctx.fillRect(x + 28, y + 42, 10, 18);
    ctx.beginPath(); ctx.arc(x + 33, y + 42, 5, Math.PI, 0); ctx.fill();
    // banner
    ctx.strokeStyle = '#4a3524'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x + 33, y + 15); ctx.lineTo(x + 33, y + 2); ctx.stroke();
    poly(ctx, [[x + 33, y + 2], [x + 47, y + 6], [x + 33, y + 11]], '#c94f42');
  } else if (ch === '=') {
    // bridge deck over the river
    const g = ctx.createLinearGradient(x, y, x + TILE, y);
    g.addColorStop(0, '#1d4e6e'); g.addColorStop(0.5, '#2a6b94'); g.addColorStop(1, '#1a4664');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#8a6844';
    ctx.fillRect(x, y + 8, TILE, TILE - 16);
    ctx.strokeStyle = 'rgba(58,38,22,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * (TILE / 4), y + 8);
      ctx.lineTo(x + i * (TILE / 4), y + TILE - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6e5234';
    ctx.fillRect(x, y + 4, TILE, 6);
    ctx.fillRect(x, y + TILE - 10, TILE, 6);
    ctx.fillStyle = '#543e28';
    for (const px of [4, 30, 56]) {
      ctx.fillRect(x + px, y + 1, 6, 12);
      ctx.fillRect(x + px, y + TILE - 13, 6, 12);
    }
    ctx.strokeStyle = 'rgba(255,225,170,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.lineTo(x + TILE, y + 12); ctx.stroke();
  }
}

export function drawBoard(ctx, world) {
  // stone-and-timber frame
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#2c241c';
  rr(ctx, BOARD_X - 10, BOARD_Y - 10, BOARD_W + 20, BOARD_H + 20, 10);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#57452f';
  ctx.lineWidth = 3;
  rr(ctx, BOARD_X - 10, BOARD_Y - 10, BOARD_W + 20, BOARD_H + 20, 10);
  ctx.stroke();
  for (const [cx, cy] of [[BOARD_X - 10, BOARD_Y - 10], [BOARD_X + BOARD_W + 10, BOARD_Y - 10],
                          [BOARD_X - 10, BOARD_Y + BOARD_H + 10], [BOARD_X + BOARD_W + 10, BOARD_Y + BOARD_H + 10]]) {
    circle(ctx, cx, cy, 5, '#c9a45c');
    circle(ctx, cx - 1.5, cy - 1.5, 1.8, '#ffe9b0');
  }

  for (let ty = 0; ty < ROWS; ty++)
    for (let tx = 0; tx < COLS; tx++) drawTile(ctx, world, tx, ty);

  // grid lines, visible but quiet
  ctx.strokeStyle = 'rgba(16,24,18,0.38)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i <= COLS; i++) {
    ctx.moveTo(BOARD_X + i * TILE, BOARD_Y);
    ctx.lineTo(BOARD_X + i * TILE, BOARD_Y + BOARD_H);
  }
  for (let i = 0; i <= ROWS; i++) {
    ctx.moveTo(BOARD_X, BOARD_Y + i * TILE);
    ctx.lineTo(BOARD_X + BOARD_W, BOARD_Y + i * TILE);
  }
  ctx.stroke();

  drawOverlays(ctx, world);

  // units sorted by row so southern units overlap northern ones
  const sorted = [...world.units].filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of sorted) drawBoardUnit(ctx, world, u);

  drawProjectiles(ctx, world);
  drawParticles(ctx, world);
  drawFloaters(ctx, world);

  // drifting dusk motes over the board
  for (let i = 0; i < 26; i++) {
    const mx = BOARD_X + ((tileHash(i, 21, 3) * BOARD_W + world.time * (6 + i % 5)) % BOARD_W);
    const my = BOARD_Y + tileHash(i, 23, 5) * BOARD_H + Math.sin(world.time * 0.7 + i) * 7;
    ctx.globalAlpha = 0.16 + 0.12 * Math.sin(world.time + i * 1.7);
    circle(ctx, mx, my, 1.7, '#ffe9b0');
  }
  ctx.globalAlpha = 1;

  if (world.banner && world.screen === 'battle') drawBanner(ctx, world);
}

function drawOverlays(ctx, world) {
  const active = world.active;
  if (!active || !active.alive || world.screen !== 'battle') return;
  const isPlayerTurn = active.side === 'player' && world.phase !== 'anim';

  if (isPlayerTurn) {
    // attack / heal ring from where the unit stands (red, under units)
    const ring = attackRing(world.map, active, active.x, active.y);
    const healMode = active.cls === 'mender';
    for (const t of ring) {
      if (t.x === active.x && t.y === active.y) continue;
      ctx.fillStyle = healMode ? COLORS.healOverlay : COLORS.attackOverlay;
      ctx.fillRect(tileLeft(t.x) + 2, tileTop(t.y) + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = healMode ? 'rgba(140,240,180,0.8)' : COLORS.attackBorder;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(tileLeft(t.x) + 2.5, tileTop(t.y) + 2.5, TILE - 5, TILE - 5);
    }
    // movement tiles (blue) with a center pip
    if (!world.hasMoved) {
      for (const rec of world.reachable.values()) {
        if (rec.x === active.x && rec.y === active.y) continue;
        ctx.fillStyle = COLORS.moveOverlay;
        ctx.fillRect(tileLeft(rec.x) + 2, tileTop(rec.y) + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = COLORS.moveBorder;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(tileLeft(rec.x) + 2.5, tileTop(rec.y) + 2.5, TILE - 5, TILE - 5);
        circle(ctx, tileCenterX(rec.x), tileCenterY(rec.y), 3.2, 'rgba(200,228,255,0.85)');
      }
      // dashed path preview to the hovered destination
      const hov = world.hover;
      if (world.reachable.has(key(hov.x, hov.y)) && !(hov.x === active.x && hov.y === active.y)) {
        const path = pathTo(world.reachable, hov.x, hov.y);
        ctx.strokeStyle = '#ffe9a8';
        ctx.lineWidth = 3.4;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        path.forEach((p, i) => {
          const cx = tileCenterX(p.x), cy = tileCenterY(p.y);
          if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  // forecast target marker: corner brackets + connecting dashed line
  if (world.forecastTarget && world.forecastTarget.alive) {
    const t = world.forecastTarget;
    const x = tileLeft(t.x), y = tileTop(t.y);
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 3.4;
    const L = 15;
    for (const [cx, cy, dx, dy] of [[x + 3, y + 3, 1, 1], [x + TILE - 3, y + 3, -1, 1],
                                    [x + 3, y + TILE - 3, 1, -1], [x + TILE - 3, y + TILE - 3, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,217,122,0.75)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(tileCenterX(active.x), tileCenterY(active.y) - 16);
    ctx.lineTo(tileCenterX(t.x), tileCenterY(t.y) - 16);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // keyboard cursor
  if (isPlayerTurn) {
    const x = tileLeft(world.cursor.x), y = tileTop(world.cursor.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(x + 4.5, y + 4.5, TILE - 9, TILE - 9);
  }
}

// ---- unit sprites -----------------------------------------------------------

const SKIN = '#e8b98d';
const TEAM = {
  player: { main: '#3565b8', dark: '#24497f', light: '#7db4f2', trim: '#e8b64c' },
  enemy: { main: '#a03a30', dark: '#71271f', light: '#e07a68', trim: '#3a3a44' },
};

export function drawUnitSprite(ctx, unit, cx, feetY, scale, opts) {
  opts = opts || {};
  const s = scale;
  const team = TEAM[unit.side];
  const bob = opts.still ? 0 : Math.sin((opts.time || 0) * 2.4 + unit.bobPhase) * 1.6 * s;
  const y = feetY + bob;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(s, s);
  if (opts.flip) ctx.scale(-1, 1);

  // soft ground shadow (not bobbed)
  ctx.fillStyle = 'rgba(10,16,12,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 2 - bob / s, 17, 5.5, 0, 0, Math.PI * 2); ctx.fill();

  const robe = (color, dark) => {
    poly(ctx, [[-11, 0], [11, 0], [7, -30], [-7, -30]], color);
    poly(ctx, [[0, 0], [11, 0], [7, -30], [0, -30]], dark);
  };
  const head = (hy) => {
    circle(ctx, 0, hy, 7.4, SKIN);
    ctx.fillStyle = 'rgba(90,50,30,0.55)';
    ctx.beginPath(); ctx.arc(0, hy - 2.5, 7.4, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  };
  const torso = (color, dark) => {
    poly(ctx, [[-9, -14], [9, -14], [7.5, -34], [-7.5, -34]], color);
    poly(ctx, [[0, -14], [9, -14], [7.5, -34], [0, -34]], dark);
    ctx.fillStyle = '#4a3524';
    ctx.fillRect(-8.6, -17, 17.2, 3.6);
    ctx.fillStyle = team.trim;
    ctx.fillRect(-2.4, -17, 4.8, 3.6);
  };
  const legs = (color) => {
    ctx.fillStyle = color;
    ctx.fillRect(-7.5, -15, 6, 15);
    ctx.fillRect(1.5, -15, 6, 15);
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(-8.5, -2.6, 8, 2.8);
    ctx.fillRect(0.5, -2.6, 8, 2.8);
  };

  switch (unit.cls) {
    case 'warden': {
      legs('#3c465e');
      torso(team.main, team.dark);
      head(-41);
      // helmet with gold crest
      ctx.fillStyle = '#9aa6bc';
      ctx.beginPath(); ctx.arc(0, -42, 8.4, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8.4, -43, 16.8, 3);
      poly(ctx, [[-2, -50], [2, -50], [3.4, -43], [-3.4, -43]], '#e8b64c');
      // tower shield, the hero shape
      const sh = ctx.createLinearGradient(-19, 0, 3, 0);
      sh.addColorStop(0, '#4a7fd0'); sh.addColorStop(0.55, '#3565b8'); sh.addColorStop(1, '#274e8c');
      ctx.fillStyle = sh;
      rr(ctx, -20, -38, 21, 37, 6); ctx.fill();
      ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2.4;
      rr(ctx, -20, -38, 21, 37, 6); ctx.stroke();
      poly(ctx, [[-9.5, -33], [-4, -20], [-9.5, -7], [-15, -20]], '#ffd97a');
      circle(ctx, -9.5, -20, 3, '#fff3cf');
      // sword at the right hand
      ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(11, -24); ctx.lineTo(19, -40); ctx.stroke();
      ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(8.5, -27); ctx.lineTo(14, -21.5); ctx.stroke();
      break;
    }
    case 'longbow': {
      legs('#44503c');
      // cloak behind
      poly(ctx, [[-4, -36], [-15, -2], [-3, -2]], '#2e4a34');
      torso('#3f6b46', '#2e5236');
      head(-41);
      // hood
      ctx.fillStyle = '#35603f';
      ctx.beginPath(); ctx.arc(0, -42, 9, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      poly(ctx, [[-9, -42], [9, -42], [6, -33], [-6, -33]], '#2e5236');
      circle(ctx, 0, -40.5, 6.2, SKIN);
      // great bow, tall arc + string + nocked arrow
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(13, -27, 21, -Math.PI * 0.62, Math.PI * 0.62); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.4;
      const top = [13 + 21 * Math.cos(-Math.PI * 0.62), -27 + 21 * Math.sin(-Math.PI * 0.62)];
      const bot = [13 + 21 * Math.cos(Math.PI * 0.62), -27 + 21 * Math.sin(Math.PI * 0.62)];
      ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(4, -27); ctx.lineTo(bot[0], bot[1]); ctx.stroke();
      ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(4, -27); ctx.lineTo(30, -27); ctx.stroke();
      poly(ctx, [[30, -27], [25, -30], [25, -24]], '#dfe7f2');
      break;
    }
    case 'pyre': {
      robe('#5a3a78', '#452c5e');
      ctx.fillStyle = '#e8b64c';
      ctx.fillRect(-8, -20, 16, 3);
      head(-38);
      // tall pointed hat with brim
      poly(ctx, [[-8, -43], [9, -43], [3, -68]], '#4a2f66');
      poly(ctx, [[0, -43], [9, -43], [3, -68]], '#3c2754');
      ctx.fillStyle = '#5a3a78';
      ctx.beginPath(); ctx.ellipse(0, -43, 12.5, 3.4, 0, 0, Math.PI * 2); ctx.fill();
      circle(ctx, 3, -68, 2.6, '#ffb84c');
      // staff with ember orb + glow
      ctx.strokeStyle = '#5a4028'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(15, -46); ctx.stroke();
      const glow = ctx.createRadialGradient(15.5, -50, 1, 15.5, -50, 15);
      glow.addColorStop(0, 'rgba(255,170,70,0.95)');
      glow.addColorStop(0.45, 'rgba(255,110,50,0.55)');
      glow.addColorStop(1, 'rgba(255,110,50,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(15.5, -50, 15, 0, Math.PI * 2); ctx.fill();
      circle(ctx, 15.5, -50, 5, '#ffcf7a');
      circle(ctx, 15.5, -50, 2.8, '#fff3cf');
      break;
    }
    case 'mender': {
      robe('#e9e2d2', '#cfc4ab');
      ctx.fillStyle = '#b8a67e';
      ctx.fillRect(-8, -20, 16, 3);
      head(-38);
      // hair + circlet
      ctx.fillStyle = '#8a5a34';
      ctx.beginPath(); ctx.arc(0, -40, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -40, 3.4, 12); ctx.fillRect(4.6, -40, 3.4, 12);
      ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -40, 7.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      circle(ctx, 0, -47, 2.2, '#7fe0a8');
      // lantern staff with glowing cross
      ctx.strokeStyle = '#6e5234'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(13, -44); ctx.stroke();
      const glow = ctx.createRadialGradient(13, -48, 1, 13, -48, 14);
      glow.addColorStop(0, 'rgba(160,255,200,0.9)');
      glow.addColorStop(1, 'rgba(160,255,200,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(13, -48, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eafff2';
      ctx.fillRect(11.4, -55, 3.2, 13);
      ctx.fillRect(7.6, -50.5, 10.8, 3.2);
      break;
    }
    case 'rider': {
      // horse
      ctx.fillStyle = '#6e4a2e';
      ctx.beginPath(); ctx.ellipse(-1, -17, 19, 9.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7d5636';
      ctx.beginPath(); ctx.ellipse(-2, -19, 17, 8, 0, 0, Math.PI * 2); ctx.fill();
      poly(ctx, [[12, -22], [21, -34], [26, -31], [19, -17]], '#7d5636'); // neck
      poly(ctx, [[19, -35], [30, -33], [31, -27], [22, -26]], '#8a6238'); // head
      poly(ctx, [[20, -35], [22, -41], [24, -34]], '#6e4a2e');           // ear
      circle(ctx, 26, -31, 1.5, '#201812');
      // mane + tail
      poly(ctx, [[13, -24], [20, -36], [17, -22], [11, -18]], '#3c2a1a');
      poly(ctx, [[-19, -22], [-27, -8], [-20, -6], [-16, -17]], '#3c2a1a');
      // legs
      ctx.fillStyle = '#5f3f26';
      for (const lx of [-14, -7, 8, 14]) ctx.fillRect(lx, -13, 4.4, 13);
      ctx.fillStyle = '#2e2015';
      for (const lx of [-14, -7, 8, 14]) ctx.fillRect(lx - 0.6, -2.4, 5.6, 2.4);
      // saddle cloth in team blue
      poly(ctx, [[-9, -26], [7, -26], [9, -13], [-11, -13]], team.main);
      ctx.fillStyle = team.trim;
      ctx.fillRect(-10, -15.5, 18.5, 2.4);
      // rider, seated: torso lifted onto the saddle, legs gripping
      ctx.fillStyle = '#3c465e';
      ctx.fillRect(-8, -26, 5.4, 13);
      ctx.fillRect(3, -26, 5.4, 13);
      ctx.save();
      ctx.translate(0, -15);
      torso(team.main, team.dark);
      ctx.restore();
      head(-55);
      ctx.fillStyle = '#9aa6bc';
      ctx.beginPath(); ctx.arc(0, -56, 8.2, Math.PI, 0); ctx.fill();
      poly(ctx, [[-1.6, -64], [1.6, -64], [2.6, -57], [-2.6, -57]], team.light);
      // lance couched upward
      ctx.strokeStyle = '#8a6844'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(8, -34); ctx.lineTo(24, -62); ctx.stroke();
      poly(ctx, [[24, -62], [20, -55], [27, -54]], '#dfe7f2');
      poly(ctx, [[21, -56], [13, -52], [20, -49]], team.main); // pennant
      break;
    }
    case 'raider': {
      legs('#4a3a30');
      torso('#6e4a34', '#573a28');
      // fur collar
      ctx.fillStyle = '#8a7a68';
      ctx.beginPath(); ctx.ellipse(0, -34, 10.5, 4.6, 0, 0, Math.PI * 2); ctx.fill();
      head(-41);
      // iron cap + red band
      ctx.fillStyle = '#6a7284';
      ctx.beginPath(); ctx.arc(0, -42, 8.4, Math.PI, 0); ctx.fill();
      ctx.fillStyle = team.main;
      ctx.fillRect(-8.4, -44, 16.8, 3.4);
      // big axe raised
      ctx.strokeStyle = '#6e5234'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(10, -22); ctx.lineTo(20, -44); ctx.stroke();
      poly(ctx, [[20, -46], [30, -42], [29, -32], [19, -36]], '#b9c4d6');
      poly(ctx, [[20, -46], [30, -42], [26, -38], [19, -40]], '#dfe7f2');
      // round shield
      circle(ctx, -13, -22, 10.5, '#7a4a2e');
      ctx.strokeStyle = '#54341e'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-13, -22, 10.5, 0, Math.PI * 2); ctx.stroke();
      circle(ctx, -13, -22, 3.4, '#9aa6bc');
      break;
    }
    case 'slinger': {
      legs('#4c4438');
      torso('#7a6a4a', '#5f543a');
      head(-41);
      ctx.fillStyle = team.main;
      ctx.fillRect(-7.6, -46, 15.2, 4);
      poly(ctx, [[7.6, -45], [13, -40], [7.6, -39]], team.main);
      // sling whirling overhead
      ctx.strokeStyle = '#d8c9a0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(9, -34); ctx.quadraticCurveTo(20, -52, 12, -58); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, -34); ctx.quadraticCurveTo(2, -54, 12, -58); ctx.stroke();
      circle(ctx, 12, -58, 3.6, '#8b93a6');
      circle(ctx, 10.8, -59.2, 1.4, '#c6cede');
      // stone pouch
      ctx.fillStyle = '#6e5234';
      ctx.beginPath(); ctx.ellipse(-10, -18, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'brute': {
      legs('#3e3a44');
      // massive torso
      poly(ctx, [[-14, -12], [14, -12], [12, -38], [-12, -38]], '#4c4654');
      poly(ctx, [[0, -12], [14, -12], [12, -38], [0, -38]], '#3c3744');
      ctx.fillStyle = '#2c2833';
      ctx.fillRect(-13, -16, 26, 4.4);
      ctx.fillStyle = '#c9a45c';
      ctx.fillRect(-3.4, -16, 6.8, 4.4);
      // pauldrons
      circle(ctx, -14, -36, 8.6, '#6a7284');
      circle(ctx, 14, -36, 8.6, '#6a7284');
      circle(ctx, -16, -39, 3, '#a7afc2');
      circle(ctx, 12, -39, 3, '#a7afc2');
      // small head, iron helm, red plume of cloth
      head(-45);
      ctx.fillStyle = '#565e70';
      ctx.beginPath(); ctx.arc(0, -46, 8, Math.PI, 0); ctx.fill();
      ctx.fillRect(-8, -47, 16, 3.4);
      poly(ctx, [[-2, -54], [2, -54], [3, -47], [-3, -47]], team.main);
      // maul resting head-down
      ctx.strokeStyle = '#6e5234'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(17, -30); ctx.lineTo(21, -6); ctx.stroke();
      ctx.fillStyle = '#7d8698';
      rr(ctx, 13, -14, 17, 11, 3); ctx.fill();
      ctx.strokeStyle = '#4c5468'; ctx.lineWidth = 2;
      rr(ctx, 13, -14, 17, 11, 3); ctx.stroke();
      break;
    }
    case 'warlord': {
      // cape
      poly(ctx, [[-6, -38], [-19, 0], [2, 0], [4, -34]], '#5e1f1a');
      legs('#2e2a36');
      torso('#3c3748', '#2a2634');
      ctx.fillStyle = '#c9a45c';
      ctx.fillRect(-7.5, -34, 15, 3);
      head(-41);
      // crowned helm
      ctx.fillStyle = '#565e70';
      ctx.beginPath(); ctx.arc(0, -42, 8.6, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#c9a45c';
      for (let i = -2; i <= 2; i++) poly(ctx, [[i * 3.4 - 1.6, -49], [i * 3.4 + 1.6, -49], [i * 3.4, -55]], '#e8b64c');
      ctx.fillRect(-8.6, -50, 17.2, 3);
      // greatsword point-down, both hands implied
      ctx.strokeStyle = '#dfe7f2'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(14, -30); ctx.lineTo(17, -4); ctx.stroke();
      ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, -31); ctx.lineTo(19, -29); ctx.stroke();
      circle(ctx, 13.4, -33, 2.8, '#c94f42');
      break;
    }
    default: {
      legs('#444'); torso(team.main, team.dark); head(-41);
    }
  }

  if (opts.flash) {
    // Hit flash: a soft white wash over the silhouette's bounding
    // ellipse (never a hard rectangle over the board).
    const wash = ctx.createRadialGradient(0, -28, 4, 0, -28, 34);
    wash.addColorStop(0, 'rgba(255,255,255,0.75)');
    wash.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.ellipse(0, -28, 26, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBoardUnit(ctx, world, unit) {
  const cx = unit.px + (unit.lunge > 0 ? unit.lungeDx * 9 * Math.sin((0.32 - unit.lunge) / 0.32 * Math.PI) : 0);
  const feetY = unit.py + 26 + (unit.lunge > 0 ? unit.lungeDy * 7 * Math.sin((0.32 - unit.lunge) / 0.32 * Math.PI) : 0);
  const isActive = world.active === unit && world.screen === 'battle';

  if (isActive) {
    const pulse = 0.75 + 0.25 * Math.sin(world.time * 4);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = COLORS.goldBright;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(unit.px, unit.py + 27, 27, 10.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // bouncing marker above the active unit
    const my = unit.py - 52 + Math.sin(world.time * 4) * 3.5;
    poly(ctx, [[unit.px - 8, my], [unit.px + 8, my], [unit.px, my + 11]], COLORS.goldBright);
    ctx.strokeStyle = '#8a6420'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(unit.px - 8, my); ctx.lineTo(unit.px + 8, my); ctx.lineTo(unit.px, my + 11);
    ctx.closePath(); ctx.stroke();
  }

  drawUnitSprite(ctx, unit, cx, feetY, 1.02, {
    time: world.time, flash: unit.flash > 0, flip: unit.side === 'enemy',
  });

  // HP bar + number under the unit
  const bw = 46, bx = unit.px - bw / 2, by = unit.py + 30;
  ctx.fillStyle = 'rgba(10,14,22,0.82)';
  rr(ctx, bx - 1.5, by - 1.5, bw + 3, 9, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#63c96e' : frac > 0.25 ? '#e8b64c' : '#e05a4a';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 6, 2.5); ctx.fill(); }
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10,14,22,0.9)';
  ctx.lineWidth = 3;
  const label = unit.hp + '/' + unit.maxHp;
  ctx.strokeText(label, unit.px, by + 17);
  ctx.fillText(label, unit.px, by + 17);
}

// ---- effects ----------------------------------------------------------------

function drawProjectiles(ctx, world) {
  for (const pr of world.projectiles) {
    const t = Math.min(1, pr.t / pr.dur);
    const x = pr.x0 + (pr.x1 - pr.x0) * t;
    const y = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * 46;
    if (pr.kind === 'arrow') {
      const ang = Math.atan2((pr.y1 - pr.y0) - Math.cos(t * Math.PI) * 46 * Math.PI / 1, pr.x1 - pr.x0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0) + (0.5 - t) * 0.7);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
      poly(ctx, [[15, 0], [9, -3.4], [9, 3.4]], '#dfe7f2');
      poly(ctx, [[-13, 0], [-18, -4], [-16, 0], [-18, 4]], '#c94f42');
      ctx.restore();
      void ang;
    } else {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 20);
      glow.addColorStop(0, 'rgba(255,190,90,0.95)');
      glow.addColorStop(0.5, 'rgba(255,110,50,0.6)');
      glow.addColorStop(1, 'rgba(255,110,50,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.fill();
      circle(ctx, x, y, 5.5, '#ffcf7a');
      circle(ctx, x, y, 3, '#fff3cf');
    }
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    circle(ctx, p.x, p.y, p.size, p.color);
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, world) {
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    const scale = f.big ? 25 : 19;
    ctx.font = '800 ' + scale + 'px "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(12,16,26,0.92)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
}

function drawBanner(ctx, world) {
  const cx = BOARD_X + BOARD_W / 2;
  const cy = BOARD_Y + 58;
  ctx.fillStyle = 'rgba(16,20,34,0.85)';
  rr(ctx, cx - 252, cy - 36, 504, 72, 12); ctx.fill();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.4;
  rr(ctx, cx - 252, cy - 36, 504, 72, 12); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 31px Georgia, "Times New Roman", serif';
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText(world.banner.text, cx, cy - 1);
  ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText(world.banner.sub, cx, cy + 25);
}

// ---- full-screen scenes -------------------------------------------------------

function drawRidgeScene(ctx, world) {
  drawBackdrop(ctx, world);
  // layered ridges
  const ridge = (baseY, color, seed, amp) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    for (let i = 0; i <= 16; i++) {
      const x = (i / 16) * VIEW_W;
      const y = baseY - tileHash(i, seed, 7) * amp - (i % 2 ? amp * 0.4 : 0);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.closePath(); ctx.fill();
  };
  ridge(520, '#232f56', 31, 190);
  // snow caps on the far ridge
  ctx.fillStyle = 'rgba(230,238,255,0.8)';
  for (let i = 0; i <= 16; i += 2) {
    const x = (i / 16) * VIEW_W;
    const y = 520 - tileHash(i, 31, 7) * 190;
    poly(ctx, [[x - 22, y + 26], [x, y], [x + 22, y + 26], [x + 8, y + 18], [x, y + 26], [x - 9, y + 17]], 'rgba(230,238,255,0.75)');
  }
  ridge(620, '#1a2342', 47, 150);
  ridge(720, '#121830', 59, 110);
  // pine silhouettes on the near ridge
  for (let i = 0; i < 22; i++) {
    const x = tileHash(i, 61, 3) * VIEW_W;
    const y = 668 + tileHash(i, 67, 5) * 40;
    drawPine(ctx, x, y, 1.15, '#0d1329');
  }
  // village lights in the valley
  for (let i = 0; i < 14; i++) {
    const x = 180 + tileHash(i, 71, 9) * 920;
    const y = 596 + tileHash(i, 73, 11) * 66;
    const glow = ctx.createRadialGradient(x, y, 0.5, x, y, 13);
    glow.addColorStop(0, 'rgba(255,205,110,0.9)');
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 13, y - 13, 26, 26);
    circle(ctx, x, y, 2, '#ffd97a');
  }
}

export function drawTitle(ctx, world) {
  drawRidgeScene(ctx, world);
  ctx.textAlign = 'center';
  ctx.font = '800 96px Georgia, "Times New Roman", serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(10,13,24,0.85)';
  ctx.strokeText('RIDGEFALL', VIEW_W / 2, 196);
  const gold = ctx.createLinearGradient(0, 110, 0, 200);
  gold.addColorStop(0, '#ffe9b0');
  gold.addColorStop(0.55, '#e8b64c');
  gold.addColorStop(1, '#b9822e');
  ctx.fillStyle = gold;
  ctx.fillText('RIDGEFALL', VIEW_W / 2, 196);

  ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#e6ecfa';
  ctx.fillText('Five defenders. One mountain pass. Three battles to hold it.', VIEW_W / 2, 240);

  // the party standing on the near ridge, large
  const party = world.units.filter(u => u.side === 'player');
  const spots = [[430, 612], [545, 628], [650, 616], [752, 628], [858, 610]];
  party.forEach((u, i) => {
    drawUnitSprite(ctx, u, spots[i][0], spots[i][1], 1.9, { time: world.time });
    ctx.font = '700 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#cfe0ff';
    ctx.fillText(u.name, spots[i][0], spots[i][1] + 26);
  });

  ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText('Click or press Enter to begin', VIEW_W / 2, 330);
  ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#b9c6e2';
  ctx.fillText('Units act in Speed order — watch the strip at the top.  Blue tiles move, red tiles strike.', VIEW_W / 2, 366);
  ctx.fillText('Forests hide you, hills extend your reach, and the bridge is where battles turn.', VIEW_W / 2, 394);
  if (world.bestMap > 0) {
    ctx.fillStyle = '#8fa3c8';
    ctx.fillText('Furthest map reached: ' + world.bestMap + ' of 3', VIEW_W / 2, 432);
  }
}

export function drawEndOverlay(ctx, world) {
  ctx.fillStyle = 'rgba(10,13,24,0.68)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  if (world.screen === 'victory') {
    ctx.font = '800 72px Georgia, serif';
    ctx.fillStyle = COLORS.goldBright;
    ctx.fillText('THE PASS HOLDS', cx, 250);
    ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#e6ecfa';
    ctx.fillText('The warlord is broken, the village bells ring, and the ridge is yours.', cx, 300);
    const party = world.units.filter(u => u.side === 'player');
    party.forEach((u, i) => {
      drawUnitSprite(ctx, u, cx - 220 + i * 110, 470, 1.7, { time: world.time });
      ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#cfe0ff';
      ctx.fillText(u.name + '  ' + u.hp + '/' + u.maxHp, cx - 220 + i * 110, 498);
    });
    ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.goldBright;
    ctx.fillText('Click or press Enter to play again', cx, 570);
  } else if (world.screen === 'gameover') {
    ctx.font = '800 72px Georgia, serif';
    ctx.fillStyle = '#f08a7a';
    ctx.fillText('THE PASS FALLS', cx, 260);
    ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#e6ecfa';
    ctx.fillText('Every defender is down on ' + world.map.name + '. The raiders take the ridge — this time.', cx, 312);
    ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.goldBright;
    ctx.fillText('Click or press Enter to retry this map', cx, 400);
  } else if (world.paused) {
    ctx.font = '800 56px Georgia, serif';
    ctx.fillStyle = COLORS.parchment;
    ctx.fillText('PAUSED', cx, 320);
    ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#cfe0ff';
    ctx.fillText('Press P or Esc to resume · M toggles sound', cx, 366);
  }
}
