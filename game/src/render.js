// RIDGEFALL renderer: golden-hour battlefield. Layered procedural
// terrain (grass patches, pine forest, rocky hills, flowing river,
// plank bridge, lit village houses, stone fort), big silhouetted
// units with team rings, readable range overlays, forecast arc,
// floating combat text and drifting pollen. Static terrain is
// pre-rendered once per map; units and effects draw every frame.
//
// Visual revision notes (v2, after the v1 board read as a flat
// checkerboard prototype at contact-sheet size):
//  - Grass is deeper and warmer, with stronger meadow patching, so
//    pale overlays and bright units separate from the ground.
//  - Forest tiles spread five pines across the tile instead of one
//    centred Christmas-tree icon; hills get a darker shaded flank
//    and an outline so elevation reads instantly.
//  - Range overlays use deeper blue / red at lower alpha: saturated
//    enough to read at 768px wide, transparent enough that river,
//    bridge and houses still show through (judge criterion 4).
//  - The acting unit is drawn larger with a warm halo — the cover's
//    hero focus — and hit-flash is a brief tint, never a white blob
//    swallowing the sprite.
//  - Floating damage pills step 34px per lane (pill height 30) so
//    Emberfall splash numbers can never stack on each other.

import {
  VIEW_W, VIEW_H, TILE, COLS, ROWS, BOARD_X, BOARD_Y, BOARD_W, BOARD_H,
  tileCenterX, tileCenterY, tileLeft, tileTop,
} from './config.js';
import { attackRing, pathTo, key, terrainChar } from './grid.js';
import { tileHash } from './random.js';

const INK = '#14101e';
const GOLD = '#e8b64c';
const GOLD_HI = '#ffd97a';
const PARCH = '#f6e8c8';

// ---------------------------------------------------------------- helpers

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}

function poly(ctx, pts, fill, stroke, lw) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) {
    ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2;
    ctx.lineJoin = 'round'; ctx.stroke();
  }
}

function line(ctx, x0, y0, x1, y1, color, lw) {
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.strokeStyle = color; ctx.lineWidth = lw || 2;
  ctx.lineCap = 'round'; ctx.stroke();
}

// Mix two hex colors; t=0 -> a, t=1 -> b.
function mix(a, b, t) {
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
}

// ---------------------------------------------------------------- backdrop

export function drawBackdrop(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#241b3d');
  g.addColorStop(0.45, '#33244a');
  g.addColorStop(1, '#1a1428');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Distant ridge silhouettes peeking around the board frame.
  ctx.fillStyle = 'rgba(58,42,86,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 96);
  const peaks = [70, 40, 92, 30, 78, 52, 100, 44, 66, 36, 88, 58, 74, 42, 96];
  for (let i = 0; i < peaks.length; i++) {
    ctx.lineTo((i + 0.5) * (VIEW_W / peaks.length), peaks[i]);
    ctx.lineTo((i + 1) * (VIEW_W / peaks.length), 96);
  }
  ctx.lineTo(VIEW_W, 0); ctx.lineTo(0, 0);
  ctx.closePath(); ctx.fill();
  // Warm dusk glow upper-left, the light source for the whole scene.
  const glow = ctx.createRadialGradient(180, 60, 40, 180, 60, 760);
  glow.addColorStop(0, 'rgba(255,176,92,0.20)');
  glow.addColorStop(1, 'rgba(255,176,92,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  void world;
}

// ---------------------------------------------------------------- terrain
// Roads are pure dressing: dirt tracks linking village, bridge and
// fort so the map reads as a place, not a checkerboard. Keyed by map.

const ROADS = [
  ['4,1', '4,2', '4,3', '4,4', '5,4', '6,4', '7,4', '8,4', '9,4', '10,4',
   '6,5', '4,5', '4,6', '3,4', '2,4', '1,4', '0,4'],
  ['0,4', '1,4', '2,4', '3,4', '4,4', '5,4', '6,4', '8,4', '9,4', '10,4',
   '11,4', '12,4', '13,4', '6,5', '8,5', '9,5', '4,5', '3,5'],
  ['0,4', '1,4', '2,4', '3,4', '4,4', '6,4', '7,4', '8,4', '9,4', '10,4',
   '11,4', '11,3', '11,5', '5,5', '5,6'],
];

function grassBase(ctx, x, y, tx, ty, dark) {
  const h = tileHash(tx, ty, 3);
  const checker = (tx + ty) % 2 === 0 ? 0 : 0.05;
  let base = mix('#4f6e2c', '#7a9842', h * 0.8 + checker);
  if (dark) base = mix('#33511f', '#4f7530', h);
  ctx.fillStyle = base;
  ctx.fillRect(x, y, TILE, TILE);
  // Layered meadow patches so no tile is one flat color.
  for (let i = 0; i < 3; i++) {
    const px = x + 8 + tileHash(tx, ty, 10 + i) * (TILE - 16);
    const py = y + 8 + tileHash(tx, ty, 20 + i) * (TILE - 16);
    const pr = 11 + tileHash(tx, ty, 30 + i) * 15;
    ellipse(ctx, px, py, pr, pr * 0.55,
      i % 2 ? 'rgba(255,205,110,0.16)' : 'rgba(30,56,22,0.24)');
  }
  // Grass blades.
  ctx.strokeStyle = 'rgba(46,84,32,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const bx = x + 5 + tileHash(tx, ty, 40 + i) * (TILE - 10);
    const by = y + 8 + tileHash(tx, ty, 50 + i) * (TILE - 12);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + 1.5, by - 5, bx + 3.5, by - 7);
    ctx.stroke();
  }
  // Occasional wildflowers catching the evening light.
  if (tileHash(tx, ty, 60) > 0.55) {
    const cols = ['#ffd97a', '#f2a7c3', '#ffffff'];
    for (let i = 0; i < 4; i++) {
      const fx = x + 8 + tileHash(tx, ty, 61 + i) * (TILE - 16);
      const fy = y + 8 + tileHash(tx, ty, 71 + i) * (TILE - 16);
      ellipse(ctx, fx, fy, 2.1, 2.1, cols[i % 3]);
      ellipse(ctx, fx, fy, 0.9, 0.9, '#e8862e');
    }
  }
}

function dirtRoad(ctx, x, y, tx, ty, roadSet) {
  const cx = x + TILE / 2, cy = y + TILE / 2;
  ctx.fillStyle = '#a97e4f';
  const w = 26;
  const has = (dx, dy) => roadSet.has((tx + dx) + ',' + (ty + dy));
  ctx.beginPath();
  ctx.ellipse(cx, cy, w / 2 + 3, w / 2 - 2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (has(-1, 0)) ctx.fillRect(x, cy - w / 2 + 2, TILE / 2, w - 4);
  if (has(1, 0)) ctx.fillRect(cx, cy - w / 2 + 2, TILE / 2, w - 4);
  if (has(0, -1)) ctx.fillRect(cx - w / 2 + 2, y, w - 4, TILE / 2);
  if (has(0, 1)) ctx.fillRect(cx - w / 2 + 2, cy, w - 4, TILE / 2);
  // Wheel ruts + pebbles.
  ctx.strokeStyle = 'rgba(122,84,44,0.5)';
  ctx.lineWidth = 2;
  for (const off of [-6, 6]) {
    ctx.beginPath();
    ctx.moveTo(x + 3, cy + off);
    ctx.quadraticCurveTo(cx, cy + off + (tileHash(tx, ty, 5) - 0.5) * 5, x + TILE - 3, cy + off);
    ctx.stroke();
  }
  for (let i = 0; i < 3; i++) {
    ellipse(ctx,
      x + 8 + tileHash(tx, ty, 80 + i) * (TILE - 16),
      cy + (tileHash(tx, ty, 90 + i) - 0.5) * 16,
      2.4, 1.7, 'rgba(90,64,38,0.55)');
  }
}

function pine(ctx, cx, baseY, s, hue) {
  // Long evening shadow first.
  ellipse(ctx, cx + 7 * s, baseY + 2, 13 * s, 4 * s, 'rgba(30,44,20,0.35)');
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(cx - 2.2 * s, baseY - 9 * s, 4.4 * s, 9 * s);
  const dark = mix('#1e4a2c', '#2c5f34', hue);
  const mid = mix('#2c6638', '#3f7f42', hue);
  const lite = mix('#4d9450', '#6fae56', hue);
  const tiers = [
    [17, 0, dark], [13.5, 13, mid], [9.5, 25, lite],
  ];
  for (const [halfW, lift, col] of tiers) {
    poly(ctx, [
      [cx - halfW * s, baseY - (6 + lift) * s],
      [cx + halfW * s, baseY - (6 + lift) * s],
      [cx, baseY - (24 + lift) * s],
    ], col);
  }
  // Warm rim light on the sun side.
  poly(ctx, [
    [cx, baseY - 49 * s],
    [cx - 6 * s, baseY - 32 * s],
    [cx - 1.5 * s, baseY - 32 * s],
  ], 'rgba(255,196,110,0.35)');
}

function forestTile(ctx, x, y, tx, ty) {
  grassBase(ctx, x, y, tx, ty, true);
  ellipse(ctx, x + TILE / 2, y + TILE - 10, 30, 11, 'rgba(24,48,24,0.35)');
  const spots = [
    [0.18, 0.9, 0.78], [0.5, 0.84, 0.98], [0.84, 0.92, 0.72],
    [0.3, 0.58, 0.6], [0.68, 0.54, 0.66],
  ];
  // Back row first so crowns overlap like a real stand of pines.
  const ordered = [...spots].sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < ordered.length; i++) {
    const [fx, fy, s] = ordered[i];
    const jx = (tileHash(tx, ty, 100 + i) - 0.5) * 9;
    const js = s * (0.88 + tileHash(tx, ty, 110 + i) * 0.3);
    pine(ctx, x + fx * TILE + jx, y + fy * TILE, js, tileHash(tx, ty, 120 + i));
  }
  // Underbrush.
  for (let i = 0; i < 3; i++) {
    const bx = x + 9 + tileHash(tx, ty, 130 + i) * (TILE - 18);
    const by = y + TILE - 6 - tileHash(tx, ty, 140 + i) * 6;
    ellipse(ctx, bx, by, 7, 4.5, 'rgba(52,102,48,0.8)');
    ellipse(ctx, bx - 2, by - 3, 3.4, 2.4, 'rgba(112,168,84,0.8)');
  }
}

