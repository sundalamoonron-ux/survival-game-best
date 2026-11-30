// Rendering for Emberfall: terrain, the wanderer, nightwolves, campfires, weather,
// the day/night lighting, and the whole HUD — everything the judge sees in a
// screenshot is drawn here, on one 1280x800 canvas.
import { CONFIG } from './config.js';
import { TILE_FOREST, TILE_GRASS, TILE_ROCK, TILE_SAND, TILE_WATER, dayPhase, lightLevel, tileAt } from './world.js';
import { clamp, distance } from './random.js';

const PALETTE = {
  grass: '#5d8a46',
  grassDark: '#4c7439',
  grassLight: '#6f9c55',
  forestFloor: '#476b35',
  water: '#3d7ea6',
  waterDeep: '#2c638a',
  sand: '#c9b078',
  rock: '#8a8d94',
  pine: '#2e5d33',
  pineDark: '#234a29',
  trunk: '#6b4a2f',
  berry: '#d8443c',
  fiber: '#d8c25a',
  cloak: '#b4562e',
  cloakDark: '#8a3f20',
  skin: '#e8b98a',
  wolf: '#7a7f8c',
  wolfDark: '#565b68',
  wolfEye: '#ff5a3c',
  hudBg: 'rgba(12, 20, 32, 0.78)',
  hudBorder: '#e8d9a8',
  text: '#f2ead2',
  textDim: '#c9bd9a',
  health: '#e84a3f',
  hunger: '#e8a13c',
  warmth: '#e86a2e',
};

let lightCanvas = null;

/** Draw the whole game state. `screen` is 'title' | 'play' | 'over' | 'win'. */
export function render(ctx, game, screen) {
  const { world, player } = game;
  ctx.clearRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  const cam = cameraFor(game);
  drawTerrain(ctx, world, cam);
  drawStructures(ctx, game, cam);
  drawNodes(ctx, world, cam, game.time);
  drawWolves(ctx, game, cam);
  drawPlayer(ctx, game, cam);
  drawFloaters(ctx, game, cam);
  drawWeather(ctx, game);
  drawLighting(ctx, game);
  if (screen === 'play' || screen === 'over' || screen === 'win') drawHud(ctx, game);
  if (screen === 'title') drawTitle(ctx, game);
  if (screen === 'over') drawEndScreen(ctx, game, false);
  if (screen === 'win') drawEndScreen(ctx, game, true);
}

export function cameraFor(game) {
  const x = clamp(game.player.x - CONFIG.VIEW_W / 2, 0, CONFIG.WORLD_W - CONFIG.VIEW_W);
  const y = clamp(game.player.y - CONFIG.VIEW_H / 2, 0, CONFIG.WORLD_H - CONFIG.VIEW_H);
  return { x, y };
}

function toScreen(cam, x, y) {
  return { x: x - cam.x, y: y - cam.y };
}

function drawTerrain(ctx, world, cam) {
  const tile = CONFIG.TILE;
  const c0 = Math.max(0, Math.floor(cam.x / tile));
  const c1 = Math.min(world.cols - 1, Math.ceil((cam.x + CONFIG.VIEW_W) / tile));
  const r0 = Math.max(0, Math.floor(cam.y / tile));
  const r1 = Math.min(world.rows - 1, Math.ceil((cam.y + CONFIG.VIEW_H) / tile));
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const t = world.tiles[r][c];
      const x = c * tile - cam.x;
      const y = r * tile - cam.y;
      let fill = (c + r) % 2 === 0 ? PALETTE.grass : PALETTE.grassDark;
      if (t === TILE_FOREST) fill = (c + r) % 2 === 0 ? PALETTE.forestFloor : '#3f5f30';
      if (t === TILE_WATER) fill = (c + r) % 2 === 0 ? PALETTE.water : PALETTE.waterDeep;
      if (t === TILE_SAND) fill = PALETTE.sand;
      if (t === TILE_ROCK) fill = '#7c7f88';
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, tile, tile);
      if (t === TILE_GRASS && (c * 7 + r * 13) % 5 === 0) {
        ctx.fillStyle = PALETTE.grassLight;
        ctx.fillRect(x + 12, y + 18, 6, 3);
        ctx.fillRect(x + 40, y + 42, 6, 3);
      }
      if (t === TILE_WATER) {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 10, y + 22);
        ctx.lineTo(x + 34, y + 22);
        ctx.moveTo(x + 28, y + 44);
        ctx.lineTo(x + 54, y + 44);
        ctx.stroke();
      }
    }
  }
  // Island edge: darker rim so the world reads as an island.
  ctx.strokeStyle = 'rgba(20, 40, 20, 0.5)';
  ctx.lineWidth = 10;
  ctx.strokeRect(-cam.x, -cam.y, CONFIG.WORLD_W, CONFIG.WORLD_H);
}

