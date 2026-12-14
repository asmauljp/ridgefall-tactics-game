// RIDGEFALL renderer v3 — a golden-hour storybook battlefield.
//
// The board is painted like a diorama at dusk: a plum-and-amber sky
// behind the frame, layered mountain silhouettes, a stone-rimmed board,
// terrain with real texture on every tile (grass patches and flowers,
// layered pines, rocky hills, a foaming river, a timber bridge, lit
// village houses, a bannered fort), dirt roads tying the map together,
// and big chibi units — about 1.4 tiles tall — whose class props are
// exaggerated until the silhouette reads at contact-sheet size.
// Overlays stay saturated and sit above the terrain but below the
// units, so the board never drowns. Pollen drifts, torches flicker,
// and a warm wash plus vignette finish the frame.
//
// Paint order inside the board clip, back to front:
//   1. grass base + dirt road + per-tile terrain features
//   2. grid lines, move/attack overlays, path preview, hover brackets
//   3. target reticle (under the unit, so the victim stays visible)
//   4. units back-to-front by pixel row, HP pills at their feet
//   5. aim arc, projectiles, particles, dusk wash, floating text
// Foreground pines and the vignette are painted after the clip so the
// diorama gains a near plane; UI panels draw last, in panel.js.

import {
  VIEW_W, VIEW_H, TILE, COLS, ROWS,
  BOARD_X, BOARD_Y, BOARD_W, BOARD_H, COLORS,
  tileCenterX, tileCenterY, tileLeft, tileTop,
} from './config.js';
import { tileHash } from './random.js';
import { terrainChar, pathTo, key } from './grid.js';

// ---------------------------------------------------------------- helpers

function rr(ctx, x, y, w, h, r) {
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

function circ(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function ell(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

// A filled shape with the thick storybook outline every sprite shares.
function inked(ctx, fill, lineWidth) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth || 2.6;
  ctx.strokeStyle = 'rgba(24,16,28,0.88)';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

// Deterministic pseudo-random stream for one tile's decoration.
function tileRng(x, y, salt) {
  let s = Math.floor(tileHash(x, y, salt) * 2147483647) || 7;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

// ---------------------------------------------------------------- backdrop

export function drawBackdrop(ctx, world) {
  // Dusk sky: deep plum up top melting into amber at the horizon.
  ctx.fillStyle = vgrad(ctx, 0, VIEW_H, [
    [0, '#241a3e'], [0.34, '#4a2b52'], [0.62, '#8a4453'],
    [0.84, '#c96f4a'], [1, '#e09a52'],
  ]);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Early stars in the plum band.
  ctx.fillStyle = 'rgba(255,240,210,0.8)';
  for (let i = 0; i < 70; i++) {
    const sx = tileHash(i, 3, 41) * VIEW_W;
    const sy = tileHash(i, 9, 42) * 190;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(world.time * 0.7 + i * 1.7));
    ctx.globalAlpha = tw * (1 - sy / 220);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Low sun with a wide amber halo, parked behind the panel side.
  const sunX = 1095, sunY = 118;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 340);
  halo.addColorStop(0, 'rgba(255,214,140,0.85)');
  halo.addColorStop(0.25, 'rgba(255,170,90,0.38)');
  halo.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 340, sunY - 340, 680, 680);
  circ(ctx, sunX, sunY, 34);
  ctx.fillStyle = '#ffe3a6';
  ctx.fill();
  circ(ctx, sunX, sunY, 34);
  ctx.strokeStyle = 'rgba(255,190,110,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Two mountain ranges and a valley floor, so the board sits in a place.
  ridge(ctx, 470, 120, '#3a2650', 5);
  ridge(ctx, 560, 150, '#2c1d42', 11);
  ctx.fillStyle = vgrad(ctx, 600, VIEW_H, [[0, '#33204a'], [1, '#1d1433']]);
  ctx.fillRect(0, 612, VIEW_W, VIEW_H - 612);
  // Distant pine specks on the valley floor.
  ctx.fillStyle = 'rgba(16,10,30,0.85)';
  for (let i = 0; i < 46; i++) {
    const px = tileHash(i, 21, 43) * VIEW_W;
    const py = 626 + tileHash(i, 27, 44) * 82;
    const ph = 12 + tileHash(i, 31, 45) * 16;
    poly(ctx, [[px, py - ph], [px - ph * 0.32, py], [px + ph * 0.32, py]]);
    ctx.fill();
  }

  // The board's stone rim: a thick frame with a warm top edge and a
  // deep drop shadow, like a carved diorama tray.
  ctx.save();
  ctx.shadowColor = 'rgba(8,4,18,0.75)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  rr(ctx, BOARD_X - 13, BOARD_Y - 13, BOARD_W + 26, BOARD_H + 26, 16);
  ctx.fillStyle = vgrad(ctx, BOARD_Y - 13, BOARD_Y + BOARD_H + 13, [
    [0, '#5a4a63'], [0.5, '#41334e'], [1, '#2b2038'],
  ]);
  ctx.fill();
  ctx.restore();
  rr(ctx, BOARD_X - 13, BOARD_Y - 13, BOARD_W + 26, BOARD_H + 26, 16);
  ctx.strokeStyle = 'rgba(255,196,120,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  rr(ctx, BOARD_X - 5, BOARD_Y - 5, BOARD_W + 10, BOARD_H + 10, 10);
  ctx.strokeStyle = 'rgba(12,8,22,0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Rivets along the rim.
  ctx.fillStyle = '#e8b64c';
  for (let i = 0; i <= COLS; i++) {
    circ(ctx, BOARD_X + i * TILE, BOARD_Y - 9, 2.4); ctx.fill();
    circ(ctx, BOARD_X + i * TILE, BOARD_Y + BOARD_H + 9, 2.4); ctx.fill();
  }
}

function ridge(ctx, baseY, amp, color, salt) {
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  ctx.lineTo(0, baseY);
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * VIEW_W;
    const peak = tileHash(i, salt, 7);
    const y = baseY - amp * (0.35 + peak * 0.85) * (0.55 + 0.45 * Math.sin(i * 0.9 + salt));
    ctx.lineTo(x, y);
    if (i < steps) ctx.lineTo(x + VIEW_W / steps / 2, y + amp * 0.34);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// ---------------------------------------------------------------- terrain

const GRASS_TONES = ['#5d9440', '#649c44', '#578c3c', '#6aa34a', '#619647'];

function paintGrassBase(ctx, tx, ty) {
  const x = tileLeft(tx), y = tileTop(ty);
  // Tone from smooth noise, not a checkerboard: neighbouring tiles
  // drift through the same meadow instead of alternating.
  const n = 0.5 + 0.5 * Math.sin(tx * 1.35 + ty * 0.8) * Math.cos(ty * 1.1 - tx * 0.45);
  const idx = Math.min(GRASS_TONES.length - 1,
    Math.floor(n * 3 + tileHash(tx, ty, 3) * 2.4));
  ctx.fillStyle = vgrad(ctx, y, y + TILE, [
    [0, GRASS_TONES[idx]], [1, GRASS_TONES[(idx + 2) % GRASS_TONES.length]],
  ]);
  ctx.fillRect(x, y, TILE, TILE);

  const rng = tileRng(tx, ty, 5);
  // Organic light/dark patches that bleed across tile edges.
  for (let i = 0; i < 3; i++) {
    const px = x + rng() * TILE, py = y + rng() * TILE;
    const pr = 12 + rng() * 22;
    ell(ctx, px, py, pr, pr * 0.55);
    ctx.fillStyle = rng() < 0.5 ? 'rgba(140,190,90,0.20)' : 'rgba(46,92,38,0.20)';
    ctx.fill();
  }
  // Warm dusk kiss on the upper-left of every tile.
  ctx.fillStyle = 'rgba(255,190,110,0.07)';
  ctx.fillRect(x, y, TILE, TILE * 0.4);
}

function paintGrassDetail(ctx, tx, ty, dense) {
  const x = tileLeft(tx), y = tileTop(ty);
  const rng = tileRng(tx, ty, 9);
  // Grass blades: little three-stroke tufts.
  const tufts = dense ? 9 : 5;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  for (let i = 0; i < tufts; i++) {
    const gx = x + 5 + rng() * (TILE - 10);
    const gy = y + 10 + rng() * (TILE - 14);
    const gh = 6 + rng() * 6;
    ctx.strokeStyle = rng() < 0.4 ? 'rgba(168,216,110,0.85)' : 'rgba(52,110,44,0.8)';
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 2.5, gy - gh);
    ctx.moveTo(gx + 2, gy); ctx.lineTo(gx + 2.5, gy - gh - 2);
    ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 7, gy - gh * 0.8);
    ctx.stroke();
  }
  // Wildflowers: dusk-lit dots with pale centres.
  const flowers = Math.floor(rng() * 4);
  const petal = ['#ffd97a', '#f2a7c3', '#ffffff', '#c9a7f2'][Math.floor(rng() * 4)];
  for (let i = 0; i < flowers; i++) {
    const fx = x + 7 + rng() * (TILE - 14);
    const fy = y + 9 + rng() * (TILE - 16);
    ctx.fillStyle = petal;
    for (let p = 0; p < 4; p++) {
      circ(ctx, fx + Math.cos(p * 1.57) * 2.6, fy + Math.sin(p * 1.57) * 2.6, 2.1);
      ctx.fill();
    }
    circ(ctx, fx, fy, 1.6);
    ctx.fillStyle = '#e8862e';
    ctx.fill();
  }
  // The occasional stone or bush so no tile is ever bare.
  const roll = rng();
  if (roll < 0.22) {
    const sx = x + 12 + rng() * (TILE - 24);
    const sy = y + TILE - 10 - rng() * 12;
    ell(ctx, sx, sy + 3, 9, 3.4);
    ctx.fillStyle = 'rgba(30,50,26,0.35)';
    ctx.fill();
    poly(ctx, [[sx - 8, sy + 3], [sx - 5, sy - 5], [sx + 2, sy - 8], [sx + 8, sy + 2]]);
    inked(ctx, '#8d93a4', 1.8);
    poly(ctx, [[sx - 5, sy - 5], [sx + 2, sy - 8], [sx + 1, sy - 1], [sx - 3, sy]]);
    ctx.fillStyle = 'rgba(255,230,190,0.35)';
    ctx.fill();
  } else if (roll < 0.42) {
    const bx = x + 13 + rng() * (TILE - 26);
    const by = y + TILE - 13 - rng() * 14;
    ell(ctx, bx, by + 7, 13, 4);
    ctx.fillStyle = 'rgba(30,50,26,0.35)';
    ctx.fill();
    for (const [ox, oy, r] of [[-8, 2, 8], [0, -4, 10], [8, 2, 8]]) {
      circ(ctx, bx + ox, by + oy, r);
      inked(ctx, '#3f7a34', 1.8);
    }
    circ(ctx, bx - 3, by - 7, 4.5);
    ctx.fillStyle = 'rgba(170,220,120,0.55)';
    ctx.fill();
    ctx.fillStyle = '#e86a5a';
    for (let i = 0; i < 4; i++) {
      circ(ctx, bx - 8 + rng() * 16, by - 5 + rng() * 9, 1.7);
      ctx.fill();
    }
  }
}

function paintPine(ctx, cx, groundY, h, tone) {
  // Layered pine: trunk, three scalloped tiers, dusk rim light.
  ctx.fillStyle = '#5a3d28';
  ctx.fillRect(cx - h * 0.045, groundY - h * 0.16, h * 0.09, h * 0.16);
  const tiers = [
    [0.30, 0.14, 0.52], [0.24, 0.40, 0.78], [0.165, 0.64, 1.0],
  ];
  for (const [halfW, y0, y1] of tiers) {
    const topY = groundY - h * y1;
    const botY = groundY - h * y0;
    ctx.beginPath();
    ctx.moveTo(cx, topY);
    ctx.quadraticCurveTo(cx + h * halfW * 0.7, (topY + botY) / 2, cx + h * halfW, botY);
    // Scalloped skirt.
    const scallops = 4;
    for (let i = 0; i < scallops; i++) {
      const sx = cx + h * halfW - (i + 0.5) * (2 * h * halfW / scallops);
      ctx.quadraticCurveTo(sx, botY + h * 0.045,
        cx + h * halfW - (i + 1) * (2 * h * halfW / scallops), botY);
    }
    ctx.quadraticCurveTo(cx - h * halfW * 0.7, (topY + botY) / 2, cx, topY);
    ctx.closePath();
    inked(ctx, tone, 2);
    // Sunlit left edge.
    ctx.beginPath();
    ctx.moveTo(cx, topY + 2);
    ctx.quadraticCurveTo(cx - h * halfW * 0.62, (topY + botY) / 2,
      cx - h * halfW * 0.82, botY - 2);
    ctx.strokeStyle = 'rgba(255,205,130,0.5)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
}

function paintForest(ctx, tx, ty) {
  const x = tileLeft(tx), y = tileTop(ty);
  // Shaded forest floor.
  ell(ctx, x + TILE / 2, y + TILE - 8, TILE * 0.52, 15);
  ctx.fillStyle = 'rgba(34,70,34,0.55)';
  ctx.fill();
  const rng = tileRng(tx, ty, 13);
  const spots = [
    [0.24, 0.86, 52], [0.72, 0.92, 60], [0.48, 0.72, 66],
    [0.14, 0.62, 40], [0.86, 0.66, 44],
  ];
  const tones = ['#2e6335', '#35703b', '#2a5c33', '#3c7a40', '#316b38'];
  spots.forEach(([fx, fy, h], i) => {
    const px = x + fx * TILE + (rng() - 0.5) * 5;
    const py = y + fy * TILE;
    ell(ctx, px + 4, py + 2, h * 0.3, 5);
    ctx.fillStyle = 'rgba(24,48,24,0.45)';
    ctx.fill();
    paintPine(ctx, px, py, h, tones[i % tones.length]);
  });
  // Fireflies / pollen caught in the shade.
  ctx.fillStyle = 'rgba(255,224,150,0.85)';
  for (let i = 0; i < 3; i++) {
    circ(ctx, x + 10 + rng() * (TILE - 20), y + 16 + rng() * 30, 1.6);
    ctx.fill();
  }
}

function paintHill(ctx, tx, ty) {
  const x = tileLeft(tx), y = tileTop(ty);
  const cx = x + TILE / 2, baseY = y + TILE - 4;
  ell(ctx, cx + 3, baseY + 2, TILE * 0.52, 9);
  ctx.fillStyle = 'rgba(40,66,30,0.4)';
  ctx.fill();
  // The mound itself: a sunlit dome with contour shading.
  ctx.beginPath();
  ctx.moveTo(x + 1, baseY);
  ctx.quadraticCurveTo(x + 6, y + 12, cx, y + 7);
  ctx.quadraticCurveTo(x + TILE - 6, y + 12, x + TILE - 1, baseY);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y, x + TILE, baseY);
  g.addColorStop(0, '#a8b45e');
  g.addColorStop(0.45, '#8aa34e');
  g.addColorStop(1, '#5f7f3a');
  inked(ctx, g, 2.2);
  // Contour arcs.
  ctx.strokeStyle = 'rgba(70,96,40,0.55)';
  ctx.lineWidth = 2;
  for (const [ry, inset] of [[20, 13], [34, 7], [48, 3]]) {
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, TILE / 2 - inset, ry, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  // Dry grass strokes on the crest.
  const rng = tileRng(tx, ty, 17);
  ctx.strokeStyle = 'rgba(226,204,120,0.9)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const gx = cx - 20 + rng() * 40;
    const gy = y + 16 + rng() * 22;
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 7);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 8);
    ctx.stroke();
  }
  // Boulders on the slope.
  for (const [fx, fy, s] of [[0.2, 0.78, 1], [0.82, 0.7, 0.75]]) {
    const bx = x + fx * TILE, by = y + fy * TILE;
    poly(ctx, [[bx - 9 * s, by + 4 * s], [bx - 5 * s, by - 6 * s],
      [bx + 3 * s, by - 9 * s], [bx + 9 * s, by + 3 * s]]);
    inked(ctx, '#969cae', 2);
    poly(ctx, [[bx - 5 * s, by - 6 * s], [bx + 3 * s, by - 9 * s], [bx + 2 * s, by - 1 * s]]);
    ctx.fillStyle = 'rgba(255,232,196,0.4)';
    ctx.fill();
  }
}

