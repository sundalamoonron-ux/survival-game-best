// World generation for Emberfall: a seeded island of grass, pine forest, ponds and
// boulders, plus the resource nodes the player gathers and the day/night clock that
// drives danger. Nothing here touches the screen; render.js draws what it returns.
import { CONFIG } from './config.js';
import { clamp, distance, mulberry32, randomInt } from './random.js';

export const TILE_GRASS = 0;
export const TILE_FOREST = 1;
export const TILE_WATER = 2;
export const TILE_ROCK = 3;
export const TILE_SAND = 4;

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_TUFT = 'tuft';

/** Build a fresh world from a seed: tiles, resource nodes, spawn point, weather. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const cols = Math.ceil(CONFIG.WORLD_W / CONFIG.TILE);
  const rows = Math.ceil(CONFIG.WORLD_H / CONFIG.TILE);
  const tiles = [];
  // Two smooth noise fields (value noise on a coarse grid, bilinearly blended)
  // decide where the forest grows and where ponds sit.
  const forestField = makeNoiseField(rng, cols, rows, 6, 5);
  const waterField = makeNoiseField(rng, cols, rows, 5, 4);
  for (let y = 0; y < rows; y += 1) {
    const row = [];
    for (let x = 0; x < cols; x += 1) {
      const edge = Math.min(x, cols - 1 - x, y, rows - 1 - y);
      let tile = TILE_GRASS;
      if (waterField[y][x] > 0.62 && edge > 2) tile = TILE_WATER;
      else if (forestField[y][x] > 0.58) tile = TILE_FOREST;
      else if (waterField[y][x] > 0.55 && edge > 1) tile = TILE_SAND;
      else if (rng() < 0.02) tile = TILE_ROCK;
      row.push(tile);
    }
    tiles.push(row);
  }

  const nodes = [];
  const tryPlace = (kind, count, tileOk) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const x = 80 + rng() * (CONFIG.WORLD_W - 160);
      const y = 80 + rng() * (CONFIG.WORLD_H - 160);
      if (!tileOk(tileAt(tiles, x, y))) continue;
      if (nodes.some((n) => distance(n.x, n.y, x, y) < 70)) continue;
      nodes.push({ kind, x, y, hp: kind === KIND_TREE ? CONFIG.TREE_HITS : kind === KIND_ROCK ? CONFIG.ROCK_HITS : 1, maxHp: kind === KIND_TREE ? CONFIG.TREE_HITS : kind === KIND_ROCK ? CONFIG.ROCK_HITS : 1, sway: rng() * Math.PI * 2, id: placed });
      placed += 1;
    }
  };
  tryPlace(KIND_TREE, 46, (t) => t === TILE_FOREST || t === TILE_GRASS);
  tryPlace(KIND_ROCK, 20, (t) => t === TILE_GRASS || t === TILE_ROCK);
  tryPlace(KIND_BUSH, 18, (t) => t === TILE_GRASS || t === TILE_FOREST);
  tryPlace(KIND_TUFT, 22, (t) => t === TILE_GRASS || t === TILE_SAND);

  // Spawn on a grass clearing near the centre, with a few nodes close by.
  const spawn = { x: CONFIG.WORLD_W / 2, y: CONFIG.WORLD_H / 2 };
  nodes.push({ kind: KIND_TREE, x: spawn.x - 120, y: spawn.y - 90, hp: 3, maxHp: 3, sway: 0, id: 900 });
  nodes.push({ kind: KIND_TREE, x: spawn.x + 140, y: spawn.y + 60, hp: 3, maxHp: 3, sway: 1, id: 901 });
  nodes.push({ kind: KIND_BUSH, x: spawn.x + 90, y: spawn.y - 130, hp: 1, maxHp: 1, sway: 2, id: 902 });
  nodes.push({ kind: KIND_ROCK, x: spawn.x - 170, y: spawn.y + 120, hp: 3, maxHp: 3, sway: 0, id: 903 });

  return {
    seed,
    tiles,
    cols,
    rows,
    nodes,
    structures: [],
    day: 1,
    time: 0.06, // just after dawn on day one
    rain: false,
    rainAmount: 0,
    rainedToday: false,
    rng,
  };
}

/** Coarse value-noise field, values roughly 0..1. */
function makeNoiseField(rng, cols, rows, gridW, gridH) {
  const gw = gridW + 1;
  const gh = gridH + 1;
  const grid = [];
  for (let y = 0; y < gh; y += 1) {
    const row = [];
    for (let x = 0; x < gw; x += 1) row.push(rng());
    grid.push(row);
  }
  const field = [];
  for (let y = 0; y < rows; y += 1) {
    const row = [];
    const gy = (y / rows) * gridH;
    const y0 = Math.min(gridH - 1, Math.floor(gy));
    const y1 = Math.min(gridH - 1, y0 + 1);
    const fy = gy - y0;
    for (let x = 0; x < cols; x += 1) {
      const gx = (x / cols) * gridW;
      const x0 = Math.min(gridW - 1, Math.floor(gx));
      const x1 = Math.min(gridW - 1, x0 + 1);
      const fx = gx - x0;
      const top = grid[y0][x0] * (1 - fx) + grid[y0][x1] * fx;
      const bottom = grid[y1][x0] * (1 - fx) + grid[y1][x1] * fx;
      row.push(top * (1 - fy) + bottom * fy);
    }
    field.push(row);
  }
  return field;
}

