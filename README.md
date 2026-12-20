# ✚ Senja Rescue

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/sura19/flightgame2-entry-v2/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/sura19/flightgame2-entry-v2/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

One sunset sortie over **Pulau Senja** — a volcanic island of pine forest,
a lit runway, a harbour town, a striped lighthouse and a village waiting
for supplies. You fly the red rescue plane through three linked missions
before dark, and your fuel and hull carry across all of them.

**v2** — progress pips and range-label pills on the HUD, a taller lit
cockpit panel with every gauge label inside its dial, celebration bursts
(ring sparks, delivery flare, touchdown smoke), PAPI glidepath lights and
white edge lines on RWY 36, depth-shaded sea, and all four screenshots
restaged mid-sortie with score on the board.

## The sortie

1. **Ring course** — thread 6 golden rings around the coast and the volcano.
   Centred passes score more.
2. **Supply drop** — parachute 2 aid crates into the red-and-white bullseye
   on the village green. The trade wind pushes crates east, so lead your drop.
3. **Precision landing** — put her down gently on **RWY 36** and roll to a
   stop. Remaining fuel and hull become bonus points.

Decisions matter: fuel burns faster at full throttle, a stall drops the
nose, hard arrivals bend the hull, and the sea or a cliff ends the sortie.
Parked on the runway, the ground crew refuels and patches you up — if you
can spare the time.

## Controls

| Key | Action |
| --- | --- |
| `W` / `S` | Throttle up / down |
| `A` / `D` or `←` / `→` | Bank and turn |
| `↑` / `↓` | Climb / descend (or move the mouse) |
| `SPACE` | Drop a supply crate |
| `C` | Chase / cockpit camera (lit gauges inside) |
| `B` | Brake on the ground |
| `P` | Pause · `R` restart · `M` mute |

Take off: full throttle, then `↑` at about 165 km/h. Land slow, wings
level, on the strip — the HUD shows altitude, speed, heading, vertical
speed, throttle, fuel, hull, a compass tape and a target diamond with range.

## Running it

The game is plain static files with no network requests and no libraries.
Serve the `game/` folder with any static file server and open it in a
desktop browser:

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

`main.ts` (Node 22, standard library only) is the hand-in program: it copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`
with the vendored make.fun library. Locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are real renders of the game, reproducible via
`?shot=cover|cockpit|drop|landing` (see `shots.json`).

## Source layout

- `game/src/flight-model.js` — throttle, bank, pitch, stall, fuel, touchdown
- `game/src/terrain.js` — the island height field and landmarks
- `game/src/missions.js` — ring course, drop zone, sortie state
- `game/src/render-world.js` — sunset sky, terrain mesh, runway, rings, crates
- `game/src/aircraft.js` — the rescue plane, chase and cockpit views
- `game/src/hud-instruments.js` — HUD, compass, gauges, screens
- `game/src/camera.js`, `input.js`, `audio.js`, `shots.js`, `main.js`

All art and sound are original and generated in code (WebAudio synthesis,
canvas drawing) — no external assets. MIT licensed.
