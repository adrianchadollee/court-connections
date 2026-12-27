# Court Connections

A local browser dashboard for exploring directional teammate passing connections from completed-game NBA team passing aggregates.

## Run locally

Requires Node.js 18 or newer (for built-in `fetch`).

```sh
npm start
```

Open [http://localhost:4173](http://localhost:4173). The selected-team view first requests the NBA Stats `TeamDashPtPass` team table to find the players, then requests `PlayerDashPtPass` for each player to get teammate-pair rows. The pair requests are limited to four concurrent calls, cached in memory for five minutes, and proxied locally to avoid browser CORS restrictions. The game-window picker can use season-to-date, the team's last 5/10/20 games, or a custom date range. Recent-game windows use NBA Stats' `LastNGames` filter, so they follow the selected team's played schedule rather than counting calendar days. NBA Stats is an undocumented/rate-limited public endpoint and may be unavailable or blocked by the current network; failures are shown in the UI rather than silently replaced with fabricated data.

The **All opponents vs. selected team** view requests `TeamDashPtPass` once for each of the other 29 teams, filtered to the selected defense, and uses `CommonAllPlayers` to resolve player IDs to names. Requests are spaced about one second apart to reduce throttling; the completed result is cached for five minutes. This view supports season-to-date and custom date ranges, not team-relative last-N-game filters. It aggregates same-player directed connections across the season window; NBA Stats must respond successfully for every team request or the app reports an error instead of showing a partial league sample.

If the endpoint is unreachable, use **Import data file** to load a raw JSON response from `PlayerDashPtPass` or a pair-level CSV. The importer does not currently normalize raw `TeamDashPtPass` JSON.

## CSV import

Use a pair-level CSV with one directed connection per row. Required headers can be `from` / `to` / `passes`, or the corresponding `pass_from` / `pass_to` / `pass` names. Optional columns are `assists`, `fgm`, `fga`, `fg2m`, `fg3m`, and `turnovers`.

```csv
from,to,passes,assists,fgm,fga,fg2m,fg3m,turnovers
Player A,Player B,120,18,31,49,20,11,0
```

The CSV importer handles quoted CSV fields and expects already joined pair-level rows. A `PlayerDashPtPass` JSON response can be imported directly; the `PassesMade` rows identify the passer (`PLAYER_NAME_LAST_FIRST`), recipient (`PASS_TO`), and outcome fields.

## Metrics and limitations

- **Passes**: the source's aggregated pass count for a directed teammate pair.
- **Assists / pass**: credited assists divided by passes.
- **Shot conversion**: made field goals divided by field-goal attempts recorded after the pass in the source table.
- **Points after pass**: `2 × FG2M + 3 × FG3M`; a descriptive outcome proxy, not causal expected value.
- **Turnovers**: the public `TeamDashPtPass` schema does not expose turnovers by passer-recipient pair. The dashboard does not infer or score them. A CSV can carry a `turnovers` field, but the live NBA Stats source currently reports it as unavailable.

The endpoint provides aggregated pair-level stats, not an event-by-event log of every pass. The current network is therefore a season/date-range aggregation, not a live game map. Opportunity adjustment (minutes, possessions, lineup overlap), pass-level turnover attribution, and validated "good pass" modeling are out of MVP scope until a source reliably exposes those fields. Public endpoint access does not itself grant rights to redistribute or commercialize the data; review the applicable NBA terms before doing so.

Pair metrics also include share of the passer's recorded passes, reverse-direction volume, a two-way balance score (`2 × min(A→B, B→A) ÷ (A→B + B→A)`), and shot attempts per pass. These are descriptive of the selected sample, not player intent or causality. Hovering/focusing a pair cross-highlights it across linked views, and visual marks animate in briefly when rendered (with reduced-motion preferences respected). The opponent view pools each opponent team's pairs against the selected defense; it is still an aggregate of NBA Stats tracking data, not event-by-event pass history.

The dashboard also includes a passer-to-recipient pass-volume heatmap, a pass-volume versus points-per-pass scatterplot, and a player involvement chart comparing passes made with passes received. These describe the same pair-level aggregates. The network shows between 2 and 15 players ranked by total passes made plus received across the full selected sample, defaulting to Top 10, and draws connections between those players. Network lines are white and scale in both thickness (up to 3 px) and opacity across visible pass volumes, emphasizing stronger connections while keeping weaker ones subtle. Its force-style layout pulls more-involved players toward the center and gives stronger passing connections more influence; headshots are loaded from the NBA CDN when player IDs are present, with initials used when IDs are missing or an image cannot load. Headshot node sizes scale dramatically with total involvement to emphasize who handles the most passes. Click a network player to see their passing and receiving totals, rates, shot outcomes, and top connections. The diagram intentionally omits arrowheads to reduce clutter; direction remains available in the pair breakdown and other views. Drag over either scatterplot to zoom into a region; use Reset zoom to restore the full view. The heatmap uses a white-to-orange pass-volume gradient, normalized from the lowest to highest shown connection, and has its own 2–15 player filter, defaulting to Top 8; it can be expanded to show the full selected matrix. Other charts and insights continue to use the full sample. The Insights & Takeaways section summarizes the busiest connection, a volume-qualified points-per-pass leader, a volume-qualified assist-rate leader, and the most involved player. The rate leaders use at least 10 passes and at least 10% of the busiest pair's volume to avoid spotlighting tiny samples. The points-per-pass chart does not establish that a pass caused the resulting shot or points. Turnovers are only shown when explicitly present in imported pair-level data; they are omitted from NBA Stats pair summaries because the public passing feed does not attribute turnovers to individual connections.

The network is an overview rather than a pair-selection control: use the heatmap, scatterplot, or pair leaderboard to select a connection and open its breakdown. This avoids requiring precise clicks on overlapping graph edges.

The pair leaderboard shows the top 10 connections by pass volume by default. Choose Top 25, Top 50, or All to change the row limit, and select any column heading to sort by that field; selecting the active heading reverses the sort direction.

The team-level `TeamDashPtPass` response contains teammate passing pairs. The selected-team view uses those rows to find player IDs, then requests each player's `PlayerDashPtPass` table for named directed edges. The opponent view uses the team endpoint's `PassesMade` rows directly, resolving names through the season's `CommonAllPlayers` directory.

## Test

```sh
npm test
```
