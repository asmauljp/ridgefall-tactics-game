// RIDGEFALL — shared layout constants and palette.
// One canvas, three zones: turn-order strip (top), battle board (left),
// command panel (right), hint bar (bottom). Every renderer reads these
// numbers so the frame stays coherent at 1280x720 and when shrunk.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const STRIP_H = 64;              // turn-order strip height
export const TILE = 66;                 // board tile size in px
export const COLS = 14;
export const ROWS = 9;
export const BOARD_X = 28;
export const BOARD_Y = 80;
export const BOARD_W = COLS * TILE;     // 924
export const BOARD_H = ROWS * TILE;     // 594

export const PANEL_X = 968;
export const PANEL_W = 284;
export const PANEL_Y = 80;
export const PANEL_H = 594;

export const HINT_Y = 686;

export const COLORS = {
  ink: '#10141f',
  parchment: '#f3e5c3',
  gold: '#e8b64c',
  goldBright: '#ffd97a',
  player: '#3f7fd6',
  playerLight: '#7db4f2',
  enemy: '#c94f42',
  enemyLight: '#f08a7a',
  // Range overlays stay translucent enough that terrain, river and
  // bridge read straight through them; the borders carry the meaning.
  moveOverlay: 'rgba(64,140,255,0.20)',
  moveBorder: 'rgba(150,205,255,0.95)',
  attackOverlay: 'rgba(255,72,56,0.22)',
  attackBorder: 'rgba(255,160,140,0.95)',
  healOverlay: 'rgba(80,220,150,0.22)',
  panelBgTop: '#232c42',
  panelBgBottom: '#141a2a',
  panelEdge: '#4a5878',
  stripBgTop: '#1d2740',
  stripBgBottom: '#11182a',
  good: '#7fe0a8',
  bad: '#ff9a8a',
  muted: '#9fb0cc',
};

export function tileCenterX(tx) { return BOARD_X + tx * TILE + TILE / 2; }
export function tileCenterY(ty) { return BOARD_Y + ty * TILE + TILE / 2; }
export function tileLeft(tx) { return BOARD_X + tx * TILE; }
export function tileTop(ty) { return BOARD_Y + ty * TILE; }
