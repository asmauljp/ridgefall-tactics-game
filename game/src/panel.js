// RIDGEFALL command UI v3 — turn-order strip, unit card, damage
// forecast, battle log, boon choice and hint bar.
//
// The strip is the game's turn-order proof: every living unit gets a
// big portrait chip in activation order, the active chip glows gold
// with a marker arrow, spent chips dim under a check mark. The right
// panel leads with a large portrait and a forecast box whose numbers
// ("9 dmg · 100% hit") are the biggest text on the frame after the
// objective, because previewing damage is the game's core pleasure.

import {
  VIEW_W, VIEW_H, STRIP_H, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, HINT_Y, COLORS,
} from './config.js';
import { drawUnitFigure } from './render.js';
import { terrainAt } from './grid.js';

export const WAIT_BUTTON = { x: PANEL_X + 16, y: PANEL_Y + PANEL_H - 74, w: PANEL_W - 32, h: 56 };

export const BOON_CARDS = [0, 1, 2].map(i => ({
  x: VIEW_W / 2 - 372 + i * 256, y: 268, w: 240, h: 196,
}));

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

function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

function panelShell(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.shadowColor = 'rgba(8,4,18,0.65)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 7;
  rr(ctx, x, y, w, h, r || 16);
  ctx.fillStyle = vgrad(ctx, y, y + h, [[0, '#352a54'], [0.5, '#271e42'], [1, '#1a142e']]);
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, r || 16);
  ctx.strokeStyle = 'rgba(232,182,76,0.85)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  rr(ctx, x + 4, y + 4, w - 8, h - 8, (r || 16) - 4);
  ctx.strokeStyle = 'rgba(255,220,160,0.16)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = String(text).split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return lines;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) {
    ctx.fillText(line, x, y + lines * lineH);
    lines++;
  }
  return lines;
}

// ---------------------------------------------------------------- strip

export function drawStrip(ctx, world) {
  panelShell(ctx, 8, 6, VIEW_W - 16, STRIP_H - 4, 14);

  ctx.textBaseline = 'middle';
  // Round badge on the left.
  rr(ctx, 16, 13, 104, 44, 11);
  ctx.fillStyle = vgrad(ctx, 13, 57, [[0, '#4a3670'], [1, '#2e2150']]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.8)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 23px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText('ROUND ' + world.round, 68, 36);

  // Objective on the right, two lines: map progress, then the goal.
  const objX = VIEW_W - 16;
  ctx.textAlign = 'right';
  const parts = world.map.objective.split(' — ');
  ctx.font = '800 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText((parts[0] || '').toUpperCase(), objX, 22);
  ctx.font = '900 25px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#fff3cf';
  ctx.fillText(parts[1] || world.map.banner, objX, 47);

  // Portrait chips for every living unit, in activation order.
  const units = world.order
    .map(id => world.unitById(id))
    .filter(u => u && u.alive);
  const stripX1 = VIEW_W - 262;
  const slot = Math.min(74, (stripX1 - 130) / Math.max(1, units.length));
  const stripX0 = 130 + ((stripX1 - 130) - slot * units.length) / 2;
  const chipW = Math.min(66, slot - 5);
  units.forEach((unit, i) => {
    const cx = stripX0 + slot * i + slot / 2;
    const x = cx - chipW / 2;
    const y = 11;
    const h = 48;
    const isActive = world.active === unit;
    const player = unit.side === 'player';

    if (isActive) {
      ctx.save();
      ctx.shadowColor = 'rgba(255,200,90,0.95)';
      ctx.shadowBlur = 14;
      rr(ctx, x - 2, y - 2, chipW + 4, h + 4, 12);
      ctx.fillStyle = 'rgba(255,200,90,0.35)';
      ctx.fill();
      ctx.restore();
    }
    rr(ctx, x, y, chipW, h, 10);
    ctx.fillStyle = player
      ? vgrad(ctx, y, y + h, [[0, '#2c4a7d'], [1, '#1c3054']])
      : vgrad(ctx, y, y + h, [[0, '#7d2e26'], [1, '#521c16']]);
    ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd97a'
      : player ? 'rgba(140,195,255,0.75)' : 'rgba(255,160,140,0.75)';
    ctx.lineWidth = isActive ? 3 : 1.8;
    ctx.stroke();

    ctx.save();
    rr(ctx, x, y, chipW, h, 10);
    ctx.clip();
    if (unit.acted && !isActive) ctx.globalAlpha = 0.45;
    drawUnitFigure(ctx, unit.cls, cx, y + 40, 0.4, {
      facing: player ? 1 : -1,
      time: world.time + unit.bobPhase,
    });
    ctx.restore();
    ctx.globalAlpha = 1;

    // Name and HP sliver along the chip's foot.
    ctx.fillStyle = 'rgba(14,10,26,0.82)';
    ctx.fillRect(x + 2, y + h - 14, chipW - 4, 12);
    ctx.font = '800 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(unit.def.short, cx - 4, y + h - 7.5);
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#5ad66e' : frac > 0.25 ? '#f2c14c' : '#f2543c';
    ctx.fillRect(x + chipW - 13, y + h - 11.5, 9 * frac, 4.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + chipW - 13, y + h - 11.5, 9, 4.4);

    if (unit.acted && !isActive) {
      circ(ctx, x + chipW - 8, y + 8, 7.5);
      ctx.fillStyle = '#2e7d46';
      ctx.fill();
      ctx.strokeStyle = '#b8ffd4';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + chipW - 11.5, y + 8);
      ctx.lineTo(x + chipW - 9, y + 10.5);
      ctx.lineTo(x + chipW - 4.5, y + 5);
      ctx.stroke();
    }
    if (isActive) {
      const ay = y - 3 + Math.sin(world.time * 4.4) * 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 7, ay - 6);
      ctx.lineTo(cx + 7, ay - 6);
      ctx.lineTo(cx, ay + 2);
      ctx.closePath();
      ctx.fillStyle = '#ffd97a';
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,16,28,0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  });
}

