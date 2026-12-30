# Golden Hour Granite — Lakeside Championship Curling

![make.fun competition](https://make.fun/badge/best-curling-game-20261228-2125.svg)
![rank](https://make.fun/badge/best-curling-game-20261228-2125/Huntter12/curling-20261230-v2/rank.svg)
![reward](https://make.fun/badge/best-curling-game-20261228-2125/Huntter12/curling-20261230-v2/reward.svg)

Entered in [Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125) on make.fun.

The last light on the lake, eight stones a side, one hammer, no mercy.
Golden Hour Granite is a complete curling game in the browser: a full
championship match against Marisol Vale, a skip who reads the house and
calls her shots out loud, plus a quick match, 2-player hotseat and a
draw-practice mode.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static file server). No network, no build step, no dependencies.

- **Aim** with the mouse; **Q / E** choose in-turn or out-turn.
- **Weight**: hold SPACE or the mouse button and release at draw or hit
  weight — or press a shot call (**1** draw, **2** guard, **3** freeze,
  **4** takeout, **5** double) and throw it as called with Enter.
- **Sweep** while your stone slides: wiggle the mouse and hold SPACE.
  Sweeping melts the pebble, cuts friction and bends the curl late,
  painting a visible brush trail down the sheet.
- **P** pause, **H** help, **M** mute, **R** restart.

## The curling

Real ends, real rules: alternating delivery, closest-stone scoring,
the hammer passing to whoever did not score, blank ends keeping the
hammer, an extra end on a tie, hog-line and back-line removal, and the
free-guard rule — knock an early guard out and the stones are restored
and the shot replayed. Physics is simulated, not scripted: pebbled-ice
friction, curl that grows as the stone slows, equal-mass granite
collisions, and sweeping that measurably carries and bends the stone.
The dotted aim preview, the shot-call solver and Marisol's brain all
run the same simulator, so what you preview is what slides.

## Layout

- `game/` — the playable game (static files, code-drawn art, synth audio)
  - `game/src/config.js` — rink geometry, teams, shot calls
  - `game/src/physics.js` — friction, curl, collisions, scoring, solver
  - `game/src/ai-skip.js` — Marisol's shot selection and reasoning
  - `game/src/render.js` — sunset rink, stones, brush trail, scoreboard
  - `game/src/audio.js` — WebAudio clacks, ice rumble, sunset pad
  - `game/src/main.js` — match flow, input, showcase scenes
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via the kit builder
- `vendor/makefun-game.ts` — the make.fun kit's dossier library, unchanged
- `screenshots/` — real renders of the game (cover first)

MIT licensed. All art, names and sounds are original and code-drawn.
