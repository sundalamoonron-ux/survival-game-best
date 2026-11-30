// Game state and the single simulation step for Emberfall. main.js owns the
// canvas and the loop; shots.js drives this same step with scripted input so the
// screenshots are frames of real play, not a posed mock-up.
import { CONFIG } from './config.js';
import { mulberry32 } from './random.js';
import { advanceClock, createWorld, dayPhase } from './world.js';
import { craft, createPlayer, eatFood, cookMeat, movePlayer, updateSurvival, useAction } from './player.js';
import { packSizeForNight, spawnNightPack, updateWolves } from './enemies.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** Fresh game state from a seed. */
export function createGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer({ x: CONFIG.WORLD_W / 2, y: CONFIG.WORLD_H / 2 });
  return {
    seed,
    world,
    player,
    wolves: [],
    log: ['Shipwrecked on a pine island. Gather, build, survive 5 days.'],
    floaters: [],
    time: 0,
    screen: SCREEN_TITLE,
    paused: false,
    won: false,
    nightSpawnedForDay: 0,
    rng: mulberry32(seed * 7919 + 13),
    audio: null,
    staging: false,
  };
}

/** Add a floating "+3 Wood" style label above a world position. */
export function addFloater(game, x, y, text, color) {
  game.floaters.push({ x, y, text, color: color || '#ffe9a8', life: 1 });
  if (game.floaters.length > 24) game.floaters.shift();
}

/** Push a line to the message log (kept short). */
export function pushLog(game, msg) {
  if (!msg) return;
  game.log.push(msg);
  if (game.log.length > 6) game.log.shift();
}

/**
 * One simulation step (dt seconds) with the given input. Handles movement,
 * gathering/combat clicks, crafting keys, the clock, wolves and win/lose.
 * Input shape: { up, down, left, right, click: {x,y} | null, keys: Set<string> }.
 * Click coordinates are world coordinates.
 */
export function stepGame(game, dt, input) {
  const { player, world } = game;
  game.time += dt;
  if (player.dead || game.won) return;

  movePlayer(player, world, input, dt);

  if (input.click) {
    const msg = useAction(player, world, game.wolves, input.click.x, input.click.y);
    if (msg) {
      pushLog(game, msg);
      if (msg.startsWith('Chopped') || msg.startsWith('Mined') || msg.startsWith('Picked') || msg.startsWith('Gathered')) {
        addFloater(game, player.x, player.y - 30, msg.split('— ')[1] || msg, '#ffe9a8');
        game.audio?.pickup();
      } else if (msg.startsWith('Nightwolf down')) {
        addFloater(game, player.x, player.y - 30, '+2 meat', '#ff9a8a');
        game.audio?.hit();
      } else if (msg.startsWith('Hit the')) {
        game.audio?.hit();
      } else {
        game.audio?.chop();
      }
    }
  }

  if (input.keys) {
    for (const code of [...input.keys]) {
      if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4') {
        const key = { Digit1: 'campfire', Digit2: 'torch', Digit3: 'wall', Digit4: 'spear' }[code];
        const msg = craft(player, world, key);
        if (msg) {
          pushLog(game, msg);
          if (!msg.startsWith('Need')) game.audio?.craft();
        }
      } else if (code === 'KeyE') {
        pushLog(game, eatFood(player));
        game.audio?.eat();
      } else if (code === 'KeyF') {
        pushLog(game, cookMeat(player, world));
      }
    }
    input.keys.clear();
  }

  const events = updateSurvival(player, world, dt);
  for (const e of events) {
    if (e === 'starving') pushLog(game, 'You are starving — eat something!');
    if (e === 'freezing') pushLog(game, 'You are freezing — get to a fire!');
  }

  // Nightfall spawns the pack, once per night. While a screenshot scene is being
  // staged the clock is frozen, so night never ambushes the autopilot mid-gather.
  const phase = dayPhase(world);
  if (!game.staging) {
    if ((phase === 'dusk' || phase === 'night') && game.nightSpawnedForDay !== world.day) {
      game.nightSpawnedForDay = world.day;
      const n = packSizeForNight(world.day);
      spawnNightPack(game, n);
      pushLog(game, `Night ${world.day}: ${n} nightwolves slip out of the dark...`);
      game.audio?.wolf();
    }
  }
  updateWolves(game, dt);

  const newDay = game.staging ? false : advanceClock(world, dt, game.rng);
  if (newDay) {
    pushLog(game, `Day ${world.day} dawns. ${CONFIG.DAYS_TO_WIN - world.day + 1} to go.`);
    if (world.day > CONFIG.DAYS_TO_WIN) {
      game.won = true;
      game.screen = SCREEN_WIN;
      game.audio?.win();
    }
  }

  // Floaters fade.
  for (const f of game.floaters) f.life -= dt * 0.9;
  game.floaters = game.floaters.filter((f) => f.life > 0);

  if (player.dead) game.screen = SCREEN_OVER;
}
