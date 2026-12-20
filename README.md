[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/jhonkarl436-max/cinderwing-archipelago-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/jhonkarl436-max/cinderwing-archipelago-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/reward?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Cinderwing Archipelago — Volcano Air Post

Welcome to **Cinderwing Archipelago — Volcano Air Post**, an immersive flight simulation and delivery game set across six islands. Master dynamic atmospheric conditions, manage delicate cargo, and pilot specialized bush aircraft through demanding island postal and rescue operations.

## Features & Gameplay

- **Chase & Cockpit Flight:** Seamlessly toggle between chase view and immersive cockpit perspectives while flying over six islands.
- **48 Sorties Across Eight Chapters:** Tackle ring courses, mail drops, sea rescue winch operations, challenging runway landings in crosswind, precision photo runs, speed races, geographical surveys, and zero-visibility ash-storm flights.
- **Aircraft Fleet & Refits:** Choose from 8 unique aircraft and customize them with 12 specialized refits.
- **Resource & Damage Management:** Make critical strategic decisions regarding fuel load and per-part damage repairs between sorties.
- **Weather, Wind & Gusts:** Battle dynamic winds, thermal updrafts, turbulence, and volcanic ash clouds.
- **Cockpit Instrumentation & HUD:** Features six fully lit analog cockpit gauges alongside a clean altitude, speed, and heading HUD.
- **Procedural Audio:** Atmospheric soundscapes including engine roars, wind rush, and environmental feedback generated procedurally.

## Controls

- **Pitch:** `W` / `S` (or Arrow Keys)
- **Bank:** `A` / `D` (or Arrow Keys)
- **Throttle:** `R` / `F`
- **Boost:** `Shift`
- **Airbrake:** `Space`
- **Gear:** `G`
- **Flaps:** `T`
- **Drop Cargo:** `B`
- **Winch:** `H`
- **Camera:** `C`
- **Pause:** `P`
- **Mute:** `M`

## How to Run

Run the static server using Node.js:

```bash
node serve.ts
```
Then open your browser at:
`http://localhost:8080/index.html`

Alternatively, serve the `game/` directory using any static web server.

## Source File Structure (`game/src/`)

- `data.js`: Defines aircraft statistics, upgrade refits, sortie definitions across the eight chapters, and island waypoint configurations.
- `flight.js`: Core flight dynamics model managing aerodynamics, gravity, lift, drag, throttle response, stall characteristics, and wind/gust physics.
- `main.js`: Application entry point, game loop management, state machine (menu, hangar, sortie brief, active flight, debrief), and event listeners.
- `render.js`: Canvas/WebGL rendering engine handling 3D/pseudo-3D terrain projection, aircraft models, particle effects (smoke, ash, water spray), lighting, and cockpit HUD / gauges.
- `world.js`: Procedural generation and layout manager for the six islands, runways, obstacles, ring gates, drop zones, and dynamic weather states.
