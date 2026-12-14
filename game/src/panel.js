// RIDGEFALL command panel: turn-order strip across the top, unit
// card + damage forecast + terrain intel + action log on the right,
// hint bar along the bottom, and the between-maps boon draft.
// Dark plum panels with gold trim so the board's dusk light pops.
//
// Layout revision notes (v2): the strip chips clip their sprites to
// the chip shape (unclipped heads and lances spilled over the strip
// edge), the unit card is compressed so forecast / defenders / log
// stack without overlap above the Wait button, and the button label
// follows the screen (it must never say "Enemy is acting" over the
// boon draft). The log shows as many recent lines as truly fit.

import {
  VIEW_W, STRIP_H, TILE, PANEL_X, PANEL_W, PANEL_Y, PANEL_H, HINT_Y,
} from './config.js';
import { terrainAt } from './grid.js';
import { drawUnitSprite, drawTerrainTile, rr } from './render.js';

const GOLD = '#e8b64c';
const GOLD_HI = '#ffd97a';
const PARCH = '#f6e8c8';
const MUTED = '#b3bed6';
const GOOD = '#7fe0a8';
const BAD = '#ff9a8a';

// Click targets shared with input.js. Keep in sync with the drawing.
export const WAIT_BUTTON = { x: PANEL_X + 16, y: PANEL_Y + PANEL_H - 62, w: PANEL_W - 32, h: 48 };
export const BOON_CARDS = [0, 1, 2].map(i => ({
  x: 58 + i * 292, y: 252, w: 274, h: 216,
}));

function panelBox(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2e2549');
  g.addColorStop(0.5, '#241c3d');
  g.addColorStop(1, '#1a142e');
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, r || 14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,182,76,0.75)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, r || 14); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,217,122,0.22)';
  ctx.lineWidth = 1.1;
  rr(ctx, x + 5, y + 5, w - 10, h - 10, (r || 14) - 4); ctx.stroke();
}

function sectionLabel(ctx, text, x, y) {
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text.toUpperCase(), x, y);
  const tw = ctx.measureText(text.toUpperCase()).width;
  ctx.strokeStyle = 'rgba(232,182,76,0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + tw + 10, y);
  ctx.lineTo(x + PANEL_W - 36, y);
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let lineText = '';
  let lines = 0;
  for (const word of words) {
    const test = lineText ? lineText + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && lineText) {
      ctx.fillText(lineText, x, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return lines;
      lineText = word;
    } else {
      lineText = test;
    }
  }
  if (lineText && lines < maxLines) {
    ctx.fillText(lineText, x, y + lines * lineH);
    lines++;
  }
  return lines;
}