function paintRiver(ctx, world, tx, ty) {
  const x = tileLeft(tx), y = tileTop(ty);
  const map = world.map;
  const leftLand = terrainChar(map, tx - 1, ty) !== '~';
  const rightLand = terrainChar(map, tx + 1, ty) !== '~';
  // Deep water body with a dusk reflection band.
  ctx.fillStyle = vgrad(ctx, y, y + TILE, [
    [0, '#2e6ea8'], [0.4, '#2a639c'], [1, '#1f4f80'],
  ]);
  ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = 'rgba(255,178,110,0.20)';
  ctx.fillRect(x + TILE * 0.58, y, TILE * 0.2, TILE);
  ctx.fillStyle = 'rgba(140,210,255,0.14)';
  ctx.fillRect(x + TILE * 0.16, y, TILE * 0.14, TILE);

  const rng = tileRng(tx, ty, 19);
  // Flow lines drifting downstream (phase from world time).
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const fx = x + 8 + rng() * (TILE - 16);
    const speed = 14 + rng() * 10;
    const fy = y + ((rng() * TILE + world.time * speed) % (TILE + 14)) - 7;
    ctx.strokeStyle = 'rgba(190,228,255,0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fx - 6, fy);
    ctx.quadraticCurveTo(fx, fy - 3.5, fx + 7, fy);
    ctx.stroke();
  }
  // Sparkles.
  ctx.fillStyle = 'rgba(255,240,200,0.9)';
  for (let i = 0; i < 3; i++) {
    const sx = x + 8 + rng() * (TILE - 16);
    const sy = y + 8 + rng() * (TILE - 16);
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(world.time * 2.2 + i * 2.1 + tx));
    ctx.globalAlpha = tw;
    poly(ctx, [[sx, sy - 4], [sx + 1.6, sy - 1.6], [sx + 4, sy], [sx + 1.6, sy + 1.6],
      [sx, sy + 4], [sx - 1.6, sy + 1.6], [sx - 4, sy], [sx - 1.6, sy - 1.6]]);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Sandy, stony banks where water meets land.
  const bank = (bx, flip) => {
    ctx.beginPath();
    ctx.moveTo(bx, y);
    for (let s = 0; s <= 4; s++) {
      const yy = y + (s / 4) * TILE;
      const wob = 7 + Math.sin(ty * 2.3 + s * 1.9) * 2.6;
      ctx.lineTo(bx + flip * wob, yy);
    }
    ctx.lineTo(bx, y + TILE);
    ctx.closePath();
    ctx.fillStyle = vgrad(ctx, y, y + TILE, [[0, '#d9bd8a'], [1, '#bfa06e']]);
    ctx.fill();
    // Foam lace along the waterline.
    ctx.fillStyle = 'rgba(245,252,255,0.9)';
    for (let s = 0; s < 6; s++) {
      const yy = y + 5 + s * 11 + Math.sin(world.time * 1.6 + s + ty) * 1.6;
      const wob = 7 + Math.sin(ty * 2.3 + (yy - y) / TILE * 7.6) * 2.6;
      ell(ctx, bx + flip * (wob + 1.5), yy, 3.6, 2);
      ctx.fill();
    }
    // Bank stones.
    const srng = tileRng(tx, ty, flip > 0 ? 23 : 29);
    for (let s = 0; s < 3; s++) {
      const sx = bx + flip * (2 + srng() * 3);
      const sy = y + 8 + srng() * (TILE - 16);
      ell(ctx, sx, sy, 3.4, 2.4);
      inked(ctx, '#9aa0b0', 1.4);
    }
  };
  if (leftLand) bank(x, 1);
  if (rightLand) bank(x + TILE, -1);
}

function paintBridge(ctx, world, tx, ty) {
  // Water first, then a big timber deck spanning the tile.
  paintRiver(ctx, world, tx, ty);
  const x = tileLeft(tx), y = tileTop(ty);
  const deckY = y + 9, deckH = TILE - 18;
  // Shadow on the water.
  ctx.fillStyle = 'rgba(10,30,54,0.4)';
  rr(ctx, x - 3, deckY + 7, TILE + 6, deckH, 5);
  ctx.fill();
  // Support piles disappearing into the current.
  for (const px of [x + 7, x + TILE - 13]) {
    ctx.fillStyle = '#4c3421';
    ctx.fillRect(px, deckY + deckH - 4, 7, 14);
    ell(ctx, px + 3.5, deckY + deckH + 9, 8, 2.6);
    ctx.fillStyle = 'rgba(245,252,255,0.75)';
    ctx.fill();
  }
  // Planks: warm boards with grain and nail heads.
  const planks = 5;
  for (let i = 0; i < planks; i++) {
    const px = x - 2 + i * ((TILE + 4) / planks);
    const pw = (TILE + 4) / planks - 2;
    rr(ctx, px, deckY, pw, deckH, 3);
    inked(ctx, vgrad(ctx, deckY, deckY + deckH, [
      [0, i % 2 ? '#a97a4c' : '#b58554'], [1, '#7d5732'],
    ]), 2);
    ctx.strokeStyle = 'rgba(84,54,28,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.35, deckY + 5);
    ctx.lineTo(px + pw * 0.3, deckY + deckH - 5);
    ctx.moveTo(px + pw * 0.68, deckY + 7);
    ctx.lineTo(px + pw * 0.72, deckY + deckH - 7);
    ctx.stroke();
    ctx.fillStyle = '#3d2a18';
    circ(ctx, px + pw / 2, deckY + 6, 1.7); ctx.fill();
    circ(ctx, px + pw / 2, deckY + deckH - 6, 1.7); ctx.fill();
  }
  // Side beams, posts and rope rails.
  for (const ry of [deckY - 2, deckY + deckH - 4]) {
    rr(ctx, x - 4, ry, TILE + 8, 7, 3);
    inked(ctx, '#6e4a2a', 2);
  }
  for (const px of [x + 1, x + TILE - 8]) {
    for (const py of [deckY - 13, deckY + deckH - 2]) {
      rr(ctx, px, py, 8, 17, 3);
      inked(ctx, '#7d5732', 2);
      circ(ctx, px + 4, py + 1, 4.6);
      inked(ctx, '#96683c', 2);
    }
  }
  ctx.strokeStyle = '#d9c49a';
  ctx.lineWidth = 2.6;
  for (const ry of [deckY - 9, deckY + deckH + 2]) {
    ctx.beginPath();
    ctx.moveTo(x + 5, ry);
    ctx.quadraticCurveTo(x + TILE / 2, ry + 7, x + TILE - 4, ry);
    ctx.stroke();
  }
}

