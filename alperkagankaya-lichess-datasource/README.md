# Lichess – data source plugin

Data source plugin of the **Lichess Time Pressure Analyzer** (MIS 233 final project, Fall 2026, developed by Alper Kağan Kaya).
It loads a player's computer-analysed games from the public Lichess API and returns one row per move (position, evaluation, clock).

**Full documentation, setup and screenshots: [../README.md](../README.md).**

## Commands

```bash
npm ci              # install dependencies (Node 24.5+, see .nvmrc)
npm run build       # production build into dist/
npm run dev         # rebuild on every change
npm run test:ci     # unit tests (Jest)
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm run e2e         # Playwright e2e tests; needs Grafana running (docker compose up -d in the project root)
```

Run Grafana from the **project root** (`docker compose up -d`), which loads this data source together with the panel.
The `docker-compose.yaml` in this folder comes from the plugin template and starts a Grafana with this data source only.

## Code map

| Path | What it does |
|---|---|
| `src/plugin.json` | Plugin metadata and the data proxy route to Lichess |
| `src/datasource.ts` | `query()` (one request per query) and `testDatasource()` (Save & test) |
| `src/lichess/request.ts` | Request URL and parameters, username check, error messages |
| `src/lichess/parse.ts` | NDJSON → games → one row per move (chess.js replay for FENs) → data frame |
| `src/components/QueryEditor.tsx` | Username, number of games, speed |
| `src/components/ConfigEditor.tsx` | Lichess URL |
| `src/__fixtures__/` | A hand-written game and three real Lichess games for tests |
