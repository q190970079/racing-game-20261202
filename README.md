# Midnight GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/q190970079/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/q190970079/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A neon pseudo-3D night racer in a single canvas. Drive a glowing coupe around a looping segmented circuit under a countdown clock: overtake traffic for points, skim past cars for near-miss combo multipliers, clear checkpoint gantries for +8 seconds, and cross the chequered finish line to complete the lap for +12 seconds. Curves push the car wide, shoulders slow it down, and three crashes end the race. Each lap raises the speed cap and thickens the traffic.

The HUD shows score and combo, the lap counter with a checkpoint progress bar, the countdown timer, remaining lives, a speedometer, distance and overtake count. The game-over screen reports the final score with laps, distance, overtakes and best combo.

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
```

Then open http://localhost:8080 and press Enter to race.

- Steer: Left / Right arrows or A / D (touch: hold the left or right side)
- Accelerate: Up / W or Space
- Brake: Down / S
- Pause: P or Escape

## Build the entry dossier

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`. The screenshots are staged by the game itself (`?shot=title|mid|intense|over&seed=7`, listed in `shots.json`), so every frame is real gameplay from the shipped rules.

---

<sub>Entered on [make.fun](https://make.fun/?ref=k2f0jehz&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