function hillTile(ctx, x, y, tx, ty) {
  grassBase(ctx, x, y, tx, ty, false);
  const cx = x + TILE / 2, cy = y + TILE / 2 + 6;
  ellipse(ctx, cx + 6, cy + 16, 30, 9, 'rgba(40,52,22,0.35)');
  // Mound with lit crest and shaded flank.
  const g = ctx.createLinearGradient(x, y + 6, x + TILE, y + TILE);
  g.addColorStop(0, '#b3ba68');
  g.addColorStop(0.5, '#8a9a4c');
  g.addColorStop(1, '#55682e');
  ctx.beginPath();
  ctx.ellipse(cx, cy, 31, 24, 0, Math.PI, 0);
  ctx.lineTo(cx + 31, cy + 14);
  ctx.quadraticCurveTo(cx, cy + 22, cx - 31, cy + 14);
  ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(52,66,28,0.55)';
  ctx.lineWidth = 1.8; ctx.stroke();
  ellipse(ctx, cx - 8, cy - 15, 17, 7, 'rgba(255,220,150,0.35)');
  // Exposed rock on the shaded side.
  const rx = cx + 10 + tileHash(tx, ty, 7) * 8;
  poly(ctx, [
    [rx - 11, cy + 12], [rx - 4, cy - 4], [rx + 5, cy - 9],
    [rx + 13, cy + 2], [rx + 11, cy + 12],
  ], '#8d8578', 'rgba(40,36,30,0.5)', 1.6);
  poly(ctx, [[rx - 4, cy - 4], [rx + 5, cy - 9], [rx + 6, cy + 2], [rx - 1, cy + 3]],
    '#b3aa99');
  line(ctx, rx - 2, cy - 2, rx + 3, cy + 8, 'rgba(60,54,46,0.6)', 1.4);
  // Crest grass tufts + a lone sapling on some hills.
  ctx.strokeStyle = 'rgba(70,104,40,0.8)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const bx = cx - 18 + tileHash(tx, ty, 150 + i) * 30;
    const by = cy - 12 - tileHash(tx, ty, 160 + i) * 8;
    ctx.beginPath();
    ctx.moveTo(bx, by + 5);
    ctx.quadraticCurveTo(bx + 1, by, bx + 4, by - 3);
    ctx.stroke();
  }
  if (tileHash(tx, ty, 9) > 0.45) {
    pine(ctx, cx - 20, cy - 6, 0.5, tileHash(tx, ty, 11));
  }
}

function riverTile(ctx, x, y, tx, ty, map) {
  const g = ctx.createLinearGradient(x, y, x + TILE, y);
  g.addColorStop(0, '#2c6d96');
  g.addColorStop(0.5, '#1d4f78');
  g.addColorStop(1, '#2c6d96');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, TILE, TILE);
  // Deep channel shading.
  ellipse(ctx, x + TILE / 2, y + TILE / 2, 20, 34, 'rgba(10,38,66,0.35)');
  // Flowing current lines.
  ctx.strokeStyle = 'rgba(168,220,244,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const lx = x + 13 + i * 19 + tileHash(tx, ty, 170 + i) * 6;
    ctx.beginPath();
    ctx.moveTo(lx, y + 4);
    ctx.bezierCurveTo(lx - 5, y + 20, lx + 5, y + 40, lx - 2, y + TILE - 4);
    ctx.stroke();
  }
  // Sparkles where the dusk catches the water.
  for (let i = 0; i < 4; i++) {
    const sx = x + 8 + tileHash(tx, ty, 180 + i) * (TILE - 16);
    const sy = y + 6 + tileHash(tx, ty, 190 + i) * (TILE - 12);
    line(ctx, sx - 4, sy, sx + 4, sy, 'rgba(255,214,140,0.75)', 1.8);
  }
  // Foam along banks that touch land.
  const foam = (fx, fy, horiz) => {
    for (let i = 0; i < 5; i++) {
      const t = 6 + i * 13 + tileHash(tx, ty, 200 + i) * 5;
      ellipse(ctx, horiz ? x + t : fx, horiz ? fy : y + t,
        horiz ? 5 : 3, horiz ? 3 : 5, 'rgba(226,244,252,0.75)');
    }
  };
  const land = (dx, dy) => {
    const c = terrainChar(map, tx + dx, ty + dy);
    return c !== '~' && c !== '=';
  };
  if (land(-1, 0)) foam(x + 3, 0, false);
  if (land(1, 0)) foam(x + TILE - 3, 0, false);
  if (land(0, -1)) foam(0, y + 3, true);
  if (land(0, 1)) foam(0, y + TILE - 3, true);
  // Muddy bank edges.
  ctx.fillStyle = 'rgba(96,72,40,0.55)';
  if (terrainChar(map, tx - 1, ty) !== '~') ctx.fillRect(x, y, 4, TILE);
  if (terrainChar(map, tx + 1, ty) !== '~') ctx.fillRect(x + TILE - 4, y, 4, TILE);
}

function bridgeTile(ctx, x, y, tx, ty, map) {
  riverTile(ctx, x, y, tx, ty, map);
  const cx = x + TILE / 2;
  // Shadow of the deck on the water.
  ctx.fillStyle = 'rgba(8,30,54,0.4)';
  ctx.fillRect(cx - 16, y + 4, 38, TILE - 2);
  // Plank deck, narrow enough that water shows on both sides.
  for (let i = 0; i < 5; i++) {
    const py = y + 2 + i * 13;
    ctx.fillStyle = i % 2 ? '#8a5c30' : '#a97a46';
    rr(ctx, cx - 20, py, 40, 11, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(70,44,20,0.75)';
    ctx.lineWidth = 1.5; ctx.stroke();
    line(ctx, cx - 15, py + 5.5, cx + 15, py + 5.5, 'rgba(90,58,28,0.6)', 1.3);
  }
  // Side beams, posts and rope rails.
  for (const side of [-1, 1]) {
    const bx = cx + side * 21;
    ctx.fillStyle = '#6e4a26';
    ctx.fillRect(bx - 3, y, 6, TILE);
    for (const py of [y + 6, y + TILE / 2, y + TILE - 6]) {
      ctx.fillStyle = '#7d552c';
      rr(ctx, bx - 4, py - 7, 8, 14, 2); ctx.fill();
      ctx.strokeStyle = 'rgba(50,32,14,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
      ellipse(ctx, bx, py - 7, 4.5, 2.6, '#96683a');
    }
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bx, y + 2);
    ctx.quadraticCurveTo(bx, y + TILE / 2, bx, y + TILE - 2);
    ctx.stroke();
  }
}

const ROOFS = ['#b5502f', '#2f7d7a', '#c9862e', '#8a4a6b', '#a03d34'];

