# stormhaven-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/E29A/stormhaven-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/E29A/stormhaven-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Stormhaven** is a turn-based tactics campaign across floating sky-islands.
You captain the airship *Stormhaven* and its crew of eight heroes against the
Void Armada: nine chapters from the burning Shattered Dock to Admiral Null,
who is unmaking the sky itself.

Bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

![Stormhaven cover](screenshots/1-cover.jpg)
![Crystal Reefs battle](screenshots/2-battle.jpg)
![Vesskar, the sky leviathan](screenshots/3-boss.jpg)

## How it plays

- **Campaign road**: nine authored chapters on a sky-map of floating isles,
  each with its own sky (dawn, aurora, storm, ember, void), story beat,
  objective (rout / slay the boss / reach the lantern / hold the causeway),
  star rating (win · no falls · beat par), gold loot, and a choice of three
  permanent boons after every victory. Deploy any 6 of your 8 heroes;
  progress saves in the browser.
- **Isometric grid tactics**: BFS movement with terrain costs, combat forecast
  (damage, hit %, crit, counterattack), enemy intent bubbles that telegraph
  every foe's plan, and giant boss slam telegraphs you must move out of.
- **8 hero classes, 24 abilities**: Stormblade Captain, Skyarcher, Tidecaller,
  Ironrigger (deploys a sky-turret), Nightwing Rogue, Galeweaver, Bulwark
  Paladin, Beastfriend (calls Skye the sky-wolf) — strikes, arrow rain,
  maelstroms, chain lightning, shoves, snares, shields, rallies, shadow steps.
- **12 foe types, 3 bosses**: harpies, wraiths, cannoneers, broodmothers that
  summon husks, acolytes that mend their allies, lancers, brutes — and Captain
  Morvane, Vesskar the chained sky leviathan, and Admiral Null.
- **10 terrain rules**: pinewood cover, cliff perches, crystal fields,
  cloudbanks, sky bridges, ember vents, lantern shrines, void rifts, ruined
  walls, meadows.
- Potions, undo-move, enemy-phase speed toggle, keyboard play (Tab / 1–3 /
  Space / Esc), synth sound effects with mute, and a help screen.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or hand it in the make.fun way:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Verify the engine (counts, all 24 abilities, full simulated battles on all
nine chapters against the real enemy AI):

```sh
node tools/harness.mjs
```

Plain static files, no dependencies, no network: `game/index.html` plus three
ES modules (`data.js` content, `engine.js` pure tactics rules, `main.js`
canvas art and UI). Screenshots are staged with `?shot=cover|battle|boss|victory`
(see `shots.json`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
