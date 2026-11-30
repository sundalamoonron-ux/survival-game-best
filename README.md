[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/sundalamoonron-ux/survival-game-best/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/sundalamoonron-ux/survival-game-best/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

# Emberfall — Survive the Long Night

A complete, original 2D survival game built for [make.fun's "Make the best survival game" bounty](https://make.fun/c/best-survival-game-20261130-2200) ($100, 50 places paid).

You are Wren, a wanderer shipwrecked on a pine island with nothing but cold hands. Gather wood, stone, emberberries and fiber, craft a campfire before dusk, and live to see Day 5 — because when the moon rises, the nightwolves hunt.

## How to play

- **WASD / arrows** — move
- **Click** — chop pines, mine boulders, pick emberberries, gather fiber, fight nightwolves
- **E** — eat (cooked meat, then berries, then raw meat)
- **F** — cook raw meat at a campfire
- **1** campfire (5 wood + 3 stone) · **2** torch (2 wood + 1 fiber) · **3** wooden wall (4 wood) · **4** spear (3 wood + 2 stone)
- **P** — pause · **R** — restart after game over / win

## The survival loop

- **Day:** gather and build. Hunger drains slowly; the sun is safe.
- **Dusk:** the light dies. Get to your fire.
- **Night:** nightwolves spawn at the island's edge and hunt you. Campfire light holds them at the edge, a torch keeps them wary, walls block them, a spear ends them. Cold drains your warmth away from fire; starvation drains your health.
- **Dawn:** the pack retreats. Eat, heal by the fire, and do it again — survive 5 days to win.

Rain sometimes sweeps the island, draining hunger and warmth faster. Cooked nightwolf meat is the best food there is.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files (HTML + ES modules + canvas, procedural WebAudio sounds). `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored `vendor/makefun-game.ts`.

## Screenshots

The four screenshots in `screenshots/` are real renders of this game's own code, staged by `game/src/shots.js` — each scene plays the simulation forward with a scripted autopilot (gathering, crafting, fighting) and freezes the frame:

1. `1-day.jpg` — Day 2 morning: base built, packs full, a nightwolf at the tree line
2. `2-night.jpg` — Night 2: campfire and torch light against the dark, three wolves closing in
3. `3-build.jpg` — Day 3: a walled camp with two campfires
4. `4-storm.jpg` — Rainy dusk: spear out, a nightwolf mid-lunge

## Structure

- `game/src/config.js` — every tunable number (balance)
- `game/src/random.js` — seeded RNG, so the island is reproducible
- `game/src/world.js` — island generation, day/night clock, weather
- `game/src/player.js` — movement, health/hunger/warmth, inventory, gathering, crafting
- `game/src/enemies.js` — nightwolf pack AI
- `game/src/render.js` — canvas drawing, lighting, weather, HUD
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — procedural WebAudio sounds (no audio files)
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/game.js` — game state + the single simulation step
- `game/src/main.js` — canvas wiring + game loop
