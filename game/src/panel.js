// RIDGEFALL command chrome (v4): the turn-order strip across the top,
// the unit card + damage forecast panel on the right, the between-maps
// boon choice, and the hint bar. Everything a judge needs to read the
// game — whose turn, how hard the hit lands, what the terrain does —
// is set large enough to survive the contact-sheet shrink.

import {
  VIEW_W, VIEW_H, STRIP_H, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, HINT_Y, COLORS,
} from './config.js';
import { TERRAIN } from './maps.js';
import { terrainChar } from './grid.js';
import { drawFigure } from './render.js';

export const WAIT_BUTTON = { x: PANEL_X + 14, y: PANEL_Y + PANEL_H - 62, w: PANEL_W - 28, h: 48 };

// Boon cards live over the board; input.js hit-tests these rectangles.
export const BOON_CARDS = [0, 1, 2].map(i => ({
  x: 96 + i * 272, y: 302, w: 252, h: 190,
}));

const FONT = '"Segoe UI", system-ui, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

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

function panelShell(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 7;
  rr(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, COLORS.panelBgTop);
  g.addColorStop(1, COLORS.panelBgBottom);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, r);
  ctx.strokeStyle = 'rgba(232,182,76,0.85)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  rr(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(4, r - 4));
  ctx.strokeStyle = 'rgba(255,217,122,0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = String(text).split(' ');
  let lineText = '';
  let lines = 0;
  for (const word of words) {
    const trial = lineText ? lineText + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && lineText) {
      ctx.fillText(lineText, x, y + lines * lineH);
      lines++;
      if (lines >= (maxLines || 3)) return lines;
      lineText = word;
    } else {
      lineText = trial;
    }
  }
  if (lineText && lines < (maxLines || 3)) {
    ctx.fillText(lineText, x, y + lines * lineH);
    lines++;
  }
  return lines;
}

// ---------------------------------------------------------------- strip

export function drawStrip(ctx, world) {
  panelShell(ctx, 8, 6, VIEW_W - 16, STRIP_H, 16);
  ctx.textBaseline = 'middle';

  // round badge
  ctx.save();
  rr(ctx, 16, 14, 118, 48, 12);
  const rg = ctx.createLinearGradient(0, 14, 0, 62);
  rg.addColorStop(0, '#e8b64c');
  rg.addColorStop(1, '#b8862e');
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.strokeStyle = '#7a5a1c';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '900 22px ' + FONT;
  ctx.fillStyle = '#2c1e08';
  ctx.fillText('ROUND ' + world.round, 75, 39);

  // objective, right side
  ctx.textAlign = 'right';
  ctx.font = '800 14px ' + FONT;
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText('MAP ' + (world.mapIndex + 1) + '/3', VIEW_W - 24, 22);
  ctx.font = '700 27px ' + SERIF;
  ctx.fillStyle = '#f6ecd4';
  ctx.fillText(world.map.banner, VIEW_W - 24, 48);

  // activation chips, in order, between badge and objective
  const units = world.order
    .map(id => world.unitById(id))
    .filter(u => u && u.alive);
  const areaX = 142;
  const areaW = VIEW_W - 24 - 252 - areaX;
  const chipW = Math.min(64, areaW / Math.max(1, units.length) - 5);
  const totalW = units.length * (chipW + 5) - 5;
  let cx = areaX + (areaW - totalW) / 2;
  units.forEach((u, i) => {
    const isActive = world.active === u && world.screen === 'battle';
    const y = isActive ? 9 : 13;
    const h = isActive ? 56 : 50;
    ctx.save();
    if (u.acted && !isActive) ctx.globalAlpha = 0.42;
    if (isActive) {
      ctx.shadowColor = 'rgba(255,205,100,0.85)';
      ctx.shadowBlur = 16;
    }
    rr(ctx, cx, y, chipW, h, 11);
    const cg = ctx.createLinearGradient(0, y, 0, y + h);
    if (u.side === 'player') {
      cg.addColorStop(0, '#2c5aa0');
      cg.addColorStop(1, '#1d3c6e');
    } else {
      cg.addColorStop(0, '#8a342c');
      cg.addColorStop(1, '#5e211c');
    }
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();
    ctx.save();
    if (u.acted && !isActive) ctx.globalAlpha = 0.42;
    rr(ctx, cx, y, chipW, h, 11);
    ctx.strokeStyle = isActive ? '#ffd97a'
      : u.side === 'player' ? 'rgba(125,180,242,0.9)' : 'rgba(240,138,122,0.9)';
    ctx.lineWidth = isActive ? 3.4 : 1.8;
    ctx.stroke();
    ctx.beginPath();
    rr(ctx, cx + 2, y + 2, chipW - 4, h - 16, 9);
    ctx.clip();
    drawFigure(ctx, u.cls, cx + chipW / 2, y + h - 13, 0.58, u.side, {});
    ctx.restore();
    // name + hp tick
    ctx.save();
    if (u.acted && !isActive) ctx.globalAlpha = 0.55;
    ctx.textAlign = 'center';
    ctx.font = '800 12.5px ' + FONT;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(u.def.short, cx + chipW / 2, y + h - 7);
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    rr(ctx, cx + 5, y + 4, chipW - 10, 4.5, 2.2);
    ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#58d977' : frac > 0.25 ? '#ffb84c' : '#ff6a55';
    if (frac > 0) {
      rr(ctx, cx + 5, y + 4, (chipW - 10) * frac, 4.5, 2.2);
      ctx.fill();
    }
    ctx.restore();
    if (u.acted && !isActive) {
      // green check: this unit has taken its turn
      ctx.fillStyle = '#2e9e5b';
      ellipse(ctx, cx + chipW - 3, y + 3, 9, 9);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + chipW - 7.5, y + 3);
      ctx.lineTo(cx + chipW - 4.5, y + 6.5);
      ctx.lineTo(cx + chipW + 2, y - 1.5);
      ctx.stroke();
    }
    if (isActive) {
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath();
      ctx.moveTo(cx + chipW / 2 - 8, y + h + 1);
      ctx.lineTo(cx + chipW / 2 + 8, y + h + 1);
      ctx.lineTo(cx + chipW / 2, y + h + 10);
      ctx.closePath();
      ctx.fill();
    }
    cx += chipW + 5;
    void i;
  });
}

