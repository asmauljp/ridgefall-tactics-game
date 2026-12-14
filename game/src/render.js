// RIDGEFALL board renderer (v4): a dusk-lit valley painted in layers —
// textured meadow, dirt road, foaming river, plank bridge, pine woods,
// rocky hills, lamplit village and a torchlit keep — with bracketed
// move/attack overlays that never wash the terrain away, big chibi
// units with exaggerated class props, and cinematic foreground framing.

import {
  VIEW_W, VIEW_H, TILE, COLS, ROWS, BOARD_X, BOARD_Y, BOARD_W, BOARD_H,
  COLORS, tileCenterX, tileCenterY, tileLeft, tileTop,
} from './config.js';
import { tileHash } from './random.js';
import { attackRing, key, pathTo } from './grid.js';

const INK = '#17202e';

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function line(ctx, x0, y0, x1, y1, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function glowDot(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBackdrop(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#241a3e');
  g.addColorStop(0.45, '#33204a');
  g.addColorStop(1, '#191226');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(90,60,120,0.35)';
  poly(ctx, [[0, 720], [0, 640], [180, 560], [360, 640], [560, 545], [760, 650],
    [980, 560], [1160, 640], [1280, 580], [1280, 720]]);
  ctx.fill();
  ctx.fillStyle = 'rgba(40,26,64,0.55)';
  poly(ctx, [[0, 720], [0, 690], [240, 620], [470, 695], [720, 615], [960, 700],
    [1180, 635], [1280, 685], [1280, 720]]);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  rr(ctx, BOARD_X - 12, BOARD_Y - 12, BOARD_W + 24, BOARD_H + 24, 18);
  const fg = ctx.createLinearGradient(0, BOARD_Y - 12, 0, BOARD_Y + BOARD_H + 12);
  fg.addColorStop(0, '#4a3220');
  fg.addColorStop(0.5, '#38250f');
  fg.addColorStop(1, '#2a1a0c');
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.restore();
  rr(ctx, BOARD_X - 12, BOARD_Y - 12, BOARD_W + 24, BOARD_H + 24, 18);
  ctx.strokeStyle = 'rgba(232,182,76,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  rr(ctx, BOARD_X - 4, BOARD_Y - 4, BOARD_W + 8, BOARD_H + 8, 12);
  ctx.strokeStyle = 'rgba(255,217,122,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

const MEADOW = ['#69a844', '#5f9c3e', '#74b34c', '#649f42', '#6cab47'];

function grassTile(ctx, x, y, tx, ty) {
  const h = tileHash(tx, ty, 3);
  ctx.fillStyle = MEADOW[Math.floor(h * MEADOW.length) % MEADOW.length];
  ctx.fillRect(x, y, TILE, TILE);
  for (let i = 0; i < 3; i++) {
    const px = x + 8 + tileHash(tx, ty, 10 + i) * 50;
    const py = y + 8 + tileHash(tx, ty, 20 + i) * 50;
    ctx.fillStyle = i % 2 ? 'rgba(46,96,34,0.20)' : 'rgba(168,214,110,0.18)';
    ellipse(ctx, px, py, 13 + tileHash(tx, ty, 30 + i) * 12, 6 + tileHash(tx, ty, 40 + i) * 5);
    ctx.fill();
  }
  const g = ctx.createLinearGradient(x, y, x, y + TILE);
  g.addColorStop(0, 'rgba(255,190,110,0.13)');
  g.addColorStop(0.5, 'rgba(255,190,110,0)');
  g.addColorStop(1, 'rgba(20,40,60,0.14)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TILE, TILE);
}

function grassDetail(ctx, x, y, tx, ty) {
  for (let i = 0; i < 4; i++) {
    const gx = x + 6 + tileHash(tx, ty, 50 + i) * 54;
    const gy = y + 12 + tileHash(tx, ty, 60 + i) * 48;
    ctx.strokeStyle = i % 2 ? '#3f7d2c' : '#8fce62';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let b = -1; b <= 1; b++) {
      ctx.beginPath();
      ctx.moveTo(gx + b * 3, gy);
      ctx.quadraticCurveTo(gx + b * 4, gy - 6, gx + b * 6, gy - 10 - tileHash(tx, ty, 70 + i) * 4);
      ctx.stroke();
    }
  }
  const fh = tileHash(tx, ty, 81);
  if (fh > 0.45) {
    const n = fh > 0.8 ? 4 : 2;
    const cols = ['#ffd97a', '#ffb7d5', '#ffffff', '#c9a7ff'];
    for (let i = 0; i < n; i++) {
      const fx = x + 8 + tileHash(tx, ty, 82 + i) * 50;
      const fy = y + 10 + tileHash(tx, ty, 90 + i) * 46;
      ctx.fillStyle = cols[Math.floor(tileHash(tx, ty, 95 + i) * 4) % 4];
      for (let p = 0; p < 4; p++) {
        const a = p * Math.PI / 2 + 0.4;
        ellipse(ctx, fx + Math.cos(a) * 2.6, fy + Math.sin(a) * 2.6, 2.4, 2.4);
        ctx.fill();
      }
      ctx.fillStyle = '#e8862e';
      ellipse(ctx, fx, fy, 1.7, 1.7);
      ctx.fill();
    }
  }
  if (tileHash(tx, ty, 99) > 0.62) {
    const sx = x + 12 + tileHash(tx, ty, 100) * 42;
    const sy = y + 16 + tileHash(tx, ty, 101) * 38;
    ctx.fillStyle = 'rgba(30,50,30,0.25)';
    ellipse(ctx, sx + 2, sy + 4, 9, 3.5);
    ctx.fill();
    ctx.fillStyle = '#9aa3a8';
    ellipse(ctx, sx, sy, 8, 5.5);
    ctx.fill();
    ctx.fillStyle = '#c3ccd1';
    ellipse(ctx, sx - 2, sy - 2, 4.5, 2.8);
    ctx.fill();
  }
}

function dirtRoad(ctx, mapIndex) {
  const routes = [
    [[-0.6, 4.4], [2.2, 4.1], [4.4, 3.4], [6.6, 4.2], [9.2, 4.0], [11.4, 4.5], [14.4, 4.2]],
    [[-0.6, 5.6], [2.0, 5.2], [4.2, 5.0], [6.2, 4.7], [7.5, 4.7], [9.6, 5.2], [12.0, 5.6], [14.4, 5.2]],
    [[-0.6, 4.6], [2.4, 4.4], [5.0, 4.8], [7.6, 4.4], [9.8, 4.3], [11.6, 4.4], [14.4, 4.4]],
  ];
  const pts = routes[mapIndex] || routes[0];
  const px = pts.map(p => [BOARD_X + (p[0] + 0.5) * TILE, BOARD_Y + (p[1] + 0.5) * TILE]);
  const trace = (width, style) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px[0][0], px[0][1]);
    for (let i = 1; i < px.length - 1; i++) {
      const mx = (px[i][0] + px[i + 1][0]) / 2;
      const my = (px[i][1] + px[i + 1][1]) / 2;
      ctx.quadraticCurveTo(px[i][0], px[i][1], mx, my);
    }
    ctx.lineTo(px[px.length - 1][0], px[px.length - 1][1]);
    ctx.stroke();
  };
  trace(34, 'rgba(110,78,42,0.75)');
  trace(25, 'rgba(172,130,76,0.9)');
  trace(15, 'rgba(205,168,108,0.95)');
  ctx.setLineDash([3, 9]);
  trace(2, 'rgba(110,80,44,0.5)');
  ctx.setLineDash([]);
}

function riverTile(ctx, x, y, tx, ty, time) {
  const g = ctx.createLinearGradient(x, y, x + TILE, y);
  g.addColorStop(0, '#1d5f8a');
  g.addColorStop(0.5, '#2b84b8');
  g.addColorStop(1, '#1a557e');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TILE, TILE);
  for (let i = 0; i < 4; i++) {
    const sx = x + 6 + tileHash(tx, ty, 110 + i) * 46;
    const sy = y + ((tileHash(tx, ty, 120 + i) * TILE + time * 14) % TILE);
    ctx.strokeStyle = i === 0 ? 'rgba(255,214,140,0.75)' : 'rgba(190,232,255,0.55)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 7, sy - 3, sx + 15, sy);
    ctx.stroke();
  }
  for (const side of [0, 1]) {
    const bx = side ? x + TILE - 3 : x + 3;
    for (let i = 0; i < 3; i++) {
      const fy = y + 8 + i * 24 + tileHash(tx, ty, 130 + side * 3 + i) * 8;
      ctx.fillStyle = 'rgba(240,252,255,0.85)';
      ellipse(ctx, bx, fy, 4.5, 2.6);
      ctx.fill();
      ellipse(ctx, bx + (side ? -5 : 5), fy + 5, 3, 1.8);
      ctx.fill();
    }
    ctx.fillStyle = '#8b959c';
    ellipse(ctx, side ? x + TILE - 1 : x + 1, y + 14 + tileHash(tx, ty, 140 + side) * 38, 5, 4);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(214,178,110,0.5)';
  ctx.fillRect(x, y, 3, TILE);
  ctx.fillRect(x + TILE - 3, y, 3, TILE);
}

function bridgeTile(ctx, x, y, tx, ty, time) {
  riverTile(ctx, x, y, tx, ty, time);
  ctx.fillStyle = '#7d868e';
  rr(ctx, x - 2, y + 4, 12, TILE - 8, 4); ctx.fill();
  rr(ctx, x + TILE - 10, y + 4, 12, TILE - 8, 4); ctx.fill();
  ctx.fillStyle = '#98a2aa';
  rr(ctx, x - 2, y + 4, 12, 10, 4); ctx.fill();
  rr(ctx, x + TILE - 10, y + 4, 12, 10, 4); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const py = y + 5 + i * 12;
    ctx.fillStyle = i % 2 ? '#9a6b3d' : '#a97a47';
    rr(ctx, x + 2, py, TILE - 4, 10, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,44,20,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 8, py + 5);
    ctx.quadraticCurveTo(x + TILE / 2, py + 3, x + TILE - 8, py + 5);
    ctx.stroke();
    ctx.fillStyle = '#5d3f22';
    ellipse(ctx, x + 9, py + 5, 1.8, 1.8); ctx.fill();
    ellipse(ctx, x + TILE - 9, py + 5, 1.8, 1.8); ctx.fill();
  }
  for (const ry of [y + 6, y + TILE - 6]) {
    for (const rx of [x + 6, x + TILE / 2, x + TILE - 6]) {
      ctx.fillStyle = '#6d4a28';
      rr(ctx, rx - 3, ry - 9, 6, 13, 2);
      ctx.fill();
      ctx.fillStyle = '#8a6238';
      ellipse(ctx, rx, ry - 9, 3.6, 2.6);
      ctx.fill();
    }
    ctx.strokeStyle = '#d9c39a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 6, ry - 8);
    ctx.quadraticCurveTo(x + TILE * 0.28, ry - 2, x + TILE / 2, ry - 8);
    ctx.quadraticCurveTo(x + TILE * 0.72, ry - 2, x + TILE - 6, ry - 8);
    ctx.stroke();
  }
  for (const [lx, ly] of [[x + 6, y + 2], [x + TILE - 6, y + 2], [x + 6, y + TILE - 2], [x + TILE - 6, y + TILE - 2]]) {
    glowDot(ctx, lx, ly, 17, 'rgba(255,190,90,0.55)');
    ctx.fillStyle = '#ffca6a';
    rr(ctx, lx - 3.5, ly - 4.5, 7, 9, 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function pineTree(ctx, cx, baseY, s, tone) {
  const tones = [
    ['#1f5c33', '#2b7a42', '#3f9c55'],
    ['#265f2e', '#33803c', '#4da653'],
    ['#1c5238', '#28704a', '#3b9463'],
  ][tone % 3];
  ctx.fillStyle = 'rgba(24,44,26,0.35)';
  ellipse(ctx, cx + 6 * s, baseY + 2, 20 * s, 5 * s);
  ctx.fill();
  ctx.fillStyle = '#5d3f22';
  rr(ctx, cx - 3 * s, baseY - 12 * s, 6 * s, 13 * s, 2 * s);
  ctx.fill();
  const layers = [[30, 0], [24, 20], [17, 38], [10, 54]];
  layers.forEach(([w, lift], i) => {
    const topY = baseY - (26 + lift) * s;
    const botY = baseY - lift * s - 4 * s;
    ctx.fillStyle = tones[Math.min(i, 2)];
    poly(ctx, [
      [cx, topY],
      [cx + w * s * 0.55, botY - 8 * s],
      [cx + w * s, botY],
      [cx + w * s * 0.45, botY - 3 * s],
      [cx, botY + 2 * s],
      [cx - w * s * 0.45, botY - 3 * s],
      [cx - w * s, botY],
      [cx - w * s * 0.55, botY - 8 * s],
    ]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,110,0.5)';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.lineTo(cx + w * s * 0.8, botY - 3 * s);
    ctx.stroke();
  });
}

function forestTile(ctx, x, y, tx, ty) {
  ctx.fillStyle = 'rgba(30,80,40,0.28)';
  ellipse(ctx, x + TILE / 2, y + TILE - 10, 30, 9);
  ctx.fill();
  const tone = Math.floor(tileHash(tx, ty, 150) * 3);
  pineTree(ctx, x + 16 + tileHash(tx, ty, 151) * 8, y + TILE - 4, 0.98, tone + 1);
  pineTree(ctx, x + TILE - 15 - tileHash(tx, ty, 152) * 8, y + TILE - 2, 1.14, tone);
  pineTree(ctx, x + TILE / 2 + (tileHash(tx, ty, 153) - 0.5) * 14, y + TILE - 16, 0.8, tone + 2);
}

function hillTile(ctx, x, y, tx, ty) {
  const cx = x + TILE / 2;
  ctx.fillStyle = 'rgba(70,60,30,0.3)';
  ellipse(ctx, cx + 4, y + TILE - 7, 31, 8);
  ctx.fill();
  const g = ctx.createLinearGradient(x, y + 8, x, y + TILE);
  g.addColorStop(0, '#a8a15e');
  g.addColorStop(0.55, '#8f9250');
  g.addColorStop(1, '#6f7f42');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x + 3, y + TILE - 6);
  ctx.quadraticCurveTo(x + 8, y + 22, cx - 6, y + 14);
  ctx.quadraticCurveTo(cx + 12, y + 8, x + TILE - 10, y + 26);
  ctx.quadraticCurveTo(x + TILE - 2, y + TILE - 14, x + TILE - 3, y + TILE - 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,70,36,0.65)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = '#b5ac72';
  ellipse(ctx, cx + 2, y + 16, 17, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 6, y + 14);
  ctx.quadraticCurveTo(cx + 12, y + 8, x + TILE - 10, y + 26);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const rx = x + 14 + tileHash(tx, ty, 160 + i) * 38;
    const ry = y + 24 + tileHash(tx, ty, 165 + i) * 26;
    ctx.fillStyle = i % 2 ? '#8d9299' : '#a7adb3';
    poly(ctx, [[rx - 9, ry + 6], [rx - 3, ry - 7], [rx + 5, ry - 4], [rx + 9, ry + 6]]);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    poly(ctx, [[rx - 3, ry - 7], [rx + 5, ry - 4], [rx + 1, ry + 2], [rx - 4, ry + 1]]);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,80,40,0.45)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 38 + i * 11);
    ctx.quadraticCurveTo(cx, y + 32 + i * 11, x + TILE - 12, y + 40 + i * 10);
    ctx.stroke();
  }
}

