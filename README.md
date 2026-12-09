# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/msgoone/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/msgoone/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar — 40 pre-token protocols ranked by implied launch value. It reads a frozen DefiLlama snapshot (758 protocols, 2026-11-14), scores every protocol that records no token by what its launch would be worth (TVL × sector multiple × 7-day growth × age), and writes a 150-row board: all 40 watchlist protocols plus the 110 highest-implied pre-token protocols outside it. Every row carries a concrete 5-step farm plan with costs and time. The dashboard is a midnight-radar terminal: a $28.01B hero total, top-5 ranked bars, a category donut, fastest growers, watchlist by category, and a sortable, filterable board with a detail view showing the full model breakdown.

## Run it

```sh
node main.ts
```

Reads `/input/snapshot.json` and writes `/output/board.json`, `/output/dashboard/` (index.html, app.css, app.js, data.js) and `/output/dossier.json`. Requires Node.js 22.18 or later, standard library only. Deterministic: two runs write identical bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