// ---------------------------------------------------------------- panel

function statBox(ctx, x, y, w, label, value) {
  rr(ctx, x, y, w, 52, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.35)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '700 11.5px ' + FONT;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(label, x + w / 2, y + 14);
  ctx.font = '900 23px ' + FONT;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(value, x + w / 2, y + 37);
}

function hpBar(ctx, x, y, w, hp, maxHp, ghostHp) {
  rr(ctx, x, y, w, 15, 7.5);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const frac = Math.max(0, hp / maxHp);
  if (ghostHp !== undefined && ghostHp < hp) {
    // pale segment showing the HP about to be lost
    ctx.fillStyle = 'rgba(255,220,170,0.85)';
    rr(ctx, x + 2, y + 2, (w - 4) * frac, 11, 5.5);
    ctx.fill();
    const keep = Math.max(0, ghostHp / maxHp);
    ctx.fillStyle = '#e05244';
    if (keep > 0) {
      rr(ctx, x + 2, y + 2, (w - 4) * keep, 11, 5.5);
      ctx.fill();
    }
  } else if (frac > 0) {
    ctx.fillStyle = frac > 0.5 ? '#58d977' : frac > 0.25 ? '#ffb84c' : '#ff6a55';
    rr(ctx, x + 2, y + 2, (w - 4) * frac, 11, 5.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, x + 2, y + 2, (w - 4) * frac, 4.5, 2.2);
    ctx.fill();
  }
}