/** Tile id at a world position; out of bounds reads as grass. */
export function tileAt(tiles, x, y) {
  const col = Math.floor(x / CONFIG.TILE);
  const row = Math.floor(y / CONFIG.TILE);
  if (row < 0 || row >= tiles.length || col < 0 || col >= tiles[0].length) return TILE_GRASS;
  return tiles[row][col];
}

/** True when a world position is walkable (water blocks movement). */
export function isWalkable(world, x, y) {
  if (x < 24 || y < 24 || x > CONFIG.WORLD_W - 24 || y > CONFIG.WORLD_H - 24) return false;
  return tileAt(world.tiles, x, y) !== TILE_WATER;
}

/** Phase name for the current clock: 'day' | 'dusk' | 'night' | 'dawn'. */
export function dayPhase(world) {
  const t = world.time;
  if (t < CONFIG.PHASE_DAY_END) return 'day';
  if (t < CONFIG.PHASE_DUSK_END) return 'dusk';
  if (t < CONFIG.PHASE_NIGHT_END) return 'night';
  return 'dawn';
}

/** 0 = pitch black, 1 = full daylight; drives the lighting overlay. */
export function lightLevel(world) {
  const t = world.time;
  if (t < CONFIG.PHASE_DAY_END) return 1;
  if (t < CONFIG.PHASE_DUSK_END) {
    const f = (t - CONFIG.PHASE_DAY_END) / (CONFIG.PHASE_DUSK_END - CONFIG.PHASE_DAY_END);
    return 1 - f * 0.78;
  }
  if (t < CONFIG.PHASE_NIGHT_END) return 0.22;
  const f = (t - CONFIG.PHASE_NIGHT_END) / (1 - CONFIG.PHASE_NIGHT_END);
  return 0.22 + f * 0.78;
}

/** Advance the clock; returns true when a new day begins. */
export function advanceClock(world, dt, rng) {
  world.time += dt / CONFIG.DAY_SECONDS;
  if (world.time >= 1) {
    world.time -= 1;
    world.day += 1;
    world.rainedToday = false;
    if (rng() < CONFIG.RAIN_CHANCE) {
      world.rain = true;
      world.rainAmount = 0.5 + rng() * 0.5;
    } else {
      world.rain = false;
      world.rainAmount = 0;
    }
    return true;
  }
  // Rain may start mid-day, once per day.
  if (!world.rainedToday && world.time > 0.1 && world.time < 0.5 && rng() < dt * 0.004) {
    world.rain = true;
    world.rainAmount = 0.4 + rng() * 0.5;
    world.rainedToday = true;
  }
  if (world.rain && rng() < dt * 0.01) {
    world.rain = false;
    world.rainAmount = 0;
  }
  return false;
}

/** Nearest living resource node to a point, within maxDist. */
export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const node of world.nodes) {
    if (node.hp <= 0) continue;
    const d = distance(node.x, node.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Nearest built structure to a point, within maxDist. */
export function nearestStructure(world, x, y, maxDist, kind) {
  let best = null;
  let bestD = maxDist;
  for (const s of world.structures) {
    if (kind && s.kind !== kind) continue;
    const d = distance(s.x, s.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/** Is the point warmed by a campfire (or lit torch light is handled by render)? */
export function nearCampfire(world, x, y) {
  return nearestStructure(world, x, y, 190, 'campfire') !== null;
}

/** Count living nodes of a kind (for HUD / win text). */
export function countNodes(world, kind) {
  let n = 0;
  for (const node of world.nodes) if (node.kind === kind && node.hp > 0) n += 1;
  return n;
}

export { clamp, randomInt };