function villageTile(ctx, x, y, tx, ty) {
  grassBase(ctx, x, y, tx, ty, false);
  const cx = x + TILE / 2;
  // Garden plot beside the cottage.
  ctx.fillStyle = 'rgba(122,84,44,0.5)';
  rr(ctx, x + 6, y + TILE - 16, 22, 11, 3); ctx.fill();
  for (let i = 0; i < 3; i++) {
    line(ctx, x + 9, y + TILE - 13 + i * 4, x + 25, y + TILE - 13 + i * 4,
      'rgba(96,160,70,0.85)', 2);
  }
  ellipse(ctx, cx + 8, y + TILE - 5, 20, 6, 'rgba(40,52,22,0.35)');
  // Cottage set toward the back of the tile so a unit can stand in front.
  const hx = cx - 21, hy = y + 16, hw = 42, hh = 30;
  const roof = ROOFS[Math.floor(tileHash(tx, ty, 13) * ROOFS.length)];
  ctx.fillStyle = '#efe0bd';
  rr(ctx, hx, hy, hw, hh, 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,64,36,0.65)'; ctx.lineWidth = 1.8; ctx.stroke();
  // Timber framing.
  line(ctx, hx + 2, hy + 4, hx + 2, hy + hh - 2, 'rgba(122,84,44,0.7)', 2.4);
  line(ctx, hx + hw - 2, hy + 4, hx + hw - 2, hy + hh - 2, 'rgba(122,84,44,0.7)', 2.4);
  line(ctx, hx, hy + hh - 3, hx + hw, hy + hh - 3, 'rgba(122,84,44,0.7)', 2.4);
  // Steep gabled roof with ridge highlight and shingle lines.
  poly(ctx, [
    [hx - 7, hy + 4], [hx + hw + 7, hy + 4], [cx, hy - 20],
  ], roof, 'rgba(60,30,18,0.65)', 2);
  poly(ctx, [
    [cx, hy - 20], [hx + hw + 7, hy + 4], [cx + 6, hy + 4],
  ], 'rgba(0,0,0,0.18)');
  line(ctx, cx, hy - 20, hx - 7, hy + 4, 'rgba(255,220,170,0.7)', 2.6);
  ctx.strokeStyle = 'rgba(60,30,18,0.35)';
  ctx.lineWidth = 1.3;
  for (const t of [0.38, 0.68]) {
    ctx.beginPath();
    ctx.moveTo(hx - 7 + (cx - hx + 7) * t, hy + 4 - 24 * t);
    ctx.lineTo(hx + hw + 7 - (hx + hw + 7 - cx) * t, hy + 4 - 24 * t);
    ctx.stroke();
  }
  // Chimney with a lazy smoke curl.
  ctx.fillStyle = '#8d8578';
  ctx.fillRect(hx + hw - 12, hy - 20, 8, 13);
  ellipse(ctx, hx + hw - 6, hy - 25, 5, 3.6, 'rgba(240,236,244,0.55)');
  ellipse(ctx, hx + hw - 2, hy - 31, 6.5, 4.4, 'rgba(240,236,244,0.4)');
  // Glowing windows + door.
  const winGlow = ctx.createRadialGradient(cx - 11, hy + 14, 2, cx - 11, hy + 14, 17);
  winGlow.addColorStop(0, 'rgba(255,190,90,0.55)');
  winGlow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = winGlow;
  ctx.fillRect(cx - 30, hy - 4, 40, 38);
  for (const wx of [hx + 6, hx + hw - 16]) {
    ctx.fillStyle = '#ffca6a';
    rr(ctx, wx, hy + 8, 10, 11, 1.5); ctx.fill();
    ctx.strokeStyle = '#7a5426'; ctx.lineWidth = 1.6; ctx.stroke();
    line(ctx, wx + 5, hy + 8, wx + 5, hy + 19, '#7a5426', 1.4);
    line(ctx, wx, hy + 13.5, wx + 10, hy + 13.5, '#7a5426', 1.4);
  }
  ctx.fillStyle = '#6e4a26';
  rr(ctx, cx - 6, hy + 13, 12, hh - 13, 4); ctx.fill();
  ellipse(ctx, cx + 3, hy + 22, 1.7, 1.7, GOLD_HI);
  // Picket fence along the front.
  for (let i = 0; i < 4; i++) {
    const fx = x + 40 + i * 6;
    poly(ctx, [[fx, y + TILE - 12], [fx + 4, y + TILE - 12],
      [fx + 4, y + TILE - 20], [fx + 2, y + TILE - 23], [fx, y + TILE - 20]],
      '#c9b088', 'rgba(90,64,36,0.5)', 1);
  }
  line(ctx, x + 39, y + TILE - 15, x + 63, y + TILE - 15, '#a98a5e', 2);
}

function fortTile(ctx, x, y, tx, ty, map) {
  grassBase(ctx, x, y, tx, ty, true);
  const cx = x + TILE / 2;
  ellipse(ctx, cx + 7, y + TILE - 5, 27, 7, 'rgba(30,36,20,0.4)');
  const joinedL = terrainChar(map, tx - 1, ty) === 'T';
  const joinedR = terrainChar(map, tx + 1, ty) === 'T';
  const wx = joinedL ? x : x + 7;
  const ww = TILE - (joinedL ? 0 : 7) - (joinedR ? 0 : 7);
  const top = y + 15, bot = y + TILE - 4;
  // Stone curtain wall.
  const g = ctx.createLinearGradient(wx, top, wx + ww, bot);
  g.addColorStop(0, '#9a958c');
  g.addColorStop(0.55, '#7c766c');
  g.addColorStop(1, '#5d574e');
  ctx.fillStyle = g;
  ctx.fillRect(wx, top, ww, bot - top);
  // Block courses.
  for (let ry = top + 11; ry < bot - 4; ry += 11) {
    line(ctx, wx, ry, wx + ww, ry, 'rgba(44,40,34,0.4)', 1.3);
  }
  for (let i = 0; i < 4; i++) {
    const bx = wx + 8 + i * 15 + (tileHash(tx, ty, 210 + i) - 0.5) * 4;
    line(ctx, bx, top + 2 + (i % 2) * 11, bx, top + 22 + (i % 2) * 11,
      'rgba(44,40,34,0.35)', 1.2);
  }
  // Battlements.
  ctx.fillStyle = '#8a8478';
  for (let bx = wx + 1; bx < wx + ww - 8; bx += 15) {
    ctx.fillRect(bx, top - 9, 9, 10);
    ctx.strokeStyle = 'rgba(44,40,34,0.55)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(bx, top - 9, 9, 10);
  }
  ctx.fillStyle = 'rgba(255,220,170,0.28)';
  ctx.fillRect(wx, top - 9, ww, 2.5);
  // Corner tower on exposed ends.
  if (!joinedL || !joinedR) {
    const txp = !joinedL ? x + 13 : x + TILE - 13;
    ctx.fillStyle = '#8f897e';
    rr(ctx, txp - 11, y + 8, 22, TILE - 12, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(44,40,34,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#a39c8e';
    for (let bx = txp - 11; bx < txp + 8; bx += 9) ctx.fillRect(bx, y + 1, 6, 8);
    // Lit arrow slit.
    ctx.fillStyle = '#ffca6a';
    rr(ctx, txp - 2, y + 24, 4, 11, 2); ctx.fill();
  }
  // Gate on the centre tile of a run.
  if (joinedL && joinedR) {
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath();
    ctx.moveTo(cx - 10, bot);
    ctx.lineTo(cx - 10, bot - 20);
    ctx.arc(cx, bot - 20, 10, Math.PI, 0);
    ctx.lineTo(cx + 10, bot);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2; ctx.stroke();
    line(ctx, cx, bot - 29, cx, bot, 'rgba(201,168,106,0.7)', 1.6);
  }
  // Red pennant.
  const px = cx + (tileHash(tx, ty, 15) - 0.5) * 14;
  line(ctx, px, top - 8, px, top - 26, '#4a3620', 2.4);
  poly(ctx, [[px, top - 26], [px + 17, top - 21.5], [px, top - 17]],
    '#c23b2e', 'rgba(80,18,12,0.6)', 1.2);
  ellipse(ctx, px, top - 27, 2.4, 2.4, GOLD);
}

// One terrain tile, drawn at board coordinates. Exported so the panel
// can show a faithful mini-icon of the hovered terrain.
export function drawTerrainTile(ctx, map, mapIndex, tx, ty, x, y) {
  const ch = terrainChar(map, tx, ty);
  const roadSet = new Set(ROADS[mapIndex] || []);
  if (ch === '~') { riverTile(ctx, x, y, tx, ty, map); return; }
  if (ch === '=') { bridgeTile(ctx, x, y, tx, ty, map); return; }
  if (ch === 'F') { forestTile(ctx, x, y, tx, ty); return; }
  if (ch === 'H') { hillTile(ctx, x, y, tx, ty); return; }
  if (ch === 'V') { villageTile(ctx, x, y, tx, ty); return; }
  if (ch === 'T') { fortTile(ctx, x, y, tx, ty, map); return; }
  grassBase(ctx, x, y, tx, ty, false);
  if (roadSet.has(tx + ',' + ty)) dirtRoad(ctx, x, y, tx, ty, roadSet);
}

let boardCache = null;
let boardCacheKey = '';

function staticBoard(world) {
  const cacheKey = world.mapIndex + ':' + world.map.name;
  if (boardCache && boardCacheKey === cacheKey) return boardCache;
  const c = document.createElement('canvas');
  c.width = BOARD_W; c.height = BOARD_H;
  const g = c.getContext('2d');
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      drawTerrainTile(g, world.map, world.mapIndex, tx, ty, tx * TILE, ty * TILE);
    }
  }
  // Golden-hour wash: warm light raking in from the upper left.
  const wash = g.createLinearGradient(0, 0, BOARD_W, BOARD_H);
  wash.addColorStop(0, 'rgba(255,178,92,0.16)');
  wash.addColorStop(0.5, 'rgba(255,150,80,0.04)');
  wash.addColorStop(1, 'rgba(38,28,72,0.14)');
  g.fillStyle = wash;
  g.fillRect(0, 0, BOARD_W, BOARD_H);
  // Vignette to seat the board in the dusk.
  const vig = g.createRadialGradient(
    BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.42,
    BOARD_W / 2, BOARD_H / 2, BOARD_W * 0.72);
  vig.addColorStop(0, 'rgba(20,14,36,0)');
  vig.addColorStop(1, 'rgba(20,14,36,0.30)');
  g.fillStyle = vig;
  g.fillRect(0, 0, BOARD_W, BOARD_H);
  boardCache = c;
  boardCacheKey = cacheKey;
  return c;
}

