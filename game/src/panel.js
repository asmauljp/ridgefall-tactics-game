// HUD: the turn-order strip across the top, the command panel on the
// right (unit card, damage forecast, terrain note, action log), the
// boon-choice overlay between maps, and the controls hint bar.
// The strip is a core promise of the game — who acts next is always
// visible, active unit lit, spent units dimmed.

import {
  VIEW_W, VIEW_H, STRIP_H, PANEL_X, PANEL_W, PANEL_Y, PANEL_H, HINT_Y, COLORS,
} from './config.js';
import { terrainAt } from './grid.js';
import { drawUnitSprite } from './render.js';
import { isMuted } from './sound.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const WAIT_BUTTON = { x: PANEL_X + 16, y: PANEL_Y + PANEL_H - 58, w: PANEL_W - 32, h: 44 };
export const BOON_CARDS = [0, 1, 2].map(i => ({
  x: 290 + i * 244, y: 318, w: 220, h: 204,
}));

export function drawStrip(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, STRIP_H);
  g.addColorStop(0, COLORS.stripBgTop);
  g.addColorStop(1, COLORS.stripBgBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, STRIP_H);
  ctx.fillStyle = COLORS.gold;
  ctx.fillRect(0, STRIP_H - 2, VIEW_W, 2);

  // round badge
  ctx.textAlign = 'left';
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('TURN ORDER', 16, 22);
  ctx.font = '800 27px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.parchment;
  ctx.fillText('ROUND ' + world.round, 16, 50);

  // objective, right side
  ctx.textAlign = 'right';
  ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText(world.map.objective, VIEW_W - 16, 30);
  const foes = world.living('enemy').length;
  const party = world.living('player').length;
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#cfe0ff';
  ctx.fillText('Defenders ' + party + '  ·  Raiders left ' + foes, VIEW_W - 16, 53);

  // chips in activation order
  const units = world.order.map(id => world.unitById(id)).filter(u => u && u.alive);
  const chipW = 50, gap = 5;
  const totalW = units.length * (chipW + gap) - gap;
  let x = Math.max(150, (VIEW_W - totalW) / 2 - 30);
  const y = 6;
  for (const u of units) {
    const isActive = world.active === u && world.screen === 'battle';
    ctx.save();
    if (u.acted && !isActive) ctx.globalAlpha = 0.42;
    const bg = ctx.createLinearGradient(x, y, x, y + 52);
    if (u.side === 'player') { bg.addColorStop(0, '#2c4a7d'); bg.addColorStop(1, '#1c3157'); }
    else { bg.addColorStop(0, '#7d3229'); bg.addColorStop(1, '#572219'); }
    ctx.fillStyle = bg;
    rr(ctx, x, y, chipW, 52, 8); ctx.fill();
    ctx.lineWidth = isActive ? 3.4 : 1.6;
    ctx.strokeStyle = isActive ? COLORS.goldBright
      : u.side === 'player' ? '#5d8fd0' : '#d07a68';
    rr(ctx, x, y, chipW, 52, 8); ctx.stroke();
    if (isActive) {
      ctx.shadowColor = 'rgba(255,217,122,0.9)';
      ctx.shadowBlur = 14;
      rr(ctx, x, y, chipW, 52, 8); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    ctx.save();
    ctx.beginPath(); rr(ctx, x + 2, y + 2, chipW - 4, 38, 6); ctx.clip();
    drawUnitSprite(ctx, u, x + chipW / 2, y + 40, 0.62, { still: true });
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = '800 12.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(u.def.short, x + chipW / 2, y + 50);
    ctx.restore();
    if (isActive) {
      ctx.fillStyle = COLORS.goldBright;
      ctx.beginPath();
      ctx.moveTo(x + chipW / 2 - 7, y - 1);
      ctx.lineTo(x + chipW / 2 + 7, y - 1);
      ctx.lineTo(x + chipW / 2, y + 7);
      ctx.closePath(); ctx.fill();
    }
    x += chipW + gap;
  }
}

