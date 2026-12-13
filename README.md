# Ridgefall

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/asmauljp/ridgefall-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/asmauljp/ridgefall-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Built for the [make.fun bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

**Ridgefall** is a turn-based tactics game: five defenders hold a mountain
pass against raider bands across a three-map campaign — rout them at Ember
Village, hold the bridge at Ridgefall, then break the Warlord in the taken
keep. Between maps you choose a boon that reshapes your party.

Units act one at a time in Speed order, always visible in the turn strip at
the top of the screen. Every strike is previewed first: the forecast panel
shows damage, hit chance, and the counterattack you will eat — and when a
shot misses, the game tells you why ("MISS — forest cover!").

## The defenders

- **Warden** — tower shield; adjacent allies gain +2 defense (Shieldwall).
- **Longbow** — range 2–3; +15% hit from a hill (High Ground).
- **Pyre Mage** — magic ignores armor and splashes beside the target (Emberfall).
- **Mender** — heals an ally for 10 at range 1–2; never attacks.
- **Rider** — Move 7; +4 damage after charging 4+ tiles (Charge).

Terrain matters: forests grant +20% evade, hills extend ranged reach,
villages and forts heal, and the river can only be crossed at the bridge.

## How to play

- Click a blue tile to move the active unit; red tiles are its strike ring.
- Click a raider in range to see the damage forecast; click again (or
  Enter) to confirm, Esc to cancel.
- Arrow keys / WASD move the cursor, Enter confirms, E ends the unit's
  turn, Tab jumps to the next defender, M toggles sound, P pauses.
- Fallen defenders return on the next map at half health. If everyone
  falls, the pass falls — retry the map.

## Running locally

```sh
node serve.ts        # serves game/ at http://localhost:8080
node main.ts         # builds the entry into $MAKEFUN_OUTPUT_DIR (or /output)
```

The game is plain canvas + ES modules with synthesized WebAudio sound —
no build step, no assets, no network requests. Deterministic screenshot
states live at `?shot=battle&seed=7`, `?shot=village&seed=12`,
`?shot=keep&seed=21`, and `?shot=boon&seed=7`.