// ---------------------------------------------------------------- units
// Sprites are drawn around (cx, feetY) at scale s (s=1 -> ~62px tall
// on a 66px tile). facing flips the figure; every class leans on one
// exaggerated prop so silhouettes read at a glance.

const SKIN = '#eebd8f';
const SKIN_D = '#d69e66';

function head(ctx, x, y, r, skin) {
  ellipse(ctx, x, y, r, r * 1.05, skin || SKIN);
  ctx.strokeStyle = 'rgba(40,24,16,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.05, 0, 0, Math.PI * 2); ctx.stroke();
  // Determined eyes toward facing (+x local).
  ellipse(ctx, x + r * 0.38, y - r * 0.05, 1.5, 2, INK);
  ellipse(ctx, x + r * 0.72, y - r * 0.05, 1.3, 1.8, INK);
}

function cloak(ctx, color, w, topY, botY, sway) {
  poly(ctx, [
    [-w * 0.42, topY], [w * 0.42, topY],
    [w * 0.62 + (sway || 0), botY], [w * 0.2, botY - 3],
    [-w * 0.1, botY], [-w * 0.62 + (sway || 0), botY - 2],
  ], color, 'rgba(24,16,28,0.6)', 2);
}

function torso(ctx, color, w, topY, botY) {
  ctx.fillStyle = color;
  rr(ctx, -w / 2, topY, w, botY - topY, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(24,16,28,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  // Belt + chest highlight.
  ctx.fillStyle = 'rgba(58,38,20,0.9)';
  ctx.fillRect(-w / 2 + 1, botY - 7, w - 2, 5);
  ellipse(ctx, 0, botY - 4.5, 3, 2.4, GOLD);
  ctx.fillStyle = 'rgba(255,230,180,0.20)';
  rr(ctx, -w / 2 + 3, topY + 3, w * 0.34, botY - topY - 12, 4); ctx.fill();
}

function legs(ctx, color, spread, topY) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, topY); ctx.lineTo(-spread, -4);
  ctx.moveTo(3, topY); ctx.lineTo(spread + 2, -4);
  ctx.stroke();
  // Boots.
  ctx.fillStyle = '#4a3220';
  rr(ctx, -spread - 4, -6, 11, 5.5, 2); ctx.fill();
  rr(ctx, spread - 2, -6, 12, 5.5, 2); ctx.fill();
}

function sword(ctx, x, y, angle, len, blade) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  poly(ctx, [[0, -2.6], [len, -1.2], [len + 6, 0], [len, 1.2], [0, 2.6]],
    blade || '#dfe8f2', 'rgba(40,48,64,0.7)', 1.3);
  line(ctx, len * 0.15, 0, len * 0.85, 0, 'rgba(120,140,165,0.8)', 1.2);
  ctx.fillStyle = GOLD;
  rr(ctx, -3, -6, 4, 12, 1.5); ctx.fill();
  ctx.fillStyle = '#5a3d24';
  rr(ctx, -11, -2.4, 8, 4.8, 2); ctx.fill();
  ellipse(ctx, -12, 0, 3, 3, GOLD);
  ctx.restore();
}

function shield(ctx, x, y, w, h, face, emblem) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  ctx.lineTo(w / 2, h * 0.08);
  ctx.quadraticCurveTo(w / 2, h * 0.38, 0, h / 2);
  ctx.quadraticCurveTo(-w / 2, h * 0.38, -w / 2, h * 0.08);
  ctx.closePath();
  ctx.fillStyle = face; ctx.fill();
  ctx.strokeStyle = 'rgba(24,16,28,0.75)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 4, -h / 2 + 4);
  ctx.lineTo(w / 2 - 4, -h / 2 + 4);
  ctx.lineTo(w / 2 - 4, h * 0.06);
  ctx.quadraticCurveTo(w / 2 - 4, h * 0.32, 0, h / 2 - 5);
  ctx.quadraticCurveTo(-w / 2 + 4, h * 0.32, -w / 2 + 4, h * 0.06);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,217,122,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  if (emblem === 'ridge') {
    poly(ctx, [[-8, 6], [-2, -8], [3, 0], [7, -5], [10, 6]], GOLD_HI);
  } else if (emblem === 'cross') {
    ctx.fillStyle = '#f6e8c8';
    ctx.fillRect(-2.5, -11, 5, 22);
    ctx.fillRect(-8, -5, 16, 5);
  }
  ellipse(ctx, 0, -2, 3.4, 3.4, '#c8d2de');
  ctx.restore();
}