function hpBar(ctx, x, y, w, h, hp, maxHp, ghostHp) {
  ctx.fillStyle = 'rgba(10,8,20,0.85)';
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(246,232,200,0.45)';
  ctx.lineWidth = 1.3; ctx.stroke();
  const frac = Math.max(0, Math.min(1, hp / maxHp));
  if (ghostHp !== undefined && ghostHp !== null) {
    // Pale ghost showing where HP will land after the forecast hit.
    const gf = Math.max(0, Math.min(1, ghostHp / maxHp));
    ctx.fillStyle = 'rgba(255,120,90,0.55)';
    if (gf > 0) { rr(ctx, x + 2, y + 2, (w - 4) * gf, h - 4, (h - 4) / 2); ctx.fill(); }
  }
  ctx.fillStyle = frac > 0.5 ? '#5fd97a' : frac > 0.25 ? '#ffb35c' : '#ff5a44';
  if (frac > 0) {
    rr(ctx, x + 2, y + 2, Math.max(6, (w - 4) * frac), h - 4, (h - 4) / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, x + 4, y + 3, Math.max(4, (w - 4) * frac - 4), (h - 4) * 0.38, 3);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- strip

export function drawStrip(ctx, world) {
  panelBox(ctx, 14, 8, VIEW_W - 28, STRIP_H - 4, 14);

  // Round badge, left.
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(232,182,76,0.16)';
  rr(ctx, 24, 16, 112, 44, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.7)';
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('ROUND ' + world.round, 80, 39);

  // Objective, right: map count over the goal, big enough to read
  // when the whole frame shrinks to a contact sheet.
  const parts = world.map.objective.split(' — ');
  ctx.textAlign = 'right';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText((parts[0] || '').toUpperCase(), VIEW_W - 34, 28);
  ctx.fillStyle = PARCH;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(parts[1] || world.map.objective, VIEW_W - 34, 51);

  // Activation chips, centre: every living unit in acting order.
  const units = world.order
    .map(id => world.unitById(id))
    .filter(u => u && u.alive);
  const areaX = 148;
  const areaW = VIEW_W - 34 - 250 - areaX;
  const chipW = Math.min(64, Math.floor(areaW / Math.max(1, units.length)) - 5);
  const totalW = units.length * (chipW + 5) - 5;
  let cx = areaX + (areaW - totalW) / 2;
  for (const u of units) {
    const isActive = world.active === u && world.screen === 'battle';
    const y = isActive ? 12 : 17;
    const h = isActive ? 52 : 42;
    ctx.save();
    if (u.acted && !isActive) ctx.globalAlpha = 0.45;
    if (isActive) {
      ctx.shadowColor = 'rgba(255,200,80,0.85)';
      ctx.shadowBlur = 16;
    }
    const g = ctx.createLinearGradient(cx, y, cx, y + h);
    if (u.side === 'player') {
      g.addColorStop(0, isActive ? '#3a6db8' : '#2a4a7d');
      g.addColorStop(1, '#1c3358');
    } else {
      g.addColorStop(0, isActive ? '#b84a3a' : '#7d322a');
      g.addColorStop(1, '#571f1c');
    }
    ctx.fillStyle = g;
    rr(ctx, cx, y, chipW, h, 9); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = isActive ? GOLD_HI
      : u.side === 'player' ? 'rgba(125,180,242,0.85)' : 'rgba(240,138,122,0.85)';
    ctx.lineWidth = isActive ? 3 : 1.8;
    rr(ctx, cx, y, chipW, h, 9); ctx.stroke();

    ctx.save();
    if (u.acted && !isActive) ctx.globalAlpha = 0.55;
    // Clip the portrait to the chip so heads, hats and lances stay
    // inside the strip instead of spilling over its top edge.
    rr(ctx, cx + 1.5, y + 1.5, chipW - 3, h - 3, 8);
    ctx.clip();
    drawUnitSprite(ctx, u.cls, u.side, cx + chipW / 2, y + h - 11,
      chipW / 96, { facing: 1 });
    ctx.restore();

    // Name + HP sliver along the chip foot.
    ctx.fillStyle = 'rgba(12,10,22,0.82)';
    rr(ctx, cx + 3, y + h - 15, chipW - 6, 12, 5); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10.5px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(u.def.short, cx + chipW / 2 - 7, y + h - 8.5);
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#5fd97a' : frac > 0.25 ? '#ffb35c' : '#ff5a44';
    rr(ctx, cx + chipW - 15, y + h - 12.5, Math.max(2, 9 * frac), 5, 2.5);
    ctx.fill();

    if (isActive) {
      // Gold chevron crowning the acting chip.
      ctx.beginPath();
      ctx.moveTo(cx + chipW / 2 - 9, 4);
      ctx.lineTo(cx + chipW / 2 + 9, 4);
      ctx.lineTo(cx + chipW / 2, 13);
      ctx.closePath();
      ctx.fillStyle = GOLD_HI; ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,10,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    if (u.acted && !isActive) {
      // Done check badge.
      ctx.beginPath();
      ctx.arc(cx + chipW - 8, y + 8, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = '#2e7d4f'; ctx.fill();
      ctx.strokeStyle = '#b8f0c0'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + chipW - 11.5, y + 8);
      ctx.lineTo(cx + chipW - 8.8, y + 10.8);
      ctx.lineTo(cx + chipW - 4.8, y + 5);
      ctx.stroke();
    }
    cx += chipW + 5;
  }
}

// ---------------------------------------------------------------- panel

function drawUnitCard(ctx, world, unit, x, y) {
  sectionLabel(ctx, unit === world.active ? 'Now acting' : 'Unit', x + 18, y + 12);
  // Portrait medallion with side-colored ring.
  const pcx = x + 62, pcy = y + 74;
  const pg = ctx.createRadialGradient(pcx - 12, pcy - 16, 6, pcx, pcy, 46);
  pg.addColorStop(0, unit.side === 'player' ? '#3a5a8d' : '#8d3a34');
  pg.addColorStop(1, '#1c1730');
  ctx.beginPath(); ctx.arc(pcx, pcy, 44, 0, Math.PI * 2);
  ctx.fillStyle = pg; ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#7db4f2' : '#f08a7a';
  ctx.lineWidth = 2.6; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(pcx, pcy, 42, 0, Math.PI * 2); ctx.clip();
  drawUnitSprite(ctx, unit.cls, unit.side, pcx, pcy + 40,
    unit.cls === 'rider' ? 0.92 : 1.08, { facing: 1, aiming: unit.cls === 'longbow' });
  ctx.restore();

  // Name, class line, HP.
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText(unit.name, x + 118, y + 44);
  ctx.fillStyle = unit.side === 'player' ? '#9cc4f5' : '#f5a294';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(unit.side === 'player' ? 'DEFENDER' : 'RAIDER', x + 119, y + 68);
  ctx.fillStyle = PARCH;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('HP ' + unit.hp + ' / ' + unit.maxHp, x + 118, y + 92);
  hpBar(ctx, x + 18, y + 120, PANEL_W - 36, 16, unit.hp, unit.maxHp);

  // Stat chips: Move / Range / Damage / Armor / Speed.
  const stats = [
    ['MOVE', String(unit.def.move + (unit.moveBonus || 0))],
    ['RANGE', unit.def.rangeMin === unit.def.rangeMax
      ? String(unit.def.rangeMax)
      : unit.def.rangeMin + '–' + unit.def.rangeMax],
    [unit.cls === 'mender' ? 'HEAL' : 'DMG',
      String(unit.cls === 'mender' ? unit.def.heal
        : unit.def.dmg + (unit.side === 'player' ? world.mods.dmg : 0))],
    ['ARMOR', String(unit.def.armor)],
    ['SPEED', String(unit.def.speed)],
  ];
  const chipW = (PANEL_W - 36 - 4 * 6) / 5;
  stats.forEach(([label, value], i) => {
    const sx = x + 18 + i * (chipW + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    rr(ctx, sx, y + 142, chipW, 38, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.4)';
    ctx.lineWidth = 1.2; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = MUTED;
    ctx.font = 'bold 10.5px Georgia, serif';
    ctx.fillText(label, sx + chipW / 2, y + 152);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(value, sx + chipW / 2, y + 171);
  });

  // Ability (two wrapped lines max; the card reserves room for both).
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('✦ ' + unit.def.ability, x + 18, y + 196);
  ctx.fillStyle = MUTED;
  ctx.font = '15px Georgia, serif';
  wrapText(ctx, unit.def.abilityText, x + 18, y + 216, PANEL_W - 36, 18, 2);
  return y + 246;
}

function drawForecast(ctx, world, x, y) {
  const active = world.active;
  const target = world.forecastTarget;
  sectionLabel(ctx, 'Forecast', x + 18, y + 4);
  const boxY = y + 18;
  ctx.fillStyle = 'rgba(255,120,70,0.10)';
  rr(ctx, x + 14, boxY, PANEL_W - 28, 122, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,150,100,0.65)';
  ctx.lineWidth = 1.8; ctx.stroke();

  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  if (active.cls === 'mender') {
    const amount = Math.min(active.def.heal, target.maxHp - target.hp);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(active.name + ' → ' + target.name, x + 28, boxY + 24);
    ctx.fillStyle = GOOD;
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('+' + amount + ' HP', x + 28, boxY + 62);
    ctx.fillStyle = MUTED;
    ctx.font = '15px Georgia, serif';
    ctx.fillText('Field dressing, no counterattack.', x + 28, boxY + 92);
    hpBar(ctx, x + 28, boxY + 104, PANEL_W - 56, 14,
      target.hp + amount, target.maxHp, target.hp);
  } else {
    const fc = world.forecast(active, target);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(active.name + ' → ' + target.name, x + 28, boxY + 22);
    // Big damage + hit chance.
    ctx.fillStyle = fc.dmg >= target.hp ? '#ff7a5c' : GOLD_HI;
    ctx.font = 'bold 38px Georgia, serif';
    ctx.fillText(fc.dmg + ' dmg', x + 28, boxY + 58);
    ctx.fillStyle = PARCH;
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(fc.hit + '% hit', x + PANEL_W - 28, boxY + 58);
    ctx.textAlign = 'left';
    // Defender HP before -> after, as a ghost bar.
    ctx.fillStyle = MUTED;
    ctx.font = '14.5px Georgia, serif';
    const after = Math.max(0, target.hp - fc.dmg);
    ctx.fillText(target.name + ' HP ' + target.hp + ' → ' + after +
      (fc.dmg >= target.hp ? '   FATAL' : ''), x + 28, boxY + 82);
    hpBar(ctx, x + 28, boxY + 90, PANEL_W - 56, 13, after, target.maxHp, target.hp);
    // Counter line, inside the forecast box.
    ctx.font = '15px Georgia, serif';
    if (fc.counterDmg > 0 && fc.dmg < target.hp) {
      ctx.fillStyle = BAD;
      ctx.fillText('Counter: ' + fc.counterDmg + ' dmg · ' + fc.counterHit + '% hit',
        x + 28, boxY + 112);
    } else {
      ctx.fillStyle = GOOD;
      ctx.fillText(fc.dmg >= target.hp ? 'No counter — target falls.' : 'No counterattack.',
        x + 28, boxY + 112);
    }
  }
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 14.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(active.cls === 'mender'
    ? 'Click ally again or press Enter to heal'
    : 'Click target again or press Enter to strike', x + PANEL_W / 2, boxY + 138);
  return boxY + 150;
}

function drawTerrainIntel(ctx, world, x, y) {
  sectionLabel(ctx, 'Terrain', x + 18, y + 4);
  const hx = world.hover ? world.hover.x : 0;
  const hy = world.hover ? world.hover.y : 0;
  const terr = terrainAt(world.map, hx, hy);
  // Faithful mini tile, clipped into a rounded frame.
  const ix = x + 18, iy = y + 16, isz = 48;
  ctx.save();
  rr(ctx, ix, iy, isz, isz, 9); ctx.clip();
  ctx.save();
  ctx.translate(ix, iy);
  ctx.scale(isz / TILE, isz / TILE);
  drawTerrainTile(ctx, world.map, world.mapIndex, hx, hy, 0, 0);
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,182,76,0.6)';
  ctx.lineWidth = 1.8;
  rr(ctx, ix, iy, isz, isz, 9); ctx.stroke();

  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText(terr.name, ix + isz + 14, iy + 14);
  ctx.fillStyle = MUTED;
  ctx.font = '14.5px Georgia, serif';
  wrapText(ctx, terr.note, ix + isz + 14, iy + 38, PANEL_W - isz - 52, 18, 2);
  const occupant = world.unitAt(hx, hy);
  if (occupant) {
    ctx.fillStyle = occupant.side === 'player' ? '#9cc4f5' : '#f5a294';
    ctx.font = 'bold 14.5px Georgia, serif';
    ctx.fillText(occupant.name + ' stands here · HP ' + occupant.hp,
      ix, iy + isz + 16);
  }
  return iy + isz + (occupant ? 32 : 14);
}

function drawLog(ctx, world, x, y, maxY) {
  sectionLabel(ctx, 'Battle log', x + 18, y + 4);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '14.5px Georgia, serif';
  const fit = Math.max(1, Math.floor((maxY - (y + 26)) / 20) + 1);
  const lines = world.log.slice(-Math.min(4, fit));
  lines.forEach((entry, i) => {
    const ly = y + 26 + i * 20;
    if (ly > maxY) return;
    ctx.fillStyle = i === lines.length - 1 ? PARCH : 'rgba(179,190,214,0.75)';
    let text = entry;
    while (ctx.measureText(text).width > PANEL_W - 40 && text.length > 4) {
      text = text.slice(0, -2);
    }
    ctx.fillText(text, x + 18, ly);
  });
}

export function drawPanel(ctx, world) {
  panelBox(ctx, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 14);
  const x = PANEL_X;
  const focus = world.active || world.living('player')[0];
  let y = PANEL_Y + 8;
  if (focus) y = drawUnitCard(ctx, world, focus, x, y);

  if (world.forecastTarget && world.active && world.active.side === 'player') {
    y = drawForecast(ctx, world, x, y + 6);
  } else {
    y = drawTerrainIntel(ctx, world, x, y + 6);
    // Party status when no forecast is open.
    y += 8;
    sectionLabel(ctx, 'Defenders', x + 18, y + 4);
    const party = world.units.filter(u => u.side === 'player');
    party.forEach((u, i) => {
      const ry = y + 23 + i * 22;
      ctx.save();
      if (!u.alive) ctx.globalAlpha = 0.4;
      drawUnitSprite(ctx, u.cls, u.side, x + 34, ry + 9, 0.34, { facing: 1 });
      ctx.restore();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = u.alive ? '#ffffff' : MUTED;
      ctx.font = 'bold 14.5px Georgia, serif';
      ctx.fillText(u.name, x + 54, ry);
      hpBar(ctx, x + 128, ry - 6, 86, 12, Math.max(0, u.hp), u.maxHp);
      ctx.fillStyle = PARCH;
      ctx.font = 'bold 14px Georgia, serif';
      ctx.fillText(u.alive ? String(u.hp) : 'down', x + 222, ry);
    });
    y = y + 23 + party.length * 22 + 4;
  }

  // Log fills whatever room remains above the Wait button — never
  // overlapping the section above it.
  if (WAIT_BUTTON.y - (y + 4) >= 40) {
    drawLog(ctx, world, x, y + 4, WAIT_BUTTON.y - 12);
  }

  // Wait / end-activation button.
  const canWait = world.active && world.active.side === 'player' &&
    world.screen === 'battle' && world.phase !== 'anim';
  ctx.save();
  if (canWait) {
    ctx.shadowColor = 'rgba(255,200,80,0.5)';
    ctx.shadowBlur = 12;
  }
  const bg = ctx.createLinearGradient(0, WAIT_BUTTON.y, 0, WAIT_BUTTON.y + WAIT_BUTTON.h);
  bg.addColorStop(0, canWait ? '#8a6224' : '#3a3350');
  bg.addColorStop(1, canWait ? '#6b4a18' : '#2c2742');
  ctx.fillStyle = bg;
  rr(ctx, WAIT_BUTTON.x, WAIT_BUTTON.y, WAIT_BUTTON.w, WAIT_BUTTON.h, 12);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = canWait ? GOLD_HI : 'rgba(179,190,214,0.4)';
  ctx.lineWidth = 2.2;
  rr(ctx, WAIT_BUTTON.x, WAIT_BUTTON.y, WAIT_BUTTON.w, WAIT_BUTTON.h, 12);
  ctx.stroke();
  ctx.fillStyle = canWait ? '#fff6da' : MUTED;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const buttonText = canWait ? 'Wait — end activation (E)'
    : world.screen === 'boon' ? 'Choose a boon to march on'
    : world.screen === 'victory' ? 'The pass holds!'
    : world.screen === 'gameover' ? 'The line broke…'
    : 'Enemy is acting…';
  ctx.fillText(buttonText,
    WAIT_BUTTON.x + WAIT_BUTTON.w / 2, WAIT_BUTTON.y + WAIT_BUTTON.h / 2 + 1);
}

// ---------------------------------------------------------------- hint + boon

export function drawHintBar(ctx, world) {
  const text = world.screen === 'boon'
    ? 'Choose a boon: click a card or press 1 · 2 · 3'
    : 'Blue tile: move   ·   Red tile: forecast   ·   Enter: strike   ·   E: wait   ·   M: mute';
  ctx.font = 'bold 16.5px Georgia, serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 44, h = 30;
  const x = (VIEW_W - w) / 2, y = HINT_Y;
  ctx.fillStyle = 'rgba(22,17,38,0.92)';
  rr(ctx, x, y, w, h, 15); ctx.fill();
  ctx.strokeStyle = 'rgba(232,182,76,0.65)';
  ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = PARCH;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, VIEW_W / 2, y + h / 2 + 1);
}

function boonIcon(ctx, id, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  // Medallion.
  const g = ctx.createRadialGradient(-8, -10, 4, 0, 0, 34);
  g.addColorStop(0, '#ffe9b0');
  g.addColorStop(1, '#c9862e');
  ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,20,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,246,220,0.8)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.stroke();

  ctx.fillStyle = '#5d3a14';
  ctx.strokeStyle = '#5d3a14';
  if (id === 'vigor') {
    // Heart.
    ctx.beginPath();
    ctx.moveTo(0, 15);
    ctx.bezierCurveTo(-19, 1, -15, -15, -6, -15);
    ctx.bezierCurveTo(-2, -15, 0, -11, 0, -8);
    ctx.bezierCurveTo(0, -11, 2, -15, 6, -15);
    ctx.bezierCurveTo(15, -15, 19, 1, 0, 15);
    ctx.fill();
  } else if (id === 'edge') {
    // Crossed swords.
    for (const dir of [-1, 1]) {
      ctx.save(); ctx.rotate(dir * 0.7);
      ctx.beginPath();
      ctx.moveTo(0, -19); ctx.lineTo(3.4, -8); ctx.lineTo(3.4, 8);
      ctx.lineTo(-3.4, 8); ctx.lineTo(-3.4, -8);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(-7, 8, 14, 3.4);
      ctx.fillRect(-2, 11, 4, 7);
      ctx.restore();
    }
  } else if (id === 'swift') {
    // Horseshoe.
    ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 1, 13, Math.PI * 0.85, Math.PI * 2.15);
    ctx.stroke();
    for (const a of [0.95, 1.35, 1.75, 2.05]) {
      ctx.beginPath();
      ctx.arc(Math.cos(a * Math.PI) * 13, 1 + Math.sin(a * Math.PI) * 13,
        2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'rest') {
    // Moon + star.
    ctx.beginPath();
    ctx.arc(-2, 0, 15, Math.PI * 0.35, Math.PI * 1.65);
    ctx.quadraticCurveTo(8, 0, -2 + Math.cos(Math.PI * 0.35) * 15,
      Math.sin(Math.PI * 0.35) * 15);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    const sx = 11, sy = -10;
    ctx.moveTo(sx, sy - 7); ctx.lineTo(sx + 2, sy - 2); ctx.lineTo(sx + 7, sy);
    ctx.lineTo(sx + 2, sy + 2); ctx.lineTo(sx, sy + 7); ctx.lineTo(sx - 2, sy + 2);
    ctx.lineTo(sx - 7, sy); ctx.lineTo(sx - 2, sy - 2);
    ctx.closePath(); ctx.fill();
  } else {
    // True-aim crosshair + arrow.
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-19, 0); ctx.lineTo(-16, 0);
    ctx.moveTo(16, 0); ctx.lineTo(19, 0);
    ctx.moveTo(0, -19); ctx.lineTo(0, -16);
    ctx.moveTo(0, 16); ctx.lineTo(0, 19);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBoon(ctx, world) {
  // Warm, light dim: the calm village and the party stay visible.
  ctx.fillStyle = 'rgba(30,20,44,0.38)';
  ctx.fillRect(0, 0, VIEW_W, 720);
  const warm = ctx.createRadialGradient(490, 330, 60, 490, 330, 620);
  warm.addColorStop(0, 'rgba(255,190,100,0.20)');
  warm.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, VIEW_W, 720);

  // Title ribbon over the board.
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(22,17,38,0.94)';
  rr(ctx, 218, 118, 544, 104, 16); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,217,122,0.35)'; ctx.lineWidth = 1.2;
  rr(ctx, 225, 125, 530, 90, 12); ctx.stroke();
  ctx.fillStyle = GOLD_HI;
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('Map ' + (world.mapIndex + 1) + ' cleared!', 490, 152);
  ctx.fillStyle = PARCH;
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('The pass breathes again — choose a boon', 490, 192);

  world.boonChoices.forEach((boon, i) => {
    const card = BOON_CARDS[i];
    const hovered = world.hoverCard === i;
    const lift = hovered ? -8 : 0;
    const x = card.x, y = card.y + lift, w = card.w, h = card.h;
    ctx.save();
    ctx.shadowColor = hovered ? 'rgba(255,200,80,0.65)' : 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = hovered ? 26 : 16;
    ctx.shadowOffsetY = 10;
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#f8ecd0');
    g.addColorStop(0.55, '#f0dcb2');
    g.addColorStop(1, '#e2c892');
    ctx.fillStyle = g;
    rr(ctx, x, y, w, h, 16); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = hovered ? GOLD_HI : '#a97a34';
    ctx.lineWidth = hovered ? 3.4 : 2.4;
    rr(ctx, x, y, w, h, 16); ctx.stroke();
    ctx.strokeStyle = 'rgba(169,122,52,0.55)';
    ctx.lineWidth = 1.3;
    rr(ctx, x + 7, y + 7, w - 14, h - 14, 12); ctx.stroke();

    boonIcon(ctx, boon.id, x + w / 2, y + 56);
    ctx.fillStyle = '#4a3010';
    ctx.font = 'bold 25px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(boon.title, x + w / 2, y + 112);
    ctx.fillStyle = '#6b4a20';
    ctx.font = '17.5px Georgia, serif';
    wrapText(ctx, boon.text, x + w / 2, y + 140, w - 44, 23, 2);
    // Key hint pill, fully inside the card.
    ctx.fillStyle = '#4a3010';
    rr(ctx, x + w / 2 - 74, y + h - 42, 148, 30, 15); ctx.fill();
    ctx.fillStyle = GOLD_HI;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText('Press ' + (i + 1) + ' or click', x + w / 2, y + h - 26);
  });
}