// ---------------------------------------------------------------- panel

function drawPortrait(ctx, unit, cx, cy, r, time) {
  const player = unit.side === 'player';
  circ(ctx, cx, cy, r + 4);
  ctx.fillStyle = 'rgba(10,6,20,0.55)';
  ctx.fill();
  circ(ctx, cx, cy, r);
  const sky = ctx.createRadialGradient(cx, cy - r * 0.4, 4, cx, cy, r);
  sky.addColorStop(0, player ? '#7db4f2' : '#f08a7a');
  sky.addColorStop(0.6, player ? '#3f6fb8' : '#a03c30');
  sky.addColorStop(1, player ? '#24477e' : '#5e2018');
  ctx.fillStyle = sky;
  ctx.fill();
  ctx.save();
  circ(ctx, cx, cy, r);
  ctx.clip();
  // Distant ridge inside the portrait medallion.
  ctx.fillStyle = 'rgba(28,20,48,0.5)';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r * 0.45);
  ctx.lineTo(cx - r * 0.4, cy - r * 0.05);
  ctx.lineTo(cx + r * 0.1, cy + r * 0.35);
  ctx.lineTo(cx + r * 0.55, cy - r * 0.15);
  ctx.lineTo(cx + r, cy + r * 0.4);
  ctx.lineTo(cx + r, cy + r);
  ctx.lineTo(cx - r, cy + r);
  ctx.closePath();
  ctx.fill();
  drawUnitFigure(ctx, unit.cls, cx, cy + r * 0.92, r / 56, {
    facing: player ? 1 : -1,
    time: time + unit.bobPhase,
  });
  ctx.restore();
  circ(ctx, cx, cy, r);
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 3;
  ctx.stroke();
  circ(ctx, cx, cy, r - 4);
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function hpBar(ctx, x, y, w, h, frac, ghostFrac) {
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(10,8,22,0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (ghostFrac !== undefined && ghostFrac > frac) {
    rr(ctx, x + 2, y + 2, (w - 4) * ghostFrac, h - 4, (h - 4) / 2);
    ctx.fillStyle = 'rgba(242,84,60,0.75)';
    ctx.fill();
  }
  if (frac > 0.01) {
    rr(ctx, x + 2, y + 2, (w - 4) * frac, h - 4, (h - 4) / 2);
    ctx.fillStyle = vgrad(ctx, y, y + h, frac > 0.5
      ? [[0, '#8df09a'], [1, '#3fae54']]
      : frac > 0.25 ? [[0, '#ffd97a'], [1, '#e8a02e']]
        : [[0, '#ff9a7a'], [1, '#d63c26']]);
    ctx.fill();
  }
}

export function drawPanel(ctx, world) {
  panelShell(ctx, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, 16);
  const x = PANEL_X + 16;
  const w = PANEL_W - 32;
  const unit = world.active;
  ctx.textBaseline = 'middle';

  if (!unit) return;
  const player = unit.side === 'player';

  ctx.textAlign = 'left';
  ctx.font = '900 14px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = player ? '#ffd97a' : '#ff9a8a';
  ctx.fillText(player ? '◆ NOW ACTING' : '◆ ENEMY TURN', x, PANEL_Y + 22);
  ctx.textAlign = 'right';
  ctx.font = '800 14px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#9fb0cc';
  const foes = world.living('enemy').length;
  ctx.fillText(foes + (foes === 1 ? ' foe left' : ' foes left'), x + w, PANEL_Y + 22);

  drawPortrait(ctx, unit, x + 46, PANEL_Y + 76, 42, world.time);
  ctx.textAlign = 'left';
  ctx.font = '900 31px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#fff3cf';
  ctx.fillText(unit.name, x + 102, PANEL_Y + 52);
  ctx.font = '800 14px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = player ? '#7db4f2' : '#f08a7a';
  ctx.fillText(player ? 'DEFENDER' : 'RAIDER', x + 103, PANEL_Y + 76);
  ctx.font = '900 22px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('HP ' + unit.hp + ' / ' + unit.maxHp, x + 102, PANEL_Y + 102);

  hpBar(ctx, x, PANEL_Y + 128, w, 16, unit.hp / unit.maxHp);

  // Stat chips.
  const stats = [
    ['MOVE', unit.def.move + (unit.moveBonus || 0)],
    ['RANGE', unit.def.rangeMin === unit.def.rangeMax
      ? unit.def.rangeMax : unit.def.rangeMin + '–' + unit.def.rangeMax],
    ['DMG', unit.cls === 'mender' ? 'heal ' + unit.def.heal : unit.def.dmg],
    ['ARMOR', unit.def.armor],
    ['SPEED', unit.def.speed],
  ];
  const chipW = (w - 4 * 6) / 5;
  stats.forEach(([label, value], i) => {
    const cx = x + i * (chipW + 6);
    rr(ctx, cx, PANEL_Y + 152, chipW, 44, 9);
    ctx.fillStyle = 'rgba(16,12,32,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,182,76,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '800 10.5px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#9fb0cc';
    ctx.fillText(label, cx + chipW / 2, PANEL_Y + 164);
    ctx.font = '900 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(value), cx + chipW / 2, PANEL_Y + 184);
  });

  // Ability.
  ctx.textAlign = 'left';
  ctx.font = '900 18px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText('✦ ' + unit.def.ability, x, PANEL_Y + 214);
  ctx.font = '600 14.5px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#d8e2f5';
  wrapText(ctx, unit.def.abilityText, x, PANEL_Y + 234, w, 17, 2);

  // Forecast box — the numbers the whole game is about.
  const fy = PANEL_Y + 262;
  const fh = 118;
  const target = world.forecastTarget;
  rr(ctx, x, fy, w, fh, 13);
  ctx.fillStyle = target
    ? vgrad(ctx, fy, fy + fh, [[0, 'rgba(120,44,36,0.85)'], [1, 'rgba(70,24,28,0.9)']])
    : 'rgba(16,12,32,0.6)';
  ctx.fill();
  ctx.strokeStyle = target ? '#ff9a7a' : 'rgba(232,182,76,0.4)';
  ctx.lineWidth = target ? 2.4 : 1.6;
  ctx.stroke();
  ctx.font = '900 13px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = target ? '#ffb09a' : '#9fb0cc';
  ctx.fillText('FORECAST', x + 13, fy + 17);

  if (target && target.alive) {
    const heal = unit.cls === 'mender';
    ctx.font = '900 20px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(unit.name + ' → ' + target.name, x + 13, fy + 40);
    if (heal) {
      const amount = Math.min(unit.def.heal, target.maxHp - target.hp);
      ctx.font = '900 34px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = '#7fe0a8';
      ctx.fillText('+' + amount + ' HP', x + 13, fy + 72);
      ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = '#d8ffe8';
      ctx.fillText(target.name + ' HP ' + target.hp + ' → ' + (target.hp + amount),
        x + 13, fy + 98);
    } else {
      const fc = world.forecast(unit, target);
      ctx.font = '900 36px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = '#ffd97a';
      const dmgText = fc.dmg + ' dmg';
      ctx.fillText(dmgText, x + 13, fy + 74);
      const dmgW = ctx.measureText(dmgText).width;
      ctx.font = '900 25px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = fc.hit >= 85 ? '#7fe0a8' : fc.hit >= 60 ? '#ffd97a' : '#ff9a8a';
      ctx.fillText(fc.hit + '% hit', x + 24 + dmgW, fy + 76);
      const after = Math.max(0, target.hp - fc.dmg);
      ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = '#f5e6c8';
      ctx.fillText(target.name + ' HP ' + target.hp + ' → ' + after +
        (after === 0 ? '  —  falls!' : ''), x + 13, fy + 98);
      hpBar(ctx, x + 13, fy + 107, w - 26, 10,
        after / target.maxHp, target.hp / target.maxHp);
      ctx.font = '700 14px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = fc.counterDmg > 0 ? '#ff9a8a' : '#7fe0a8';
      ctx.fillText(fc.counterDmg > 0
        ? 'Counter: ' + fc.counterDmg + ' dmg · ' + fc.counterHit + '%'
        : 'No counterattack.', x + 13, fy + fh + 14);
    }
    ctx.font = '800 14.5px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#fff3cf';
    ctx.fillText(heal ? 'Click again or Enter to heal'
      : 'Click target again or Enter to strike', x, fy + fh + 33);
  } else {
    ctx.font = '700 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#c9d8f5';
    if (player) {
      wrapText(ctx, world.hasMoved
        ? 'Red tiles are in range — hover a foe to preview damage.'
        : 'Blue tiles: move. Red tiles: strike range. Hover a foe to preview.',
      x + 13, fy + 48, w - 26, 21, 3);
    } else {
      wrapText(ctx, unit.name + ' is plotting against the pass…',
        x + 13, fy + 48, w - 26, 21, 3);
    }
    ctx.font = '800 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#9fb0cc';
    ctx.fillText('Defenders ' + world.living('player').length +
      '  ·  Raiders ' + world.living('enemy').length, x + 13, fy + fh - 16);
    ctx.font = '900 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#ffd97a';
    ctx.fillText('Round ' + world.round + ' — ' + world.map.name,
      x, fy + fh + 24);
  }

  // Hovered terrain, one short line that always fits the panel.
  const ty = fy + fh + 52;
  if (world.hover) {
    const terr = terrainAt(world.map, world.hover.x, world.hover.y);
    const notes = {
      Grass: 'open ground, no cover',
      Forest: '+20% evade · move cost 2',
      Hill: '+10% hit · +1 ranged range',
      River: 'impassable — use the bridge',
      Bridge: 'the only way across',
      Village: 'heal 5 at activation start',
      Fort: '+2 defense · heal 5',
    };
    ctx.font = '900 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(terr.name, x, ty);
    const nameW = ctx.measureText(terr.name).width;
    ctx.font = '600 13.5px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#b8c6e2';
    ctx.fillText(' — ' + (notes[terr.name] || ''), x + nameW, ty);
  }

  // Battle log, newest last, fading upward.
  const logY = ty + 22;
  ctx.font = '900 12.5px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#9fb0cc';
  ctx.fillText('BATTLE LOG', x, logY);
  ctx.font = '600 14px "Trebuchet MS", Verdana, sans-serif';
  const lines = world.log.slice(-3);
  lines.forEach((line, i) => {
    ctx.globalAlpha = 0.55 + 0.45 * ((i + 1) / lines.length);
    ctx.fillStyle = '#e8eefc';
    let text = line;
    while (text.length > 4 && ctx.measureText(text).width > w) {
      text = text.slice(0, -2).trimEnd() + '…';
    }
    ctx.fillText(text, x, logY + 18 + i * 17);
  });
  ctx.globalAlpha = 1;

  // Wait button.
  const b = WAIT_BUTTON;
  const enabled = player && world.screen === 'battle' && world.phase !== 'anim';
  ctx.save();
  if (enabled) {
    ctx.shadowColor = 'rgba(232,182,76,0.5)';
    ctx.shadowBlur = 13;
    ctx.shadowOffsetY = 3;
  }
  rr(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.fillStyle = enabled
    ? vgrad(ctx, b.y, b.y + b.h, [[0, '#e8b64c'], [1, '#b57e26']])
    : 'rgba(60,52,84,0.8)';
  ctx.fill();
  ctx.restore();
  rr(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.strokeStyle = enabled ? '#fff3cf' : 'rgba(180,190,215,0.4)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '900 21px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = enabled ? '#33200c' : '#9fb0cc';
  ctx.fillText(player ? 'Wait — end activation (E)' : 'Enemy is acting…',
    b.x + b.w / 2, b.y + b.h / 2 + 1);
}

// ---------------------------------------------------------------- boon

const BOON_ICONS = {
  vigor(ctx, cx, cy, t) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + 26);
    ctx.bezierCurveTo(cx - 34, cy + 2, cx - 26, cy - 26, cx - 10, cy - 26);
    ctx.bezierCurveTo(cx - 3, cy - 26, cx, cy - 20, cx, cy - 14);
    ctx.bezierCurveTo(cx, cy - 20, cx + 3, cy - 26, cx + 10, cy - 26);
    ctx.bezierCurveTo(cx + 26, cy - 26, cx + 34, cy + 2, cx, cy + 26);
    ctx.closePath();
    ctx.fillStyle = '#e84c5e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,28,0.85)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - 11, cy - 13, 7, 4.4, -0.6, 0, Math.PI * 2);
    ctx.fill();
    void t;
  },
  edge(ctx, cx, cy) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(0.7);
    ctx.beginPath();
    ctx.moveTo(-4, 14);
    ctx.lineTo(4, 14);
    ctx.lineTo(2.6, -30);
    ctx.lineTo(0, -40);
    ctx.lineTo(-2.6, -30);
    ctx.closePath();
    ctx.fillStyle = '#dfe8f5';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,28,0.85)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    rr(ctx, -13, 12, 26, 6, 3);
    ctx.fillStyle = '#e8b64c';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6e4a2a';
    ctx.fillRect(-3, 18, 6, 12);
    circ(ctx, 0, 33, 4.6);
    ctx.fillStyle = '#c9402f';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },
  swift(ctx, cx, cy, t) {
    drawUnitFigure(ctx, 'rider', cx, cy + 30, 0.78, { facing: 1, time: t });
  },
  rest(ctx, cx, cy) {
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 24);
    ctx.lineTo(cx, cy - 26);
    ctx.lineTo(cx + 30, cy + 24);
    ctx.closePath();
    ctx.fillStyle = '#3f7a34';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,28,0.85)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy + 24);
    ctx.lineTo(cx, cy - 4);
    ctx.lineTo(cx + 11, cy + 24);
    ctx.closePath();
    ctx.fillStyle = '#ffd97a';
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 26);
    ctx.lineTo(cx, cy - 38);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 38);
    ctx.lineTo(cx + 17, cy - 33);
    ctx.lineTo(cx, cy - 28);
    ctx.closePath();
    ctx.fillStyle = '#3f7fd6';
    ctx.fill();
  },
  aim(ctx, cx, cy) {
    for (const [r, color] of [[30, '#e8e2d2'], [22, '#c9402f'], [14, '#e8e2d2'], [6.5, '#c9402f']]) {
      circ(ctx, cx, cy, r);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(24,16,28,0.6)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.strokeStyle = '#8a6238';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 34, cy - 34);
    ctx.lineTo(cx + 3, cy - 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 34, cy - 34);
    ctx.lineTo(cx + 22, cy - 36);
    ctx.lineTo(cx + 36, cy - 22);
    ctx.closePath();
    ctx.fillStyle = '#3f7fd6';
    ctx.fill();
  },
};