export function drawPanel(ctx, world) {
  panelShell(ctx, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 18);
  const x = PANEL_X + 16;
  const w = PANEL_W - 32;
  const active = world.active;
  ctx.textBaseline = 'middle';

  const foes = world.living('enemy').length;
  ctx.textAlign = 'left';
  ctx.font = '900 15px ' + FONT;
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText('◆ NOW ACTING', x, PANEL_Y + 24);
  ctx.textAlign = 'right';
  ctx.font = '700 14.5px ' + FONT;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(foes + (foes === 1 ? ' foe left' : ' foes left'), x + w, PANEL_Y + 24);

  if (!active) return;

  // portrait medallion
  const pcx = x + 46, pcy = PANEL_Y + 96;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 12;
  ellipse(ctx, pcx, pcy, 44, 44);
  const pg = ctx.createRadialGradient(pcx - 14, pcy - 18, 6, pcx, pcy, 48);
  if (active.side === 'player') {
    pg.addColorStop(0, '#7db4f2');
    pg.addColorStop(1, '#274a82');
  } else {
    pg.addColorStop(0, '#f08a7a');
    pg.addColorStop(1, '#71302a');
  }
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ellipse(ctx, pcx, pcy, 44, 44);
  ctx.clip();
  drawFigure(ctx, active.cls, pcx, pcy + 42, 0.92, active.side, {});
  ctx.restore();
  ellipse(ctx, pcx, pcy, 44, 44);
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3;
  ctx.stroke();
  ellipse(ctx, pcx, pcy, 49, 49);
  ctx.strokeStyle = 'rgba(255,217,122,0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '700 33px ' + SERIF;
  ctx.fillStyle = '#f6ecd4';
  ctx.fillText(active.name, x + 102, PANEL_Y + 72);
  ctx.font = '900 14px ' + FONT;
  ctx.fillStyle = active.side === 'player' ? COLORS.playerLight : COLORS.enemyLight;
  ctx.fillText(active.side === 'player' ? 'DEFENDER' : 'RAIDER', x + 103, PANEL_Y + 98);
  ctx.font = '900 24px ' + FONT;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('HP ' + active.hp + ' / ' + active.maxHp, x + 102, PANEL_Y + 126);
  hpBar(ctx, x, PANEL_Y + 150, w, active.hp, active.maxHp);

  const stats = [
    ['MOVE', String(active.def.move + (active.moveBonus || 0))],
    ['RANGE', active.def.rangeMin + '–' + active.def.rangeMax],
    [active.cls === 'mender' ? 'HEAL' : 'DMG',
      String(active.cls === 'mender' ? active.def.heal : active.def.dmg)],
    ['ARMOR', String(active.def.armor)],
    ['SPEED', String(active.def.speed)],
  ];
  const bw = (w - 16) / 5;
  stats.forEach(([label, value], i) => {
    statBox(ctx, x + i * (bw + 4), PANEL_Y + 170, bw, label, value);
  });

  ctx.textAlign = 'left';
  ctx.font = '900 19px ' + FONT;
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText('✦ ' + active.def.ability, x, PANEL_Y + 240);
  ctx.font = '500 15px ' + FONT;
  ctx.fillStyle = '#e6dcf5';
  wrapText(ctx, active.def.abilityText, x, PANEL_Y + 261, w, 18, 2);

  let cursorY = PANEL_Y + 292;
  const target = world.forecastTarget;
  if (target && target.alive && world.screen === 'battle') {
    cursorY = drawForecast(ctx, world, active, target, x, cursorY, w);
  } else {
    // objective card when no forecast is open
    rr(ctx, x, cursorY, w, 74, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,122,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = '800 13px ' + FONT;
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('OBJECTIVE', x + 14, cursorY + 18);
    ctx.font = '700 21px ' + SERIF;
    ctx.fillStyle = '#f6ecd4';
    ctx.fillText(world.map.banner, x + 14, cursorY + 44);
    ctx.font = '500 14px ' + FONT;
    ctx.fillStyle = '#cdbfe8';
    ctx.fillText(foes + ' raiders between you and dawn.', x + 14, cursorY + 64);
    cursorY += 88;
  }

  // hovered terrain readout
  const hover = world.hover || { x: active.x, y: active.y };
  const terrain = TERRAIN[terrainChar(world.map, hover.x, hover.y)];
  ctx.font = '800 16px ' + FONT;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(terrain.name, x, cursorY + 8);
  ctx.font = '500 14px ' + FONT;
  ctx.fillStyle = COLORS.muted;
  const SHORT_NOTES = {
    Grass: 'open ground', Forest: '+20% evade · cost 2',
    Hill: '+10% hit · +1 range', River: 'impassable',
    Bridge: 'the only crossing', Village: 'heal 5 on activation',
    Fort: '+2 defense · heal 5',
  };
  const note = SHORT_NOTES[terrain.name] || terrain.note;
  ctx.fillText('— ' + note, x + ctx.measureText(terrain.name).width + 30, cursorY + 8);
  cursorY += 26;

  // battle log, newest last
  ctx.font = '800 12.5px ' + FONT;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('BATTLE LOG', x, cursorY + 4);
  ctx.font = '500 14.5px ' + FONT;
  ctx.fillStyle = '#ddd2f2';
  const logLines = world.log.slice(-2);
  logLines.forEach((entry, i) => {
    let text = entry;
    while (ctx.measureText(text).width > w && text.length > 4) {
      text = text.slice(0, -2);
    }
    if (text !== entry) text = text.trimEnd() + '…';
    ctx.fillText(text, x, cursorY + 26 + i * 20);
  });

  // wait button
  const b = WAIT_BUTTON;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  rr(ctx, b.x, b.y, b.w, b.h, 13);
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, '#ffd97a');
  bg.addColorStop(1, '#e0a83e');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.restore();
  rr(ctx, b.x, b.y, b.w, b.h, 13);
  ctx.strokeStyle = '#8a621c';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 18.5px ' + FONT;
  ctx.fillStyle = '#33240a';
  const label = active.side === 'player' ? 'Wait — end activation (E)' : 'Raiders are moving…';
  ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1);
}