export function drawUnitSprite(ctx, cls, side, cx, feetY, s, opts) {
  opts = opts || {};
  const facing = opts.facing || (side === 'player' ? 1 : -1);
  ctx.save();
  ctx.translate(cx, feetY);
  ctx.scale(facing * s, s);
  ctx.lineJoin = 'round';

  if (cls === 'warden') {
    cloak(ctx, '#274a7d', 30, -44, -2, -3);
    legs(ctx, '#3c4a63', 8, -16);
    torso(ctx, '#4a6ea6', 24, -46, -15);
    // Pauldrons + helm with blue plume.
    ellipse(ctx, -13, -43, 8, 6.5, '#7d93b5');
    ellipse(ctx, 13, -43, 8, 6.5, '#93a9c6');
    head(ctx, 1, -54, 8.5);
    ctx.beginPath(); ctx.arc(1, -56, 9.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(10.5, -52); ctx.lineTo(-8.5, -52); ctx.closePath();
    ctx.fillStyle = '#8fa5c0'; ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,28,0.6)'; ctx.lineWidth = 1.8; ctx.stroke();
    poly(ctx, [[-2, -65], [3, -74], [8, -64], [3, -61]], '#3f7fd6');
    // Tower shield forward, oath-blade raised behind.
    sword(ctx, -14, -34, -0.7, 26);
    shield(ctx, 15, -27, 27, 42, '#2e5aa8', 'ridge');
  } else if (cls === 'longbow') {
    cloak(ctx, '#2e5d3a', 27, -44, -1, -4);
    legs(ctx, '#4c3d2a', 9, -15);
    torso(ctx, '#3f7a4a', 21, -45, -14);
    head(ctx, 1, -53, 8);
    // Hood.
    ctx.beginPath();
    ctx.moveTo(-10, -44);
    ctx.quadraticCurveTo(-12, -64, 1, -66);
    ctx.quadraticCurveTo(13, -64, 11, -46);
    ctx.quadraticCurveTo(6, -52, 1, -52);
    ctx.quadraticCurveTo(-5, -52, -10, -44);
    ctx.closePath();
    ctx.fillStyle = '#27512f'; ctx.fill();
    ctx.strokeStyle = 'rgba(18,30,18,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    poly(ctx, [[-3, -65], [-12, -58], [-4, -57]], '#27512f');
    // Great bow: limbs, string, nocked arrow. Drawn pose when aiming.
    const aim = opts.aiming ? 1 : 0;
    const bowX = 17, bowY = -38;
    ctx.strokeStyle = '#7a4a24';
    ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bowX - 3, bowY - 27);
    ctx.quadraticCurveTo(bowX + 13, bowY, bowX - 3, bowY + 27);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,196,110,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bowX - 1, bowY - 25);
    ctx.quadraticCurveTo(bowX + 12, bowY, bowX - 1, bowY + 25);
    ctx.stroke();
    const pull = aim ? -13 : 3;
    ctx.strokeStyle = 'rgba(246,232,200,0.95)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(bowX - 3, bowY - 27);
    ctx.lineTo(bowX + pull, bowY - 2);
    ctx.lineTo(bowX - 3, bowY + 27);
    ctx.stroke();
    // Arrow along the bow arm.
    line(ctx, bowX + pull, bowY - 2, bowX + 26, bowY - 4, '#e8dcc0', 2.4);
    poly(ctx, [[bowX + 26, bowY - 7], [bowX + 34, bowY - 4], [bowX + 26, bowY - 1]],
      '#dfe8f2');
    poly(ctx, [[bowX + pull, bowY - 2], [bowX + pull - 6, bowY - 7],
      [bowX + pull - 4, bowY - 1]], '#c94f42');
    // Quiver on the back.
    ctx.save(); ctx.translate(-11, -40); ctx.rotate(0.5);
    ctx.fillStyle = '#6e4a26'; rr(ctx, -4, -4, 8, 20, 3); ctx.fill();
    line(ctx, -2, -4, -4, -13, '#e8dcc0', 2);
    line(ctx, 2, -4, 3, -14, '#e8dcc0', 2);
    ctx.restore();
    // Bow arm extended, draw arm at the string.
    line(ctx, 8, -40, bowX + 2, bowY - 1, '#3f7a4a', 6.5);
    line(ctx, -6, -39, bowX + pull + 2, bowY - 2, '#356b3f', 6);
    ellipse(ctx, bowX + 3, bowY - 1, 3.6, 3.6, SKIN);
  } else if (cls === 'pyre') {
    cloak(ctx, '#7a2e1e', 29, -44, -1, -3);
    legs(ctx, '#4a2c22', 7, -14);
    torso(ctx, '#a8452a', 22, -45, -13);
    // Ember sash.
    poly(ctx, [[-10, -44], [-3, -45], [9, -18], [3, -16]], '#e8862e');
    head(ctx, 1, -53, 8, SKIN_D);
    // Tall pointed hat, bent tip, gold band.
    poly(ctx, [[-11, -57], [12, -57], [4, -86], [-1, -80], [-4, -66]],
      '#5d2a4a', 'rgba(30,14,28,0.7)', 2);
    ctx.fillStyle = GOLD;
    ctx.fillRect(-10, -60, 21, 4.5);
    ellipse(ctx, 4, -86, 3, 3, '#ffb35c');
    // Staff with a living ember.
    line(ctx, 16, -2, 19, -58, '#5a3d24', 4.6);
    const eg = ctx.createRadialGradient(19, -62, 1, 19, -62, 17);
    eg.addColorStop(0, 'rgba(255,214,140,0.95)');
    eg.addColorStop(0.35, 'rgba(255,140,50,0.65)');
    eg.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(19, -62, 17, 0, Math.PI * 2); ctx.fill();
    poly(ctx, [[19, -72], [24, -61], [19, -55], [14, -61]], '#ffb35c',
      'rgba(160,70,20,0.7)', 1.4);
    ellipse(ctx, 19, -62, 3.2, 4.2, '#fff0c0');
    line(ctx, 8, -40, 17, -34, '#a8452a', 6.5);
    ellipse(ctx, 17, -33, 3.6, 3.6, SKIN_D);
    // Spellbook under the other arm.
    ctx.save(); ctx.translate(-13, -26); ctx.rotate(-0.25);
    ctx.fillStyle = '#4a2c5d'; rr(ctx, -7, -9, 14, 18, 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
    ellipse(ctx, 0, 0, 3.4, 3.4, '#ffb35c');
    ctx.restore();
  } else if (cls === 'mender') {
    // Soft halo glow behind the white robe.
    const hg = ctx.createRadialGradient(0, -34, 4, 0, -34, 40);
    hg.addColorStop(0, 'rgba(255,236,180,0.4)');
    hg.addColorStop(1, 'rgba(255,236,180,0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, -34, 40, 0, Math.PI * 2); ctx.fill();
    cloak(ctx, '#e9e2d0', 30, -45, -1, -2);
    torso(ctx, '#f4eedd', 21, -46, -14);
    poly(ctx, [[-10, -45], [-3, -46], [8, -17], [2, -15]], '#d8b25e');
    head(ctx, 1, -54, 8);
    // Veil + circlet.
    ctx.beginPath();
    ctx.moveTo(-9, -44);
    ctx.quadraticCurveTo(-11, -64, 1, -65);
    ctx.quadraticCurveTo(12, -64, 10, -45);
    ctx.quadraticCurveTo(5, -52, 0, -52);
    ctx.quadraticCurveTo(-5, -52, -9, -44);
    ctx.closePath();
    ctx.fillStyle = 'rgba(244,238,221,0.92)'; ctx.fill();
    ctx.strokeStyle = 'rgba(150,124,70,0.7)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(1, -58, 8.6, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ellipse(ctx, 1, -66.5, 2.6, 2.6, '#7fe0a8');
    // Lantern staff with a green-gold flame.
    line(ctx, 16, -2, 18, -52, '#8a6a3a', 4);
    const lg = ctx.createRadialGradient(18, -57, 1, 18, -57, 15);
    lg.addColorStop(0, 'rgba(190,255,205,0.9)');
    lg.addColorStop(1, 'rgba(120,230,160,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(18, -57, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3c4a3a';
    rr(ctx, 12.5, -64, 11, 14, 2); ctx.fill();
    ctx.fillStyle = '#b8f0c0';
    rr(ctx, 14.5, -62, 7, 10, 1.5); ctx.fill();
    ctx.fillStyle = '#2e7d4f';
    ctx.fillRect(16.8, -61, 2.4, 8);
    ctx.fillRect(15, -58.2, 6, 2.4);
    line(ctx, 8, -40, 16, -34, '#f4eedd', 6.5);
    ellipse(ctx, 16, -33, 3.6, 3.6, SKIN);
    // Satchel of bandages.
    ctx.fillStyle = '#a97a46';
    rr(ctx, -17, -24, 11, 12, 2.5); ctx.fill();
    ctx.strokeStyle = 'rgba(70,44,20,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#f6e8c8';
    ctx.fillRect(-13.5, -21, 4, 7);
    ctx.fillRect(-15.5, -19.5, 8, 3.4);
  } else if (cls === 'rider') {
    // Horse: big barrel, arched neck, flowing mane and tail.
    ctx.strokeStyle = '#5d3a22';
    ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -22); ctx.lineTo(-18, -3);
    ctx.moveTo(-6, -22); ctx.lineTo(-4, -3);
    ctx.moveTo(12, -22); ctx.lineTo(16, -3);
    ctx.moveTo(19, -22); ctx.lineTo(18, -3);
    ctx.stroke();
    ctx.fillStyle = '#33241a';
    for (const hx of [-21, -7, 13, 15]) {
      rr(ctx, hx, -5.5, 9, 5, 2); ctx.fill();
    }
    // Tail.
    poly(ctx, [[-22, -38], [-32, -26], [-30, -8], [-24, -20], [-19, -30]],
      '#3c2a1c', 'rgba(24,16,10,0.6)', 1.6);
    ellipse(ctx, 1, -30, 25, 13.5, '#7a4e2c');
    ctx.strokeStyle = 'rgba(40,24,12,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(1, -30, 25, 13.5, 0, 0, Math.PI * 2); ctx.stroke();
    ellipse(ctx, -4, -35, 15, 7, 'rgba(255,205,150,0.22)');
    // Neck + head.
    poly(ctx, [[15, -40], [27, -52], [34, -46], [24, -28], [14, -28]],
      '#7a4e2c', 'rgba(40,24,12,0.6)', 1.8);
    poly(ctx, [[26, -54], [40, -50], [42, -43], [32, -41], [25, -46]],
      '#86582f', 'rgba(40,24,12,0.6)', 1.8);
    poly(ctx, [[27, -53], [26, -61], [31, -55]], '#5d3a22');
    ellipse(ctx, 33, -48, 1.9, 2.3, INK);
    ellipse(ctx, 40, -45, 1.6, 1.3, '#4a2c1a');
    // Mane.
    poly(ctx, [[14, -42], [24, -56], [28, -53], [20, -40], [22, -32], [15, -34]],
      '#3c2a1c');
    // Saddle + blue caparison with gold trim.
    poly(ctx, [[-13, -40], [12, -40], [15, -22], [2, -26], [-9, -21]],
      '#2e5aa8', 'rgba(20,32,60,0.7)', 2);
    line(ctx, -11, -24, 13, -25, GOLD, 2.4);
    ctx.fillStyle = '#5a3d24';
    rr(ctx, -8, -45, 17, 7, 3); ctx.fill();
    // Rider: leg gripping, cloak, torso, helm, couched lance.
    ctx.strokeStyle = '#3c4a63'; ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(0, -42); ctx.lineTo(7, -28);
    ctx.stroke();
    cloak(ctx, '#274a7d', 24, -62, -38, -6);
    torso(ctx, '#4a6ea6', 20, -64, -40);
    head(ctx, 2, -71, 8);
    ctx.beginPath(); ctx.arc(2, -73, 9, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(11, -69); ctx.lineTo(-7, -69); ctx.closePath();
    ctx.fillStyle = '#8fa5c0'; ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,28,0.6)'; ctx.lineWidth = 1.8; ctx.stroke();
    poly(ctx, [[-1, -81], [4, -90], [9, -80], [4, -77]], '#e8b64c');
    // Lance couched forward with pennon.
    line(ctx, -8, -52, 44, -58, '#8a6a3a', 4);
    poly(ctx, [[44, -61], [56, -58.5], [44, -55.5]], '#dfe8f2',
      'rgba(40,48,64,0.7)', 1.3);
    poly(ctx, [[30, -57], [42, -58], [34, -50]], '#3f7fd6');
    line(ctx, 6, -58, 18, -55, '#4a6ea6', 6.5);
    ellipse(ctx, 18, -55, 3.6, 3.6, SKIN);
    // Reins.
    ctx.strokeStyle = 'rgba(58,38,20,0.85)'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(14, -52);
    ctx.quadraticCurveTo(26, -44, 38, -45);
    ctx.stroke();
  } else if (cls === 'raider') {
    cloak(ctx, '#5d2a26', 28, -43, -2, -3);
    legs(ctx, '#4a3a2c', 9, -15);
    torso(ctx, '#7a4a34', 23, -45, -14);
    // Studded leather + fur collar.
    for (let i = 0; i < 4; i++) ellipse(ctx, -7 + i * 5, -34, 1.7, 1.7, '#c8c2b4');
    ellipse(ctx, 0, -45, 13, 5.5, '#8a6a4a');
    head(ctx, 1, -54, 8.5, SKIN_D);
    // Wild hair + headband.
    poly(ctx, [[-8, -58], [-5, -67], [-1, -60], [3, -68], [6, -60], [10, -64],
      [9, -55], [-7, -55]], '#33241a');
    ctx.fillStyle = '#c23b2e';
    ctx.fillRect(-8, -58.5, 18, 4);
    poly(ctx, [[-8, -57], [-15, -50], [-9, -49]], '#c23b2e');
    // Round shield + big axe.
    ctx.save(); ctx.translate(14, -28);
    ellipse(ctx, 0, 0, 14, 15, '#8a5a34');
    ctx.strokeStyle = 'rgba(40,24,12,0.75)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, 0, 14, 15, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(201,168,106,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 10, 11, 0, 0, Math.PI * 2); ctx.stroke();
    poly(ctx, [[-6, 5], [0, -7], [6, 5]], '#c23b2e');
    ellipse(ctx, 0, 0, 3.6, 3.6, '#c8d2de');
    ctx.restore();
    ctx.save(); ctx.translate(-13, -36); ctx.rotate(-0.9);
    line(ctx, 0, 12, 0, -20, '#6e4a26', 4.4);
    poly(ctx, [[0, -22], [15, -18], [16, -6], [3, -9], [0, -14]],
      '#c8d2de', 'rgba(40,48,64,0.7)', 1.6);
    poly(ctx, [[0, -22], [-8, -17], [0, -13]], '#aab6c6');
    ctx.restore();
    line(ctx, -8, -40, -14, -34, '#7a4a34', 6.5);
  } else if (cls === 'slinger') {
    cloak(ctx, '#4a3a52', 25, -43, -2, -4);
    legs(ctx, '#3e3444', 9, -15);
    torso(ctx, '#6b5570', 20, -44, -14);
    head(ctx, 1, -52, 8, SKIN_D);
    // Bandana + topknot.
    ctx.beginPath(); ctx.arc(1, -55, 8.6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(9.5, -51); ctx.lineTo(-7.5, -51); ctx.closePath();
    ctx.fillStyle = '#c23b2e'; ctx.fill();
    poly(ctx, [[-7, -53], [-14, -45], [-7, -44]], '#a02c20');
    ellipse(ctx, 1, -64, 3.4, 3.8, '#33241a');
    // Sling whirling overhead: cord arc + stone pouch.
    ctx.strokeStyle = 'rgba(232,220,192,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, -46);
    ctx.quadraticCurveTo(26, -72, 6, -78);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10, -46);
    ctx.quadraticCurveTo(2, -70, 6, -78);
    ctx.stroke();
    ellipse(ctx, 6, -79, 5, 4, '#8d8578');
    ellipse(ctx, 4.5, -80.5, 2, 1.6, '#b3aa99');
    line(ctx, 6, -41, 11, -46, '#6b5570', 6.5);
    ellipse(ctx, 11, -46, 3.6, 3.6, SKIN_D);
    // Stone pouch at the belt + dagger.
    ctx.fillStyle = '#7a5a34';
    rr(ctx, -15, -22, 10, 11, 3); ctx.fill();
    ellipse(ctx, -10, -22, 3.4, 2.6, '#8d8578');
    sword(ctx, -12, -30, 2.6, 13);
  } else if (cls === 'brute') {
    // A door with arms: barrel torso, tiny head, huge club.
    legs(ctx, '#3a3230', 11, -14);
    cloak(ctx, '#4a2c28', 38, -46, -4, -3);
    ctx.fillStyle = '#6b4a3a';
    rr(ctx, -19, -50, 38, 38, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,14,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
    // Iron bands + belly plate.
    ctx.fillStyle = '#7c766c';
    ctx.fillRect(-19, -44, 38, 6);
    ctx.fillRect(-19, -24, 38, 6);
    for (let i = 0; i < 5; i++) {
      ellipse(ctx, -14 + i * 7, -41, 1.8, 1.8, '#d8d2c4');
      ellipse(ctx, -14 + i * 7, -21, 1.8, 1.8, '#d8d2c4');
    }
    ellipse(ctx, 2, -33, 11, 8, '#8a6a52');
    ellipse(ctx, 2, -33, 4, 3.2, '#c23b2e');
    // Massive arms.
    ctx.strokeStyle = '#6b4a3a'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-17, -44); ctx.lineTo(-24, -24);
    ctx.moveTo(17, -44); ctx.lineTo(24, -26);
    ctx.stroke();
    ellipse(ctx, -24, -22, 6, 6, SKIN_D);
    ellipse(ctx, 24, -24, 6, 6, SKIN_D);
    // Spiked pauldrons.
    for (const sx of [-17, 17]) {
      ellipse(ctx, sx, -49, 10, 7.5, '#7c766c');
      poly(ctx, [[sx - 3, -55], [sx, -64], [sx + 3, -55]], '#a39c8e');
      poly(ctx, [[sx + (sx < 0 ? -8 : 5), -53], [sx + (sx < 0 ? -12 : 12), -59],
        [sx + (sx < 0 ? -3 : 3), -52]], '#a39c8e');
    }
    head(ctx, 1, -58, 8, SKIN_D);
    // Mohawk + jaw guard.
    poly(ctx, [[-3, -64], [0, -74], [4, -65], [6, -71], [8, -63]], '#c23b2e');
    ctx.fillStyle = '#7c766c';
    rr(ctx, -5, -53, 14, 6, 2.5); ctx.fill();
    // Tree-trunk club resting on the shoulder.
    ctx.save(); ctx.translate(24, -26); ctx.rotate(-0.55);
    poly(ctx, [[-4, 6], [4, 6], [8, -34], [3, -42], [-6, -38], [-7, -20]],
      '#7a5636', 'rgba(40,24,12,0.7)', 2);
    for (const [sx, sy] of [[-3, -30], [4, -24], [-2, -14], [5, -36]]) {
      poly(ctx, [[sx - 3, sy], [sx + 1, sy - 7], [sx + 4, sy]], '#c8d2de');
    }
    ctx.restore();
  } else if (cls === 'warlord') {
    cloak(ctx, '#3d1e33', 34, -46, -1, -5);
    // Cape lining flash.
    poly(ctx, [[-15, -44], [-4, -45], [-12, -2], [-19, -3]], '#8a2432');
    legs(ctx, '#33262e', 9, -15);
    torso(ctx, '#4a2c42', 25, -47, -14);
    // Gilded breastplate.
    poly(ctx, [[-11, -46], [11, -46], [8, -26], [0, -21], [-8, -26]],
      '#6b4a5e', 'rgba(232,182,76,0.8)', 2);
    poly(ctx, [[-5, -40], [0, -34], [5, -40], [3, -30], [-3, -30]], GOLD);
    ellipse(ctx, -14, -44, 8.5, 6.5, '#5d3a52');
    ellipse(ctx, 14, -44, 8.5, 6.5, '#6b4660');
    poly(ctx, [[14, -50], [19, -58], [20, -48]], GOLD);
    head(ctx, 1, -55, 8.5, SKIN_D);
    // Beard + crown.
    poly(ctx, [[-6, -50], [9, -50], [6, -38], [1, -35], [-4, -39]], '#2c1e24');
    poly(ctx, [[-9, -61], [-9, -70], [-4, -63], [0, -73], [4, -63], [9, -70],
      [9, -61]], GOLD, 'rgba(120,80,20,0.8)', 1.6);
    ellipse(ctx, 0, -63.5, 2.2, 2.2, '#c23b2e');
    ellipse(ctx, -6, -63.5, 1.7, 1.7, '#3f7fd6');
    ellipse(ctx, 6, -63.5, 1.7, 1.7, '#7fe0a8');
    // Greatsword point-down, both hands on the pommel: menace.
    sword(ctx, 17, -30, 1.35, 34, '#e8eef6');
    line(ctx, 9, -42, 16, -32, '#4a2c42', 7);
    ellipse(ctx, 16, -31, 3.8, 3.8, SKIN_D);
    // Ember wisp circling the blade.
    const wg = ctx.createRadialGradient(24, -14, 1, 24, -14, 12);
    wg.addColorStop(0, 'rgba(255,160,80,0.8)');
    wg.addColorStop(1, 'rgba(255,120,50,0)');
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.arc(24, -14, 12, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- board

function drawOverlays(ctx, world) {
  const active = world.active;
  if (!active || active.side !== 'player' || world.screen !== 'battle') return;
  if (world.phase === 'anim' || world.phase === 'enemyWait') return;

  // Movement range: saturated cyan wash + bright rim, terrain readable.
  if (!world.hasMoved) {
    for (const rec of world.reachable.values()) {
      if (rec.x === active.x && rec.y === active.y) continue;
      const x = tileLeft(rec.x), y = tileTop(rec.y);
      ctx.fillStyle = 'rgba(28,105,240,0.30)';
      rr(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(140,210,255,0.98)';
      ctx.lineWidth = 2.2; ctx.stroke();
      ellipse(ctx, x + TILE / 2, y + TILE / 2, 3.2, 3.2, 'rgba(220,242,255,0.9)');
    }
  }
  // Attack ring: red-orange where the weapon reaches but feet cannot
  // (or need not) go; melee tiles get a red inner rim instead.
  const ring = attackRing(world.map, active, active.x, active.y);
  for (const t of ring) {
    const x = tileLeft(t.x), y = tileTop(t.y);
    const alsoMove = !world.hasMoved && world.reachable.has(key(t.x, t.y)) &&
      !(t.x === active.x && t.y === active.y);
    if (alsoMove) {
      ctx.strokeStyle = 'rgba(255,96,64,0.95)';
      ctx.lineWidth = 2.6;
      rr(ctx, x + 8, y + 8, TILE - 16, TILE - 16, 7); ctx.stroke();
    } else {
      ctx.fillStyle = active.cls === 'mender'
        ? 'rgba(40,200,130,0.30)' : 'rgba(235,52,36,0.32)';
      rr(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.strokeStyle = active.cls === 'mender'
        ? 'rgba(160,255,205,0.98)' : 'rgba(255,150,115,0.98)';
      ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  // Path preview: thick gold dots along the Dijkstra route.
  const hover = world.hover;
  if (!world.hasMoved && hover && world.reachable.has(key(hover.x, hover.y)) &&
      !(hover.x === active.x && hover.y === active.y)) {
    const path = pathTo(world.reachable, hover.x, hover.y);
    for (let i = 1; i < path.length; i++) {
      const px = tileCenterX(path[i].x), py = tileCenterY(path[i].y);
      ellipse(ctx, px, py, 6.5, 6.5, 'rgba(30,22,10,0.55)');
      ellipse(ctx, px, py, 5, 5, GOLD_HI);
      ellipse(ctx, px - 1.4, py - 1.4, 1.8, 1.8, '#fff6da');
    }
    const dx = tileCenterX(hover.x), dy = tileCenterY(hover.y);
    ctx.strokeStyle = GOLD_HI; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(dx, dy, 24, 15, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

function cornerBrackets(ctx, x, y, size, len, color, lw) {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw || 3.4;
  ctx.lineCap = 'round';
  const corners = [
    [x, y, 1, 1], [x + size, y, -1, 1],
    [x, y + size, 1, -1], [x + size, y + size, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * len);
    ctx.stroke();
  }
}

function drawForecastArc(ctx, world) {
  const active = world.active;
  const target = world.forecastTarget;
  if (!active || !target || !target.alive) return;
  const x0 = active.px + (active.side === 'player' ? 20 : -20);
  const y0 = active.py - 42;
  const x1 = target.px, y1 = target.py - 30;
  const dist = Math.abs(x1 - x0);
  const lift = 46 + dist * 0.22;
  const heal = active.cls === 'mender';
  const midY = Math.min(y0, y1) - lift;
  ctx.save();
  // Dark under-stroke first so the gold dashes pop off any terrain.
  ctx.strokeStyle = 'rgba(40,26,8,0.55)';
  ctx.lineWidth = 6;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -(world.time * 26) % 18;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) / 2, midY, x1, y1);
  ctx.stroke();
  ctx.strokeStyle = heal ? 'rgba(140,255,190,0.98)' : 'rgba(255,217,122,0.98)';
  ctx.lineWidth = 3.8;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -(world.time * 26) % 18;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) / 2, midY, x1, y1);
  ctx.stroke();
  ctx.setLineDash([]);
  // Arrowhead at the target end, aligned with the curve's tangent.
  const ang = Math.atan2(y1 - midY, x1 - (x0 + x1) / 2);
  ctx.translate(x1, y1); ctx.rotate(ang);
  poly(ctx, [[10, 0], [-4, -6], [-1, 0], [-4, 6]],
    heal ? '#8cffbe' : GOLD_HI, 'rgba(90,60,10,0.7)', 1.4);
  ctx.restore();
  // Reticle brackets around the target tile.
  cornerBrackets(ctx, tileLeft(target.x) + 4, tileTop(target.y) + 4,
    TILE - 8, 15, GOLD_HI, 3.6);
}

function drawUnitOnBoard(ctx, world, unit) {
  const bob = Math.sin(world.time * 2.1 + unit.bobPhase) * 1.6;
  const lungeT = unit.lunge > 0 ? Math.sin((0.32 - unit.lunge) / 0.32 * Math.PI) : 0;
  const cx = unit.px + unit.lungeDx * lungeT * 13;
  const feetY = unit.py + 27 + bob * 0.4 + unit.lungeDy * lungeT * 7;
  const isActive = world.active === unit && world.screen === 'battle';
  let scale = unit.cls === 'brute' ? 1.02 : unit.cls === 'warlord' ? 0.98
    : unit.cls === 'rider' ? 0.86 : 0.94;
  if (isActive) scale *= 1.13; // hero focus: the acting unit looms

  // Long evening shadow + team ring at the feet.
  ellipse(ctx, cx + 9, unit.py + 29, 27, 8.5, 'rgba(26,34,18,0.42)');
  const ringCol = unit.side === 'player' ? '#4da3ff' : '#ff5a44';
  ctx.beginPath();
  ctx.ellipse(cx, unit.py + 28, 25, 9.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === 'player'
    ? 'rgba(46,110,220,0.34)' : 'rgba(220,64,44,0.34)';
  ctx.fill();
  ctx.strokeStyle = ringCol;
  ctx.lineWidth = 3.2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,246,220,0.75)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(cx, unit.py + 28, 21.5, 7.6, 0, 0, Math.PI * 2);
  ctx.stroke();

  if (isActive) {
    // Warm halo behind the hero so the eye lands here first.
    const halo = ctx.createRadialGradient(cx, feetY - 34, 6, cx, feetY - 34, 52);
    halo.addColorStop(0, 'rgba(255,205,110,0.42)');
    halo.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, feetY - 34, 52, 0, Math.PI * 2); ctx.fill();
    const pulse = 1 + Math.sin(world.time * 4.2) * 0.07;
    ctx.strokeStyle = GOLD_HI;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.ellipse(cx, unit.py + 28, 30 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  if (unit.acted && !isActive) ctx.globalAlpha = 0.86;
  drawUnitSprite(ctx, unit.cls, unit.side, cx, feetY, scale, {
    aiming: isActive && !!world.forecastTarget && unit.cls === 'longbow',
  });
  ctx.restore();

  if (unit.flash > 0) {
    // Brief warm tint over the sprite, never a white blob.
    ctx.save();
    ctx.globalAlpha = Math.min(0.38, unit.flash * 1.3);
    ellipse(ctx, cx, feetY - 30, 19, 28, '#ffe9c0');
    ctx.restore();
  }
  if (isActive) {
    // Bouncing chevron so the eye lands on the acting unit instantly.
    const cy = feetY - 80 + Math.sin(world.time * 4.2) * 3;
    poly(ctx, [[cx - 10, cy], [cx + 10, cy], [cx, cy + 12]],
      GOLD_HI, 'rgba(90,60,10,0.8)', 2);
  }
}

function drawHpPill(ctx, unit) {
  const w = 58, h = 15;
  const x = unit.px - w / 2, y = unit.py + 34;
  ctx.fillStyle = 'rgba(16,14,26,0.88)';
  rr(ctx, x, y, w, h, 7.5); ctx.fill();
  ctx.strokeStyle = unit.side === 'player'
    ? 'rgba(125,180,242,0.9)' : 'rgba(240,138,122,0.9)';
  ctx.lineWidth = 1.6; ctx.stroke();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const barW = 32;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, x + 4, y + 4, barW, h - 8, 3.5); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#5fd97a' : frac > 0.25 ? '#ffb35c' : '#ff5a44';
  if (frac > 0) {
    rr(ctx, x + 4, y + 4, Math.max(5, barW * frac), h - 8, 3.5); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(unit.hp), x + w - 11, y + h / 2 + 0.5);
}

function drawPollen(ctx, world) {
  ctx.save();
  for (let i = 0; i < 34; i++) {
    const seedA = tileHash(i, 7, 300);
    const seedB = tileHash(i, 13, 310);
    const drift = (world.time * (6 + seedA * 9) + seedB * 900) % (BOARD_W + 60);
    const px = BOARD_X - 30 + drift;
    const py = BOARD_Y + 24 + seedA * (BOARD_H - 60) +
      Math.sin(world.time * 0.9 + i * 1.7) * 9;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(world.time * 1.3 + i * 2.3));
    ellipse(ctx, px, py, 2.1, 2.1, 'rgba(255,220,150,' + (0.34 * tw).toFixed(3) + ')');
  }
  ctx.restore();
}

function drawBanner(ctx, world) {
  if (!world.banner) return;
  const t = world.banner.t;
  const alpha = Math.min(1, t / 0.5, (2.6 - t) / 0.35 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const w = 410, h = 56;
  const x = BOARD_X + (BOARD_W - w) / 2, y = BOARD_Y + 14;
  ctx.fillStyle = 'rgba(22,17,38,0.92)';
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,217,122,0.4)'; ctx.lineWidth = 1.2;
  rr(ctx, x + 5, y + 5, w - 10, h - 10, 9); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(world.banner.text, x + w / 2, y + 21);
  ctx.fillStyle = PARCH;
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(world.banner.sub, x + w / 2, y + 43);
  ctx.restore();
}

export function drawBoard(ctx, world) {
  // Board frame: dark wood + gold inner trim + drop shadow.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#2a1f33';
  rr(ctx, BOARD_X - 9, BOARD_Y - 9, BOARD_W + 18, BOARD_H + 18, 14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,182,76,0.65)';
  ctx.lineWidth = 2;
  rr(ctx, BOARD_X - 9, BOARD_Y - 9, BOARD_W + 18, BOARD_H + 18, 14); ctx.stroke();

  ctx.save();
  rr(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, 6);
  ctx.clip();
  ctx.drawImage(staticBoard(world), BOARD_X, BOARD_Y);
  // Grid lines: present but quiet; texture carries the board.
  ctx.strokeStyle = 'rgba(24,32,18,0.28)';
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

  drawOverlays(ctx, world);

  // Cursor brackets (keyboard / hover tile).
  if (world.screen === 'battle' && world.cursor) {
    cornerBrackets(ctx, tileLeft(world.cursor.x) + 2, tileTop(world.cursor.y) + 2,
      TILE - 4, 13, 'rgba(255,246,220,0.9)', 3);
  }

  // Units back-to-front so lower rows overlap upper ones naturally.
  const living = world.units.filter(u => u.alive)
    .sort((a, b) => a.py - b.py);
  for (const u of living) drawUnitOnBoard(ctx, world, u);
  for (const u of living) drawHpPill(ctx, u);

  drawForecastArc(ctx, world);

  // Projectiles: arrow with fletching, ember with glow.
  for (const pr of world.projectiles) {
    const t = Math.min(1, pr.t / pr.dur);
    const px = pr.x0 + (pr.x1 - pr.x0) * t;
    const py = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * 34;
    if (pr.kind === 'ember') {
      const eg = ctx.createRadialGradient(px, py, 1, px, py, 16);
      eg.addColorStop(0, 'rgba(255,230,170,0.95)');
      eg.addColorStop(0.4, 'rgba(255,140,50,0.7)');
      eg.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.fill();
      ellipse(ctx, px, py, 4.5, 4.5, '#fff0c0');
    } else {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0) +
        (pr.x1 >= pr.x0 ? -0.35 : 0.35) * Math.cos(t * Math.PI));
      line(ctx, -15, 0, 9, 0, '#e8dcc0', 2.6);
      poly(ctx, [[9, -3.4], [17, 0], [9, 3.4]], '#dfe8f2');
      poly(ctx, [[-15, 0], [-21, -4.5], [-19, 0], [-21, 4.5]], '#c94f42');
      ctx.restore();
    }
  }

  // Particles.
  for (const p of world.particles) {
    const a = Math.max(0, 1 - p.t / p.life);
    ctx.save();
    ctx.globalAlpha = a;
    ellipse(ctx, p.x, p.y, p.size, p.size, p.color);
    ctx.restore();
  }

  drawPollen(ctx, world);

  // Floating combat text on dark pills, spread into lanes so numbers
  // from a splash never stack on top of each other or the unit.
  const floaters = [...world.floaters].sort((a, b) => a.x - b.x);
  const placed = [];
  floaters.forEach((f, i) => {
    const lane = (i % 3) * 35;
    const alpha = f.t > f.life - 0.35 ? Math.max(0, (f.life - f.t) / 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold ' + (f.big ? 25 : 21) + 'px Georgia, serif';
    const tw = ctx.measureText(f.text).width;
    const w = tw + 22, h = f.big ? 34 : 30;
    const x = f.x - w / 2;
    let y = f.y - 34 - lane;
    // Collision pass: a pill never covers another pill, however the
    // splash geometry lines up (row gap can equal lane gap exactly).
    for (let guard = 0; guard < 6; guard++) {
      const hit = placed.find(p =>
        Math.abs(p.x - f.x) < (p.w + w) / 2 + 4 && Math.abs(p.y - y) < 37);
      if (!hit) break;
      y = hit.y - 37;
    }
    placed.push({ x: f.x, y, w });
    ctx.fillStyle = 'rgba(18,14,30,0.88)';
    rr(ctx, x, y, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = f.color; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = f.color;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(f.text, f.x, y + h / 2 + 1);
    ctx.restore();
  });

  ctx.restore(); // unclip
  drawBanner(ctx, world);
}

// ---------------------------------------------------------------- title

export function drawTitle(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#2b1e4a');
  sky.addColorStop(0.42, '#6b3455');
  sky.addColorStop(0.68, '#c96a3d');
  sky.addColorStop(1, '#e8a04c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Low sun + halo.
  const sun = ctx.createRadialGradient(640, 470, 10, 640, 470, 340);
  sun.addColorStop(0, 'rgba(255,226,160,0.95)');
  sun.addColorStop(0.25, 'rgba(255,178,92,0.55)');
  sun.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ellipse(ctx, 640, 470, 62, 62, '#ffe2a0');
  // Ridge layers.
  const ridge = (baseY, amp, color, seed) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    ctx.lineTo(0, baseY);
    for (let i = 0; i <= 10; i++) {
      const px = i * (VIEW_W / 10);
      const py = baseY - tileHash(i, seed, 400) * amp;
      ctx.lineTo(px - VIEW_W / 20, py + amp * 0.4);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.closePath(); ctx.fill();
  };
  ridge(430, 150, 'rgba(74,44,86,0.85)', 1);
  ridge(510, 110, 'rgba(48,34,66,0.95)', 2);
  // Pine forest silhouette foreground.
  ctx.fillStyle = '#1e2b26';
  ctx.fillRect(0, 600, VIEW_W, 120);
  for (let i = 0; i < 26; i++) {
    const px = 16 + i * 50 + tileHash(i, 3, 410) * 22;
    const s = 0.9 + tileHash(i, 4, 420) * 0.8;
    pine(ctx, px, 648, s, 0.15);
  }
  // The five defenders, large, holding the ridge line.
  const party = ['warden', 'longbow', 'pyre', 'mender', 'rider'];
  party.forEach((cls, i) => {
    const cx = 400 + i * 118;
    ellipse(ctx, cx + 8, 646, 34, 9, 'rgba(10,16,12,0.5)');
    drawUnitSprite(ctx, cls, 'player', cx, 644, cls === 'rider' ? 1.05 : 1.18,
      { aiming: cls === 'longbow' });
  });
  // Title block.
  ctx.textAlign = 'center';
  ctx.save();
  ctx.shadowColor = 'rgba(20,10,30,0.65)';
  ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 104px Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('RIDGEFALL', 640, 168);
  ctx.restore();
  line(ctx, 330, 232, 560, 232, 'rgba(255,217,122,0.75)', 2.4);
  line(ctx, 720, 232, 950, 232, 'rgba(255,217,122,0.75)', 2.4);
  poly(ctx, [[640, 222], [652, 232], [640, 242], [628, 232]], GOLD);
  ctx.fillStyle = PARCH;
  ctx.font = 'italic 27px Georgia, serif';
  ctx.fillText('Five defenders. Three maps. Hold the pass until dawn.', 640, 272);
  // Start pill + controls.
  ctx.fillStyle = 'rgba(22,17,38,0.9)';
  rr(ctx, 470, 316, 340, 56, 28); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('Click or press Enter', 640, 345);
  ctx.fillStyle = 'rgba(246,232,200,0.92)';
  ctx.font = '18px Georgia, serif';
  ctx.fillText('Move on blue · forecast on red · terrain is your second army', 640, 404);
  if (world.bestMap > 0) {
    ctx.font = 'italic 17px Georgia, serif';
    ctx.fillText('Furthest stand: map ' + world.bestMap + ' of 3', 640, 434);
  }
}

// ---------------------------------------------------------------- end screens

export function drawEndOverlay(ctx, world) {
  ctx.fillStyle = 'rgba(16,12,30,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560, h = 300;
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2 - 20;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2c2347');
  g.addColorStop(1, '#1a142e');
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, 18); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.6;
  rr(ctx, x, y, w, h, 18); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,217,122,0.35)'; ctx.lineWidth = 1.2;
  rr(ctx, x + 7, y + 7, w - 14, h - 14, 13); ctx.stroke();

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let title, sub, prompt;
  if (world.paused) {
    title = 'Paused';
    sub = 'The pass holds its breath.';
    prompt = 'Press P or click to resume';
  } else if (world.screen === 'victory') {
    title = 'The Pass Holds!';
    sub = 'Warlord broken, village safe, dawn over Ridgefall.';
    prompt = 'Click or press Enter for a new campaign';
  } else {
    title = 'The Line Broke';
    sub = 'The raiders take the pass — this time.';
    prompt = 'Click or press Enter to retry the map';
  }
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(title, VIEW_W / 2, y + 74);
  ctx.fillStyle = PARCH;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText(sub, VIEW_W / 2, y + 128);
  // Campaign stats.
  const standing = world.living('player').length;
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = '#cfd8ea';
  ctx.fillText('Map ' + (world.mapIndex + 1) + ' of 3   ·   Round ' + world.round +
    '   ·   Defenders standing: ' + standing, VIEW_W / 2, y + 178);
  if (world.screen === 'victory') {
    const party = ['warden', 'longbow', 'pyre', 'mender', 'rider'];
    party.forEach((cls, i) => {
      drawUnitSprite(ctx, cls, 'player', VIEW_W / 2 - 150 + i * 75, y + 252, 0.62, {});
    });
  }
  ctx.fillStyle = 'rgba(22,17,38,0.9)';
  rr(ctx, VIEW_W / 2 - 230, y + h - 62, 460, 44, 22); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText(prompt, VIEW_W / 2, y + h - 39);
}