export function drawBoon(ctx, world) {
  // A modest panel over the quiet board: at most ~29% of the frame.
  const bw = 800, bh = 348;
  const bx = (VIEW_W - bw) / 2, by = 176;
  ctx.fillStyle = 'rgba(14,8,26,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelShell(ctx, bx, by, bw, bh, 22);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 37px Georgia, "Times New Roman", serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText('Map ' + (world.mapIndex + 1) + ' cleared — choose a boon',
    VIEW_W / 2, by + 42);
  ctx.font = '600 17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#c9d8f5';
  ctx.fillText('The pass breathes again. One gift before the next map.',
    VIEW_W / 2, by + 74);

  world.boonChoices.forEach((boon, i) => {
    const card = BOON_CARDS[i];
    const hovered = world.hoverCard === i;
    ctx.save();
    ctx.shadowColor = hovered ? 'rgba(255,200,90,0.65)' : 'rgba(8,4,18,0.6)';
    ctx.shadowBlur = hovered ? 20 : 12;
    ctx.shadowOffsetY = 6;
    rr(ctx, card.x, card.y, card.w, card.h, 16);
    ctx.fillStyle = vgrad(ctx, card.y, card.y + card.h, hovered
      ? [[0, '#4a3670'], [1, '#2e2150']]
      : [[0, '#382a56'], [1, '#211839']]);
    ctx.fill();
    ctx.restore();
    rr(ctx, card.x, card.y, card.w, card.h, 16);
    ctx.strokeStyle = hovered ? '#ffd97a' : 'rgba(232,182,76,0.6)';
    ctx.lineWidth = hovered ? 3.2 : 2;
    ctx.stroke();

    const icon = BOON_ICONS[boon.id] || BOON_ICONS.vigor;
    icon(ctx, card.x + card.w / 2, card.y + 58, world.time);

    ctx.font = '900 21px Georgia, "Times New Roman", serif';
    ctx.fillStyle = '#fff3cf';
    ctx.fillText(boon.title, card.x + card.w / 2, card.y + 112);
    ctx.font = '600 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#d8e2f5';
    ctx.textAlign = 'center';
    wrapTextCentered(ctx, boon.text, card.x + card.w / 2, card.y + 138,
      card.w - 34, 19, 3);

    circ(ctx, card.x + 22, card.y + 22, 13);
    ctx.fillStyle = '#e8b64c';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24,16,28,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = '900 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#33200c';
    ctx.fillText(String(i + 1), card.x + 22, card.y + 23);
  });

  ctx.font = '700 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#9fb0cc';
  ctx.fillText('Click a card or press 1 – 3', VIEW_W / 2, by + bh - 24);
}

function wrapTextCentered(ctx, text, cx, y, maxW, lineH, maxLines) {
  const words = String(text).split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, cx, y + lines * lineH);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = trial;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, cx, y + lines * lineH);
}

// ---------------------------------------------------------------- hints

export function drawHintBar(ctx, world) {
  const bw = 760, bh = 30;
  const bx = (VIEW_W - bw) / 2 - 150, by = HINT_Y;
  panelShell(ctx, bx, by, bw, bh, 15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 16.5px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#e8eefc';
  ctx.fillText(
    'Blue tile: move   ·   Red tile: forecast   ·   Enter: strike   ·   E: wait   ·   M: mute',
    bx + bw / 2, by + bh / 2 + 1);
  void world;
}
