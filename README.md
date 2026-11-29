# Spanworks

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/wflht1987-dev/spanworks/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/wflht1987-dev/spanworks/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Spanworks is a bridge-building physics sandbox and a make.fun bounty entry: "Make the best physics sandbox game". Build a bridge from wooden beams, ropes and pins across the river, then drive a little car over it. A bridge that holds earns points from the budget left over; a bridge that snaps drops the car in the water. Three levels widen the gap and weigh the car down, and a free-build mode lets the player try wilder structures with no score at stake.

## Run it

```sh
node serve.ts
# open http://localhost:8080 in a desktop browser
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

## How to play

- **Beam**: drag between two points to place a wooden beam. Endpoints snap to joints and to the metal anchor sockets on the banks. A beam needs at least one end attached to something that already exists.
- **Rope**: drag to hang a rope. Ropes only pull, never push, and they snap when stretched too far.
- **Pin**: click a joint that sits on bank rock to nail it down. Pinned joints never move.
- **Erase / Undo**: take a piece away (erase gives no refund; undo refunds it in full).
- **Test**: spawn the car and watch it drive across. If it reaches the far bank, the level is passed — the score is 500 plus twice the budget left over, with up to three stars for a cheap bridge. If the bridge snaps or the car falls in the river, keep building and try again.
- Beams blush red as the load strains them: a red beam is a warning, not decoration.

## Levels

1. **小溪** — a 300 px gap, a light car, ¥560 of materials.
2. **峡谷** — a 460 px gap, a heavier car, ¥850.
3. **大江** — a 600 px gap, a heavy truck, ¥1150.
4. **自由搭建** — a 520 px gap and ¥2000, no score, just build.

Physics runs on a vendored copy of matter-js. The game is plain static files under `game/` and plays fully offline in a desktop browser.