function paintVillage(ctx, world, tx, ty) {
  const x = tileLeft(tx), y = tileTop(ty);
  const rng = tileRng(tx, ty, 31);
  const cx = x + TILE / 2;
  // Garden plot and path stones under the house.
  ell(ctx, cx, y + TILE - 6, TILE * 0.5, 10);
  ctx.fillStyle = 'rgba(52,92,40,0.5)';
  ctx.fill();
  ctx.fillStyle = '#cbb98f';
  for (let i = 0; i < 3; i++) {
    ell(ctx, cx - 4 + i * 5, y + TILE - 4 - i * 5, 5.5, 3);
    ctx.fill();
  }
  // Chimney smoke curls (phase from world time).
  const chimX = cx + 15, chimY = y + 12;
  for (let i = 0; i < 3; i++) {
    const t = (world.time * 0.32 + i / 3 + tileHash(tx, ty, 37)) % 1;
    circ(ctx, chimX + Math.sin(t * 5 + tx) * 4 + t * 9, chimY - 6 - t * 26, 3 + t * 6);
    ctx.fillStyle = 'rgba(240,236,248,0.55)';
    ctx.globalAlpha = 0.5 * (1 - t);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Walls.
  rr(ctx, cx - 23, y + 30, 46, 30, 3);
  inked(ctx, vgrad(ctx, y + 30, y + 60, [[0, '#f0dcba'], [1, '#d9bd92']]), 2.4);
  // Timber framing.
  ctx.strokeStyle = 'rgba(110,74,42,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 23, y + 38); ctx.lineTo(cx + 23, y + 38);
  ctx.moveTo(cx - 12, y + 30); ctx.lineTo(cx - 12, y + 60);
  ctx.moveTo(cx + 12, y + 30); ctx.lineTo(cx + 12, y + 60);
  ctx.stroke();
  // Roof: steep thatch-red with a ridge beam and shingle lines.
  const roofTone = rng() < 0.5 ? ['#b5523c', '#8c3a2a'] : ['#c98a3e', '#9a6527'];
  poly(ctx, [[cx - 29, y + 33], [cx, y + 6], [cx + 29, y + 33], [cx + 23, y + 33],
    [cx, y + 14], [cx - 23, y + 33]]);
  inked(ctx, vgrad(ctx, y + 6, y + 33, [[0, roofTone[0]], [1, roofTone[1]]]), 2.4);
  ctx.strokeStyle = 'rgba(60,30,20,0.35)';
  ctx.lineWidth = 1.6;
  for (let i = 1; i <= 3; i++) {
    const yy = y + 33 - i * 7;
    const half = 29 - i * 7.4;
    ctx.beginPath();
    ctx.moveTo(cx - half, yy); ctx.lineTo(cx + half, yy);
    ctx.stroke();
  }
  // Chimney.
  rr(ctx, chimX - 4, chimY - 2, 9, 14, 2);
  inked(ctx, '#8d7a6e', 2);
  // Glowing windows with cross frames.
  for (const wx of [cx - 19, cx + 11]) {
    const glow = ctx.createRadialGradient(wx + 4, y + 45, 1, wx + 4, y + 45, 15);
    glow.addColorStop(0, 'rgba(255,205,110,0.75)');
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(wx - 11, y + 30, 30, 30);
    rr(ctx, wx, y + 40, 9, 11, 2);
    inked(ctx, '#ffd97a', 2);
    ctx.strokeStyle = '#6e4a2a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(wx + 4.5, y + 40); ctx.lineTo(wx + 4.5, y + 51);
    ctx.moveTo(wx, y + 45.5); ctx.lineTo(wx + 9, y + 45.5);
    ctx.stroke();
  }
  // Door with a lantern beside it.
  rr(ctx, cx - 6, y + 42, 12, 18, 5);
  inked(ctx, '#6e4a2a', 2.2);
  circ(ctx, cx + 3, y + 52, 1.8);
  ctx.fillStyle = '#e8b64c';
  ctx.fill();
  const flick = 0.75 + 0.25 * Math.sin(world.time * 9 + tx * 3 + ty);
  const lampGlow = ctx.createRadialGradient(cx + 11, y + 40, 1, cx + 11, y + 40, 16);
  lampGlow.addColorStop(0, `rgba(255,200,100,${0.65 * flick})`);
  lampGlow.addColorStop(1, 'rgba(255,200,100,0)');
  ctx.fillStyle = lampGlow;
  ctx.fillRect(cx - 5, y + 24, 32, 32);
  rr(ctx, cx + 8, y + 36, 6, 8, 2);
  inked(ctx, '#ffca6a', 1.8);
  // Flower boxes and a picket fence stub.
  ctx.fillStyle = '#e86a8a';
  for (let i = 0; i < 5; i++) {
    circ(ctx, cx - 20 + i * 4.4, y + 54, 2);
    ctx.fill();
    circ(ctx, cx + 12 + i * 4.4, y + 54, 2);
    ctx.fill();
  }
  ctx.fillStyle = '#a97a4c';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(x + 2 + i * 7, y + TILE - 14, 4, 12);
    ctx.fillRect(x + TILE - 22 + i * 7, y + TILE - 14, 4, 12);
  }
}

function paintFort(ctx, world, tx, ty) {
  const x = tileLeft(tx), y = tileTop(ty);
  const cx = x + TILE / 2;
  // Stone platform with block courses.
  rr(ctx, x + 3, y + 16, TILE - 6, TILE - 18, 4);
  inked(ctx, vgrad(ctx, y + 16, y + TILE, [[0, '#9aa0b2'], [1, '#6d7387']]), 2.4);
  ctx.strokeStyle = 'rgba(52,56,72,0.55)';
  ctx.lineWidth = 1.8;
  const rng = tileRng(tx, ty, 39);
  for (let row = 0; row < 3; row++) {
    const yy = y + 30 + row * 12;
    ctx.beginPath();
    ctx.moveTo(x + 5, yy); ctx.lineTo(x + TILE - 5, yy);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const vx = x + 14 + i * 18 + (row % 2) * 8 + rng() * 3;
      ctx.beginPath();
      ctx.moveTo(vx, yy - 12); ctx.lineTo(vx, yy);
      ctx.stroke();
    }
  }
  // Battlements along the top.
  for (let i = 0; i < 4; i++) {
    rr(ctx, x + 5 + i * 15.5, y + 5, 10, 14, 2);
    inked(ctx, vgrad(ctx, y + 5, y + 19, [[0, '#aab0c2'], [1, '#7c8296']]), 2);
  }
  rr(ctx, x + 3, y + 16, TILE - 6, 6, 3);
  inked(ctx, '#878da0', 2);
  // Arrow slit with warm light inside.
  rr(ctx, cx - 3, y + 30, 6, 14, 3);
  inked(ctx, '#2c2438', 1.8);
  ctx.fillStyle = 'rgba(255,190,100,0.85)';
  ctx.fillRect(cx - 1, y + 33, 2, 8);
  // War banner hanging from the wall, rippling.
  const wave = Math.sin(world.time * 2.4 + tx * 1.3) * 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 9, y + 22);
  ctx.lineTo(cx + 9, y + 22);
  ctx.lineTo(cx + 9 + wave, y + 44);
  ctx.lineTo(cx, y + 38);
  ctx.lineTo(cx - 9 + wave, y + 44);
  ctx.closePath();
  inked(ctx, vgrad(ctx, y + 22, y + 44, [[0, '#c9402f'], [1, '#93271c']]), 2);
  circ(ctx, cx, y + 30, 4.2);
  ctx.fillStyle = '#ffd97a';
  ctx.fill();
  // Torches flanking the banner.
  for (const fx of [x + 10, x + TILE - 10]) {
    ctx.strokeStyle = '#5a3d28';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(fx, y + 40); ctx.lineTo(fx, y + 28);
    ctx.stroke();
    const flick = 0.8 + 0.2 * Math.sin(world.time * 11 + fx);
    const glow = ctx.createRadialGradient(fx, y + 24, 1, fx, y + 24, 17);
    glow.addColorStop(0, `rgba(255,180,80,${0.7 * flick})`);
    glow.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 17, y + 7, 34, 34);
    ctx.beginPath();
    ctx.moveTo(fx, y + 15 - flick * 3);
    ctx.quadraticCurveTo(fx + 4.5, y + 22, fx + 2.5, y + 27);
    ctx.quadraticCurveTo(fx, y + 29, fx - 2.5, y + 27);
    ctx.quadraticCurveTo(fx - 4.5, y + 22, fx, y + 15 - flick * 3);
    ctx.fillStyle = '#ff9a3c';
    ctx.fill();
    circ(ctx, fx, y + 24.5, 2.4);
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
  }
  // Rubble at the foot of the wall.
  ctx.fillStyle = '#7c8296';
  for (let i = 0; i < 4; i++) {
    ell(ctx, x + 8 + rng() * (TILE - 16), y + TILE - 4 - rng() * 3, 4 + rng() * 3, 2.6);
    ctx.fill();
  }
}

// Dirt roads tying each map's landmarks together (tile-space waypoints).
const ROADS = [
  [[2, 4], [4, 3], [5, 2], [6, 3], [8, 4], [10, 4], [12, 4]],
  [[1, 5], [3, 5], [5, 5], [6, 4.6], [7, 4.5], [8, 4.6], [10, 5], [12, 5]],
  [[1, 5], [3, 5], [5, 4.6], [7, 4.6], [9, 4.4], [11, 4.2]],
];

function paintRoad(ctx, world) {
  const pts = ROADS[world.mapIndex] || ROADS[0];
  const px = pts.map(([tx, ty]) => [tileCenterX(tx), tileCenterY(ty)]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(px[0][0], px[0][1]);
    for (let i = 1; i < px.length - 1; i++) {
      const mx = (px[i][0] + px[i + 1][0]) / 2;
      const my = (px[i][1] + px[i + 1][1]) / 2;
      ctx.quadraticCurveTo(px[i][0], px[i][1], mx, my);
    }
    ctx.lineTo(px[px.length - 1][0], px[px.length - 1][1]);
  };
  trace();
  ctx.strokeStyle = 'rgba(96,70,40,0.55)';
  ctx.lineWidth = 27;
  ctx.stroke();
  trace();
  ctx.strokeStyle = 'rgba(196,160,106,0.75)';
  ctx.lineWidth = 21;
  ctx.stroke();
  trace();
  ctx.strokeStyle = 'rgba(222,192,138,0.8)';
  ctx.lineWidth = 13;
  ctx.stroke();
  // Wheel ruts.
  ctx.strokeStyle = 'rgba(120,90,54,0.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 9]);
  trace();
  ctx.stroke();
  ctx.setLineDash([]);
}

// ---------------------------------------------------------------- units
//
// Chibi figures about 92px tall at scale 1 — roughly 1.4 tiles — drawn
// facing right and mirrored for the enemy side. Every class leads with
// one oversized prop so the silhouette survives being shrunk: tower
// shield, giant bow, ember staff, glowing cross, horse and lance,
// raised axe, whirling sling, spiked maul, crown and burning blade.

const SKIN = '#f2c49b';
const SKIN_SHADE = '#d99e72';

function face(ctx, cx, cy, r, opts) {
  circ(ctx, cx, cy, r);
  inked(ctx, vgrad(ctx, cy - r, cy + r, [[0, SKIN], [1, SKIN_SHADE]]), 2.4);
  // Determined brows and eyes, looking toward the enemy.
  ctx.strokeStyle = '#33222a';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.08, cy - r * 0.28);
  ctx.lineTo(cx + r * 0.52, cy - r * 0.16);
  ctx.moveTo(cx - r * 0.52, cy - r * 0.3);
  ctx.lineTo(cx - r * 0.14, cy - r * 0.2);
  ctx.stroke();
  ctx.fillStyle = opts && opts.glowEyes ? '#ff5a3c' : '#2c1e26';
  circ(ctx, cx + r * 0.34, cy + r * 0.02, r * 0.11); ctx.fill();
  circ(ctx, cx - r * 0.3, cy + r * 0.02, r * 0.11); ctx.fill();
  if (opts && opts.glowEyes) {
    ctx.fillStyle = 'rgba(255,90,60,0.35)';
    circ(ctx, cx + r * 0.34, cy + r * 0.02, r * 0.24); ctx.fill();
    circ(ctx, cx - r * 0.3, cy + r * 0.02, r * 0.24); ctx.fill();
  }
  // Cheek warmth from the dusk.
  ctx.fillStyle = 'rgba(232,130,90,0.4)';
  ell(ctx, cx + r * 0.55, cy + r * 0.34, r * 0.22, r * 0.13); ctx.fill();
  ell(ctx, cx - r * 0.55, cy + r * 0.34, r * 0.22, r * 0.13); ctx.fill();
  // Mouth: a firm line, or a shout for the big lads.
  ctx.strokeStyle = '#7a4636';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (opts && opts.shout) {
    ell(ctx, cx + r * 0.06, cy + r * 0.48, r * 0.2, r * 0.16);
    ctx.fillStyle = '#6e3226';
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.moveTo(cx - r * 0.16, cy + r * 0.5);
    ctx.quadraticCurveTo(cx + r * 0.08, cy + r * 0.58, cx + r * 0.3, cy + r * 0.46);
    ctx.stroke();
  }
}

