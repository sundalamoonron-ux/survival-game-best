// The player: movement, health / hunger / warmth, inventory, gathering, crafting
// and eating. Every survival pressure in Emberfall flows through this file.
import { CONFIG } from './config.js';
import { clamp, distance } from './random.js';
import { dayPhase, isWalkable, nearCampfire, nearestNode, nearestStructure } from './world.js';

/** Fresh player state at the world's spawn point. */
export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    facing: 1,
    moving: false,
    health: CONFIG.PLAYER_MAX_HEALTH,
    hunger: CONFIG.PLAYER_MAX_HUNGER,
    warmth: CONFIG.PLAYER_MAX_WARMTH,
    wood: 0,
    stone: 0,
    berry: 0,
    fiber: 0,
    meat: 0,
    cookedMeat: 0,
    hasTorch: false,
    hasSpear: false,
    gathered: 0,
    crafted: 0,
    kills: 0,
    swingTimer: 0,
    swingCooldown: 0,
    swingAngle: 0,
    gatherTarget: null,
    gatherProgress: 0,
    hurtFlash: 0,
    eatFlash: 0,
    dead: false,
  };
}

/** Move the player with WASD / arrows, blocked by water and the island edge. */
export function movePlayer(player, world, input, dt) {
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  const len = Math.sqrt(dx * dx + dy * dy);
  player.moving = len > 0;
  if (len > 0) {
    dx /= len;
    dy /= len;
    player.facing = dx !== 0 ? Math.sign(dx) : player.facing;
    const nx = player.x + dx * CONFIG.PLAYER_SPEED * dt;
    const ny = player.y + dy * CONFIG.PLAYER_SPEED * dt;
    if (isWalkable(world, nx, player.y)) player.x = nx;
    if (isWalkable(world, player.x, ny)) player.y = ny;
    player.x = clamp(player.x, 24, CONFIG.WORLD_W - 24);
    player.y = clamp(player.y, 24, CONFIG.WORLD_H - 24);
  }
}

/** Drain hunger and warmth, regenerate or lose health; returns event strings. */
export function updateSurvival(player, world, dt) {
  const events = [];
  const phase = dayPhase(world);
  const night = phase === 'night' || phase === 'dusk';
  let hungerDrain = night ? CONFIG.HUNGER_DRAIN_NIGHT : CONFIG.HUNGER_DRAIN_DAY;
  if (world.rain) hungerDrain += CONFIG.HUNGER_DRAIN_RAIN;
  player.hunger = clamp(player.hunger - hungerDrain * dt, 0, CONFIG.PLAYER_MAX_HUNGER);

  const byFire = nearCampfire(world, player.x, player.y);
  if (night && !byFire) {
    let drain = CONFIG.WARMTH_DRAIN_NIGHT;
    if (world.rain) drain += CONFIG.WARMTH_DRAIN_RAIN;
    if (player.hasTorch) drain *= 0.45;
    player.warmth = clamp(player.warmth - drain * dt, 0, CONFIG.PLAYER_MAX_WARMTH);
  } else if (byFire) {
    player.warmth = clamp(player.warmth + CONFIG.WARMTH_RESTORE_FIRE * dt, 0, CONFIG.PLAYER_MAX_WARMTH);
  } else if (!night) {
    player.warmth = clamp(player.warmth + 2.5 * dt, 0, CONFIG.PLAYER_MAX_WARMTH);
  }

  const fed = player.hunger > 25;
  if (player.hunger <= 0) {
    player.health -= CONFIG.HEALTH_DRAIN_STARVING * dt;
    if (Math.random() < dt * 0.2) events.push('starving');
  } else if (fed && player.warmth > 20) {
    let regen = CONFIG.HEALTH_REGEN_FED;
    if (byFire) regen += CONFIG.HEALTH_REGEN_FIRE;
    player.health = clamp(player.health + regen * dt, 0, CONFIG.PLAYER_MAX_HEALTH);
  }
  if (player.warmth <= 0) {
    player.health -= CONFIG.HEALTH_DRAIN_FREEZING * dt;
    if (Math.random() < dt * 0.2) events.push('freezing');
  }
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
  }
  if (player.hurtFlash > 0) player.hurtFlash -= dt;
  if (player.eatFlash > 0) player.eatFlash -= dt;
  if (player.swingCooldown > 0) player.swingCooldown -= dt;
  if (player.swingTimer > 0) player.swingTimer -= dt;
  return events;
}

/** Eat the best food on hand (cooked meat, then berries, then raw meat). */
export function eatFood(player) {
  if (player.cookedMeat > 0) {
    player.cookedMeat -= 1;
    player.hunger = clamp(player.hunger + CONFIG.COOKED_MEAT_FOOD, 0, CONFIG.PLAYER_MAX_HUNGER);
    player.eatFlash = 0.6;
    return 'Ate roast nightwolf meat (+26 hunger).';
  }
  if (player.berry > 0) {
    player.berry -= 1;
    player.hunger = clamp(player.hunger + CONFIG.BERRY_FOOD, 0, CONFIG.PLAYER_MAX_HUNGER);
    player.eatFlash = 0.6;
    return 'Ate emberberries (+14 hunger).';
  }
  if (player.meat > 0) {
    player.meat -= 1;
    player.hunger = clamp(player.hunger + CONFIG.MEAT_FOOD, 0, CONFIG.PLAYER_MAX_HUNGER);
    player.eatFlash = 0.6;
    return 'Ate raw meat (+10 hunger).';
  }
  return 'Nothing to eat — pick emberberries from the red bushes.';
}

