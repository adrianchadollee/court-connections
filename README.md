# Court Connections

A local dashboard for exploring directional NBA teammate passing connections from team tracking stats.

## Run locally

Requires Node.js 18+.

```sh
npm start
```

Open [http://localhost:4173](http://localhost:4173).

## What it does

- **Views**: Explore a selected team's offense (season, last 5/10/20 games, or custom dates) or all opponents vs. a selected defense.
- **Visualizations**: Interactive passing network, pass-volume heatmap, efficiency scatterplot, player involvement breakdown, insights, and sortable pair leaderboard.
- **File import**: Load a `PlayerDashPtPass` JSON file or pair-level CSV (`from,to,passes`, plus optional `assists,fgm,fga,fg2m,fg3m,turnovers`) if live NBA Stats requests are unavailable.

## Test

```sh
npm test
```
