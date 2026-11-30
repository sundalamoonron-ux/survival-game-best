// Emberfall entry point: wires the canvas, the input and the game loop together.
// With ?shot=day|night|build|storm the page stages that screenshot scene from the
// real simulation and freezes it, so a headless browser can capture the frame.
import { CONFIG } from './config.js';
import { createAudio } from './audio.js';
import { createGame, pushLog, stepGame, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './game.js';
import { consumeClick, consumeKey, createInput } from './input.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { cameraFor } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 7;

window.addEventListener('error', (event) => {
  document.title = `EMBERFALL ERROR: ${event.message}`;
});

let game;
let frozen = false;
if (shotName) {
  const staged = stageShot(shotName, seed);
  game = staged.game;
  frozen = true;
} else {
  game = createGame(seed);
  game.audio = createAudio();
}
game.audio = game.audio ?? null;

const input = createInput(canvas);
let last = performance.now();

/** Convert a canvas click into world coordinates through the camera. */
function clickToWorld(click) {
  const cam = cameraFor(game);
  return { x: click.x + cam.x, y: click.y + cam.y };
}

function setStatus(text) {
  if (status) status.textContent = text;
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozen) {
    if (game.screen === SCREEN_TITLE) {
      if (consumeKey(input, 'Enter') || consumeClick(input)) {
        game.screen = SCREEN_PLAY;
        pushLog(game, 'Day 1 — find wood, stone and berries before dark.');
      }
    } else if (game.screen === SCREEN_PLAY) {
      if (consumeKey(input, 'KeyP')) {
        game.paused = !game.paused;
        pushLog(game, game.paused ? 'Paused.' : 'Back to it.');
      }
      if (!game.paused) {
        const click = consumeClick(input);
        const keys = new Set(input.pressedKeys);
        input.pressedKeys.clear();
        stepGame(game, dt, {
          up: input.up,
          down: input.down,
          left: input.left,
          right: input.right,
          click: click ? clickToWorld(click) : null,
          keys,
        });
      } else {
        input.pressedKeys.clear();
        consumeClick(input);
      }
    } else if (game.screen === SCREEN_OVER || game.screen === SCREEN_WIN) {
      if (consumeKey(input, 'KeyR')) {
        const fresh = createGame(seed);
        fresh.audio = game.audio;
        game = fresh;
        game.screen = SCREEN_PLAY;
      }
      consumeClick(input);
    }
  }
  render(ctx, game, game.screen);
  setStatus(
    game.screen === SCREEN_TITLE
      ? 'Emberfall title screen. Press Enter to play.'
      : `Day ${game.world.day}, health ${Math.round(game.player.health)}, hunger ${Math.round(game.player.hunger)}, screen ${game.screen}.`,
  );
  requestAnimationFrame(frame);
}

// Draw one frame immediately so a headless screenshot never catches a blank canvas.
render(ctx, game, game.screen);
requestAnimationFrame(frame);