function villageTile(ctx, x, y, tx, ty, time) {
  const cx = x + TILE / 2;
  const base = y + TILE - 8;
  ctx.fillStyle = 'rgba(60,44,24,0.3)';
  ellipse(ctx, cx + 3, base + 3, 28, 7);
  ctx.fill();
  ctx.fillStyle = '#f0dcb4';
  rr(ctx, cx - 21, base - 30, 42, 30, 3);
  ctx.fill();
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  line(ctx, cx - 21, base - 15, cx + 21, base - 15, '#a07a48', 2);
  line(ctx, cx - 7, base - 30, cx - 7, base, '#a07a48', 2);
  line(ctx, cx + 12, base - 30, cx + 12, base, '#a07a48', 2);
  const roofTone = tileHash(tx, ty, 170) > 0.5 ? '#b4552f' : '#9c6a33';
  ctx.fillStyle = roofTone;
  poly(ctx, [[cx - 27, base - 28], [cx, base - 52], [cx + 27, base - 28], [cx + 20, base - 24], [cx - 20, base - 24]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,36,16,0.6)';
  ctx.lineWidth = 1.6;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 9, base - 30 - (2 - Math.abs(i)) * 6);
    ctx.lineTo(cx + i * 11, base - 25);
    ctx.stroke();
  }
  line(ctx, cx - 27, base - 28, cx, base - 52, 'rgba(255,205,130,0.7)', 2.4);
  ctx.fillStyle = '#8d7a68';
  rr(ctx, cx + 12, base - 50, 8, 14, 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const ph = (time * 0.22 + tileHash(tx, ty, 171) + i / 3) % 1;
    ctx.fillStyle = 'rgba(245,240,235,' + (0.5 * (1 - ph)).toFixed(3) + ')';
    ellipse(ctx, cx + 16 + ph * 10, base - 54 - ph * 20, 3 + ph * 6, 2.4 + ph * 4.5);
    ctx.fill();
  }
  ctx.fillStyle = '#6d4a28';
  rr(ctx, cx - 5, base - 18, 11, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd97a';
  ellipse(ctx, cx + 3.5, base - 9, 1.6, 1.6);
  ctx.fill();
  for (const wx of [cx - 16, cx + 13]) {
    glowDot(ctx, wx + 4, base - 20, 13, 'rgba(255,190,90,0.5)');
    ctx.fillStyle = '#ffca6a';
    rr(ctx, wx, base - 25, 9, 10, 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    line(ctx, wx + 4.5, base - 25, wx + 4.5, base - 15, '#7a5a34', 1.4);
  }
  for (let i = 0; i < 4; i++) line(ctx, x + 6 + i * 6, base + 1, x + 6 + i * 6, base - 7, '#8a6238', 2.4);
  line(ctx, x + 4, base - 4, x + 26, base - 4, '#8a6238', 2);
}

function fortTile(ctx, x, y, tx, ty, time) {
  const cx = x + TILE / 2;
  const base = y + TILE - 6;
  ctx.fillStyle = 'rgba(40,44,60,0.35)';
  ellipse(ctx, cx + 3, base + 3, 30, 7);
  ctx.fill();
  const g = ctx.createLinearGradient(x, y + 14, x, base);
  g.addColorStop(0, '#9aa7b8');
  g.addColorStop(1, '#6d7c92');
  ctx.fillStyle = g;
  rr(ctx, x + 6, y + 22, TILE - 12, base - y - 22, 4);
  ctx.fill();
  for (let rI = 0; rI < 3; rI++) {
    const ly = y + 34 + rI * 11;
    line(ctx, x + 8, ly, x + TILE - 8, ly, 'rgba(40,50,70,0.4)', 1.4);
    for (let cI = 0; cI < 3; cI++) {
      const lx = x + 16 + cI * 17 + (rI % 2) * 8;
      line(ctx, lx, ly - 11, lx, ly, 'rgba(40,50,70,0.35)', 1.3);
    }
  }
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#aebacd' : '#93a4ba';
    rr(ctx, x + 7 + i * 14, y + 12, 10, 13, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,70,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  line(ctx, x + 6, y + 22, x + TILE - 6, y + 22, 'rgba(255,215,150,0.65)', 2.2);
  ctx.fillStyle = '#3a2c1c';
  ctx.beginPath();
  ctx.moveTo(cx - 10, base);
  ctx.lineTo(cx - 10, base - 16);
  ctx.quadraticCurveTo(cx, base - 28, cx + 10, base - 16);
  ctx.lineTo(cx + 10, base);
  ctx.closePath();
  ctx.fill();
  for (let i = -1; i <= 1; i++) line(ctx, cx + i * 6, base - 20, cx + i * 6, base, '#aebacd', 1.8);
  line(ctx, cx - 10, base - 10, cx + 10, base - 10, '#aebacd', 1.8);
  line(ctx, cx + 20, y + 24, cx + 20, y + 2, '#5d3f22', 3);
  const wave = Math.sin(time * 2.4 + tx * 1.7 + ty) * 2.5;
  ctx.fillStyle = '#b03a30';
  poly(ctx, [[cx + 20, y + 3], [cx + 36, y + 7 + wave], [cx + 20, y + 14]]);
  ctx.fill();
  ctx.fillStyle = '#ffd97a';
  ellipse(ctx, cx + 26, y + 8 + wave * 0.5, 2.6, 2.6);
  ctx.fill();
  for (const txp of [x + 13, x + TILE - 13]) {
    line(ctx, txp, base - 8, txp, base - 20, '#5d3f22', 3.4);
    const flick = Math.sin(time * 9 + txp) * 1.6;
    glowDot(ctx, txp, base - 26, 19, 'rgba(255,170,70,0.6)');
    ctx.fillStyle = '#ff9a3c';
    ellipse(ctx, txp, base - 26 + flick * 0.4, 4.6, 7.5 + flick);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ellipse(ctx, txp, base - 24, 2.4, 4.2);
    ctx.fill();
  }
  ctx.fillStyle = '#2c3648';
  rr(ctx, cx - 2, y + 28, 4, 10, 2);
  ctx.fill();
}

function bracketTile(ctx, x, y, fill, edge, strong) {
  const inset = 3;
  ctx.fillStyle = fill;
  rr(ctx, x + inset, y + inset, TILE - inset * 2, TILE - inset * 2, 9);
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = strong ? 3.2 : 2.2;
  rr(ctx, x + inset, y + inset, TILE - inset * 2, TILE - inset * 2, 9);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = strong ? 3.6 : 2.8;
  ctx.lineCap = 'round';
  const L = 13;
  const corners = [
    [x + inset, y + inset, 1, 1], [x + TILE - inset, y + inset, -1, 1],
    [x + inset, y + TILE - inset, 1, -1], [x + TILE - inset, y + TILE - inset, -1, -1],
  ];
  for (const [cxp, cyp, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cxp + dx * L, cyp);
    ctx.lineTo(cxp, cyp);
    ctx.lineTo(cxp, cyp + dy * L);
    ctx.stroke();
  }
}

function drawOverlays(ctx, world) {
  const active = world.active;
  if (world.screen !== 'battle' || !active || active.side !== 'player' || world.phase === 'anim') return;
  const heal = active.cls === 'mender';
  for (const t of attackRing(world.map, active, active.x, active.y)) {
    const isTarget = world.forecastTarget &&
      world.forecastTarget.x === t.x && world.forecastTarget.y === t.y;
    bracketTile(ctx, tileLeft(t.x), tileTop(t.y),
      heal ? 'rgba(30,190,120,0.42)' : isTarget ? 'rgba(255,64,40,0.62)' : 'rgba(255,52,32,0.56)',
      heal ? 'rgba(140,255,200,0.95)' : 'rgba(255,166,130,0.95)', isTarget);
  }
  for (const rec of world.reachable.values()) {
    if (rec.x === active.x && rec.y === active.y) continue;
    const fade = Math.max(0.2, 0.5 - rec.cost * 0.055);
    bracketTile(ctx, tileLeft(rec.x), tileTop(rec.y),
      'rgba(18,92,255,' + fade.toFixed(2) + ')', 'rgba(150,214,255,0.95)', false);
  }
  const hover = world.hover;
  if (hover && world.reachable.has(key(hover.x, hover.y)) &&
      !(hover.x === active.x && hover.y === active.y)) {
    const path = pathTo(world.reachable, hover.x, hover.y);
    if (path.length > 1) {
      ctx.save();
      ctx.setLineDash([2, 11]);
      ctx.lineCap = 'round';
      for (const [col, w] of [['rgba(60,36,8,0.55)', 7], ['#ffd97a', 4.4]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath();
        path.forEach((p, i) => {
          const cxp = tileCenterX(p.x), cyp = tileCenterY(p.y) + 16;
          if (i === 0) ctx.moveTo(cxp, cyp); else ctx.lineTo(cxp, cyp);
        });
        ctx.stroke();
      }
      ctx.restore();
      const dest = path[path.length - 1];
      const dxp = tileCenterX(dest.x), dyp = tileCenterY(dest.y) + 16;
      ctx.fillStyle = '#ffd97a';
      ellipse(ctx, dxp, dyp, 7, 7);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  if (world.cursor) {
    ctx.strokeStyle = 'rgba(255,240,190,0.95)';
    ctx.lineWidth = 2.6;
    rr(ctx, tileLeft(world.cursor.x) + 1.5, tileTop(world.cursor.y) + 1.5, TILE - 3, TILE - 3, 8);
    ctx.stroke();
  }
}

const SKIN = { player: '#f2c79b', enemy: '#e0a878' };

function face(ctx, x, y, r, side, angry) {
  ctx.fillStyle = SKIN[side];
  ellipse(ctx, x, y, r, r * 0.94);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.6, r * 0.14);
  ctx.stroke();
  ctx.fillStyle = 'rgba(240,130,110,0.45)';
  ellipse(ctx, x - r * 0.55, y + r * 0.32, r * 0.24, r * 0.15);
  ctx.fill();
  ellipse(ctx, x + r * 0.55, y + r * 0.32, r * 0.24, r * 0.15);
  ctx.fill();
  ctx.fillStyle = INK;
  ellipse(ctx, x - r * 0.34, y + r * 0.02, r * 0.11, r * 0.16);
  ctx.fill();
  ellipse(ctx, x + r * 0.34, y + r * 0.02, r * 0.11, r * 0.16);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, r * 0.13);
  ctx.lineCap = 'round';
  const browY = y - r * 0.3;
  const tilt = angry ? r * 0.16 : r * 0.04;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.52, browY - tilt);
  ctx.lineTo(x - r * 0.18, browY + tilt);
  ctx.moveTo(x + r * 0.52, browY - tilt);
  ctx.lineTo(x + r * 0.18, browY + tilt);
  ctx.stroke();
  ctx.beginPath();
  if (angry) {
    ctx.moveTo(x - r * 0.22, y + r * 0.52);
    ctx.lineTo(x + r * 0.22, y + r * 0.52);
  } else {
    ctx.arc(x, y + r * 0.34, r * 0.24, 0.25, Math.PI - 0.25);
  }
  ctx.stroke();
}

function robe(ctx, x, feetY, w, h, top, bottom) {
  const g = ctx.createLinearGradient(x, feetY - h, x, feetY);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.34, feetY - h);
  ctx.quadraticCurveTo(x - w * 0.58, feetY - h * 0.4, x - w * 0.52, feetY);
  ctx.quadraticCurveTo(x, feetY + h * 0.06, x + w * 0.52, feetY);
  ctx.quadraticCurveTo(x + w * 0.58, feetY - h * 0.4, x + w * 0.34, feetY - h);
  ctx.quadraticCurveTo(x, feetY - h * 1.08, x - w * 0.34, feetY - h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();
}

function boots(ctx, x, feetY, spread, color) {
  ctx.fillStyle = color;
  for (const bx of [x - spread - 7, x + spread - 7]) {
    rr(ctx, bx, feetY - 6, 14, 8, 3);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
}

export function drawFigure(ctx, cls, x, feetY, s, side, opts) {
  const o = opts || {};
  ctx.save();
  ctx.translate(x, feetY);
  ctx.scale(s, s);
  if (o.flip) ctx.scale(-1, 1);
  ctx.translate(0, o.bob || 0);
  ctx.lineJoin = 'round';

  if (cls === 'warden') {
    robe(ctx, 2, 0, 52, 44, '#3f6fb8', '#274a82');
    boots(ctx, 2, 0, 11, '#4a3620');
    line(ctx, 20, -34, 33, -52, '#c8d2de', 5);
    line(ctx, 17, -30, 24, -38, '#8a6238', 4);
    face(ctx, 2, -56, 16, side, false);
    ctx.fillStyle = '#aebacd';
    ctx.beginPath();
    ctx.arc(2, -63, 17, Math.PI, 0);
    ctx.quadraticCurveTo(19, -58, 14, -57);
    ctx.lineTo(-10, -57);
    ctx.quadraticCurveTo(-15, -58, -15, -63);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#3f7fd6';
    poly(ctx, [[-3, -76], [2, -88], [8, -76], [4, -72], [0, -72]]);
    ctx.fill();
    const sg = ctx.createLinearGradient(-34, -52, 6, 0);
    sg.addColorStop(0, '#5b93dd');
    sg.addColorStop(1, '#2c5aa0');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(-32, -50);
    ctx.quadraticCurveTo(-12, -58, 8, -50);
    ctx.lineTo(6, -14);
    ctx.quadraticCurveTo(4, -2, -12, 2);
    ctx.quadraticCurveTo(-28, -2, -30, -14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    glowDot(ctx, -12, -30, 17, 'rgba(255,210,110,0.65)');
    ctx.fillStyle = '#ffd97a';
    ellipse(ctx, -12, -30, 7.5, 7.5);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      line(ctx, -12 + Math.cos(a) * 9.5, -30 + Math.sin(a) * 9.5,
        -12 + Math.cos(a) * 14, -30 + Math.sin(a) * 14, '#ffb84c', 2.6);
    }
  } else if (cls === 'longbow') {
    robe(ctx, -4, 0, 48, 46, '#4d8a4a', '#2e5c34');
    boots(ctx, -4, 0, 10, '#4a3620');
    ctx.save();
    ctx.translate(-22, -34);
    ctx.rotate(0.5);
    ctx.fillStyle = '#8a5a30';
    rr(ctx, -5, -14, 10, 26, 4);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let i = -1; i <= 1; i++) {
      line(ctx, i * 3.4, -13, i * 4.4, -24, '#d9c39a', 2);
      ctx.fillStyle = '#e8eef4';
      poly(ctx, [[i * 4.4 - 2.6, -24], [i * 4.4, -30], [i * 4.4 + 2.6, -24]]);
      ctx.fill();
    }
    ctx.restore();
    face(ctx, -4, -57, 15.5, side, false);
    ctx.fillStyle = '#2e6b3a';
    ctx.beginPath();
    ctx.moveTo(-21, -50);
    ctx.quadraticCurveTo(-24, -78, -4, -80);
    ctx.quadraticCurveTo(15, -78, 13, -54);
    ctx.quadraticCurveTo(8, -62, -4, -63);
    ctx.quadraticCurveTo(-15, -62, -16, -50);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    ellipse(ctx, -4, -74, 3, 3);
    ctx.fill();
    ctx.strokeStyle = '#7a4a22';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, -86);
    ctx.quadraticCurveTo(44, -46, 26, -6);
    ctx.stroke();
    ctx.strokeStyle = '#a97a47';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(26, -86);
    ctx.quadraticCurveTo(42, -46, 26, -6);
    ctx.stroke();
    line(ctx, 26, -86, 26, -6, 'rgba(245,240,225,0.95)', 1.8);
    line(ctx, 8, -46, 40, -46, '#d9c39a', 3);
    ctx.fillStyle = '#e8eef4';
    poly(ctx, [[40, -50], [50, -46], [40, -42]]);
    ctx.fill();
    ctx.fillStyle = '#e86a5a';
    poly(ctx, [[8, -46], [0, -52], [2, -46], [0, -40]]);
    ctx.fill();
    line(ctx, 6, -38, 24, -46, '#4d8a4a', 8);
    line(ctx, 2, -34, 14, -44, '#4d8a4a', 8);
    ctx.fillStyle = SKIN[side];
    ellipse(ctx, 25, -46, 4.4, 4.4);
    ctx.fill();
  } else if (cls === 'pyre') {
    robe(ctx, -3, 0, 50, 46, '#7a4fa8', '#4c2f74');
    boots(ctx, -3, 0, 10, '#33224a');
    ctx.fillStyle = '#ffb84c';
    for (let i = 0; i < 4; i++) {
      ellipse(ctx, -14 + i * 8, -6 - (i % 2) * 3, 2.2, 3);
      ctx.fill();
    }
    face(ctx, -3, -56, 15.5, side, false);
    ctx.fillStyle = '#5d3a8a';
    poly(ctx, [[-21, -64], [4, -102], [10, -90], [15, -64], [4, -58], [-12, -58]]);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#472a6e';
    ellipse(ctx, -3, -67, 20, 5.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    poly(ctx, [[-3, -84], [-0.8, -78.5], [4.5, -78], [0.8, -74.8], [2, -69.5],
      [-3, -72.6], [-8, -69.5], [-6.8, -74.8], [-10.5, -78], [-5.2, -78.5]]);
    ctx.fill();
    line(ctx, 24, 0, 28, -72, '#6d4a28', 5);
    line(ctx, 10, -36, 26, -44, '#7a4fa8', 8);
    glowDot(ctx, 29, -80, 24, 'rgba(255,150,60,0.75)');
    ctx.fillStyle = '#ff9a3c';
    ellipse(ctx, 29, -80, 9, 11);
    ctx.fill();
    ctx.fillStyle = '#ffd97a';
    ellipse(ctx, 29, -78, 5, 7);
    ctx.fill();
    ctx.fillStyle = '#fff3d0';
    ellipse(ctx, 29, -76, 2.4, 3.6);
    ctx.fill();
    ctx.strokeStyle = '#8a5a30';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(29, -80, 12, 0.6, Math.PI - 0.6);
    ctx.stroke();
  } else if (cls === 'mender') {
    robe(ctx, 0, 0, 50, 48, '#f6ecd4', '#d9c9a3');
    line(ctx, -14, -34, 12, -12, '#2e8a7a', 7);
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.quadraticCurveTo(0, 2, 18, -4);
    ctx.stroke();
    boots(ctx, 0, 0, 10, '#7a5a34');
    face(ctx, 0, -58, 15.5, side, false);
    ctx.fillStyle = '#efe0bc';
    ctx.beginPath();
    ctx.moveTo(-19, -52);
    ctx.quadraticCurveTo(-21, -80, 0, -82);
    ctx.quadraticCurveTo(19, -80, 18, -56);
    ctx.quadraticCurveTo(12, -65, 0, -66);
    ctx.quadraticCurveTo(-13, -65, -14, -52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -64, 14.5, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    glowDot(ctx, 0, -76, 10, 'rgba(255,220,140,0.7)');
    ctx.fillStyle = '#ffd97a';
    ellipse(ctx, 0, -76, 3.4, 3.4);
    ctx.fill();
    line(ctx, 24, 0, 24, -70, '#8a6238', 4.6);
    line(ctx, 8, -36, 23, -42, '#e8dcc0', 8);
    glowDot(ctx, 24, -80, 22, 'rgba(255,220,140,0.8)');
    ctx.fillStyle = '#ffd97a';
    rr(ctx, 21, -92, 6, 24, 2.5);
    ctx.fill();
    rr(ctx, 15, -84, 18, 6, 2.5);
    ctx.fill();
    ctx.strokeStyle = '#b8862e';
    ctx.lineWidth = 1.8;
    rr(ctx, 21, -92, 6, 24, 2.5);
    ctx.stroke();
    rr(ctx, 15, -84, 18, 6, 2.5);
    ctx.stroke();
  } else if (cls === 'rider') {
    ctx.strokeStyle = '#5d3f22';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-30, -34);
    ctx.quadraticCurveTo(-42, -22, -38, -4);
    ctx.stroke();
    for (const [lx, bend] of [[-24, -3], [-13, 3], [16, 3], [26, -3]]) {
      ctx.save();
      ctx.translate(lx, -24);
      ctx.rotate(bend * 0.02);
      ctx.fillStyle = '#8a5a34';
      rr(ctx, -4, 0, 8, 24, 3.5);
      ctx.fill();
      ctx.fillStyle = '#3a2c1c';
      rr(ctx, -4.5, 20, 9.5, 5, 2);
      ctx.fill();
      ctx.restore();
    }
    const hg = ctx.createLinearGradient(0, -52, 0, -20);
    hg.addColorStop(0, '#a97a47');
    hg.addColorStop(1, '#7a4f28');
    ctx.fillStyle = hg;
    ellipse(ctx, 0, -36, 34, 16);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#96683a';
    poly(ctx, [[20, -46], [38, -66], [48, -60], [34, -34], [22, -30]]);
    ctx.fill();
    ctx.stroke();
    poly(ctx, [[36, -68], [56, -58], [58, -48], [46, -46], [36, -54]]);
    ctx.fill();
    ctx.stroke();
    poly(ctx, [[38, -66], [40, -76], [46, -67]]);
    ctx.fill();
    ctx.fillStyle = INK;
    ellipse(ctx, 46, -58, 2.2, 2.8);
    ctx.fill();
    ellipse(ctx, 55, -50, 1.8, 1.8);
    ctx.fill();
    ctx.fillStyle = '#4a3220';
    poly(ctx, [[22, -48], [36, -68], [42, -64], [30, -42], [24, -38]]);
    ctx.fill();
    ctx.fillStyle = '#3f7fd6';
    rr(ctx, -16, -50, 30, 17, 4);
    ctx.fill();
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    robe(ctx, -1, -44, 34, 30, '#4d7ab8', '#2e5284');
    face(ctx, -1, -86, 14, side, false);
    ctx.fillStyle = '#c8d2de';
    ctx.beginPath();
    ctx.arc(-1, -92, 15, Math.PI, 0);
    ctx.lineTo(12, -87);
    ctx.lineTo(-14, -87);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = '#e86a5a';
    poly(ctx, [[-4, -102], [10, -106], [2, -96]]);
    ctx.fill();
    line(ctx, 14, -38, 44, -92, '#8a6238', 4.6);
    ctx.fillStyle = '#e8eef4';
    poly(ctx, [[44, -92], [54, -104], [48, -88]]);
    ctx.fill();
    ctx.fillStyle = '#3f7fd6';
    poly(ctx, [[43, -90], [60, -84], [44, -76]]);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    line(ctx, 8, -62, 26, -70, '#4d7ab8', 8);
  } else if (cls === 'raider') {
    robe(ctx, -2, 0, 52, 44, '#a84a3a', '#71302a');
    ctx.strokeStyle = 'rgba(200,210,222,0.7)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-16, -32 + i * 8);
      ctx.quadraticCurveTo(-2, -28 + i * 8, 12, -32 + i * 8);
      ctx.stroke();
    }
    boots(ctx, -2, 0, 11, '#33241a');
    face(ctx, -2, -56, 16, side, true);
    ctx.fillStyle = '#6d4a28';
    ctx.beginPath();
    ctx.moveTo(-14, -42);
    ctx.quadraticCurveTo(-2, -30, 10, -42);
    ctx.quadraticCurveTo(8, -50, -2, -50);
    ctx.quadraticCurveTo(-12, -50, -14, -42);
    ctx.fill();
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.arc(-2, -64, 17, Math.PI, 0);
    ctx.lineTo(13, -60);
    ctx.lineTo(-17, -60);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#e8dcc0';
    poly(ctx, [[-17, -62], [-30, -74], [-24, -56], [-16, -54]]);
    ctx.fill();
    poly(ctx, [[13, -62], [26, -74], [20, -56], [12, -54]]);
    ctx.fill();
    ctx.stroke();
    line(ctx, 16, -34, 34, -58, '#7a4f28', 5.4);
    ctx.fillStyle = '#c8d2de';
    poly(ctx, [[30, -74], [50, -68], [46, -50], [32, -54], [28, -64]]);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    line(ctx, 8, -36, 24, -48, '#a84a3a', 9);
    ctx.fillStyle = SKIN[side];
    ellipse(ctx, 25, -49, 4.6, 4.6);
    ctx.fill();
  } else if (cls === 'slinger') {
    robe(ctx, -3, 0, 48, 45, '#b87a44', '#7d5028');
    boots(ctx, -3, 0, 10, '#4a3620');
    ctx.fillStyle = '#6d4a28';
    ellipse(ctx, -18, -18, 8, 9);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#9aa3a8';
    ellipse(ctx, -20, -26, 4, 3.4);
    ctx.fill();
    ellipse(ctx, -14, -27, 3.4, 3);
    ctx.fill();
    face(ctx, -3, -56, 15.5, side, true);
    ctx.fillStyle = '#c94f42';
    ctx.beginPath();
    ctx.arc(-3, -64, 16.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(10, -58, 4, -57);
    ctx.lineTo(-12, -57);
    ctx.quadraticCurveTo(-18, -58, -19, -64);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.stroke();
    poly(ctx, [[-18, -58], [-30, -40], [-20, -38], [-14, -52]]);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    ellipse(ctx, -3, -72, 3, 3);
    ctx.fill();
    line(ctx, 8, -38, 22, -56, '#b87a44', 8.5);
    ctx.strokeStyle = '#5d3f22';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(23, -57);
    ctx.quadraticCurveTo(38, -88, 16, -94);
    ctx.quadraticCurveTo(2, -96, 8, -84);
    ctx.stroke();
    ctx.fillStyle = '#8d959c';
    ellipse(ctx, 15, -93, 7.5, 6);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#c3ccd1';
    ellipse(ctx, 12, -96, 3, 2.2);
    ctx.fill();
  } else if (cls === 'brute') {
    robe(ctx, 0, 0, 62, 52, '#5a4a5e', '#382c40');
    boots(ctx, 0, 0, 15, '#241a20');
    for (let rI = 0; rI < 3; rI++) {
      ctx.fillStyle = rI % 2 ? '#7d868e' : '#98a2aa';
      rr(ctx, -22, -48 + rI * 13, 44, 11, 4);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#e8eef4';
      for (const rx of [-16, 0, 16]) {
        ellipse(ctx, rx, -42.5 + rI * 13, 1.9, 1.9);
        ctx.fill();
      }
    }
    for (const px of [-28, 28]) {
      ctx.fillStyle = '#6d7c92';
      ellipse(ctx, px, -48, 13, 10);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#c8d2de';
      poly(ctx, [[px - 4, -56], [px, -68], [px + 5, -56]]);
      ctx.fill();
    }
    face(ctx, 0, -66, 16.5, side, true);
    ctx.fillStyle = '#4a3a30';
    ctx.beginPath();
    ctx.moveTo(-13, -52);
    ctx.quadraticCurveTo(0, -40, 13, -52);
    ctx.quadraticCurveTo(11, -59, 0, -59);
    ctx.quadraticCurveTo(-11, -59, -13, -52);
    ctx.fill();
    ctx.fillStyle = '#5d6672';
    ctx.beginPath();
    ctx.arc(0, -74, 18, Math.PI, 0);
    ctx.lineTo(16, -69);
    ctx.lineTo(-16, -69);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#e8dcc0';
    poly(ctx, [[-16, -72], [-32, -86], [-25, -64], [-15, -62]]);
    ctx.fill();
    poly(ctx, [[16, -72], [32, -86], [25, -64], [15, -62]]);
    ctx.fill();
    ctx.stroke();
    line(ctx, 24, -30, 40, -62, '#6d4a28', 6);
    ctx.fillStyle = '#8d9299';
    rr(ctx, 28, -82, 26, 20, 5);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#c3ccd1';
    rr(ctx, 28, -82, 26, 7, 4);
    ctx.fill();
    line(ctx, 22, -40, 34, -52, '#5a4a5e', 11);
    ctx.fillStyle = SKIN[side];
    ellipse(ctx, 35, -53, 5.4, 5.4);
    ctx.fill();
  } else if (cls === 'warlord') {
    ctx.fillStyle = '#8a2430';
    ctx.beginPath();
    ctx.moveTo(-16, -52);
    ctx.quadraticCurveTo(-40, -30, -34, 2);
    ctx.quadraticCurveTo(-16, -6, -6, 2);
    ctx.quadraticCurveTo(-14, -26, -8, -48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    robe(ctx, 2, 0, 50, 50, '#4a3a52', '#2c2138');
    ctx.fillStyle = '#5d6672';
    poly(ctx, [[-14, -48], [18, -48], [14, -22], [2, -14], [-10, -22]]);
    ctx.fill();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = '#c94f42';
    ellipse(ctx, 2, -36, 5, 6.5);
    ctx.fill();
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    boots(ctx, 2, 0, 12, '#241a20');
    face(ctx, 2, -62, 16, side, true);
    ctx.fillStyle = '#3c4450';
    poly(ctx, [[-14, -72], [-14, -88], [-6, -78], [2, -92], [10, -78], [18, -88], [18, -72]]);
    ctx.fill();
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#e84a5a';
    for (const gx of [-9, 2, 13]) {
      ellipse(ctx, gx, -74, 2.6, 3.2);
      ctx.fill();
    }
    line(ctx, 30, -58, 30, -8, '#d5dde8', 7);
    ctx.fillStyle = '#d5dde8';
    poly(ctx, [[25.5, -10], [30, 2], [34.5, -10]]);
    ctx.fill();
    line(ctx, 18, -58, 42, -58, '#e8b64c', 5);
    ctx.fillStyle = '#c94f42';
    ellipse(ctx, 30, -66, 4.6, 4.6);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    line(ctx, 16, -40, 28, -58, '#4a3a52', 9);
    ctx.fillStyle = SKIN[side];
    ellipse(ctx, 29, -59, 4.8, 4.8);
    ctx.fill();
  }

  if (o.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, o.flash * 2.6);
    ctx.fillStyle = '#ffffff';
    ellipse(ctx, 0, -42, 30, 46);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function unitScale(u) {
  if (u.cls === 'brute') return 1.18;
  if (u.cls === 'warlord') return 1.16;
  if (u.cls === 'rider') return 1.04;
  return 1.1;
}

function drawUnit(ctx, world, u) {
  const active = world.active === u && world.screen === 'battle';
  const feetY = u.py + 30;
  ctx.fillStyle = 'rgba(20,34,22,0.38)';
  ellipse(ctx, u.px + 5, feetY + 4, 27, 8);
  ctx.fill();
  const ring = u.side === 'player' ? '#3f9be0' : '#e05244';
  ctx.fillStyle = u.side === 'player' ? 'rgba(46,130,220,0.35)' : 'rgba(220,70,50,0.35)';
  ellipse(ctx, u.px, feetY + 3, 26, 8.5);
  ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 3;
  ellipse(ctx, u.px, feetY + 3, 26, 8.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.4;
  ellipse(ctx, u.px, feetY + 3, 21.5, 6.4);
  ctx.stroke();
  if (active) {
    const pulse = 1 + Math.sin(world.time * 4) * 0.05;
    glowDot(ctx, u.px, u.py - 14, 58 * pulse, 'rgba(255,205,100,0.5)');
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 3.6;
    ellipse(ctx, u.px, feetY + 3, 31 * pulse, 10.5 * pulse);
    ctx.stroke();
    const my = u.py - 118 + Math.sin(world.time * 4.4) * 4;
    ctx.fillStyle = '#ffd97a';
    poly(ctx, [[u.px - 10, my], [u.px + 10, my], [u.px, my + 14]]);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  const lungeX = u.lunge > 0 ? u.lungeDx * Math.sin((0.32 - u.lunge) / 0.32 * Math.PI) * 13 : 0;
  const lungeY = u.lunge > 0 ? u.lungeDy * Math.sin((0.32 - u.lunge) / 0.32 * Math.PI) * 8 : 0;
  const bob = Math.sin(world.time * 2.6 + u.bobPhase) * 1.6;
  drawFigure(ctx, u.cls, u.px + lungeX, feetY + lungeY, unitScale(u), u.side,
    { bob, flash: u.flash });
}

function drawHpPill(ctx, u) {
  const w = 46, h = 15;
  const x = u.px - w / 2;
  const y = u.py + 34;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  rr(ctx, x, y, w, h, 7.5);
  ctx.fillStyle = 'rgba(16,20,32,0.92)';
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = u.side === 'player' ? 'rgba(125,180,242,0.9)' : 'rgba(240,138,122,0.9)';
  ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 7.5);
  ctx.stroke();
  const frac = Math.max(0, u.hp / u.maxHp);
  if (frac > 0) {
    const col = frac > 0.5 ? '#58d977' : frac > 0.25 ? '#ffb84c' : '#ff6a55';
    rr(ctx, x + 2.5, y + 2.5, (w - 5) * frac, h - 5, 5);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, x + 2.5, y + 2.5, (w - 5) * frac, 4, 2);
    ctx.fill();
  }
  ctx.font = '800 12.5px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(10,14,22,0.9)';
  ctx.strokeText(String(u.hp), u.px, y + h / 2 + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(u.hp), u.px, y + h / 2 + 0.5);
}

function drawForecastArc(ctx, world) {
  const a = world.active;
  const t = world.forecastTarget;
  if (!a || !t || !t.alive || world.screen !== 'battle') return;
  const x0 = a.px + 26, y0 = a.py - 46;
  const x1 = t.px, y1 = t.py - 30;
  const mx = (x0 + x1) / 2;
  const my = Math.min(y0, y1) - 64 - Math.abs(x1 - x0) * 0.1;
  const heal = a.cls === 'mender';
  ctx.save();
  ctx.setLineDash([1, 13]);
  ctx.lineCap = 'round';
  for (const [col, w] of [['rgba(60,36,8,0.55)', 9.5], [heal ? '#7fe0a8' : '#ffd97a', 6]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  const ang = Math.atan2(y1 - my, x1 - mx);
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.fillStyle = heal ? '#7fe0a8' : '#ffd97a';
  poly(ctx, [[10, 0], [-8, -7], [-3, 0], [-8, 7]]);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
  const pulse = 1 + Math.sin(world.time * 5) * 0.04;
  for (const [r, col, lw] of [[40, heal ? '#7fe0a8' : '#ff5a44', 3.6], [47, 'rgba(255,255,255,0.85)', 1.8]]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.setLineDash([14, 9]);
    ctx.beginPath();
    ctx.ellipse(t.px, t.py - 12, r * pulse, r * 1.08 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = heal ? '#7fe0a8' : '#ff5a44';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cxp = t.px + dx * 42, cyp = t.py - 12 + dy * 46;
    ctx.beginPath();
    ctx.moveTo(cxp - dx * 12, cyp);
    ctx.lineTo(cxp, cyp);
    ctx.lineTo(cxp, cyp - dy * 12);
    ctx.stroke();
  }
}

function drawProjectiles(ctx, world) {
  for (const p of world.projectiles) {
    const f = Math.min(1, p.t / p.dur);
    const x = p.x0 + (p.x1 - p.x0) * f;
    const y = p.y0 + (p.y1 - p.y0) * f - Math.sin(f * Math.PI) * 46;
    if (p.kind === 'ember') {
      glowDot(ctx, x, y, 26, 'rgba(255,150,60,0.8)');
      ctx.fillStyle = '#ff9a3c';
      ellipse(ctx, x, y, 8, 8);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ellipse(ctx, x, y, 4, 4);
      ctx.fill();
    } else {
      const ang = Math.atan2((p.y1 - p.y0) - Math.cos(f * Math.PI) * 46 * Math.PI, p.x1 - p.x0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      line(ctx, -16, 0, 12, 0, '#d9c39a', 3.4);
      ctx.fillStyle = '#e8eef4';
      poly(ctx, [[12, -4.5], [22, 0], [12, 4.5]]);
      ctx.fill();
      ctx.fillStyle = '#e86a5a';
      poly(ctx, [[-16, 0], [-24, -6], [-21, 0], [-24, 6]]);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ellipse(ctx, p.x, p.y, p.size, p.size);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, world) {
  const placed = [];
  const sorted = [...world.floaters].sort((a, b) => a.y - b.y);
  for (const f of sorted) {
    const size = f.big ? 30 : 21;
    ctx.font = '900 ' + size + 'px "Segoe UI", system-ui, sans-serif';
    const w = ctx.measureText(f.text).width + 22;
    const h = size + 13;
    const x = Math.max(BOARD_X + w / 2, Math.min(BOARD_X + BOARD_W - w / 2, f.x));
    let y = f.y;
    for (let guard = 0; guard < 8; guard++) {
      const clash = placed.some(b =>
        Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < (b.h + h) / 2);
      if (!clash) break;
      y -= h + 4;
    }
    placed.push({ x, y, w, h });
    const fade = f.t > f.life - 0.35 ? Math.max(0, (f.life - f.t) / 0.35) : 1;
    ctx.globalAlpha = fade;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 3;
    rr(ctx, x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fillStyle = 'rgba(18,16,34,0.88)';
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = f.color;
    ctx.lineWidth = 2.2;
    rr(ctx, x - w / 2, y - h / 2, w, h, h / 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,10,20,0.85)';
    ctx.strokeText(f.text, x, y + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y + 1);
    ctx.globalAlpha = 1;
  }
}

function drawAtmosphere(ctx, world) {
  const g = ctx.createLinearGradient(BOARD_X + BOARD_W, BOARD_Y, BOARD_X, BOARD_Y + BOARD_H);
  g.addColorStop(0, 'rgba(255,166,88,0.20)');
  g.addColorStop(0.45, 'rgba(255,150,90,0.05)');
  g.addColorStop(1, 'rgba(70,60,140,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const rx = BOARD_X + 480 + i * 190;
    const rg = ctx.createLinearGradient(rx, BOARD_Y, rx - 240, BOARD_Y + BOARD_H);
    rg.addColorStop(0, 'rgba(255,196,110,0.10)');
    rg.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = rg;
    poly(ctx, [[rx, BOARD_Y], [rx + 90, BOARD_Y], [rx - 150, BOARD_Y + BOARD_H], [rx - 260, BOARD_Y + BOARD_H]]);
    ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 42; i++) {
    const seedX = tileHash(i, 7, 201) * BOARD_W;
    const seedY = tileHash(i, 13, 202) * BOARD_H;
    const drift = world.time * (7 + tileHash(i, 3, 203) * 9);
    const x = BOARD_X + ((seedX + drift) % BOARD_W);
    const y = BOARD_Y + ((seedY + Math.sin(world.time * 0.7 + i * 1.9) * 14 + BOARD_H) % BOARD_H);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(world.time * 1.6 + i * 2.4));
    ctx.globalAlpha = 0.5 * tw;
    ctx.fillStyle = i % 5 === 0 ? '#ffb84c' : '#ffe9b0';
    ellipse(ctx, x, y, 2.1, 2.1);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const vg = ctx.createRadialGradient(
    BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H / 2, BOARD_H * 0.42,
    BOARD_X + BOARD_W / 2, BOARD_Y + BOARD_H / 2, BOARD_W * 0.72);
  vg.addColorStop(0, 'rgba(16,10,32,0)');
  vg.addColorStop(1, 'rgba(16,10,32,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
}

function drawForeground(ctx, world) {
  const dark = 'rgba(18,26,34,0.92)';
  const dark2 = 'rgba(24,36,44,0.9)';
  const cornerPine = (cx, baseY, s, col) => {
    ctx.fillStyle = col;
    rr(ctx, cx - 4 * s, baseY - 16 * s, 8 * s, 18 * s, 3 * s);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const w = (44 - i * 9) * s;
      const topY = baseY - (44 + i * 30) * s;
      const botY = baseY - (8 + i * 26) * s;
      poly(ctx, [[cx, topY], [cx + w, botY], [cx + w * 0.4, botY - 4 * s],
        [cx, botY + 3 * s], [cx - w * 0.4, botY - 4 * s], [cx - w, botY]]);
      ctx.fill();
    }
  };
  cornerPine(BOARD_X + 2, BOARD_Y + BOARD_H + 18, 0.82, dark);
  cornerPine(BOARD_X + 44, BOARD_Y + BOARD_H + 16, 0.55, dark2);
  cornerPine(BOARD_X + BOARD_W - 2, BOARD_Y + BOARD_H + 18, 0.88, dark);
  cornerPine(BOARD_X + BOARD_W - 46, BOARD_Y + BOARD_H + 16, 0.52, dark2);
  ctx.fillStyle = dark2;
  poly(ctx, [[BOARD_X - 6, BOARD_Y + BOARD_H + 8], [BOARD_X + 26, BOARD_Y + BOARD_H - 16],
    [BOARD_X + 62, BOARD_Y + BOARD_H + 8]]);
  ctx.fill();
  poly(ctx, [[BOARD_X + BOARD_W - 70, BOARD_Y + BOARD_H + 8],
    [BOARD_X + BOARD_W - 34, BOARD_Y + BOARD_H - 20], [BOARD_X + BOARD_W + 6, BOARD_Y + BOARD_H + 8]]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,34,30,0.9)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    const gx = BOARD_X + 14 + tileHash(i, 31, 210) * (BOARD_W - 28);
    const gh = 12 + tileHash(i, 37, 211) * 18;
    ctx.beginPath();
    ctx.moveTo(gx, BOARD_Y + BOARD_H + 6);
    ctx.quadraticCurveTo(gx + 3, BOARD_Y + BOARD_H - gh * 0.6, gx + 7, BOARD_Y + BOARD_H - gh);
    ctx.stroke();
  }
}

function drawBanner(ctx, world) {
  if (!world.banner) return;
  const a = Math.min(1, world.banner.t / 0.5, (2.6 - world.banner.t) / 0.3 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  const cx = BOARD_X + BOARD_W / 2;
  const cy = BOARD_Y + 118;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  rr(ctx, cx - 300, cy - 52, 600, 104, 16);
  const g = ctx.createLinearGradient(0, cy - 52, 0, cy + 52);
  g.addColorStop(0, 'rgba(46,36,74,0.96)');
  g.addColorStop(1, 'rgba(26,20,46,0.96)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#f6ecd4';
  ctx.fillText(world.banner.text, cx, cy - 16);
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText(world.banner.sub, cx, cy + 26);
  ctx.restore();
}

export function drawBoard(ctx, world) {
  ctx.save();
  rr(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, 10);
  ctx.clip();
  const rows = world.map.rows;
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const ch = rows[ty][tx];
      const x = tileLeft(tx), y = tileTop(ty);
      if (ch === '~' || ch === '=') {
        ctx.fillStyle = '#2b84b8';
        ctx.fillRect(x, y, TILE, TILE);
      } else {
        grassTile(ctx, x, y, tx, ty);
      }
    }
  }
  dirtRoad(ctx, world.mapIndex);
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const ch = rows[ty][tx];
      const x = tileLeft(tx), y = tileTop(ty);
      if (ch === '~') riverTile(ctx, x, y, tx, ty, world.time);
      else if (ch === '=') bridgeTile(ctx, x, y, tx, ty, world.time);
      else if (ch === 'F') forestTile(ctx, x, y, tx, ty);
      else if (ch === 'H') hillTile(ctx, x, y, tx, ty);
      else if (ch === 'V') villageTile(ctx, x, y, tx, ty, world.time);
      else if (ch === 'T') fortTile(ctx, x, y, tx, ty, world.time);
      else grassDetail(ctx, x, y, tx, ty);
      if (ch === 'F' || ch === 'H') grassDetail(ctx, x, y, tx, ty);
    }
  }
  ctx.strokeStyle = 'rgba(24,44,30,0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 1; i < COLS; i++) {
    ctx.moveTo(BOARD_X + i * TILE, BOARD_Y);
    ctx.lineTo(BOARD_X + i * TILE, BOARD_Y + BOARD_H);
  }
  for (let i = 1; i < ROWS; i++) {
    ctx.moveTo(BOARD_X, BOARD_Y + i * TILE);
    ctx.lineTo(BOARD_X + BOARD_W, BOARD_Y + i * TILE);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,170,0.13)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < COLS; i++) {
    ctx.moveTo(BOARD_X + i * TILE + 1.4, BOARD_Y);
    ctx.lineTo(BOARD_X + i * TILE + 1.4, BOARD_Y + BOARD_H);
  }
  ctx.stroke();
  drawOverlays(ctx, world);
  const living = world.units.filter(u => u.alive).sort((a, b) => a.py - b.py);
  for (const u of living) drawUnit(ctx, world, u);
  for (const u of living) drawHpPill(ctx, u);
  drawParticles(ctx, world);
  drawAtmosphere(ctx, world);
  drawForecastArc(ctx, world);
  drawProjectiles(ctx, world);
  drawFloaters(ctx, world);
  drawBanner(ctx, world);
  ctx.restore();
  drawForeground(ctx, world);
}

export function drawTitle(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#2c1e4e');
  g.addColorStop(0.55, '#4a2a52');
  g.addColorStop(1, '#1c1430');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  glowDot(ctx, 640, 430, 330, 'rgba(255,170,90,0.55)');
  ctx.fillStyle = '#ffb84c';
  ellipse(ctx, 640, 430, 92, 92);
  ctx.fill();
  ctx.fillStyle = '#ffd97a';
  ellipse(ctx, 640, 430, 74, 74);
  ctx.fill();
  const ridge = (base, amp, col, salt) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    for (let i = 0; i <= 8; i++) {
      ctx.lineTo(i * 160, base - tileHash(i, salt, 220) * amp);
    }
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.closePath();
    ctx.fill();
  };
  ridge(520, 130, 'rgba(84,54,110,0.85)', 1);
  ridge(600, 110, 'rgba(52,36,80,0.92)', 2);
  ridge(680, 80, '#241a3e', 3);
  const party = ['warden', 'longbow', 'pyre', 'mender', 'rider'];
  party.forEach((cls, i) => {
    drawFigure(ctx, cls, 430 + i * 105, 668 - Math.abs(i - 2) * 10, 1.05, 'player',
      { bob: Math.sin(world.time * 2 + i) * 1.5 });
  });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 96px Georgia, "Times New Roman", serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(20,12,36,0.85)';
  ctx.strokeText('RIDGEFALL', 640, 168);
  const tg = ctx.createLinearGradient(0, 120, 0, 220);
  tg.addColorStop(0, '#fff3d0');
  tg.addColorStop(1, '#e8b64c');
  ctx.fillStyle = tg;
  ctx.fillText('RIDGEFALL', 640, 168);
  ctx.font = '600 27px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#f3e5c3';
  ctx.fillText('Five defenders. Three maps. Hold the pass until dawn.', 640, 238);
  ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText('Click or press Enter to begin', 640, 316);
  ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#cdbfe8';
  ctx.fillText('Move on blue tiles · strike red targets · E ends an activation · M mutes', 640, 352);
  if (world.bestMap > 0) {
    ctx.fillText('Furthest map reached: ' + world.bestMap + ' / 3', 640, 384);
  }
}

export function drawEndOverlay(ctx, world) {
  ctx.fillStyle = 'rgba(14,10,28,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2, cy = VIEW_H / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 30;
  rr(ctx, cx - 330, cy - 150, 660, 300, 22);
  const g = ctx.createLinearGradient(0, cy - 150, 0, cy + 150);
  g.addColorStop(0, '#372a58');
  g.addColorStop(1, '#1e1638');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3;
  rr(ctx, cx - 330, cy - 150, 660, 300, 22);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let title = 'PAUSED';
  let sub = 'Press P or click to resume';
  if (world.screen === 'victory') {
    title = 'THE PASS HOLDS';
    sub = 'The Warlord is broken and dawn breaks over Ridgefall.';
  } else if (world.screen === 'gameover') {
    title = 'THE LINE BREAKS';
    sub = 'The defenders fall back. The pass can still be retaken.';
  }
  ctx.font = '700 58px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#f6ecd4';
  ctx.fillText(title, cx, cy - 62);
  ctx.font = '500 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#cdbfe8';
  ctx.fillText(sub, cx, cy - 4);
  ctx.font = '700 23px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.goldBright;
  if (world.screen === 'victory') ctx.fillText('Click or press Enter for the title', cx, cy + 62);
  else if (world.screen === 'gameover') ctx.fillText('Click or press Enter to retry the map', cx, cy + 62);
  else ctx.fillText(sub, cx, cy + 62);
  if (world.screen === 'victory') {
    ['warden', 'longbow', 'pyre', 'mender', 'rider'].forEach((cls, i) => {
      drawFigure(ctx, cls, cx - 190 + i * 95, cy + 138, 0.72, 'player', {});
    });
  }
}