export function drawPanel(ctx, world) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  const g = ctx.createLinearGradient(PANEL_X, PANEL_Y, PANEL_X, PANEL_Y + PANEL_H);
  g.addColorStop(0, COLORS.panelBgTop);
  g.addColorStop(1, COLORS.panelBgBottom);
  ctx.fillStyle = g;
  rr(ctx, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 12); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  rr(ctx, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 12); ctx.stroke();
  ctx.strokeStyle = 'rgba(232,182,76,0.5)';
  ctx.lineWidth = 1.4;
  rr(ctx, PANEL_X + 5, PANEL_Y + 5, PANEL_W - 10, PANEL_H - 10, 9); ctx.stroke();

  const active = world.active;
  const hoverUnit = world.unitAt(world.hover.x, world.hover.y);
  const shown = world.forecastTarget && world.phase !== 'anim' && active &&
    active.side === 'player' ? active : (hoverUnit || active);
  let y = PANEL_Y + 18;

  if (shown) {
    // portrait plate
    const plate = ctx.createRadialGradient(PANEL_X + 62, y + 52, 6, PANEL_X + 62, y + 52, 62);
    plate.addColorStop(0, shown.side === 'player' ? '#33507f' : '#6e2f26');
    plate.addColorStop(1, 'rgba(20,26,42,0.2)');
    ctx.fillStyle = plate;
    rr(ctx, PANEL_X + 14, y, 96, 104, 10); ctx.fill();
    ctx.strokeStyle = shown.side === 'player' ? '#5d8fd0' : '#d07a68';
    ctx.lineWidth = 2;
    rr(ctx, PANEL_X + 14, y, 96, 104, 10); ctx.stroke();
    ctx.save();
    ctx.beginPath(); rr(ctx, PANEL_X + 16, y + 2, 92, 100, 9); ctx.clip();
    drawUnitSprite(ctx, shown, PANEL_X + 56, y + 98, 1.42, { time: world.time });
    ctx.restore();

    const tx = PANEL_X + 122;
    ctx.textAlign = 'left';
    ctx.font = '800 24px Georgia, serif';
    ctx.fillStyle = COLORS.parchment;
    ctx.fillText(shown.name, tx, y + 28);
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = shown.side === 'player' ? COLORS.playerLight : COLORS.enemyLight;
    ctx.fillText(shown.side === 'player' ? 'Defender' : 'Raider', tx, y + 50);
    // HP bar
    const bw = PANEL_W - 138;
    ctx.fillStyle = 'rgba(10,14,22,0.85)';
    rr(ctx, tx, y + 60, bw, 13, 4); ctx.fill();
    const frac = Math.max(0, shown.hp / shown.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#63c96e' : frac > 0.25 ? '#e8b64c' : '#e05a4a';
    if (frac > 0) { rr(ctx, tx + 1.5, y + 61.5, (bw - 3) * frac, 10, 3); ctx.fill(); }
    ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('HP ' + shown.hp + ' / ' + shown.maxHp, tx, y + 94);
    y += 118;

    ctx.font = '600 16.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#dbe6fa';
    const rangeText = shown.def.rangeMin === shown.def.rangeMax
      ? String(shown.def.rangeMax) : shown.def.rangeMin + '–' + shown.def.rangeMax;
    const dmgText = shown.cls === 'mender' ? 'Heal ' + shown.def.heal : 'Damage ' + shown.def.dmg;
    ctx.fillText('Move ' + (shown.def.move + (shown.moveBonus || 0)) +
      '   Range ' + rangeText + '   ' + dmgText, PANEL_X + 16, y);
    y += 24;
    ctx.fillStyle = COLORS.goldBright;
    ctx.font = '800 16.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(shown.def.ability, PANEL_X + 16, y);
    y += 21;
    ctx.fillStyle = '#b9c6e2';
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    wrapText(ctx, shown.def.abilityText, PANEL_X + 16, y, PANEL_W - 32, 19);
    y += 42;
  }

  // forecast box
  if (world.forecastTarget && active && active.side === 'player') {
    const target = world.forecastTarget;
    const boxY = y;
    const boxH = 118;
    ctx.fillStyle = 'rgba(58,44,18,0.92)';
    rr(ctx, PANEL_X + 12, boxY, PANEL_W - 24, boxH, 10); ctx.fill();
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 2.4;
    rr(ctx, PANEL_X + 12, boxY, PANEL_W - 24, boxH, 10); ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.goldBright;
    ctx.fillText(active.cls === 'mender' ? 'HEAL FORECAST' : 'DAMAGE FORECAST', PANEL_X + 24, boxY + 24);
    ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(active.name + ' → ' + target.name, PANEL_X + 24, boxY + 52);
    ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
    if (active.cls === 'mender') {
      const amount = Math.min(active.def.heal, target.maxHp - target.hp);
      ctx.fillStyle = COLORS.good;
      ctx.fillText('+' + amount + ' HP  ·  ' + target.hp + ' → ' + (target.hp + amount), PANEL_X + 24, boxY + 82);
    } else {
      const fc = world.forecast(active, target);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(fc.dmg + ' dmg · ' + fc.hit + '% hit · counter ' +
        (fc.counterDmg > 0 ? fc.counterDmg : '—'), PANEL_X + 24, boxY + 82);
    }
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#d8c9a0';
    ctx.fillText('Click again / Enter · Esc cancels', PANEL_X + 24, boxY + 106);
    y += boxH + 14;
  } else if (active && active.side === 'player' && world.screen === 'battle' &&
             world.phase !== 'anim') {
    ctx.textAlign = 'left';
    ctx.font = '700 16.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#dbe6fa';
    const hint = world.hasMoved
      ? (active.cls === 'mender' ? 'Click a hurt ally in the green ring to heal.'
        : 'Click a raider in the red ring to strike.')
      : 'Click a blue tile to move, or strike from here.';
    wrapText(ctx, hint, PANEL_X + 16, y + 4, PANEL_W - 32, 21);
    y += 52;
  } else if (active && active.side === 'enemy' && world.screen === 'battle') {
    ctx.textAlign = 'left';
    ctx.font = '700 16.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.enemyLight;
    ctx.fillText(active.name + ' is acting…', PANEL_X + 16, y + 4);
    y += 52;
  }

  // terrain note for the hovered tile
  const terr = terrainAt(world.map, world.hover.x, world.hover.y);
  ctx.textAlign = 'left';
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('TERRAIN — ' + terr.name.toUpperCase(), PANEL_X + 16, y + 6);
  ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#c9d6f2';
  wrapText(ctx, terr.note, PANEL_X + 16, y + 27, PANEL_W - 32, 19);
  y += 74;

  // action log, last three lines
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('BATTLE LOG', PANEL_X + 16, y);
  ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#aebedd';
  const lines = world.log.slice(-3);
  lines.forEach((line, i) => {
    ctx.fillText(truncate(ctx, line, PANEL_W - 32), PANEL_X + 16, y + 22 + i * 20);
  });

  // Wait / end-activation button
  const canWait = active && active.side === 'player' && world.screen === 'battle' &&
    world.phase !== 'anim';
  ctx.fillStyle = canWait ? '#2c4a7d' : 'rgba(44,58,92,0.45)';
  rr(ctx, WAIT_BUTTON.x, WAIT_BUTTON.y, WAIT_BUTTON.w, WAIT_BUTTON.h, 9); ctx.fill();
  ctx.strokeStyle = canWait ? COLORS.gold : 'rgba(120,140,180,0.5)';
  ctx.lineWidth = 2;
  rr(ctx, WAIT_BUTTON.x, WAIT_BUTTON.y, WAIT_BUTTON.w, WAIT_BUTTON.h, 9); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = canWait ? '#ffffff' : '#7d8fb3';
  ctx.fillText(active && active.side === 'player'
    ? 'Wait — end turn  (E)' : 'Wait  (E)',
    WAIT_BUTTON.x + WAIT_BUTTON.w / 2, WAIT_BUTTON.y + 29);
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, x, cy);
      line = word; cy += lineH;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function truncate(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 4 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t + '…';
}

