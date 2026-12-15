# Lichess Time Pressure – panel plugin

Panel plugin of the **Lichess Time Pressure Analyzer** (MIS 233 final project, Fall 2026, developed by Alper Kağan Kaya).
It shows Lichess games on a chessboard with an evaluation chart, and analyses whether the player makes more mistakes when the clock runs low.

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

Run Grafana from the **project root** (`docker compose up -d`), which loads this panel together with the Lichess data source.
The `docker-compose.yaml` in this folder comes from the plugin template and starts a Grafana with this panel only.

## Code map

| Path | What it does |
|---|---|
| `src/module.ts` | Registers the panel and its options |
| `src/constants.ts` | The "Developed by …" credit text |
| `src/data/games.ts` | Turns the data source's rows back into games |
| `src/analysis/` | Winning chances, mistake/blunder detection, time-pressure statistics, verdict text |
| `src/ai/` | AI model: logistic regression (IRLS), features, cross-validation, AUC/log-loss, result text |
| `src/components/LichessPanel.tsx` | Tabs and shared state (selected game and move) |
| `src/components/GameView.tsx` | Board, game picker, navigation, chart |
| `src/components/PressureView.tsx` | Verdict, error rate per clock bucket, worst moves |
| `src/components/ModelView.tsx` | AI model tab: verdict, forest plot, risk curve, validation |
| `src/components/EvalChart.tsx` | SVG evaluation chart (click to jump to a move) |
| `src/components/ChessBoardView.tsx` | react-chessboard wrapper with last-move highlight |
| `tests/` | Playwright e2e tests and saved Lichess games |