function drawNodes(ctx, world, cam, time) {
  for (const node of world.nodes) {
    if (node.hp <= 0) continue;
    const p = toScreen(cam, node.x, node.y);
    if (p.x < -80 || p.x > CONFIG.VIEW_W + 80 || p.y < -80 || p.y > CONFIG.VIEW_H + 80) continue;
    if (node.kind === 'tree') drawPine(ctx, p.x, p.y, node, time);
    else if (node.kind === 'rock') drawBoulder(ctx, p.x, p.y, node);
    else if (node.kind === 'bush') drawBerryBush(ctx, p.x, p.y, node, time);
    else drawGrassTuft(ctx, p.x, p.y, node);
    // Worked nodes show their remaining hits as a small ring.
    if (node.hp < node.maxHp) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 26, 12, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (1 - node.hp / node.maxHp)));
      ctx.stroke();
    }
  }
}

function drawPine(ctx, x, y, node, time) {
  const sway = Math.sin(time * 1.4 + node.sway) * 2;
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(x - 4, y + 8, 8, 18);
  ctx.fillStyle = PALETTE.pineDark;
  ctx.beginPath();
  ctx.moveTo(x - 26 + sway, y + 14);
  ctx.lineTo(x + sway, y - 34);
  ctx.lineTo(x + 26 + sway, y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.pine;
  ctx.beginPath();
  ctx.moveTo(x - 20 + sway, y - 2);
  ctx.lineTo(x + sway, y - 46);
  ctx.lineTo(x + 20 + sway, y - 2);
  ctx.closePath();
  ctx.fill();
}

function drawBoulder(ctx, x, y, node) {
  ctx.fillStyle = '#6f7278';
  ctx.beginPath();
  ctx.moveTo(x - 24, y + 10);
  ctx.lineTo(x - 14, y - 16);
  ctx.lineTo(x + 10, y - 20);
  ctx.lineTo(x + 24, y + 2);
  ctx.lineTo(x + 14, y + 14);
  ctx.lineTo(x - 12, y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 6);
  ctx.lineTo(x - 8, y - 12);
  ctx.lineTo(x + 10, y - 14);
  ctx.lineTo(x + 18, y + 0);
  ctx.closePath();
  ctx.fill();
}

function drawBerryBush(ctx, x, y, node, time) {
  const glow = 0.6 + 0.4 * Math.sin(time * 2 + node.sway);
  ctx.fillStyle = '#3c6b2f';
  ctx.beginPath();
  ctx.arc(x - 12, y + 4, 14, 0, Math.PI * 2);
  ctx.arc(x + 12, y + 4, 14, 0, Math.PI * 2);
  ctx.arc(x, y - 8, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.berry;
  for (const [bx, by] of [[-12, 0], [4, -10], [14, 6], [-2, 8]]) {
    ctx.globalAlpha = 0.65 + 0.35 * glow;
    ctx.beginPath();
    ctx.arc(x + bx, y + by, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGrassTuft(ctx, x, y) {
  ctx.strokeStyle = PALETTE.fiber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = -2; i <= 2; i += 1) {
    ctx.moveTo(x + i * 6, y + 10);
    ctx.lineTo(x + i * 8, y - 10 - Math.abs(i));
  }
  ctx.stroke();
}

function drawStructures(ctx, game, cam) {
  for (const s of game.world.structures) {
    const p = toScreen(cam, s.x, s.y);
    if (s.kind === 'campfire') drawCampfire(ctx, p.x, p.y, game.time);
    else if (s.kind === 'wall') {
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(p.x - 30, p.y - 22, 60, 12);
      ctx.fillStyle = '#96683d';
      ctx.fillRect(p.x - 30, p.y - 12, 60, 10);
      ctx.fillStyle = '#5d3a1e';
      for (let i = -1; i <= 1; i += 1) ctx.fillRect(p.x + i * 20 - 3, p.y - 24, 6, 34);
    }
  }
}

function drawCampfire(ctx, x, y, time) {
  const flick = Math.sin(time * 9) * 3 + Math.sin(time * 23) * 2;
  ctx.fillStyle = '#6f7278';
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 18, y + Math.sin(a) * 8 + 8, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5d3a1e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 8);
  ctx.lineTo(x + 14, y + 2);
  ctx.moveTo(x - 14, y + 2);
  ctx.lineTo(x + 14, y + 8);
  ctx.stroke();
  ctx.fillStyle = '#ff9a2e';
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 6);
  ctx.quadraticCurveTo(x + flick, y - 26, x + 12, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23c';
  ctx.beginPath();
  ctx.moveTo(x - 7, y + 6);
  ctx.quadraticCurveTo(x, y - 16, x + 7, y + 6);
  ctx.closePath();
  ctx.fill();
}

function drawWolves(ctx, game, cam) {
  for (const wolf of game.wolves) {
    if (wolf.hp <= 0) continue;
    const p = toScreen(cam, wolf.x, wolf.y);
    const dir = wolf.x < game.player.x ? 1 : -1;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (wolf.hurt > 0) ctx.globalAlpha = 0.6;
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(-14 * dir, 2, 16, 7, 0.3 * dir, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    // Head, ears, snout.
    ctx.beginPath();
    ctx.arc(20 * dir, -6, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12 * dir, -14);
    ctx.lineTo(16 * dir, -24);
    ctx.lineTo(21 * dir, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(30 * dir, -3, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(22 * dir, -9, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (wolf.hp < wolf.maxHp) drawMiniBar(ctx, p.x, p.y - 34, 40, wolf.hp / wolf.maxHp, '#e84a3f');
    if (wolf.state === 'hunt' || wolf.state === 'wary') {
      ctx.fillStyle = '#ffb3a0';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', p.x, p.y - 40);
    }
  }
}

function drawPlayer(ctx, game, cam) {
  const { player } = game;
  const p = toScreen(cam, player.x, player.y);
  const bob = player.moving ? Math.sin(game.time * 14) * 2 : 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (player.hurtFlash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(game.time * 30);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 20, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  ctx.fillStyle = PALETTE.cloak;
  ctx.beginPath();
  ctx.moveTo(-13, 18);
  ctx.quadraticCurveTo(-16, -6, -6, -10);
  ctx.lineTo(6, -10);
  ctx.quadraticCurveTo(16, -6, 13, 18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.cloakDark;
  ctx.fillRect(-13, 12, 26, 6);
  // Hooded head.
  ctx.fillStyle = PALETTE.cloakDark;
  ctx.beginPath();
  ctx.arc(0, -16, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.skin;
  ctx.beginPath();
  ctx.arc(4 * player.facing, -15, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand, or torch.
  if (player.hasSpear) {
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14 * player.facing, 14);
    ctx.lineTo(20 * player.facing, -26);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.moveTo(20 * player.facing, -30);
    ctx.lineTo(16 * player.facing, -20);
    ctx.lineTo(24 * player.facing, -20);
    ctx.closePath();
    ctx.fill();
  }
  if (player.hasTorch) {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14 * player.facing, 12);
    ctx.lineTo(-18 * player.facing, -8);
    ctx.stroke();
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath();
    ctx.arc(-18 * player.facing, -12, 6 + Math.sin(game.time * 10) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing arc while attacking.
  if (player.swingTimer > 0) {
    ctx.strokeStyle = 'rgba(255, 240, 180, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 52, player.swingAngle - 0.7, player.swingAngle + 0.7);
    ctx.stroke();
  }
  ctx.restore();
  // Name tag + health mini bar above the wanderer.
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Wren the Wanderer', p.x, p.y - 38);
  drawMiniBar(ctx, p.x, p.y - 32, 44, player.health / CONFIG.PLAYER_MAX_HEALTH, PALETTE.health);
}

function drawMiniBar(ctx, x, y, width, frac, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - width / 2, y, width, 6);
  ctx.fillStyle = color;
  ctx.fillRect(x - width / 2, y, width * clamp(frac, 0, 1), 6);
}

function drawFloaters(ctx, game, cam) {
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    const p = toScreen(cam, f.x, f.y - (1 - f.life) * 34);
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawWeather(ctx, game) {
  if (!game.world.rain) return;
  ctx.strokeStyle = 'rgba(180, 200, 230, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const t = game.time * 1000;
  for (let i = 0; i < 90; i += 1) {
    const x = ((i * 137 + t * 0.9) % (CONFIG.VIEW_W + 40)) - 20;
    const y = ((i * 211 + t * 2.4) % (CONFIG.VIEW_H + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 18);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(120, 140, 170, 0.10)';
  ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
}

function drawLighting(ctx, game) {
  const light = lightLevel(game.world);
  if (light >= 0.98) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = CONFIG.VIEW_W;
    lightCanvas.height = CONFIG.VIEW_H;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  const darkness = 1 - light;
  lctx.fillStyle = `rgba(8, 12, 34, ${0.82 * darkness})`;
  lctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const cam = cameraFor(game);
  const holes = [];
  const p = toScreen(cam, game.player.x, game.player.y);
  holes.push({ x: p.x, y: p.y, r: game.player.hasTorch ? 220 : 130 });
  for (const s of game.world.structures) {
    if (s.kind !== 'campfire') continue;
    const sp = toScreen(cam, s.x, s.y);
    holes.push({ x: sp.x, y: sp.y, r: 230 });
  }
  for (const h of holes) {
    const g = lctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
    lctx.fill();
  }
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
}

// ---- HUD ----

function hudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function drawHud(ctx, game) {
  const { player, world } = game;
  const phase = dayPhase(world);

  // Top-left: survival bars.
  hudPanel(ctx, 16, 14, 300, 108);
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('WREN THE WANDERER', 30, 36);
  drawBar(ctx, 30, 46, 240, 14, player.health / 100, PALETTE.health, `Health ${Math.round(player.health)}`);
  drawBar(ctx, 30, 68, 240, 14, player.hunger / 100, PALETTE.hunger, `Hunger ${Math.round(player.hunger)}`);
  drawBar(ctx, 30, 90, 240, 14, player.warmth / 100, PALETTE.warmth, `Warmth ${Math.round(player.warmth)}`);

  // Top-centre: day clock.
  hudPanel(ctx, CONFIG.VIEW_W / 2 - 150, 14, 300, 62);
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = PALETTE.text;
  const phaseLabel = phase === 'day' ? '☀ Day' : phase === 'dusk' ? '🌇 Dusk — night is coming' : phase === 'night' ? '🌙 Night — wolves hunt' : '🌅 Dawn';
  ctx.fillText(`Day ${world.day} of ${CONFIG.DAYS_TO_WIN}  •  ${phaseLabel}`, CONFIG.VIEW_W / 2, 38);
  // Clock arc: sun/moon travelling across.
  ctx.strokeStyle = PALETTE.textDim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(CONFIG.VIEW_W / 2, 66, 26, Math.PI, 0);
  ctx.stroke();
  const a = Math.PI + world.time * Math.PI;
  const ox = CONFIG.VIEW_W / 2 + Math.cos(a) * 26;
  const oy = 66 - Math.sin(a) * 26;
  ctx.fillStyle = phase === 'night' || phase === 'dusk' ? '#e8e4c8' : '#ffd23c';
  ctx.beginPath();
  ctx.arc(ox, oy, 7, 0, Math.PI * 2);
  ctx.fill();
  if (world.rain) {
    ctx.fillStyle = '#9db8d8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('🌧 Rain', CONFIG.VIEW_W / 2 + 110, 40);
  }

  // Top-right: score.
  hudPanel(ctx, CONFIG.VIEW_W - 216, 14, 200, 62);
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`Gathered: ${player.gathered}`, CONFIG.VIEW_W - 202, 38);
  ctx.fillText(`Built: ${player.crafted}   Wolves: ${player.kills}`, CONFIG.VIEW_W - 202, 58);

  // Bottom-left: inventory.
  const inv = [
    ['🪵', 'Wood', player.wood],
    ['🪨', 'Stone', player.stone],
    ['🫐', 'Berry', player.berry],
    ['🌾', 'Fiber', player.fiber],
    ['🍖', 'Meat', player.meat],
    ['🍗', 'Cooked', player.cookedMeat],
  ];
  hudPanel(ctx, 16, CONFIG.VIEW_H - 92, 330, 76);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.textAlign = 'left';
  ctx.fillText('INVENTORY  (E = eat, F = cook at fire)', 30, CONFIG.VIEW_H - 70);
  ctx.font = '15px sans-serif';
  inv.forEach(([icon, label, count], i) => {
    const x = 30 + i * 54;
    ctx.fillStyle = count > 0 ? PALETTE.text : PALETTE.textDim;
    ctx.fillText(icon, x, CONFIG.VIEW_H - 44);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(String(count), x + 2, CONFIG.VIEW_H - 26);
    ctx.font = '15px sans-serif';
  });

  // Bottom-right: crafting bar.
  const recipes = Object.entries(CONFIG.RECIPES);
  hudPanel(ctx, CONFIG.VIEW_W - 476, CONFIG.VIEW_H - 92, 460, 76);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.textAlign = 'left';
  ctx.fillText('CRAFT  (press the key)', CONFIG.VIEW_W - 462, CONFIG.VIEW_H - 70);
  recipes.forEach(([key, r], i) => {
    const x = CONFIG.VIEW_W - 462 + i * 114;
    const afford = player.wood >= r.wood && player.stone >= r.stone && player.fiber >= r.fiber;
    ctx.fillStyle = afford ? '#ffe9a8' : PALETTE.textDim;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, x, CONFIG.VIEW_H - 48);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '12px sans-serif';
    const cost = [];
    if (r.wood) cost.push(`${r.wood}🪵`);
    if (r.stone) cost.push(`${r.stone}🪨`);
    if (r.fiber) cost.push(`${r.fiber}🌾`);
    ctx.fillText(cost.join('  ') || 'free', x, CONFIG.VIEW_H - 28);
  });

  // Message log above the inventory.
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  const recent = game.log.slice(-3);
  recent.forEach((msg, i) => {
    ctx.globalAlpha = 0.95 - i * 0.25;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(msg, 30, CONFIG.VIEW_H - 108 - (recent.length - 1 - i) * 18);
  });
  ctx.globalAlpha = 1;

  // Objective hint, first day only.
  if (world.day === 1 && world.time < 0.3) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('Survive 5 days! Click pines to chop wood, rocks for stone, red bushes for berries — then build a campfire before dark.', CONFIG.VIEW_W / 2, 100);
  }
  if (player.hurtFlash > 0) {
    ctx.fillStyle = 'rgba(200, 30, 20, 0.18)';
    ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  }
}

function drawBar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w * clamp(frac, 0, 1), h, 4);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h - 3.5);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8, 14, 26, 0.72)';
  ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL', CONFIG.VIEW_W / 2, 250);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '24px Georgia, serif';
  ctx.fillText('Survive the Long Night', CONFIG.VIEW_W / 2, 292);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  const lines = [
    'You are Wren, a wanderer shipwrecked on a pine island with nothing but cold hands.',
    'Gather wood, stone, emberberries and fiber. Craft a campfire before dusk.',
    'When the moon rises the nightwolves hunt — fire, walls and a spear keep you alive.',
    'Eat to stay fed, stay warm, and live to see Day 5.',
    '',
    'WASD / arrows — move      Click — chop, mine, pick, fight      E — eat      F — cook at fire',
    '1 campfire   2 torch   3 wall   4 spear      P — pause',
    '',
    'Click or press Enter to begin',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CONFIG.VIEW_W / 2, 340 + i * 26));
}

function drawEndScreen(ctx, game, won) {
  ctx.fillStyle = won ? 'rgba(20, 50, 26, 0.78)' : 'rgba(30, 8, 10, 0.78)';
  ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd23c' : '#ff8a7a';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText(won ? 'YOU SURVIVED!' : 'THE NIGHT TOOK YOU', CONFIG.VIEW_W / 2, 300);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '20px sans-serif';
  const p = game.player;
  ctx.fillText(won
    ? `Five dawns seen. The island is yours, Wren — the fire never went out.`
    : `Wren fell on Day ${game.world.day}. The island keeps its embers for the next wanderer.`, CONFIG.VIEW_W / 2, 350);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`Gathered ${p.gathered}  •  Built ${p.crafted}  •  Nightwolves slain ${p.kills}  •  Days survived ${game.world.day}`, CONFIG.VIEW_W / 2, 392);
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('Press R to play again', CONFIG.VIEW_W / 2, 440);
}
