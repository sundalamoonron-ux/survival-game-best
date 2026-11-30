// Screenshot scenes for Emberfall. Each scene plays the real game forward from a
// fresh seeded world with a scripted autopilot — steering, chopping, mining and
// crafting through the same stepGame() a human plays — then freezes the frame.
// ?shot=day|night|build|storm picks the scene; no query means the title screen.
import { CONFIG } from './config.js';
import { distance } from './random.js';
import { createGame, pushLog, stepGame, SCREEN_PLAY } from './game.js';
import { createWolf } from './enemies.js';

const DT = 1 / 30;
const SHOT_SEED = 7;

function steerInput(game, tx, ty) {
  const p = game.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  return {
    up: dy < -14,
    down: dy > 14,
    left: dx < -14,
    right: dx > 14,
    click: null,
    keys: new Set(),
  };
}

function runSteps(game, count, inputFn) {
  for (let i = 0; i < count; i += 1) {
    if (game.player.dead || game.won) break;
    stepGame(game, DT, inputFn(i));
  }
}

function walkTo(game, tx, ty, maxSeconds) {
  const steps = Math.ceil(maxSeconds / DT);
  for (let i = 0; i < steps; i += 1) {
    const p = game.player;
    if (distance(p.x, p.y, tx, ty) < 26) return true;
    stepGame(game, DT, steerInput(game, tx, ty));
    if (game.player.dead) return false;
  }
  return distance(game.player.x, game.player.y, tx, ty) < 60;
}

function clickNode(game, node) {
  stepGame(game, DT, { up: false, down: false, left: false, right: false, click: { x: node.x, y: node.y }, keys: new Set() });
}

/** Gather `amount` of a resource by walking to nodes of that kind and working them. */
function gatherKind(game, kind, amount, resourceKey) {
  const t0 = game.time;
  while (game.player[resourceKey] < amount && game.time - t0 < 55) {
    const target = nearestNodeOfKind(game, kind);
    if (!target) break;
    if (distance(game.player.x, game.player.y, target.x, target.y) > 70) {
      if (!walkTo(game, target.x, target.y, 12)) break;
    }
    // Work the node until it breaks, respecting the swing cooldown.
    while (target.hp > 0 && game.player[resourceKey] < amount) {
      clickNode(game, target);
      runSteps(game, 14, () => ({ up: false, down: false, left: false, right: false, click: null, keys: new Set() }));
      if (game.player.dead) return;
    }
  }
}