export function drawBoon(ctx, world) {
  ctx.fillStyle = 'rgba(10,13,24,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '800 44px Georgia, serif';
  ctx.fillStyle = COLORS.goldBright;
  ctx.fillText('Map ' + (world.mapIndex + 1) + ' cleared — choose a boon', VIEW_W / 2, 150);
  ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#dbe6fa';
  ctx.fillText(world.map.name + ' is safe. The raiders regroup beyond the next ridge…', VIEW_W / 2, 188);

  // party status row
  const party = world.units.filter(u => u.side === 'player');
  party.forEach((u, i) => {
    const cx = VIEW_W / 2 - 220 + i * 110;
    drawUnitSprite(ctx, u, cx, 252, 1.05, { time: world.time });
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#cfe0ff';
    ctx.fillText(u.name, cx, 272);
    ctx.fillStyle = u.hp > u.maxHp / 2 ? COLORS.good : '#e8b64c';
    ctx.fillText('HP ' + u.hp + '/' + u.maxHp, cx, 292);
  });

  world.boonChoices.forEach((boon, i) => {
    const card = BOON_CARDS[i];
    const hovered = world.hoverCard === i;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    const g = ctx.createLinearGradient(card.x, card.y, card.x, card.y + card.h);
    g.addColorStop(0, hovered ? '#3a4a78' : '#2c3a5f');
    g.addColorStop(1, '#18223c');
    ctx.fillStyle = g;
    rr(ctx, card.x, card.y, card.w, card.h, 14); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = hovered ? COLORS.goldBright : COLORS.gold;
    ctx.lineWidth = hovered ? 3.4 : 2.2;
    rr(ctx, card.x, card.y, card.w, card.h, 14); ctx.stroke();

    const cx = card.x + card.w / 2;
    // boon sigil
    const glow = ctx.createRadialGradient(cx, card.y + 56, 2, cx, card.y + 56, 40);
    glow.addColorStop(0, 'rgba(255,217,122,0.85)');
    glow.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, card.y + 56, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COLORS.goldBright;
    ctx.beginPath();
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2 - Math.PI / 2;
      const r = p % 2 === 0 ? 24 : 10;
      const px = cx + Math.cos(a) * r, py = card.y + 56 + Math.sin(a) * r;
      if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();

    ctx.font = '800 21px Georgia, serif';
    ctx.fillStyle = COLORS.parchment;
    ctx.fillText(boon.title, cx, card.y + 118);
    ctx.font = '500 16.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#c9d6f2';
    wrapTextCentered(ctx, boon.text, cx, card.y + 146, card.w - 36, 21);
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = COLORS.muted;
    ctx.fillText('Press ' + (i + 1) + ' or click', cx, card.y + card.h - 16);
  });
}

function wrapTextCentered(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, cx, cy);
      line = word; cy += lineH;
    } else line = trial;
  }
  if (line) ctx.fillText(line, cx, cy);
}

export function drawHintBar(ctx, world) {
  ctx.textAlign = 'left';
  ctx.font = '600 15.5px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#93a7cc';
  ctx.fillText(
    'Click blue tile to move · click raider for forecast, again to strike · ' +
    'Arrows/WASD cursor · Enter confirm · E wait · Tab next · M sound ' +
    (isMuted() ? '(off)' : '(on)') + ' · P pause',
    28, HINT_Y + 16);
  void VIEW_H;
}
