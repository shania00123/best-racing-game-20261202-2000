# Apex Harbor GP

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/shania00123/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/shania00123/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)
Bounty: https://make.fun/c/best-racing-game-20261202-2000

An original top-down harbour circuit racing game for desktop browsers. It runs offline from static files with no network request.

## Play

Open `game/index.html` in a desktop browser, click **Start Race**, and drive with W/A/S/D or the arrow keys. Space brakes hard. Mouse steering can be toggled with its button.

Complete 3 laps against five rivals. A lap counts only after checkpoints 1, 2 and 3, then crossing the chequered FINISH line. The HUD always shows lap, speed in km/h, position, race time, best lap and a full track map.

## Files

- `game/index.html` - page and controls
- `game/game.js` - track, physics, rivals, HUD and rendering
- `main.ts` - copies `game/` and `screenshots/` to the output directory and writes `dossier.json`
- `vendor/` - make.fun game dossier library copy
- `screenshots/` - browser renders of the game; the first by name is the cover
- `LICENSE` - MIT license

## Originality

Track layout, names, art drawn in code and sounds generated in code are original to this entry.