function nearestNodeOfKind(game, kind) {
  let best = null;
  let bestD = 1e9;
  for (const n of game.world.nodes) {
    if (n.kind !== kind || n.hp <= 0) continue;
    const d = distance(n.x, n.y, game.player.x, game.player.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

function craftKey(game, key) {
  stepGame(game, DT, { up: false, down: false, left: false, right: false, click: null, keys: new Set([`Digit${{ campfire: 1, torch: 2, wall: 3, spear: 4 }[key]}`]) });
}

/** Gather a full kit, then build the base. Shared by the day/build scenes. */
function gatherAndBuild(game) {
  gatherKind(game, 'tree', 15, 'wood');
  gatherKind(game, 'rock', 9, 'stone');
  gatherKind(game, 'bush', 6, 'berry');
  gatherKind(game, 'tuft', 4, 'fiber');
  // Face east and build: campfire, wall, torch, spear.
  game.player.facing = 1;
  craftKey(game, 'campfire');
  craftKey(game, 'wall');
  craftKey(game, 'torch');
  craftKey(game, 'spear');
}

/** Day scene (cover): bright morning, stocked inventory, campfire + wall built, one wolf at the tree line. */
function stageDay(game) {
  gatherAndBuild(game);
  game.world.day = 2;
  game.world.time = 0.2;
  game.world.rain = false;
  const wolf = createWolf(game.player.x + 380, game.player.y - 210);
  wolf.state = 'hunt';
  game.wolves.push(wolf);
  runSteps(game, 30, () => ({ up: false, down: false, left: false, right: false, click: null, keys: new Set() }));
  pushLog(game, 'Day 2 — the base holds. One nightwolf watches from the pines.');
}

/** Night scene: campfire glow and torch light against the dark, three wolves closing in. */
function stageNight(game) {
  gatherKind(game, 'tree', 8, 'wood');
  gatherKind(game, 'rock', 4, 'stone');
  gatherKind(game, 'tuft', 2, 'fiber');
  game.player.facing = 1;
  craftKey(game, 'campfire');
  craftKey(game, 'torch');
  game.world.day = 2;
  game.world.time = 0.64;
  game.world.rain = false;
  game.player.health = 78;
  game.player.hunger = 62;
  game.player.warmth = 71;
  const spots = [[-320, -180], [300, -260], [180, 300]];
  for (const [dx, dy] of spots) {
    const wolf = createWolf(game.player.x + dx, game.player.y + dy);
    wolf.state = 'hunt';
    game.wolves.push(wolf);
  }
  game.nightSpawnedForDay = 2;
  runSteps(game, 45, () => ({ up: false, down: false, left: false, right: false, click: null, keys: new Set() }));
  pushLog(game, 'Night 2 — the pack is closing in. Stay in the firelight!');
}

/** Build scene: a walled camp with two campfires, full packs, mid-morning of day 3. */
function stageBuild(game) {
  gatherKind(game, 'tree', 24, 'wood');
  gatherKind(game, 'rock', 12, 'stone');
  gatherKind(game, 'bush', 9, 'berry');
  gatherKind(game, 'tuft', 8, 'fiber');
  const cx = game.player.x;
  const cy = game.player.y;
  game.player.facing = 1;
  craftKey(game, 'campfire');
  walkTo(game, cx + 130, cy - 40, 6);
  game.player.facing = -1;
  craftKey(game, 'campfire');
  walkTo(game, cx - 60, cy - 110, 6);
  craftKey(game, 'wall');
  walkTo(game, cx + 60, cy - 110, 6);
  craftKey(game, 'wall');
  walkTo(game, cx, cy + 40, 6);
  game.player.facing = 1;
  craftKey(game, 'torch');
  craftKey(game, 'spear');
  game.player.berry = 9;
  game.player.meat = 2;
  game.player.cookedMeat = 1;
  game.world.day = 3;
  game.world.time = 0.3;
  game.world.rain = false;
  runSteps(game, 20, () => ({ up: false, down: false, left: false, right: false, click: null, keys: new Set() }));
  pushLog(game, 'Day 3 — two fires, a wall, full packs. The island provides.');
}

/** Storm scene: rainy dusk, spear out, a nightwolf mid-lunge at low health. */
function stageStorm(game) {
  gatherKind(game, 'tree', 8, 'wood');
  gatherKind(game, 'rock', 6, 'stone');
  game.player.facing = 1;
  craftKey(game, 'campfire');
  craftKey(game, 'spear');
  game.world.day = 2;
  game.world.time = 0.52;
  game.world.rain = true;
  game.world.rainAmount = 0.8;
  game.player.health = 41;
  game.player.hunger = 55;
  game.player.warmth = 48;
  const wolf = createWolf(game.player.x + 150, game.player.y - 110);
  wolf.hp = 22;
  wolf.state = 'hunt';
  wolf.lungeTimer = 0.25;
  game.wolves.push(wolf);
  const wolf2 = createWolf(game.player.x - 300, game.player.y + 200);
  wolf2.state = 'hunt';
  game.wolves.push(wolf2);
  game.nightSpawnedForDay = 2;
  game.player.swingTimer = 0.22;
  game.player.swingAngle = Math.atan2(-110, 150);
  runSteps(game, 6, () => ({ up: false, down: false, left: false, right: false, click: null, keys: new Set() }));
  game.player.swingTimer = 0.22;
  game.player.swingAngle = Math.atan2(-110, 150);
  pushLog(game, 'Dusk, rain, and teeth. The spear answers first.');
}

/**
 * Stage the named screenshot scene and return the frozen game plus the screen
 * to draw over it. Any other name stages the day scene.
 */
export function stageShot(name, seed) {
  const game = createGame(seed ?? SHOT_SEED);
  game.audio = null;
  game.screen = SCREEN_PLAY;
  game.staging = true;
  if (name === 'night') stageNight(game);
  else if (name === 'build') stageBuild(game);
  else if (name === 'storm') stageStorm(game);
  else stageDay(game);
  game.staging = false;
  game.floaters = [];
  game.screen = SCREEN_PLAY;
  return { game, screen: SCREEN_PLAY };
}