function cloak(ctx, color, dark, spread) {
  ctx.beginPath();
  ctx.moveTo(-6, -56);
  ctx.quadraticCurveTo(-spread, -40, -spread - 4, -4);
  ctx.quadraticCurveTo(-spread * 0.4, -10, -2, -6);
  ctx.quadraticCurveTo(4, -30, 2, -54);
  ctx.closePath();
  inked(ctx, vgrad(ctx, -58, 0, [[0, color], [1, dark]]), 2.4);
}

function body(ctx, tunic, dark, belt) {
  // Boots.
  for (const bx of [-11, 4]) {
    rr(ctx, bx, -9, 13, 9, 3.5);
    inked(ctx, '#4c3421', 2.2);
  }
  // Legs.
  ctx.fillStyle = dark;
  ctx.fillRect(-10, -20, 9, 13);
  ctx.fillRect(3, -20, 9, 13);
  // Torso: a broad chibi trapezoid.
  ctx.beginPath();
  ctx.moveTo(-15, -52);
  ctx.quadraticCurveTo(0, -58, 15, -52);
  ctx.lineTo(13, -18);
  ctx.quadraticCurveTo(0, -14, -13, -18);
  ctx.closePath();
  inked(ctx, vgrad(ctx, -58, -14, [[0, tunic], [1, dark]]), 2.6);
  // Belt and buckle.
  ctx.fillStyle = belt || '#5a3d28';
  ctx.fillRect(-13.5, -27, 27, 6);
  rr(ctx, -4, -27.5, 8, 7, 2);
  inked(ctx, '#e8b64c', 1.8);
}

function arm(ctx, x0, y0, x1, y1, sleeve, width) {
  ctx.strokeStyle = sleeve;
  ctx.lineWidth = width || 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 3, x1, y1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(24,16,28,0.35)';
  ctx.lineWidth = (width || 9) + 2.6;
  ctx.globalCompositeOperation = 'destination-over';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 3, x1, y1);
  ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  circ(ctx, x1, y1, 4.6);
  inked(ctx, SKIN, 2);
}

