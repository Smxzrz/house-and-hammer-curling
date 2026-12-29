# House & Hammer — Championship Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Smxzrz/house-and-hammer-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Smxzrz/house-and-hammer-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete top-down curling match in the browser: Crimson vs Gold over 4, 6 or
8 ends, eight stones a side, hammer, free-guard zone, hog line and real end
scoring. Play the AI skip (Club / Pro / World Skip) or a friend on one mouse.

## How to play

- **Mouse** — aim the delivery line (the dotted path previews the curl).
- **Hold click (or SPACE), release** — set the weight on the meter:
  guard, draw, hit or peel.
- **Q / E** — out-turn / in-turn handle; the stone curls late as it slows.
- **Hold SPACE, hold mouse, or scrub the mouse** — sweep! Sweeping cuts
  friction and straightens the stone; watch the brush trail polish the ice.
- **P** pause · **R** restart match · **M** mute · **Enter** confirm.

## The curling

- Stones collide with elastic granite physics; hit-and-roll, doubles and
  runbacks all happen naturally.
- The AI skip simulates draws, guards, freezes, takeouts and blanks on a
  cloned sheet and throws the best call, blurred by difficulty.
- Before the sixth stone, a free-zone guard cannot be removed by the
  opponent — violate it and the guard is restored, your stone burned.
- Closest stone scores; every counter closer than the opponent's best counts.
  Blank ends keep the hammer, otherwise it changes hands.
- Synthesised rink audio: stone rumble, broom swish, granite clack, crowd.

## Run it

Static files, no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
# or any static server pointed at game/
```

Screenshot scenes used for the entry dossier: `?shot=cover`, `?shot=sweep`,
`?shot=house`, `?shot=result`.

MIT licensed. All names, art and sounds are original to this game.