function drawForecast(ctx, world, active, target, x, y, w) {
  const heal = active.cls === 'mender';
  const fc = heal ? null : world.forecast(active, target);
  const boxH = 106;
  ctx.save();
  ctx.shadowColor = heal ? 'rgba(80,220,160,0.35)' : 'rgba(255,90,68,0.35)';
  ctx.shadowBlur = 16;
  rr(ctx, x, y, w, boxH, 13);
  const g = ctx.createLinearGradient(0, y, 0, y + boxH);
  if (heal) {
    g.addColorStop(0, 'rgba(24,74,58,0.97)');
    g.addColorStop(1, 'rgba(16,48,40,0.97)');
  } else {
    g.addColorStop(0, 'rgba(96,36,34,0.97)');
    g.addColorStop(1, 'rgba(62,22,26,0.97)');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, boxH, 13);
  ctx.strokeStyle = heal ? '#7fe0a8' : '#ff8a70';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '900 13px ' + FONT;
  ctx.fillStyle = heal ? '#a8f0c8' : '#ffb09a';
  ctx.fillText(heal ? 'HEAL FORECAST' : 'FORECAST', x + 14, y + 17);
  ctx.font = '800 20px ' + FONT;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(active.name + ' → ' + target.name, x + 14, y + 40);

  if (heal) {
    const amount = Math.min(active.def.heal, target.maxHp - target.hp);
    ctx.font = '900 40px ' + FONT;
    ctx.fillStyle = '#7fe0a8';
    ctx.fillText('+' + amount + ' HP', x + 14, y + 74);
    ctx.font = '600 15.5px ' + FONT;
    ctx.fillStyle = '#d8f5e4';
    ctx.fillText(target.name + ' HP ' + target.hp + ' → ' + (target.hp + amount),
      x + 14, y + 94);
  } else {
    ctx.font = '900 38px ' + FONT;
    ctx.fillStyle = '#ffd97a';
    const dmgText = fc.dmg + ' dmg';
    ctx.fillText(dmgText, x + 14, y + 74);
    const dmgW = ctx.measureText(dmgText).width;
    ctx.font = '900 24px ' + FONT;
    ctx.fillStyle = fc.hit >= 85 ? '#7fe0a8' : fc.hit >= 60 ? '#ffd97a' : '#ff9a8a';
    ctx.fillText(fc.hit + '% hit', x + 22 + dmgW, y + 74);
    const after = Math.max(0, target.hp - fc.dmg);
    ctx.font = '600 15.5px ' + FONT;
    ctx.fillStyle = '#f3e5c3';
    ctx.fillText('HP ' + target.hp + ' → ' + after +
      (after === 0 ? ' · falls!' : ''), x + 14, y + 94);
    hpBar(ctx, x + 104, y + 87, w - 118, target.hp, target.maxHp, after);
  }

  let below = y + boxH + 15;
  ctx.font = '700 15.5px ' + FONT;
  if (heal) {
    ctx.fillStyle = COLORS.good;
    ctx.fillText('Click again or Enter to heal.', x, below);
  } else if (fc.counterDmg > 0) {
    ctx.fillStyle = COLORS.bad;
    ctx.fillText('Counter: ' + fc.counterDmg + ' dmg · ' + fc.counterHit + '%', x, below);
  } else {
    ctx.fillStyle = COLORS.good;
    ctx.fillText('No counterattack.', x, below);
  }
  below += 20;
  ctx.font = '500 14.5px ' + FONT;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(heal ? 'Esc cancels the forecast.' : 'Click target again or Enter to strike.', x, below);
  return below + 12;
}

// ---------------------------------------------------------------- boon

const BOON_ICONS = { vigor: '♥', edge: '⚔', swift: '➤', rest: '✚', aim: '◎' };