const FIGURES = {
  warden(ctx, t) {
    cloak(ctx, '#2c5aa8', '#1c3a70', 24);
    body(ctx, '#7d8aa8', '#4c5878');
    // Breastplate sheen and blue tabard stripe.
    ctx.fillStyle = 'rgba(230,240,255,0.5)';
    poly(ctx, [[-12, -52], [-2, -55], [-4, -28], [-12, -28]]);
    ctx.fill();
    ctx.fillStyle = '#2c5aa8';
    ctx.fillRect(-4, -54, 9, 27);
    circ(ctx, 0.5, -44, 3.4);
    ctx.fillStyle = '#ffd97a';
    ctx.fill();
    // Sword raised behind, ready to fall.
    arm(ctx, -12, -48, -24, -62, '#5a6a8c');
    ctx.save();
    ctx.translate(-24, -62);
    ctx.rotate(-0.5);
    poly(ctx, [[-2.6, 0], [2.6, 0], [1.6, -30], [0, -38], [-1.6, -30]]);
    inked(ctx, vgrad(ctx, -38, 0, [[0, '#eef4ff'], [1, '#aab8d4']]), 2);
    rr(ctx, -7, -2, 14, 4.4, 2);
    inked(ctx, '#e8b64c', 1.8);
    ctx.restore();
    face(ctx, 0, -68, 14.5);
    // Steel helm with a blue plume.
    ctx.beginPath();
    ctx.arc(0, -70, 15.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(0, -84, -15.5, -70);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -86, -66, [[0, '#c8d4ea'], [1, '#7d8aa8']]), 2.4);
    ctx.fillStyle = '#2c5aa8';
    ctx.beginPath();
    ctx.moveTo(-3, -84);
    ctx.quadraticCurveTo(-16, -92, -22, -78);
    ctx.quadraticCurveTo(-12, -80, -4, -78);
    ctx.closePath();
    inked(ctx, '#3f7fd6', 2);
    rr(ctx, -15.5, -72, 31, 5, 2.5);
    inked(ctx, '#e8b64c', 1.8);
    // The tower shield: half the silhouette, sun emblem blazing.
    arm(ctx, 12, -46, 20, -38, '#5a6a8c');
    ctx.beginPath();
    ctx.moveTo(10, -62);
    ctx.lineTo(34, -62);
    ctx.quadraticCurveTo(36, -30, 22, -4);
    ctx.quadraticCurveTo(8, -30, 10, -62);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -62, -4, [[0, '#3f7fd6'], [0.55, '#2c5aa8'], [1, '#1e4076']]), 3);
    ctx.beginPath();
    ctx.moveTo(14.5, -58);
    ctx.lineTo(29.5, -58);
    ctx.quadraticCurveTo(31, -31, 22, -11);
    ctx.quadraticCurveTo(13, -31, 14.5, -58);
    ctx.closePath();
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    // Sun emblem.
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + 0.4;
      ctx.beginPath();
      ctx.moveTo(22 + Math.cos(a) * 6.5, -38 + Math.sin(a) * 6.5);
      ctx.lineTo(22 + Math.cos(a) * 10, -38 + Math.sin(a) * 10);
      ctx.stroke();
    }
    circ(ctx, 22, -38, 5.6);
    inked(ctx, '#ffd97a', 2);
  },

  longbow(ctx, t) {
    cloak(ctx, '#3c7a40', '#26522c', 26);
    // Quiver of arrows over the shoulder.
    ctx.save();
    ctx.translate(-14, -52);
    ctx.rotate(0.35);
    rr(ctx, -5, -6, 10, 26, 4);
    inked(ctx, '#7d5732', 2.2);
    for (const ax of [-3, 0.5, 4]) {
      ctx.strokeStyle = '#d9c49a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax, -6); ctx.lineTo(ax - 2, -18);
      ctx.stroke();
      poly(ctx, [[ax - 2, -18], [ax - 6, -13], [ax - 1, -12]]);
      ctx.fillStyle = '#e86a5a';
      ctx.fill();
    }
    ctx.restore();
    body(ctx, '#4a8a4c', '#2e5c34');
    ctx.fillStyle = '#6e4a2a';
    ctx.fillRect(-13.5, -27, 27, 6);
    // Bow arm extended, draw arm pulled to the cheek.
    arm(ctx, 10, -48, 26, -46, '#3c7a40');
    arm(ctx, -10, -48, 2, -58, '#3c7a40');
    face(ctx, 0, -68, 14);
    // Deep hood with a gold clasp.
    ctx.beginPath();
    ctx.arc(0, -69, 16.5, Math.PI * 0.82, Math.PI * 2.18);
    ctx.quadraticCurveTo(-19, -52, -13, -50);
    ctx.quadraticCurveTo(-16, -66, -11, -76);
    ctx.quadraticCurveTo(0, -88, 12, -77);
    ctx.quadraticCurveTo(17, -64, 14, -50);
    ctx.quadraticCurveTo(18, -56, 16.5, -69);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -88, -50, [[0, '#4a9a50'], [1, '#2e5c34']]), 2.4);
    circ(ctx, 8, -52, 3.2);
    inked(ctx, '#ffd97a', 1.8);
    // The great bow: taller than its archer, string drawn, arrow nocked.
    ctx.beginPath();
    ctx.moveTo(30, -94);
    ctx.quadraticCurveTo(44, -52, 30, -12);
    ctx.strokeStyle = '#5a3d28';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(30, -94);
    ctx.quadraticCurveTo(44, -52, 30, -12);
    ctx.strokeStyle = '#a97a4c';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    for (const tipY of [-94, -12]) {
      circ(ctx, 30, tipY, 3.6);
      inked(ctx, '#e8b64c', 1.8);
    }
    // String pulled back to the draw hand.
    ctx.strokeStyle = 'rgba(245,238,220,0.95)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(30, -94);
    ctx.lineTo(4, -56);
    ctx.lineTo(30, -12);
    ctx.stroke();
    // Nocked arrow, level and ready.
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(2, -56);
    ctx.lineTo(42, -56);
    ctx.stroke();
    poly(ctx, [[42, -59.5], [52, -56], [42, -52.5]]);
    inked(ctx, '#dfe8f5', 1.8);
    poly(ctx, [[2, -56], [-6, -61], [-4, -56], [-6, -51]]);
    ctx.fillStyle = '#e86a5a';
    ctx.fill();
  },

  pyre(ctx, t) {
    // Robe: a wide violet bell with ember trim.
    ctx.beginPath();
    ctx.moveTo(-8, -56);
    ctx.quadraticCurveTo(-24, -34, -21, -2);
    ctx.quadraticCurveTo(0, 3, 21, -2);
    ctx.quadraticCurveTo(24, -34, 8, -56);
    ctx.quadraticCurveTo(0, -60, -8, -56);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -58, 0, [[0, '#7a4a9e'], [1, '#4a2b66']]), 2.6);
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-20, -8);
    ctx.quadraticCurveTo(0, -2, 20, -8);
    ctx.stroke();
    circ(ctx, 0, -40, 4);
    inked(ctx, '#ffca6a', 2);
    arm(ctx, 12, -46, 24, -40, '#6a3f8c');
    arm(ctx, -12, -46, -20, -30, '#6a3f8c');
    face(ctx, 0, -68, 13.5);
    // Grey beard.
    ctx.beginPath();
    ctx.moveTo(-11, -62);
    ctx.quadraticCurveTo(0, -40, 11, -62);
    ctx.quadraticCurveTo(6, -56, 0, -57);
    ctx.quadraticCurveTo(-6, -56, -11, -62);
    ctx.closePath();
    inked(ctx, '#cfd4e2', 2);
    // Tall bent hat with a star band.
    ctx.beginPath();
    ctx.moveTo(-16, -76);
    ctx.quadraticCurveTo(-8, -104, 8, -112);
    ctx.quadraticCurveTo(16, -114, 14, -104);
    ctx.quadraticCurveTo(16, -90, 16, -76);
    ctx.quadraticCurveTo(0, -82, -16, -76);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -112, -74, [[0, '#8a5ab0'], [1, '#5a3680']]), 2.6);
    ell(ctx, 0, -75, 19, 5);
    inked(ctx, '#6a3f8c', 2.2);
    ctx.fillStyle = '#ffd97a';
    for (const [sx, sy] of [[-6, -92], [4, -100], [8, -86]]) {
      poly(ctx, [[sx, sy - 4], [sx + 1.4, sy - 1.4], [sx + 4, sy], [sx + 1.4, sy + 1.4],
        [sx, sy + 4], [sx - 1.4, sy + 1.4], [sx - 4, sy], [sx - 1.4, sy - 1.4]]);
      ctx.fill();
    }
    // Ember staff: gnarled wood, caged fireball on top.
    ctx.strokeStyle = '#5a3d28';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, -2);
    ctx.quadraticCurveTo(23, -50, 26, -92);
    ctx.stroke();
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(26, -2);
    ctx.quadraticCurveTo(23, -50, 26, -92);
    ctx.stroke();
    const flick = 0.85 + 0.15 * Math.sin(t * 10);
    const glow = ctx.createRadialGradient(26, -100, 2, 26, -100, 30);
    glow.addColorStop(0, `rgba(255,190,90,${0.8 * flick})`);
    glow.addColorStop(1, 'rgba(255,120,50,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-4, -130, 60, 60);
    ctx.beginPath();
    ctx.moveTo(26, -118 * flick - 2);
    ctx.quadraticCurveTo(38, -104, 34, -92);
    ctx.quadraticCurveTo(26, -86, 18, -92);
    ctx.quadraticCurveTo(14, -104, 26, -118 * flick - 2);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -118, -88, [[0, '#ffd97a'], [0.5, '#ff9a3c'], [1, '#e85a2e']]), 2.2);
    circ(ctx, 26, -99, 5);
    ctx.fillStyle = '#fff3cf';
    ctx.fill();
    // Claw prongs holding the flame.
    ctx.strokeStyle = '#3d2a18';
    ctx.lineWidth = 3;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(26 + dir * 3, -90);
      ctx.quadraticCurveTo(26 + dir * 11, -96, 26 + dir * 9, -106);
      ctx.stroke();
    }
  },

  mender(ctx, t) {
    // Soft halo behind the hood.
    const halo = ctx.createRadialGradient(0, -70, 4, 0, -70, 34);
    halo.addColorStop(0, 'rgba(255,236,180,0.55)');
    halo.addColorStop(1, 'rgba(255,236,180,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-34, -104, 68, 68);
    // White robe with gold trim.
    ctx.beginPath();
    ctx.moveTo(-8, -56);
    ctx.quadraticCurveTo(-22, -34, -19, -2);
    ctx.quadraticCurveTo(0, 3, 19, -2);
    ctx.quadraticCurveTo(22, -34, 8, -56);
    ctx.quadraticCurveTo(0, -60, -8, -56);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -58, 0, [[0, '#fdf6e3'], [1, '#e3d3ac']]), 2.6);
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-18, -9);
    ctx.quadraticCurveTo(0, -3, 18, -9);
    ctx.stroke();
    // Lantern cross on the chest.
    ctx.fillStyle = '#e8b64c';
    ctx.fillRect(-2.4, -50, 4.8, 15);
    ctx.fillRect(-6.5, -45.5, 13, 4.8);
    arm(ctx, 12, -46, 23, -38, '#f0e4c4');
    arm(ctx, -12, -46, -19, -32, '#f0e4c4');
    face(ctx, 0, -68, 13.5);
    // White hood with gold edge.
    ctx.beginPath();
    ctx.arc(0, -69, 16, Math.PI * 0.85, Math.PI * 2.15);
    ctx.quadraticCurveTo(-18, -52, -12, -50);
    ctx.quadraticCurveTo(-15, -66, -10, -76);
    ctx.quadraticCurveTo(0, -87, 11, -77);
    ctx.quadraticCurveTo(16, -64, 13, -50);
    ctx.quadraticCurveTo(17, -56, 16, -69);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -87, -50, [[0, '#fffaf0'], [1, '#e8dcbc']]), 2.4);
    ctx.strokeStyle = '#e8b64c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -69, 14.6, Math.PI * 0.95, Math.PI * 2.05);
    ctx.stroke();
    // Staff topped with a glowing cross.
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(25, -2);
    ctx.lineTo(25, -88);
    ctx.stroke();
    const pulse = 0.8 + 0.2 * Math.sin(t * 3.2);
    const glow = ctx.createRadialGradient(25, -98, 2, 25, -98, 30);
    glow.addColorStop(0, `rgba(160,255,200,${0.65 * pulse})`);
    glow.addColorStop(1, 'rgba(120,240,180,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-5, -128, 60, 60);
    ctx.fillStyle = '#b8ffd4';
    rr(ctx, 21.6, -112, 6.8, 27, 3);
    inked(ctx, '#b8ffd4', 2);
    rr(ctx, 15, -103, 20, 6.8, 3);
    inked(ctx, '#b8ffd4', 2);
    circ(ctx, 25, -99.5, 3.4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  },

  rider(ctx, t) {
    // Tail streaming behind.
    ctx.beginPath();
    ctx.moveTo(-34, -46);
    ctx.quadraticCurveTo(-52, -40, -50, -16);
    ctx.quadraticCurveTo(-42, -30, -32, -34);
    ctx.closePath();
    inked(ctx, '#4c3421', 2.2);
    // Legs: front pair reaching, back pair driving.
    ctx.strokeStyle = '#8a5a34';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (const [x0, y0, x1, y1] of [
      [24, -26, 34, -4], [16, -26, 20, -3], [-24, -26, -34, -4], [-15, -26, -18, -3],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2, x1, y1);
      ctx.stroke();
      rr(ctx, x1 - 4, y1 - 4, 10, 6, 2.5);
      inked(ctx, '#3d2a18', 1.8);
    }
    // Horse body, deep chest, tucked belly.
    ell(ctx, 0, -38, 36, 19);
    inked(ctx, vgrad(ctx, -58, -18, [[0, '#b57a44'], [1, '#7d4f28']]), 2.8);
    ell(ctx, -8, -48, 20, 9);
    ctx.fillStyle = 'rgba(255,220,170,0.35)';
    ctx.fill();
    // Neck and head, ears pricked toward the enemy.
    ctx.beginPath();
    ctx.moveTo(22, -50);
    ctx.quadraticCurveTo(38, -66, 46, -64);
    ctx.lineTo(58, -52);
    ctx.quadraticCurveTo(60, -44, 52, -42);
    ctx.lineTo(38, -44);
    ctx.quadraticCurveTo(30, -34, 24, -30);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -66, -30, [[0, '#b57a44'], [1, '#8a5a34']]), 2.6);
    poly(ctx, [[40, -64], [38, -76], [46, -68]]);
    inked(ctx, '#8a5a34', 2);
    poly(ctx, [[48, -63], [48, -74], [54, -65]]);
    inked(ctx, '#8a5a34', 2);
    // Mane.
    ctx.beginPath();
    ctx.moveTo(24, -54);
    ctx.quadraticCurveTo(34, -72, 44, -68);
    ctx.quadraticCurveTo(34, -60, 32, -46);
    ctx.quadraticCurveTo(26, -48, 24, -54);
    ctx.closePath();
    inked(ctx, '#4c3421', 2);
    circ(ctx, 48, -56, 2.6);
    ctx.fillStyle = '#2c1e26';
    ctx.fill();
    ell(ctx, 55, -47, 2.4, 1.7);
    ctx.fillStyle = '#5a3a24';
    ctx.fill();
    // Bridle and blue caparison.
    ctx.strokeStyle = '#2c5aa8';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(38, -62);
    ctx.lineTo(54, -46);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-20, -52);
    ctx.lineTo(16, -52);
    ctx.lineTo(12, -24);
    ctx.quadraticCurveTo(-4, -18, -16, -24);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -52, -20, [[0, '#3f7fd6'], [1, '#26509a']]), 2.4);
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, -27);
    ctx.quadraticCurveTo(-4, -21, 12, -27);
    ctx.stroke();
    circ(ctx, -2, -38, 4.4);
    inked(ctx, '#ffd97a', 1.8);
    // Rider seated in the saddle: boots in stirrups against the
    // horse's flank, armored torso above the caparison, plumed helm,
    // couched lance with pennant.
    for (const bx of [-13, 7]) {
      ctx.strokeStyle = '#4c5878';
      ctx.lineWidth = 8.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx + 4, -46);
      ctx.quadraticCurveTo(bx + 8, -36, bx + 5, -27);
      ctx.stroke();
      rr(ctx, bx, -29, 13, 8.5, 3.5);
      inked(ctx, '#4c3421', 2.2);
    }
    ctx.beginPath();
    ctx.moveTo(-16, -82);
    ctx.quadraticCurveTo(-2, -88, 13, -82);
    ctx.lineTo(11, -48);
    ctx.quadraticCurveTo(-2, -44, -14, -48);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -88, -44, [[0, '#8d9ab8'], [1, '#4c5878']]), 2.6);
    ctx.fillStyle = '#2c5aa8';
    ctx.fillRect(-6, -84, 9, 34);
    circ(ctx, -1.5, -72, 3.4);
    ctx.fillStyle = '#ffd97a';
    ctx.fill();
    ctx.fillStyle = '#5a3d28';
    ctx.fillRect(-14.5, -57, 26, 6);
    rr(ctx, -5.5, -57.5, 8, 7, 2);
    inked(ctx, '#e8b64c', 1.8);
    arm(ctx, -13, -76, -22, -60, '#5a6a8c');
    face(ctx, -2, -98, 13);
    ctx.beginPath();
    ctx.arc(-2, -100, 14.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(-2, -114, -16.5, -100);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -116, -96, [[0, '#c8d4ea'], [1, '#7d8aa8']]), 2.4);
    ctx.beginPath();
    ctx.moveTo(-5, -113);
    ctx.quadraticCurveTo(-20, -120, -26, -106);
    ctx.quadraticCurveTo(-15, -108, -6, -106);
    ctx.closePath();
    inked(ctx, '#e86a5a', 2);
    rr(ctx, -16.5, -102, 29, 4.6, 2.3);
    inked(ctx, '#e8b64c', 1.8);
    arm(ctx, 9, -78, 22, -62, '#5a6a8c');
    // Lance couched forward, pennant snapping.
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -52);
    ctx.lineTo(66, -70);
    ctx.stroke();
    poly(ctx, [[66, -73.5], [80, -71], [66, -66.5]]);
    inked(ctx, '#eef4ff', 2);
    const snap = Math.sin(t * 7) * 3;
    ctx.beginPath();
    ctx.moveTo(54, -67.5);
    ctx.quadraticCurveTo(40, -64 + snap, 28, -58 + snap);
    ctx.quadraticCurveTo(40, -58, 52, -61.5);
    ctx.closePath();
    inked(ctx, '#3f7fd6', 2);
  },

  raider(ctx, t) {
    cloak(ctx, '#8c3a2a', '#5e2418', 22);
    body(ctx, '#9a5a3c', '#6e3f28');
    // Looted mail and a red sash.
    ctx.fillStyle = 'rgba(200,205,220,0.55)';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        circ(ctx, -9 + c * 6 + (r % 2) * 3, -48 + r * 6, 2.2);
        ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(0, -40);
    ctx.rotate(0.5);
    ctx.fillStyle = '#c9402f';
    ctx.fillRect(-16, -3.4, 32, 6.8);
    ctx.restore();
    // Axe arm cocked high.
    arm(ctx, 11, -48, 24, -66, '#7d4a30');
    arm(ctx, -11, -48, -20, -32, '#7d4a30');
    ctx.save();
    ctx.translate(24, -66);
    ctx.rotate(0.42);
    ctx.strokeStyle = '#6e4a2a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, -34);
    ctx.stroke();
    // Crescent axe head.
    ctx.beginPath();
    ctx.moveTo(0, -38);
    ctx.quadraticCurveTo(24, -36, 26, -16);
    ctx.quadraticCurveTo(14, -24, 0, -22);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -38, -14, [[0, '#dfe8f5'], [1, '#8d99b5']]), 2.4);
    ctx.beginPath();
    ctx.moveTo(2, -35);
    ctx.quadraticCurveTo(18, -33, 22, -19);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    poly(ctx, [[0, -38], [-7, -30], [0, -24]]);
    inked(ctx, '#aab8d4', 2);
    ctx.restore();
    face(ctx, 0, -68, 14, { shout: true });
    // Beard and horned helm.
    ctx.beginPath();
    ctx.moveTo(-12, -63);
    ctx.quadraticCurveTo(0, -42, 12, -63);
    ctx.quadraticCurveTo(6, -57, 0, -58);
    ctx.quadraticCurveTo(-6, -57, -12, -63);
    ctx.closePath();
    inked(ctx, '#6e3f28', 2);
    ctx.beginPath();
    ctx.arc(0, -71, 15.5, Math.PI * 0.98, Math.PI * 2.02);
    ctx.quadraticCurveTo(0, -85, -15.5, -71);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -86, -68, [[0, '#9aa4ba'], [1, '#5f687e']]), 2.4);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 14, -76);
      ctx.quadraticCurveTo(dir * 26, -82, dir * 27, -94);
      ctx.quadraticCurveTo(dir * 19, -86, dir * 13, -84);
      ctx.closePath();
      inked(ctx, '#e8dcc0', 2);
    }
    rr(ctx, -15.5, -73, 31, 5, 2.5);
    inked(ctx, '#c9402f', 1.8);
  },

  slinger(ctx, t) {
    cloak(ctx, '#a03c30', '#6e261c', 20);
    body(ctx, '#b06a44', '#7d4a30');
    // Stone pouch at the hip.
    ell(ctx, -15, -24, 7.5, 9);
    inked(ctx, '#6e4a2a', 2.2);
    circ(ctx, -17, -31, 3.4);
    inked(ctx, '#9aa0b0', 1.8);
    circ(ctx, -12, -32, 3);
    inked(ctx, '#7c8296', 1.8);
    arm(ctx, -11, -48, -19, -34, '#8c5638');
    // Whirling sling: blurred arc, cords, and the stone about to fly.
    const spin = t * 9;
    ctx.strokeStyle = 'rgba(240,225,195,0.35)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(16, -84, 19, spin, spin + 2.4);
    ctx.stroke();
    const sx = 16 + Math.cos(spin + 2.4) * 19;
    const sy = -84 + Math.sin(spin + 2.4) * 19;
    arm(ctx, 11, -48, 17, -68, '#8c5638');
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(17, -68);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    circ(ctx, sx, sy, 5.4);
    inked(ctx, vgrad(ctx, sy - 6, sy + 6, [[0, '#b8becd'], [1, '#6d7387']]), 2.2);
    face(ctx, 0, -68, 13.5);
    // Red hood, peak flopped back.
    ctx.beginPath();
    ctx.arc(0, -69, 16, Math.PI * 0.85, Math.PI * 2.15);
    ctx.quadraticCurveTo(-20, -58, -24, -46);
    ctx.quadraticCurveTo(-14, -52, -12, -58);
    ctx.quadraticCurveTo(-15, -68, -10, -76);
    ctx.quadraticCurveTo(0, -87, 11, -77);
    ctx.quadraticCurveTo(16, -64, 13, -51);
    ctx.quadraticCurveTo(17, -56, 16, -69);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -87, -48, [[0, '#c9503c'], [1, '#8c3226']]), 2.4);
  },

  brute(ctx, t) {
    // A door with arms: everything wider, everything heavier.
    cloak(ctx, '#5e2418', '#3a140c', 30);
    for (const bx of [-16, 6]) {
      rr(ctx, bx, -10, 17, 10, 4);
      inked(ctx, '#33241a', 2.4);
    }
    ctx.fillStyle = '#3d2c22';
    ctx.fillRect(-15, -22, 12, 14);
    ctx.fillRect(4, -22, 12, 14);
    ctx.beginPath();
    ctx.moveTo(-24, -56);
    ctx.quadraticCurveTo(0, -64, 24, -56);
    ctx.lineTo(20, -18);
    ctx.quadraticCurveTo(0, -13, -20, -18);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -62, -14, [[0, '#6d7387'], [1, '#3f4457']]), 3);
    // Riveted plates and a skull buckle.
    ctx.strokeStyle = 'rgba(30,32,44,0.6)';
    ctx.lineWidth = 2.4;
    for (const yy of [-46, -36]) {
      ctx.beginPath();
      ctx.moveTo(-22, yy);
      ctx.quadraticCurveTo(0, yy + 4, 22, yy);
      ctx.stroke();
    }
    ctx.fillStyle = '#c8cede';
    for (const [rx, ry] of [[-18, -52], [18, -52], [-19, -30], [19, -30], [0, -52]]) {
      circ(ctx, rx, ry, 2.2);
      ctx.fill();
    }
    ctx.fillStyle = '#4c3421';
    ctx.fillRect(-20, -27, 40, 7);
    circ(ctx, 0, -23.5, 5.4);
    inked(ctx, '#e8e2d2', 2);
    ctx.fillStyle = '#33222a';
    circ(ctx, -2, -24.5, 1.5); ctx.fill();
    circ(ctx, 2, -24.5, 1.5); ctx.fill();
    // Pauldrons like boulders.
    for (const dir of [-1, 1]) {
      circ(ctx, dir * 23, -54, 11);
      inked(ctx, vgrad(ctx, -66, -44, [[0, '#878da0'], [1, '#4c5266']]), 2.6);
      poly(ctx, [[dir * 23 - 3, -64], [dir * 23, -74], [dir * 23 + 4, -63]]);
      inked(ctx, '#c8cede', 2);
    }
    arm(ctx, -24, -48, -32, -30, '#4c5266', 12);
    // Spiked maul resting on the shoulder.
    arm(ctx, 24, -48, 30, -60, '#4c5266', 12);
    ctx.save();
    ctx.translate(30, -60);
    ctx.rotate(0.55);
    ctx.strokeStyle = '#5a3d28';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(0, -26);
    ctx.stroke();
    rr(ctx, -11, -46, 22, 22, 5);
    inked(ctx, vgrad(ctx, -46, -24, [[0, '#7c8296'], [1, '#43495e']]), 2.8);
    ctx.fillStyle = '#c8cede';
    for (const [px, py] of [[-11, -42], [11, -42], [-11, -28], [11, -28], [0, -46]]) {
      poly(ctx, [[px - 3.4, py + 3], [px, py - 6], [px + 3.4, py + 3]]);
      ctx.fill();
    }
    ctx.restore();
    // Closed helm, eyes burning in the slit.
    circ(ctx, 0, -72, 15);
    inked(ctx, vgrad(ctx, -88, -56, [[0, '#878da0'], [1, '#43495e']]), 2.8);
    rr(ctx, -13, -76, 26, 7, 3.5);
    inked(ctx, '#1c1420', 2);
    ctx.fillStyle = '#ff5a3c';
    circ(ctx, -6, -72.5, 2.4); ctx.fill();
    circ(ctx, 6, -72.5, 2.4); ctx.fill();
    ctx.fillStyle = 'rgba(255,90,60,0.4)';
    circ(ctx, -6, -72.5, 5); ctx.fill();
    circ(ctx, 6, -72.5, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(28,20,32,0.7)';
    ctx.lineWidth = 2.2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5, -64);
      ctx.lineTo(i * 5, -58);
      ctx.stroke();
    }
    poly(ctx, [[-3, -86], [0, -98], [4, -85]]);
    inked(ctx, '#c9402f', 2);
  },

  warlord(ctx, t) {
    // The great red cloak, billowing to twice his width.
    const billow = Math.sin(t * 2.2) * 3;
    ctx.beginPath();
    ctx.moveTo(-4, -60);
    ctx.quadraticCurveTo(-34, -52 + billow, -38, -16);
    ctx.quadraticCurveTo(-30, -4, -14, -6);
    ctx.quadraticCurveTo(-6, -30, 0, -56);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -62, 0, [[0, '#c9402f'], [1, '#7d1f14']]), 2.8);
    ctx.strokeStyle = 'rgba(255,180,120,0.5)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-30, -44 + billow);
    ctx.quadraticCurveTo(-32, -24, -24, -10);
    ctx.stroke();
    // Back banner on a pole.
    ctx.strokeStyle = '#3d2a18';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-12, -44);
    ctx.lineTo(-16, -104);
    ctx.stroke();
    const wave = Math.sin(t * 3 + 1) * 3;
    ctx.beginPath();
    ctx.moveTo(-16, -104);
    ctx.quadraticCurveTo(-2, -100 + wave, 4, -92 + wave);
    ctx.quadraticCurveTo(-4, -88, -15, -88);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -104, -86, [[0, '#c9402f'], [1, '#93271c']]), 2.2);
    circ(ctx, -8, -95 + wave * 0.5, 3.4);
    ctx.fillStyle = '#ffd97a';
    ctx.fill();
    body(ctx, '#43495e', '#262b3a', '#7d1f14');
    // Black-and-gold breastplate with a sun sigil.
    ctx.fillStyle = 'rgba(255,217,122,0.9)';
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 5, -44 + Math.sin(a) * 5);
      ctx.lineTo(Math.cos(a) * 8, -44 + Math.sin(a) * 8);
      ctx.stroke();
    }
    circ(ctx, 0, -44, 4);
    ctx.fill();
    for (const dir of [-1, 1]) {
      circ(ctx, dir * 16, -54, 9);
      inked(ctx, vgrad(ctx, -64, -46, [[0, '#5a6076'], [1, '#333947']]), 2.4);
      ctx.strokeStyle = '#e8b64c';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(dir * 16, -54, 7, Math.PI * 0.9, Math.PI * 1.9);
      ctx.stroke();
    }
    arm(ctx, -14, -48, -24, -32, '#333947', 10);
    // Burning greatsword held point-down-forward.
    arm(ctx, 14, -48, 24, -40, '#333947', 10);
    ctx.save();
    ctx.translate(24, -40);
    ctx.rotate(0.9);
    const flick = 0.85 + 0.15 * Math.sin(t * 11);
    const glow = ctx.createRadialGradient(0, -34, 2, 0, -34, 34);
    glow.addColorStop(0, `rgba(255,170,80,${0.55 * flick})`);
    glow.addColorStop(1, 'rgba(255,110,50,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-34, -68, 68, 68);
    poly(ctx, [[-4, 0], [4, 0], [2.6, -44], [0, -54], [-2.6, -44]]);
    inked(ctx, vgrad(ctx, -54, 0, [[0, '#ffe9a8'], [0.5, '#ff9a3c'], [1, '#c9402f']]), 2.4);
    ctx.strokeStyle = 'rgba(255,255,240,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -46);
    ctx.stroke();
    rr(ctx, -9, -2, 18, 5, 2.5);
    inked(ctx, '#e8b64c', 2);
    circ(ctx, 0, 6, 3.6);
    inked(ctx, '#c9402f', 2);
    ctx.restore();
    face(ctx, 0, -70, 14.5, { glowEyes: true });
    // Iron crown with five points and a ruby.
    ctx.beginPath();
    ctx.moveTo(-15, -80);
    ctx.lineTo(-15, -94);
    ctx.lineTo(-8, -86);
    ctx.lineTo(-3, -98);
    ctx.lineTo(2, -87);
    ctx.lineTo(8, -97);
    ctx.lineTo(13, -86);
    ctx.lineTo(15, -93);
    ctx.lineTo(15, -80);
    ctx.quadraticCurveTo(0, -76, -15, -80);
    ctx.closePath();
    inked(ctx, vgrad(ctx, -98, -78, [[0, '#ffd97a'], [1, '#c98a2e']]), 2.4);
    circ(ctx, 0, -82, 3.6);
    inked(ctx, '#e83c4c', 1.8);
    circ(ctx, -9, -81, 2.2);
    ctx.fillStyle = '#3f7fd6';
    ctx.fill();
    circ(ctx, 9, -81, 2.2);
    ctx.fill();
  },
};

