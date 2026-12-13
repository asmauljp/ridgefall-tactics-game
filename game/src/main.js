// RIDGEFALL boot and frame loop. Parses ?seed= and ?shot= for the
// deterministic screenshot autopilot; otherwise runs the live game.

import { World } from './world.js';
import { drawBackdrop, drawBoard, drawTitle, drawEndOverlay } from './render.js';
import { drawStrip, drawPanel, drawBoon, drawHintBar } from './panel.js';
import { attachInput } from './input.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shot = params.get('shot');

const world = new World(seed);
attachInput(canvas, world);

function render() {
  if (world.screen === 'title') {
    drawTitle(ctx, world);
    return;
  }
  drawBackdrop(ctx, world);
  drawBoard(ctx, world);
  drawStrip(ctx, world);
  drawPanel(ctx, world);
  drawHintBar(ctx, world);
  if (world.screen === 'boon') drawBoon(ctx, world);
  if (world.screen === 'victory' || world.screen === 'gameover' || world.paused) {
    drawEndOverlay(ctx, world);
  }
}

if (shot && setupShot(world, shot)) {
  // Fixed-step warm-up so particles/floaters settle into the frame,
  // then freeze: the screenshot must not depend on wall-clock timing.
  render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    world.update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
