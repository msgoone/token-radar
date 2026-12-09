# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/msgoone/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/msgoone/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar — 178 pre-token protocols ranked by implied launch value. It reads a frozen DefiLlama snapshot (758 protocols, 2026-11-14), scores every protocol that could still launch a token by what its launch would be worth (TVL × 0.2138 snapshot-median multiple × damped 7-day growth × age), and writes a 178-row board: all 40 watchlist protocols plus the 138 below-floor protocols that pass the watchlist's own rules (no token, not a versioned release, not a wrapped, staked or bridged product, not an exchange). Every row carries a concrete 5-step farm plan with an explicit cost and time per step. The dashboard is a midnight-radar terminal: a $2.92B hero total, top-5 ranked bars, a sortable, filterable board with a detail view showing the full model breakdown, plus a category donut, fastest growers and watchlist by category.

## Run it

```sh
node main.ts
```

Reads `/input/snapshot.json` and writes `/output/board.json`, `/output/dashboard/` (index.html, app.css, app.js, data.js) and `/output/dossier.json`. Requires Node.js 22.18 or later, standard library only. Deterministic: two runs write identical bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