/** Cook raw meat at a nearby campfire (one piece per press). */
export function cookMeat(player, world) {
  if (player.meat <= 0) return 'No raw meat to cook.';
  if (!nearCampfire(world, player.x, player.y)) return 'Stand by a campfire to cook meat.';
  player.meat -= 1;
  player.cookedMeat += 1;
  return 'Cooked nightwolf meat over the fire (+26 hunger when eaten).';
}

/** Can the player afford this recipe? */
export function canCraft(player, key) {
  const r = CONFIG.RECIPES[key];
  if (!r) return false;
  if (key === 'torch' && player.hasTorch) return false;
  if (key === 'spear' && player.hasSpear) return false;
  return player.wood >= r.wood && player.stone >= r.stone && player.fiber >= r.fiber && player.berry >= r.berry;
}

/** Craft a recipe: pay the cost, place the structure or grant the item. */
export function craft(player, world, key) {
  const r = CONFIG.RECIPES[key];
  if (!r) return null;
  if (!canCraft(player, key)) return `Need ${r.wood} wood, ${r.stone} stone, ${r.fiber} fiber for ${r.name}.`;
  player.wood -= r.wood;
  player.stone -= r.stone;
  player.fiber -= r.fiber;
  player.berry -= r.berry;
  player.crafted += 1;
  if (key === 'torch') {
    player.hasTorch = true;
    return 'Crafted a torch — its light keeps nightwolves at bay.';
  }
  if (key === 'spear') {
    player.hasSpear = true;
    return 'Crafted a spear — longer reach, heavier hits.';
  }
  if (key === 'campfire') {
    world.structures.push({ kind: 'campfire', x: player.x + 46 * player.facing, y: player.y + 30, lit: true, flame: 0 });
    return 'Built a campfire — warmth, light and healing.';
  }
  if (key === 'wall') {
    world.structures.push({ kind: 'wall', x: player.x + 52 * player.facing, y: player.y, lit: false, flame: 0 });
    return 'Built a wooden wall — nightwolves cannot pass it.';
  }
  return null;
}

/**
 * Gather or attack with the mouse: click a nearby resource to work it, or swing
 * at the empty ground / a wolf. Returns a message for the log, if any.
 */
export function useAction(player, world, wolves, worldX, worldY) {
  if (player.swingCooldown > 0) return null;
  const angle = Math.atan2(worldY - player.y, worldX - player.x);
  player.swingAngle = angle;
  player.swingTimer = 0.28;
  player.swingCooldown = CONFIG.ATTACK_COOLDOWN;
  const range = player.hasSpear ? CONFIG.SPEAR_RANGE : CONFIG.ATTACK_RANGE;
  const damage = player.hasSpear ? CONFIG.SPEAR_DAMAGE : CONFIG.ATTACK_DAMAGE;

  // Wolves first: a swing that catches one hurts it.
  for (const wolf of wolves) {
    if (wolf.hp <= 0) continue;
    const d = distance(player.x, player.y, wolf.x, wolf.y);
    if (d > range + 26) continue;
    const wAngle = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    let diff = Math.abs(wAngle - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < CONFIG.ATTACK_ARC) {
      wolf.hp -= damage;
      wolf.x += Math.cos(wAngle) * 26;
      wolf.y += Math.sin(wAngle) * 26;
      wolf.hurt = 0.3;
      if (wolf.hp <= 0) {
        player.kills += 1;
        player.meat += CONFIG.WOLF_MEAT;
        return `Nightwolf down! +${CONFIG.WOLF_MEAT} raw meat.`;
      }
      return 'Hit the nightwolf!';
    }
  }

  // Then resources: work the nearest node inside gather range of the click.
  const node = nearestNode(world, worldX, worldY, CONFIG.GATHER_RANGE);
  if (node && distance(player.x, player.y, node.x, node.y) < CONFIG.GATHER_RANGE + 30) {
    node.hp -= 1;
    player.gatherProgress = 1 - node.hp / node.maxHp;
    if (node.hp <= 0) {
      player.gathered += 1;
      if (node.kind === 'tree') {
        player.wood += CONFIG.TREE_WOOD;
        return `Chopped a pine — +${CONFIG.TREE_WOOD} wood.`;
      }
      if (node.kind === 'rock') {
        player.stone += CONFIG.ROCK_STONE;
        return `Mined the boulder — +${CONFIG.ROCK_STONE} stone.`;
      }
      if (node.kind === 'bush') {
        player.berry += CONFIG.BUSH_BERRIES;
        return `Picked emberberries — +${CONFIG.BUSH_BERRIES} berries.`;
      }
      player.fiber += CONFIG.TUFT_FIBER;
      return `Gathered dry grass — +${CONFIG.TUFT_FIBER} fiber.`;
    }
    return node.kind === 'tree' ? 'Chop... (keep clicking the pine)' : node.kind === 'rock' ? 'Chip... (keep clicking the boulder)' : 'Gathering...';
  }
  return null;
}

/** Total items carried, for the HUD. */
export function inventoryCount(player) {
  return player.wood + player.stone + player.berry + player.fiber + player.meat + player.cookedMeat;
}
