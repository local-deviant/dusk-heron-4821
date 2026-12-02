# COMET RING GRAND PRIX

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/local-deviant/dusk-heron-4821/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/local-deviant/dusk-heron-4821/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racer for make.fun's "Make the best racing game" bounty. Six cars, three laps around the comet-shaped Comet Ring circuit, against five rival drivers who each drive a little differently. Brake early for the hairpin, drift the esses, hit the boost pads, and don't cut the grass.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server. No build step, no network requests: every file the game loads sits under `game/`.

## How to play

- **W / ↑** accelerate, **S / ↓** brake and reverse
- **A D / ← →** steer
- **SPACE** handbrake drift (slide through corners, bank drift points)
- **Enter** start / race again, **P** pause, **R** restart, **M** mute
- Click the START RACE / RACE AGAIN buttons with the mouse

Win by finishing first after 3 laps. Laps only count when every checkpoint is passed in order, so there is no shortcut. Going the wrong way flashes a warning. Off the asphalt the grass drags you down; the cyan boost pads on the straights fire a speed burst.

## The field

| Driver | Style |
| --- | --- |
| VERMILION COMET (you) | Balanced |
| AZURE BOLT | Fastest on the straights |
| GOLDEN WASP | Aggressive overtaker |
| EMERALD VIPER | Steady through corners |
| VIOLET PHANTOM | Slippery, hard to shake |
| IVORY GHOST | Consistent, never rattled |

Rivals rubber-band gently so the pack stays close for the whole race.

## Files

- `game/index.html` — the page and canvas
- `game/src/config.js` — physics, track, scoring, palette
- `game/src/random.js` — seeded RNG (deterministic)
- `game/src/track.js` — the Comet Ring centerline, checkpoints, decor
- `game/src/car.js` — car physics (shared by player and AI)
- `game/src/ai.js` — rival drivers: racing line, skill, rubber-band
- `game/src/race.js` — countdown, laps, positions, timing, collisions
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised WebAudio sounds, no audio files
- `game/src/render.js` — track, cars, particles, HUD, minimap, screens
- `game/src/shots.js` — frozen `?shot=` scenes for the screenshots
- `game/src/main.js` — fixed-step loop and state machine
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Screenshots

`shots.json` lists the four shots (`?shot=start|race|drift|finish&seed=1`), each a real render of this code in a browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=njrtxptt&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
