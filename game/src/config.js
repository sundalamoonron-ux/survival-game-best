// Emberfall configuration: every tunable number of the survival game lives here,
// so the balance (day length, drain rates, costs) is one file to read and tune.
export const CONFIG = {
  // World and view
  VIEW_W: 1280,
  VIEW_H: 800,
  WORLD_W: 2560,
  WORLD_H: 1920,
  TILE: 64,

  // Player
  PLAYER_SPEED: 230,
  PLAYER_RADIUS: 18,
  PLAYER_MAX_HEALTH: 100,
  PLAYER_MAX_HUNGER: 100,
  PLAYER_MAX_WARMTH: 100,
  GATHER_RANGE: 110,
  ATTACK_RANGE: 84,
  ATTACK_ARC: 1.1,
  ATTACK_COOLDOWN: 0.38,
  ATTACK_DAMAGE: 26,
  SPEAR_DAMAGE: 48,
  SPEAR_RANGE: 108,

  // Survival clock: one full day is 100 seconds of play.
  DAY_SECONDS: 100,
  // Phases of the day clock (0..1): day, dusk, night, dawn.
  PHASE_DAY_END: 0.46,
  PHASE_DUSK_END: 0.56,
  PHASE_NIGHT_END: 0.94,
  DAYS_TO_WIN: 5,

  // Drains per second
  HUNGER_DRAIN_DAY: 0.55,
  HUNGER_DRAIN_NIGHT: 0.8,
  HUNGER_DRAIN_RAIN: 0.25,
  WARMTH_DRAIN_NIGHT: 2.2,
  WARMTH_DRAIN_RAIN: 1.2,
  WARMTH_RESTORE_FIRE: 9,
  HEALTH_REGEN_FED: 1.6,
  HEALTH_REGEN_FIRE: 2.4,
  HEALTH_DRAIN_STARVING: 3.5,
  HEALTH_DRAIN_FREEZING: 4.5,

  // Gathering yields
  TREE_HITS: 3,
  TREE_WOOD: 3,
  ROCK_HITS: 3,
  ROCK_STONE: 3,
  BUSH_BERRIES: 3,
  TUFT_FIBER: 2,

  // Crafting recipes: [wood, stone, fiber, berries]
  RECIPES: {
    campfire: { name: 'Campfire', key: '1', wood: 5, stone: 3, fiber: 0, berry: 0, desc: 'Light + warmth. Heals nearby.' },
    torch: { name: 'Torch', key: '2', wood: 2, stone: 0, fiber: 1, berry: 0, desc: 'Carried light. Wolves keep distance.' },
    wall: { name: 'Wooden Wall', key: '3', wood: 4, stone: 0, fiber: 0, berry: 0, desc: 'Blocks nightwolves.' },
    spear: { name: 'Spear', key: '4', wood: 3, stone: 2, fiber: 0, berry: 0, desc: 'Long reach, heavy hits.' },
  },

  // Wolves
  WOLF_HP: 60,
  WOLF_SPEED: 165,
  WOLF_SPEED_DAY: 90,
  WOLF_BITE: 12,
  WOLF_BITE_COOLDOWN: 1.1,
  WOLF_MEAT: 2,
  WOLF_SPAWN_NIGHT: 3,
  WOLF_TORCH_KEEP_AWAY: 130,

  // Food values
  BERRY_FOOD: 14,
  MEAT_FOOD: 10,
  COOKED_MEAT_FOOD: 26,

  // Weather: rain chance per day roll
  RAIN_CHANCE: 0.35,
};