const FIGURE_SCALE = { brute: 1.16, warlord: 1.1, rider: 1.04 };

// Draw one figure with its feet at (cx, groundY). opts: facing (+1/-1),
// time (for flicker/spin), flash (0..1 white hit flash), dim (acted).
export function drawUnitFigure(ctx, cls, cx, groundY, scale, opts) {
  const o = opts || {};
  const s = (scale || 1) * (FIGURE_SCALE[cls] || 1);
  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(s * (o.facing || 1), s);
  if (o.dim) ctx.globalAlpha = 0.62;
  const draw = FIGURES[cls] || FIGURES.raider;
  draw(ctx, o.time || 0);
  if (o.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, o.flash * 2.4);
    ctx.fillStyle = '#ffffff';
    ell(ctx, 0, -46, 30, 48);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- board

function paintOverlays(ctx, world) {
  const active = world.active;
  if (!active || active.side !== 'player' || world.screen !== 'battle') return;
  if (world.phase === 'anim' || world.paused) return;

  // Attack ring first (under the move tiles where they overlap): a
  // saturated red that stays red even over the river, because it is
  // painted above the terrain with normal alpha and a hard border.
  if (!world.hasMoved || true) {
    const ring = [];
    const rangeMax = active.def.rangeMax +
      (active.def.rangeMax > 1 && terrainChar(world.map, active.x, active.y) === 'H' ? 1 : 0);
    for (let ty = 0; ty < ROWS; ty++) {
      for (let tx = 0; tx < COLS; tx++) {
        const d = Math.abs(tx - active.x) + Math.abs(ty - active.y);
        if (d >= active.def.rangeMin && d <= rangeMax) ring.push([tx, ty]);
      }
    }
    for (const [tx, ty] of ring) {
      const x = tileLeft(tx), y = tileTop(ty);
      rr(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 9);
      ctx.fillStyle = 'rgba(232,52,36,0.42)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,120,0.95)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }

  // Move tiles: saturated blue glass with a bright rim and a soft
  // inner glow, so the meadow still shows through.
  if (!world.hasMoved && world.reachable.size) {
    for (const rec of world.reachable.values()) {
      if (rec.x === active.x && rec.y === active.y) continue;
      const x = tileLeft(rec.x), y = tileTop(rec.y);
      rr(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 9);
      ctx.fillStyle = 'rgba(20,104,255,0.47)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(185,232,255,0.98)';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      circ(ctx, x + TILE / 2, y + TILE / 2, 3.2);
      ctx.fillStyle = 'rgba(220,242,255,0.9)';
      ctx.fill();
    }
  }

  // Path preview: a dashed golden trail to the hovered move tile, or
  // to the autopilot's declared route when a shot poses one.
  let path = null;
  if (world.pathPreview && world.pathPreview.length > 1) {
    path = world.pathPreview;
  } else if (!world.hasMoved && world.hover &&
      world.reachable.has(key(world.hover.x, world.hover.y)) &&
      !(world.hover.x === active.x && world.hover.y === active.y)) {
    path = pathTo(world.reachable, world.hover.x, world.hover.y);
  }
  if (path && path.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([11, 9]);
    ctx.lineDashOffset = -world.time * 36;
    ctx.shadowColor = 'rgba(255,190,80,0.9)';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(tileCenterX(path[0].x), tileCenterY(path[0].y));
    for (let i = 1; i < path.length; i++) {
      ctx.lineTo(tileCenterX(path[i].x), tileCenterY(path[i].y));
    }
    ctx.stroke();
    ctx.restore();
    const dest = path[path.length - 1];
    circ(ctx, tileCenterX(dest.x), tileCenterY(dest.y), 9);
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    circ(ctx, tileCenterX(dest.x), tileCenterY(dest.y), 3.4);
    ctx.fillStyle = '#fff3cf';
    ctx.fill();
  }

  // Hover cursor: corner brackets, never a filled box.
  if (world.hover) {
    const x = tileLeft(world.hover.x), y = tileTop(world.hover.y);
    ctx.strokeStyle = 'rgba(255,243,207,0.95)';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    const c = 13, inset = 2;
    for (const [cx, cy, dx, dy] of [
      [x + inset, y + inset, 1, 1], [x + TILE - inset, y + inset, -1, 1],
      [x + inset, y + TILE - inset, 1, -1], [x + TILE - inset, y + TILE - inset, -1, -1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }
}

function paintAim(ctx, world) {
  const active = world.active;
  const target = world.forecastTarget;
  if (!active || !target || !target.alive || world.screen !== 'battle') return;
  const x0 = active.px + 26, y0 = active.py - 66;
  const x1 = target.px, y1 = target.py - 52;
  const heal = active.cls === 'mender';
  const arcColor = heal ? '#7fe0a8' : '#ffd97a';

  if (active.def.rangeMax > 1 || heal) {
    // A thick glowing trajectory arc with a travelling dash and an
    // arrowhead, so the shot reads before any number is read.
    const mx = (x0 + x1) / 2;
    const my = Math.min(y0, y1) - 46 - Math.abs(x1 - x0) * 0.14;
    ctx.save();
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'round';
    ctx.setLineDash([13, 8]);
    ctx.lineDashOffset = -world.time * 52;
    ctx.shadowColor = heal ? 'rgba(110,240,170,0.95)' : 'rgba(255,196,80,0.95)';
    ctx.shadowBlur = 13;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.stroke();
    ctx.restore();
    // Arrowhead along the arc's end tangent.
    const ang = Math.atan2(y1 - my, x1 - mx);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    poly(ctx, [[10, 0], [-6, -6.5], [-2.5, 0], [-6, 6.5]]);
    inked(ctx, arcColor, 2);
    ctx.restore();
  }

}

// The reticle is painted under the units (see drawBoard) so the
// target's own figure stays fully visible inside the ring.
function paintReticle(ctx, world) {
  const active = world.active;
  const target = world.forecastTarget;
  if (!active || !target || !target.alive || world.screen !== 'battle') return;
  const heal = active.cls === 'mender';
  const pulse = 1 + Math.sin(world.time * 5) * 0.06;
  ctx.save();
  ctx.translate(target.px, target.py - 46);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = heal ? '#7fe0a8' : '#ff6a4c';
  ctx.lineWidth = 3.8;
  ctx.shadowColor = heal ? 'rgba(110,240,170,0.9)' : 'rgba(255,90,60,0.9)';
  ctx.shadowBlur = 11;
  circ(ctx, 0, 0, 34);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = heal ? 'rgba(190,255,220,0.85)' : 'rgba(255,190,170,0.9)';
  ctx.lineWidth = 2.2;
  circ(ctx, 0, 0, 39);
  ctx.stroke();
  ctx.strokeStyle = heal ? '#7fe0a8' : '#ff6a4c';
  ctx.lineWidth = 3.8;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + world.time * 0.9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 43, Math.sin(a) * 43);
    ctx.lineTo(Math.cos(a) * 53, Math.sin(a) * 53);
    ctx.stroke();
  }
  ctx.restore();
}

function paintUnit(ctx, world, unit) {
  const groundY = unit.py + 26;
  const bob = Math.sin(world.time * 2.6 + unit.bobPhase) * 1.8;
  const lungeK = unit.lunge > 0 ? Math.sin((0.32 - unit.lunge) / 0.32 * Math.PI) : 0;
  const cx = unit.px + unit.lungeDx * lungeK * 13;
  const cy = groundY + unit.lungeDy * lungeK * 8 + bob * 0.4;

  // Team ring and soft shadow anchor the figure to its tile.
  ell(ctx, unit.px, groundY + 5, 27, 8.5);
  ctx.fillStyle = 'rgba(18,30,16,0.42)';
  ctx.fill();
  ell(ctx, unit.px, groundY + 4, 25, 7.6);
  ctx.fillStyle = unit.side === 'player'
    ? 'rgba(46,120,230,0.55)' : 'rgba(220,64,44,0.55)';
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#9fd0ff' : '#ffb09a';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  const isActive = world.active === unit && world.screen === 'battle';
  if (isActive) {
    // Golden halo ring and a bouncing marker arrow.
    const pulse = 1 + Math.sin(world.time * 4.4) * 0.06;
    ell(ctx, unit.px, groundY + 4, 33 * pulse, 10.4 * pulse);
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = 3.6;
    ctx.shadowColor = 'rgba(255,200,90,0.95)';
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    const ay = unit.py - 118 + Math.sin(world.time * 4.4) * 4;
    poly(ctx, [[unit.px - 10, ay], [unit.px + 10, ay], [unit.px, ay + 14]]);
    inked(ctx, '#ffd97a', 2.2);
  }

  drawUnitFigure(ctx, unit.cls, cx, cy, 1, {
    facing: unit.side === 'player' ? 1 : -1,
    time: world.time + unit.bobPhase,
    flash: unit.flash,
    dim: unit.acted && !isActive,
  });

  // HP pill at the feet: dark glass, bright bar, readable number.
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const pillW = 48, pillH = 15;
  const pillX = unit.px - pillW / 2, pillY = groundY + 11;
  ctx.save();
  ctx.shadowColor = 'rgba(8,6,16,0.55)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  rr(ctx, pillX, pillY, pillW, pillH, 7.5);
  ctx.fillStyle = 'rgba(20,16,34,0.92)';
  ctx.fill();
  ctx.restore();
  rr(ctx, pillX, pillY, pillW, pillH, 7.5);
  ctx.strokeStyle = unit.side === 'player'
    ? 'rgba(140,195,255,0.85)' : 'rgba(255,160,140,0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  const barW = (pillW - 24) * frac;
  if (barW > 2) {
    rr(ctx, pillX + 3, pillY + 3.4, barW, pillH - 6.8, 4);
    ctx.fillStyle = frac > 0.5 ? '#5ad66e' : frac > 0.25 ? '#f2c14c' : '#f2543c';
    ctx.fill();
  }
  ctx.font = '800 11.5px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(unit.hp), pillX + pillW - 5, pillY + pillH / 2 + 0.5);
}

function paintProjectiles(ctx, world) {
  for (const pr of world.projectiles) {
    const t = Math.min(1, pr.t / pr.dur);
    const x = pr.x0 + (pr.x1 - pr.x0) * t;
    const y = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * 42;
    if (pr.kind === 'arrow') {
      const ang = Math.atan2(
        (pr.y1 - pr.y0) - Math.cos(t * Math.PI) * 42 * Math.PI, pr.x1 - pr.x0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#e8dcc0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      poly(ctx, [[10, -3.6], [19, 0], [10, 3.6]]);
      ctx.fillStyle = '#dfe8f5';
      ctx.fill();
      poly(ctx, [[-14, 0], [-20, -5], [-18, 0], [-20, 5]]);
      ctx.fillStyle = '#e86a5a';
      ctx.fill();
      ctx.restore();
    } else {
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 26);
      glow.addColorStop(0, 'rgba(255,200,110,0.95)');
      glow.addColorStop(1, 'rgba(255,110,50,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 26, y - 26, 52, 52);
      circ(ctx, x, y, 7.5);
      inked(ctx, '#ff9a3c', 2);
      circ(ctx, x, y, 3.6);
      ctx.fillStyle = '#fff3cf';
      ctx.fill();
    }
  }
}

function paintFloaters(ctx, world) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  world.floaters.forEach((f, i) => {
    const k = f.t / f.life;
    const alpha = k < 0.12 ? k / 0.12 : k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1;
    // Stagger neighbours so damage numbers never stack into mush.
    const stagger = ((i % 3) - 1) * 17;
    const size = f.big ? 30 : 21;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(f.x + stagger, f.y);
    const pop = 1 + Math.max(0, 0.35 - k * 1.6);
    ctx.scale(pop, pop);
    ctx.font = `900 ${size}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = 'rgba(24,14,24,0.92)';
    ctx.lineJoin = 'round';
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  });
}

function paintAtmosphere(ctx, world) {
  // Golden-hour wash raking in from the upper right.
  const wash = ctx.createLinearGradient(BOARD_X + BOARD_W, BOARD_Y, BOARD_X, BOARD_Y + BOARD_H);
  wash.addColorStop(0, 'rgba(255,178,96,0.20)');
  wash.addColorStop(0.45, 'rgba(255,160,90,0.05)');
  wash.addColorStop(1, 'rgba(70,40,90,0.13)');
  ctx.fillStyle = wash;
  ctx.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);
  // Two slanted light shafts.
  ctx.fillStyle = 'rgba(255,214,150,0.055)';
  for (const [sx, w] of [[BOARD_X + 560, 150], [BOARD_X + 760, 90]]) {
    poly(ctx, [[sx, BOARD_Y], [sx + w, BOARD_Y],
      [sx + w - 190, BOARD_Y + BOARD_H], [sx - 190, BOARD_Y + BOARD_H]]);
    ctx.fill();
  }
  // Drifting pollen and leaves, deterministic from world time.
  for (let i = 0; i < 42; i++) {
    const seedX = tileHash(i, 51, 61);
    const seedY = tileHash(i, 57, 62);
    const drift = (world.time * (7 + seedX * 9) + seedY * 900) % (BOARD_W + 60);
    const px = BOARD_X - 30 + drift;
    const py = BOARD_Y + 18 + seedY * (BOARD_H - 40) +
      Math.sin(world.time * 1.3 + i * 2.2) * 13;
    const leaf = i % 5 === 0;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(world.time * 1.6 + i);
    ctx.globalAlpha = 0.5 + 0.4 * Math.sin(world.time * 2 + i * 3.1);
    if (leaf) {
      ell(ctx, 0, 0, 5, 2.6);
      ctx.fillStyle = '#c98a3e';
    } else {
      circ(ctx, 0, 0, 2);
      ctx.fillStyle = '#ffe9b0';
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function paintForeground(ctx, world) {
  // Oversized dark pines and rocks overlapping the board's corners,
  // so the diorama has a near plane as well as a far one.
  const corners = [
    [BOARD_X - 16, BOARD_Y + 96, 168, '#1e4028'],
    [BOARD_X + BOARD_W + 2, BOARD_Y + BOARD_H + 10, 118, '#1a3824'],
    [BOARD_X + BOARD_W + 8, BOARD_Y + 34, 92, '#22462c'],
  ];
  for (const [cx, gy, h, tone] of corners) {
    ell(ctx, cx + 8, gy + 4, h * 0.34, 10);
    ctx.fillStyle = 'rgba(10,20,12,0.5)';
    ctx.fill();
    paintPine(ctx, cx, gy, h, tone);
  }
  // Foreground boulder bottom-left.
  const bx = BOARD_X + 6, by = BOARD_Y + BOARD_H + 6;
  poly(ctx, [[bx - 34, by], [bx - 22, by - 30], [bx + 8, by - 42], [bx + 36, by - 14], [bx + 38, by]]);
  inked(ctx, vgrad(ctx, by - 42, by, [[0, '#6d7387'], [1, '#43495e']]), 2.8);
  poly(ctx, [[bx - 22, by - 30], [bx + 8, by - 42], [bx + 6, by - 18], [bx - 12, by - 14]]);
  ctx.fillStyle = 'rgba(255,210,160,0.28)';
  ctx.fill();
  // Tall grass fringe along the bottom rim.
  ctx.strokeStyle = 'rgba(46,92,44,0.9)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const gx = BOARD_X + tileHash(i, 71, 63) * BOARD_W;
    const gy = BOARD_Y + BOARD_H + 8;
    const gh = 13 + tileHash(i, 73, 64) * 17;
    const sway = Math.sin(world.time * 1.8 + i * 1.4) * 2.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + sway, gy - gh * 0.6, gx + sway * 1.7, gy - gh);
    ctx.stroke();
  }
}

export function drawBoard(ctx, world) {
  ctx.save();
  rr(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, 8);
  ctx.clip();

  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) paintGrassBase(ctx, tx, ty);
  }
  paintRoad(ctx, world);
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const ch = terrainChar(world.map, tx, ty);
      if (ch === 'F') paintForest(ctx, tx, ty);
      else if (ch === 'H') paintHill(ctx, tx, ty);
      else if (ch === '~') paintRiver(ctx, world, tx, ty);
      else if (ch === '=') paintBridge(ctx, world, tx, ty);
      else if (ch === 'V') paintVillage(ctx, world, tx, ty);
      else if (ch === 'T') paintFort(ctx, world, tx, ty);
      else paintGrassDetail(ctx, tx, ty, true);
    }
  }

  // Grid lines: present enough to count tiles, quiet enough to forget.
  ctx.strokeStyle = 'rgba(28,52,30,0.34)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let tx = 1; tx < COLS; tx++) {
    ctx.moveTo(BOARD_X + tx * TILE, BOARD_Y);
    ctx.lineTo(BOARD_X + tx * TILE, BOARD_Y + BOARD_H);
  }
  for (let ty = 1; ty < ROWS; ty++) {
    ctx.moveTo(BOARD_X, BOARD_Y + ty * TILE);
    ctx.lineTo(BOARD_X + BOARD_W, BOARD_Y + ty * TILE);
  }
  ctx.stroke();

  paintOverlays(ctx, world);
  paintReticle(ctx, world);

  // Units painted back-to-front so tall figures overlap correctly.
  const sorted = world.units.filter(u => u.alive)
    .sort((a, b) => (a.py - b.py) || (a.id - b.id));
  for (const unit of sorted) paintUnit(ctx, world, unit);

  paintAim(ctx, world);
  paintProjectiles(ctx, world);

  // Combat particles.
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    circ(ctx, p.x, p.y, p.size);
    ctx.fillStyle = p.color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  paintAtmosphere(ctx, world);
  paintFloaters(ctx, world);
  ctx.restore();

  paintForeground(ctx, world);

  // Vignette over the whole frame, under the UI panels.
  const vig = ctx.createRadialGradient(
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.52, VIEW_W / 2, VIEW_H / 2, VIEW_H * 1.02);
  vig.addColorStop(0, 'rgba(16,8,26,0)');
  vig.addColorStop(1, 'rgba(16,8,26,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Map banner: a ribbon across the board's heart, fading with time.
  if (world.banner && world.screen === 'battle') {
    const t = world.banner.t;
    const alpha = Math.min(1, t / 0.5, (2.6 - t) / 0.35 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const bw = 560, bh = 96;
    const bx = BOARD_X + (BOARD_W - bw) / 2, by = BOARD_Y + 168;
    ctx.shadowColor = 'rgba(8,4,18,0.7)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    rr(ctx, bx, by, bw, bh, 16);
    ctx.fillStyle = vgrad(ctx, by, by + bh, [[0, '#382a56'], [1, '#211839']]);
    ctx.fill();
    ctx.shadowBlur = 0;
    rr(ctx, bx, by, bw, bh, 16);
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 40px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(world.banner.text, bx + bw / 2, by + 34);
    ctx.font = '700 21px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#c9d8f5';
    ctx.fillText(world.banner.sub, bx + bw / 2, by + 70);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- screens

export function drawTitle(ctx, world) {
  drawBackdrop(ctx, world);
  // The pass itself as a painted backdrop: meadow band, river, bridge.
  ctx.fillStyle = vgrad(ctx, 470, VIEW_H, [[0, '#4a7a38'], [1, '#2e5226']]);
  ctx.fillRect(0, 470, VIEW_W, VIEW_H - 470);
  for (let i = 0; i < 26; i++) {
    const px = tileHash(i, 81, 65) * VIEW_W;
    const py = 500 + tileHash(i, 83, 66) * 190;
    paintPine(ctx, px, py, 54 + tileHash(i, 87, 67) * 60,
      i % 2 ? '#2e6335' : '#26522c');
  }
  ctx.fillStyle = vgrad(ctx, 612, VIEW_H, [[0, '#2e6ea8'], [1, '#1f4f80']]);
  ctx.beginPath();
  ctx.moveTo(560, 612);
  ctx.quadraticCurveTo(640, 660, 620, VIEW_H);
  ctx.lineTo(760, VIEW_H);
  ctx.quadraticCurveTo(730, 656, 700, 612);
  ctx.closePath();
  ctx.fill();

  // The five defenders holding the ridge line, hero-sized.
  const heroes = ['warden', 'longbow', 'pyre', 'mender', 'rider'];
  heroes.forEach((cls, i) => {
    const hx = 300 + i * 170;
    const hy = 618 + (i % 2) * 26;
    ell(ctx, hx, hy + 6, 44, 11);
    ctx.fillStyle = 'rgba(16,34,16,0.5)';
    ctx.fill();
    drawUnitFigure(ctx, cls, hx, hy, 1.55, {
      facing: 1, time: world.time + i * 1.3,
    });
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.shadowColor = 'rgba(10,4,20,0.85)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  ctx.font = '900 104px Georgia, "Times New Roman", serif';
  const titleGrad = ctx.createLinearGradient(0, 90, 0, 210);
  titleGrad.addColorStop(0, '#fff3cf');
  titleGrad.addColorStop(0.55, '#ffd97a');
  titleGrad.addColorStop(1, '#e8862e');
  ctx.fillStyle = titleGrad;
  ctx.fillText('RIDGEFALL', VIEW_W / 2, 152);
  ctx.restore();
  ctx.font = '700 27px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#f5e6c8';
  ctx.fillText('Five defenders. Three maps. One mountain pass.', VIEW_W / 2, 232);
  ctx.font = '600 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#d8c9a8';
  ctx.fillText('Turn-based tactics — move, forecast, strike, hold the line.',
    VIEW_W / 2, 268);

  const pulse = 0.82 + 0.18 * Math.sin(world.time * 3.4);
  ctx.save();
  ctx.globalAlpha = pulse;
  rr(ctx, VIEW_W / 2 - 210, 318, 420, 58, 29);
  ctx.fillStyle = vgrad(ctx, 318, 376, [[0, '#e8b64c'], [1, '#c98a2e']]);
  ctx.fill();
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.font = '900 26px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#33200c';
  ctx.fillText('Click or press Enter to defend', VIEW_W / 2, 348);
  ctx.restore();

  if (world.bestMap > 0) {
    ctx.font = '700 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#c9d8f5';
    ctx.fillText(`Furthest map reached: ${world.bestMap} / 3`, VIEW_W / 2, 412);
  }
  ctx.font = '600 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(240,228,200,0.85)';
  ctx.fillText('Mouse or arrows + Enter · E wait · Tab next · M mute · P pause',
    VIEW_W / 2, VIEW_H - 26);
}

export function drawEndOverlay(ctx, world) {
  ctx.fillStyle = 'rgba(14,8,26,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const bw = 640, bh = 300;
  const bx = (VIEW_W - bw) / 2, by = (VIEW_H - bh) / 2 - 20;
  ctx.save();
  ctx.shadowColor = 'rgba(6,2,14,0.8)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  rr(ctx, bx, by, bw, bh, 22);
  ctx.fillStyle = vgrad(ctx, by, by + bh, [[0, '#382a56'], [1, '#1d1433']]);
  ctx.fill();
  ctx.restore();
  rr(ctx, bx, by, bw, bh, 22);
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3;
  ctx.stroke();
  rr(ctx, bx + 9, by + 9, bw - 18, bh - 18, 16);
  ctx.strokeStyle = 'rgba(232,182,76,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let title, sub, action;
  if (world.paused && world.screen === 'battle') {
    title = 'Paused';
    sub = 'The pass holds its breath.';
    action = 'Press P or click to resume';
  } else if (world.screen === 'victory') {
    title = 'The Pass Holds!';
    sub = 'The Warlord is broken and the village bells ring at dawn.';
    action = 'Click or press Enter for the title';
  } else {
    title = 'The Line Has Fallen';
    sub = 'But the ridge remembers. Rally and try the map again.';
    action = 'Click or press Enter to retry the map';
  }
  ctx.font = '900 54px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(title, VIEW_W / 2, by + 82);
  ctx.font = '600 21px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#d8e2f5';
  ctx.fillText(sub, VIEW_W / 2, by + 146);
  if (world.screen === 'victory') {
    const heroes = ['warden', 'longbow', 'pyre', 'mender', 'rider'];
    heroes.forEach((cls, i) => {
      drawUnitFigure(ctx, cls, VIEW_W / 2 - 176 + i * 88, by + 238, 0.72, {
        facing: 1, time: world.time + i,
      });
    });
  }
  const pulse = 0.85 + 0.15 * Math.sin(world.time * 3.4);
  ctx.globalAlpha = pulse;
  ctx.font = '800 23px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(action, VIEW_W / 2, by + bh - 44);
  ctx.globalAlpha = 1;
}
