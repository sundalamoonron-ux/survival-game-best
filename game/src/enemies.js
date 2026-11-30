// Nightwolves: the threat of Emberfall. They spawn at the island's edge after
// dusk, hunt the player, and retreat at dawn — unless a torch or campfire holds
// them off, or the player's spear ends the hunt first.
import { CONFIG } from './config.js';
import { clamp, distance, mulberry32 } from './random.js';
import { dayPhase, isWalkable } from './world.js';

/** Spawn wolves around the player at nightfall, up to the night's pack size. */
export function spawnNightPack(game, count) {
  const rng = game.rng;
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const dist = 620 + rng() * 260;
    const x = game.player.x + Math.cos(angle) * dist;
    const y = game.player.y + Math.sin(angle) * dist;
    game.wolves.push(createWolf(
      clamp(x, 60, CONFIG.WORLD_W - 60),
      clamp(y, 60, CONFIG.WORLD_H - 60),
    ));
  }
}

export function createWolf(x, y) {
  return {
    x, y,
    hp: CONFIG.WOLF_HP,
    maxHp: CONFIG.WOLF_HP,
    speed: CONFIG.WOLF_SPEED,
    biteCooldown: 0,
    hurt: 0,
    state: 'hunt',
    wanderAngle: Math.random() * Math.PI * 2,
    lungeTimer: 0,
  };
}

/** Move every wolf one step: hunt, circle a torch, bite, or flee at dawn. */
export function updateWolves(game, dt) {
  const { player, world } = game;
  const phase = dayPhase(world);
  const isNight = phase === 'night' || phase === 'dusk';
  for (const wolf of game.wolves) {
    if (wolf.hp <= 0) continue;
    if (wolf.hurt > 0) wolf.hurt -= dt;
    if (wolf.biteCooldown > 0) wolf.biteCooldown -= dt;
    const d = distance(wolf.x, wolf.y, player.x, player.y);
    const nearFire = world.structures.some((s) => s.kind === 'campfire' && distance(s.x, s.y, wolf.x, wolf.y) < 150);
    const nearTorch = player.hasTorch && d < CONFIG.WOLF_TORCH_KEEP_AWAY;

    if (!isNight && phase !== 'dawn') {
      // Daylight: wolves slip back to the forest edge.
      wolf.state = 'flee';
      const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      stepWolf(game, wolf, away, CONFIG.WOLF_SPEED_DAY, dt);
      continue;
    }
    if (nearFire && d > 170) {
      // A campfire's glow holds the pack at the edge of the light.
      wolf.state = 'circle';
      const tangent = Math.atan2(wolf.y - player.y, wolf.x - player.x) + Math.PI / 2;
      stepWolf(game, wolf, tangent, CONFIG.WOLF_SPEED * 0.55, dt);
      continue;
    }
    if (nearTorch && d > 90) {
      wolf.state = 'wary';
      const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      stepWolf(game, wolf, away, CONFIG.WOLF_SPEED * 0.5, dt);
      continue;
    }
    wolf.state = 'hunt';
    const chase = Math.atan2(player.y - wolf.y, player.x - wolf.x);
    const speed = d > 260 ? CONFIG.WOLF_SPEED * 1.15 : CONFIG.WOLF_SPEED;
    stepWolf(game, wolf, chase, speed, dt);
    if (d < 46 && wolf.biteCooldown <= 0 && !player.dead) {
      wolf.biteCooldown = CONFIG.WOLF_BITE_COOLDOWN;
      wolf.lungeTimer = 0.25;
      player.health = clamp(player.health - CONFIG.WOLF_BITE, 0, CONFIG.PLAYER_MAX_HEALTH);
      player.hurtFlash = 0.5;
      game.log.push('A nightwolf bit you! (-12 health)');
      if (player.health <= 0) player.dead = true;
    }
  }
  // Drop the dead and the fled.
  game.wolves = game.wolves.filter((w) => {
    if (w.hp <= 0) return false;
    if (w.state === 'flee' && distance(w.x, w.y, player.x, player.y) > 900) return false;
    return true;
  });
}

/** One wolf step, blocked by water, walls and the island edge. */
function stepWolf(game, wolf, angle, speed, dt) {
  const nx = wolf.x + Math.cos(angle) * speed * dt;
  const ny = wolf.y + Math.sin(angle) * speed * dt;
  const blocked = game.world.structures.some((s) => s.kind === 'wall' && distance(s.x, s.y, nx, ny) < 44);
  if (blocked) {
    // A wall turns the wolf aside instead of through it.
    const side = Math.atan2(wolf.y - game.player.y, wolf.x - game.player.x) + Math.PI / 2;
    wolf.x += Math.cos(side) * speed * dt * 0.6;
    wolf.y += Math.sin(side) * speed * dt * 0.6;
    return;
  }
  if (isWalkable(game.world, nx, wolf.y)) wolf.x = nx;
  if (isWalkable(game.world, wolf.x, ny)) wolf.y = ny;
}

/** How many wolves prowl tonight (grows a little each night). */
export function packSizeForNight(day) {
  return Math.min(2 + Math.floor(day / 2), 6);
}