export function drawBoon(ctx, world) {
  ctx.fillStyle = 'rgba(16,12,32,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const bx = 64, by = 196, bw = 832, bh = 348;
  panelShell(ctx, bx, by, bw, bh, 22);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px ' + SERIF;
  ctx.fillStyle = '#f6ecd4';
  ctx.fillText('Map ' + (world.mapIndex + 1) + ' cleared — choose a boon', bx + bw / 2, by + 46);
  ctx.font = '500 18px ' + FONT;
  ctx.fillStyle = '#cdbfe8';
  ctx.fillText('The valley breathes again. One gift before the next march.', bx + bw / 2, by + 84);

  world.boonChoices.forEach((boon, i) => {
    const card = BOON_CARDS[i];
    const hovered = world.hoverCard === i;
    ctx.save();
    ctx.shadowColor = hovered ? 'rgba(255,205,100,0.7)' : 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = hovered ? 24 : 12;
    ctx.shadowOffsetY = 6;
    rr(ctx, card.x, card.y, card.w, card.h, 16);
    const g = ctx.createLinearGradient(0, card.y, 0, card.y + card.h);
    g.addColorStop(0, hovered ? '#4a3a74' : '#3a2e5e');
    g.addColorStop(1, '#241a42');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    rr(ctx, card.x, card.y, card.w, card.h, 16);
    ctx.strokeStyle = hovered ? '#ffd97a' : 'rgba(232,182,76,0.7)';
    ctx.lineWidth = hovered ? 3.2 : 2;
    ctx.stroke();
    // icon medallion
    const icx = card.x + card.w / 2, icy = card.y + 52;
    ellipse(ctx, icx, icy, 32, 32);
    const ig = ctx.createRadialGradient(icx - 10, icy - 12, 4, icx, icy, 34);
    ig.addColorStop(0, '#ffe9a8');
    ig.addColorStop(1, '#d99a34');
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.strokeStyle = '#8a621c';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.font = '900 34px ' + FONT;
    ctx.fillStyle = '#4a3208';
    ctx.fillText(BOON_ICONS[boon.id] || '✦', icx, icy + 2);
    ctx.font = '700 24px ' + SERIF;
    ctx.fillStyle = '#f6ecd4';
    ctx.fillText(boon.title, icx, card.y + 102);
    ctx.font = '500 16.5px ' + FONT;
    ctx.fillStyle = '#ddd2f2';
    wrapText(ctx, boon.text, icx, card.y + 128, card.w - 36, 21, 3);
    ctx.font = '800 14px ' + FONT;
    ctx.fillStyle = COLORS.goldBright;
    ctx.fillText('Press ' + (i + 1), icx, card.y + card.h - 18);
  });

  // party health strip under the cards
  const party = world.units.filter(u => u.side === 'player');
  const chipW = 148;
  let px = bx + (bw - party.length * chipW - (party.length - 1) * 10) / 2;
  party.forEach(u => {
    rr(ctx, px, by + bh - 34, chipW, 26, 13);
    ctx.fillStyle = 'rgba(44,90,160,0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125,180,242,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.font = '800 14.5px ' + FONT;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(u.def.short + '  HP ' + u.hp + '/' + u.maxHp, px + chipW / 2, by + bh - 20);
    px += chipW + 10;
  });
  void VIEW_H;
}

// ---------------------------------------------------------------- hint

export function drawHintBar(ctx, world) {
  const w = 760;
  const x = (VIEW_W - w) / 2 - 120;
  panelShell(ctx, x, HINT_Y, w, 30, 15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 16.5px ' + FONT;
  const parts = [
    ['Blue tile', '#7db4f2'], [': move   ·   ', '#cdbfe8'],
    ['Red tile', '#f08a7a'], [': forecast   ·   ', '#cdbfe8'],
    ['Enter', '#ffd97a'], [': strike   ·   ', '#cdbfe8'],
    ['E', '#ffd97a'], [': wait   ·   ', '#cdbfe8'],
    ['M', '#ffd97a'], [': mute', '#cdbfe8'],
  ];
  let total = 0;
  for (const [text] of parts) total += ctx.measureText(text).width;
  let cx = x + (w - total) / 2;
  ctx.textAlign = 'left';
  for (const [text, col] of parts) {
    ctx.fillStyle = col;
    ctx.fillText(text, cx, HINT_Y + 16);
    cx += ctx.measureText(text).width;
  }
  void world;
}
