// Player input: mouse (hover, move, forecast, confirm) and keyboard
// (grid cursor, confirm, wait, pause, mute). All rules live in world.js;
// this file only translates gestures into world actions.

import { BOARD_X, BOARD_Y, BOARD_W, BOARD_H, TILE, COLS, ROWS } from './config.js';
import { inRangeFrom, key } from './grid.js';
import { WAIT_BUTTON, BOON_CARDS } from './panel.js';
import { toggleMute, sfx } from './sound.js';

function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return { px, py };
}

function boardTile(px, py) {
  if (px < BOARD_X || py < BOARD_Y || px >= BOARD_X + BOARD_W || py >= BOARD_Y + BOARD_H) return null;
  return {
    x: Math.floor((px - BOARD_X) / TILE),
    y: Math.floor((py - BOARD_Y) / TILE),
  };
}

export function attachInput(canvas, world) {
  canvas.addEventListener('mousemove', (event) => {
    const { px, py } = tileFromEvent(canvas, event);
    const tile = boardTile(px, py);
    if (tile) {
      world.hover = tile;
      world.cursor = tile;
      updateForecastHover(world);
    }
    if (world.screen === 'boon') {
      world.hoverCard = BOON_CARDS.findIndex(c =>
        px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h);
    }
  });

  canvas.addEventListener('click', (event) => {
    const { px, py } = tileFromEvent(canvas, event);
    handleClick(world, px, py);
  });

  window.addEventListener('keydown', (event) => {
    const k = event.key;
    if (k === 'Tab') event.preventDefault();
    handleKey(world, k);
  });
}

// Hovering a valid target previews its forecast; moving away clears it
// unless the player has locked it in by clicking (forecastLocked).
function updateForecastHover(world) {
  if (world.screen !== 'battle' || world.paused) return;
  const active = world.active;
  if (!active || active.side !== 'player' || world.phase === 'anim') return;
  if (world.forecastLocked) return;
  const unit = world.unitAt(world.hover.x, world.hover.y);
  if (unit && isValidTarget(world, active, unit)) world.forecastTarget = unit;
  else world.forecastTarget = null;
}

export function isValidTarget(world, active, unit) {
  if (!unit.alive || unit === active) return false;
  if (!inRangeFrom(world.map, active, active.x, active.y, unit.x, unit.y)) return false;
  if (active.cls === 'mender') return unit.side === 'player' && unit.hp < unit.maxHp;
  return unit.side === 'enemy';
}

function handleClick(world, px, py) {
  if (world.screen === 'title') { world.startCampaign(); sfx.boon(); return; }
  if (world.screen === 'victory') { world.screen = 'title'; world.loadMap(0, true); return; }
  if (world.screen === 'gameover') { world.retryMap(); return; }
  if (world.screen === 'boon') {
    const i = BOON_CARDS.findIndex(c => px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h);
    if (i >= 0 && world.boonChoices[i]) world.chooseBoon(world.boonChoices[i]);
    return;
  }
  if (world.paused) { world.paused = false; return; }
  if (world.screen !== 'battle') return;

  if (px >= WAIT_BUTTON.x && px <= WAIT_BUTTON.x + WAIT_BUTTON.w &&
      py >= WAIT_BUTTON.y && py <= WAIT_BUTTON.y + WAIT_BUTTON.h) {
    world.forecastLocked = false;
    world.waitActive();
    return;
  }

  const tile = boardTile(px, py);
  if (!tile) return;
  world.hover = tile;
  world.cursor = tile;
  activateTile(world, tile.x, tile.y);
}

// One tile activation, shared by mouse click and Enter key.
export function activateTile(world, x, y) {
  const active = world.active;
  if (!active || active.side !== 'player' || world.phase === 'anim') return;
  const unit = world.unitAt(x, y);

  if (unit && isValidTarget(world, active, unit)) {
    if (world.forecastTarget === unit && world.forecastLocked) {
      world.forecastLocked = false;
      world.confirmForecast();
    } else {
      world.forecastTarget = unit;
      world.forecastLocked = true;
      sfx.select();
    }
    return;
  }
  if (!world.hasMoved && world.reachable.has(key(x, y)) && !(x === active.x && y === active.y)) {
    world.forecastTarget = null;
    world.forecastLocked = false;
    world.moveActiveTo(x, y);
    return;
  }
  world.forecastTarget = null;
  world.forecastLocked = false;
}

function handleKey(world, k) {
  const lower = k.toLowerCase();
  if (lower === 'm') { toggleMute(); return; }
  if (world.screen === 'title') {
    if (k === 'Enter' || k === ' ') { world.startCampaign(); sfx.boon(); }
    return;
  }
  if (world.screen === 'victory') {
    if (k === 'Enter') { world.screen = 'title'; world.loadMap(0, true); }
    return;
  }
  if (world.screen === 'gameover') {
    if (k === 'Enter') world.retryMap();
    return;
  }
  if (world.screen === 'boon') {
    const i = parseInt(k, 10) - 1;
    if (i >= 0 && i < world.boonChoices.length) world.chooseBoon(world.boonChoices[i]);
    return;
  }
  if (lower === 'p' || k === 'Escape') {
    if (world.forecastLocked && k === 'Escape') {
      world.forecastLocked = false;
      world.forecastTarget = null;
      return;
    }
    world.paused = !world.paused;
    return;
  }
  if (world.paused || world.screen !== 'battle') return;

  const moves = {
    ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0],
    ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1],
  };
  if (moves[k] || moves[lower]) {
    const [dx, dy] = moves[k] || moves[lower];
    world.cursor = {
      x: Math.max(0, Math.min(COLS - 1, world.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, world.cursor.y + dy)),
    };
    world.hover = { ...world.cursor };
    updateForecastHover(world);
    return;
  }
  if (k === 'Enter') {
    if (world.forecastTarget && world.forecastLocked) {
      world.forecastLocked = false;
      world.confirmForecast();
    } else {
      activateTile(world, world.cursor.x, world.cursor.y);
    }
    return;
  }
  if (lower === 'e') {
    world.forecastLocked = false;
    world.waitActive();
    return;
  }
  if (k === 'Tab') {
    // Jump the cursor to the next defender who has not acted yet.
    const waiting = world.order
      .map(id => world.unitById(id))
      .filter(u => u && u.alive && u.side === 'player' && !u.acted && u !== world.active);
    if (waiting.length) {
      world.cursor = { x: waiting[0].x, y: waiting[0].y };
      world.hover = { ...world.cursor };
      updateForecastHover(world);
    }
  }
}
