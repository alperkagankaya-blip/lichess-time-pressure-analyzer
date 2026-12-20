# Lichess Time Pressure Analyzer – Grafana plugins

**MIS 233.01 Advanced Web Development – Final Project, Fall 2026**
**Developed by Alper Kağan Kaya** (individual project, group of one)  
**Repository:** <https://github.com/alperkagankaya-blip/lichess-time-pressure-analyzer>  
**Demo video:** <https://youtu.be/B3QBkWd5HVQ>

Two Grafana plugins that answer one question about a chess player:

> **Does the player make more mistakes when the clock runs low?**

- **Lichess data source plugin** loads a player's computer-analysed games from the public Lichess API and turns every move into a table row: move number, position (FEN), engine evaluation and remaining clock time.
- **Lichess Time Pressure panel plugin** shows each game on a chessboard with an evaluation chart. It detects mistakes and blunders on its own, and measures across all loaded games whether the error rate goes up as the clock runs down.
- **An AI model inside the panel**: a logistic regression, trained in the browser on the loaded games, separates the effect of the clock from the effect of the position (stage of the game, how clearly one side is ahead, how complex the position is).

The panel shows **"Developed by Alper Kağan Kaya, Fall 2026"** at the bottom of every view, including when there is no data or an error.

![Game view: board, evaluation chart, clock line and developer credit](docs/screenshots/board-and-chart.png)

---

## Contents

1. [Features](#features)
2. [Quick start](#quick-start)
3. [Using the dashboard](#using-the-dashboard)
4. [How it works](#how-it-works)
5. [The time-pressure analysis](#the-time-pressure-analysis)
6. [The AI model](#the-ai-model)
7. [How it was built](#how-it-was-built)
8. [Tests](#tests)
9. [Project structure](#project-structure)
10. [Troubleshooting](#troubleshooting)
11. [Bonus points claimed](#bonus-points-claimed)
12. [Credits](#credits)

---

## Features

### Data source plugin (`alperkagankaya-lichess-datasource`)

| Feature | Details |
|---|---|
| REST API | `GET /api/games/user/{username}` from lichess.org, NDJSON format, with evaluations, clocks and openings |
| Query editor | **Username**, **number of games** (1–100) and **speed** (bullet / blitz / rapid / all) |
| Table output | One row per move with 18 columns, including `ply`, `san`, `fen`, `eval`, `mate`, `clock`, `isPlayerMove` and `judgment` |
| Positions | Lichess only sends the moves (`e4 e5 Nf3 …`). The plugin replays every game with chess.js to get the FEN of each position. |
| Error handling | Clear messages for an unknown user (404), the rate limit (429) and an unreachable Lichess (502/503/504/network) |
| Settings page | Lichess URL (defaults to `https://lichess.org`) and a working **Save & test** button |
| Data proxy | Requests go through Grafana's server (a `routes` entry in `plugin.json`), so there are no browser CORS issues and the URL can be changed |
| Dashboard variables | The username field accepts `$username` |

### Panel plugin (`alperkagankaya-lichesspressure-panel`)

| Feature | Details |
|---|---|
| Real data | Reads the frames returned by the data source and groups the rows back into games |
| Chessboard | react-chessboard, read-only, with the last move highlighted (found by replaying it with chess.js) |
| Evaluation chart | White's winning chances over the game, the analysed player's clock, and markers for mistakes and blunders (filled for the player, rings for the opponent) |
| Interactivity | Click or drag on the chart to jump to a move; ⏮ ◀ ▶ ⏭ buttons; ← → Home End keys; **Next error** button; hover tooltips on markers; game picker |
| Time-pressure tab | A verdict sentence, error rate per clock bucket, and the 5 worst moves played under time pressure. Clicking one opens that position on the board. |
| AI model tab | Logistic regression trained in the browser: verdict, forest plot of the effect of each factor with 95% confidence intervals, predicted-risk curve with a 95% band, cross-validated quality. The Game tab shows the model's **AI risk** for each of the player's moves. |
| Options | Default view (Game / Time pressure / AI model), board theme (4), board orientation (player / white / black), clock line on/off, mistake and blunder thresholds |
| Responsive | Board next to the chart on wide panels, stacked on narrow ones. Works in the light and dark themes. |
| Errors in the panel | Data source errors appear as an alert inside the panel; the credit line stays visible |

![Time pressure tab: verdict, error rate per clock bucket, worst moves](docs/screenshots/time-pressure-analysis.png)

---

## Quick start

### Requirements

- **Docker Desktop** (tested with Docker 29.9). On Windows, use WSL2 with Ubuntu and turn on *Enable WSL Integration* in Docker Desktop.
- **Node.js 24.5 or newer** and npm (tested with Node 24.21, npm 11.19). Both plugin folders contain an `.nvmrc`, so `nvm use` picks the right version. On Windows, install Node inside WSL.
- Internet access (the dashboard loads live data from lichess.org).

### Install and run

```bash
git clone https://github.com/alperkagankaya-blip/lichess-time-pressure-analyzer.git
cd lichess-time-pressure-analyzer

# 1. Build the panel plugin
cd alperkagankaya-lichesspressure-panel
npm ci
npm run build
cd ..

# 2. Build the data source plugin
cd alperkagankaya-lichess-datasource
npm ci
npm run build
cd ..

# 3. Start Grafana 13.2.4 with both plugins
docker compose up -d
```

Open **http://localhost:3000**. No login is needed (anonymous Admin, local development only). The **Lichess Time Pressure Analyzer** dashboard opens as the home page.

These exact steps were tested on a fresh copy of the project without `node_modules` or `dist`.

To stop Grafana, run `docker compose down`.

### What `docker compose up` sets up

- Mounts both `dist/` folders as Grafana plugins and allows them to load unsigned.
- **Provisions** the *Lichess* data source and the demo dashboard from `provisioning/`, so nothing has to be set up by hand.
- Provisioned dashboard JSON: [`provisioning/dashboards/lichess.json`](provisioning/dashboards/lichess.json).

### Development mode

Run `npm run dev` in a plugin folder to rebuild on every change, then reload the browser. After changing a `plugin.json`, restart Grafana with `docker compose restart`.

---

## Using the dashboard

1. **Choose a player.** Type a Lichess username in the *Lichess username* box at the top. Only games with a computer analysis on Lichess are used, because they are the ones that have evaluations.
2. **Top panel – Game tab.**
   - Pick a game.
   - Step through the moves, or click anywhere on the evaluation chart.
   - **Next error** jumps to the analysed player's next mistake or blunder.
   - The move line shows the evaluation, the clock and, for errors, how much winning chance was lost and how much time the player had to think.
3. **Second panel – Time pressure tab.** The same panel plugin, opened on the analysis tab. It reuses the first panel's query, so Lichess is called only once. Click a move in *Worst moves under time pressure* to open it on the board.
4. **Third panel – AI model tab.** The same panel plugin again, opened on the model. It shows which factors make the player's errors more likely, and whether the clock still matters once the position is taken into account (see [The AI model](#the-ai-model)).
5. **Bottom panel.** A standard Grafana table that shows the raw rows produced by the data source.
6. **Options.** Use *Edit* on a panel to change them:
   - **Default view:** which tab the panel opens with
   - **Board:** theme, orientation and clock line
   - **Analysis:** mistake and blunder thresholds

To try the error handling, enter a username that does not exist (for example `zz-no-such-user-zz`). The panel shows *Lichess user "…" was not found.*

![Error shown inside the panel](docs/screenshots/datasource-unknown-user-error.png)

---

## How it works

```mermaid
flowchart LR
    L[(lichess.org<br/>/api/games/user)] -- NDJSON --> P[Grafana data proxy<br/>route in plugin.json]
    P --> DS[Data source plugin<br/>parse · replay with chess.js<br/>one row per move]
    DS -- data frame --> PN[Panel plugin<br/>group rows into games]
    PN --> G[Game tab<br/>board · eval chart · navigation]
    PN --> A[Time pressure tab<br/>classify moves · clock buckets · z-test]
    PN --> M[AI model tab<br/>features · logistic regression · cross-validation]
```

1. **Request.** For each query the data source calls
   `/api/datasources/proxy/uid/<uid>/lichess/api/games/user/<name>?max=…&perfType=…&analysed=true&evals=true&clocks=true&opening=true`.
   The `routes` entry in [`plugin.json`](alperkagankaya-lichess-datasource/src/plugin.json) makes Grafana's server forward this to the configured Lichess URL. It also sets a `User-Agent`, because Lichess answers 404 to requests that carry curl's default User-Agent.
2. **Parsing** ([`parse.ts`](alperkagankaya-lichess-datasource/src/lichess/parse.ts)).
   - Each NDJSON line is one game.
   - The SAN moves are replayed with chess.js to get a FEN after every move.
   - Evaluations are centipawns from White's point of view; *mate in N* becomes ±10000.
   - Clocks are converted from centiseconds to seconds.
3. **Data frame.** All games go into one long table (one row per ply, including ply 0 = the start position), so any Grafana panel, such as the table at the bottom of the dashboard, can use it.
4. **Panel.** [`games.ts`](alperkagankaya-lichesspressure-panel/src/data/games.ts) groups the rows back into games. The tabs share the selected game and move, so the analysis can open a move on the board. The AI model is trained again whenever the data or the thresholds change.

---

## The time-pressure analysis

All analysis code is in [`alperkagankaya-lichesspressure-panel/src/analysis/`](alperkagankaya-lichesspressure-panel/src/analysis) and runs in the browser.

### 1. Winning chances instead of raw evaluations

A drop from +8 to +6 pawns does not matter in practice, while a drop from +1 to −1 does. So every evaluation is first converted into White's winning chances, using the formula Lichess uses for its own charts ([`winChance.ts`](alperkagankaya-lichesspressure-panel/src/analysis/winChance.ts)):

```
win% = 50 + 50 · (2 / (1 + e^(−0.00368208 · centipawns)) − 1)
```

### 2. Our own mistake / blunder detection

A move's **drop** is how many percentage points of winning chances the side that moved lost ([`blunders.ts`](alperkagankaya-lichesspressure-panel/src/analysis/blunders.ts)). By default:

- **mistake:** drop ≥ 10 points
- **blunder:** drop ≥ 15 points

Both thresholds can be changed in the panel options.

**How the thresholds were chosen.** We measured the drop of every move in 50 analysed blitz games (3,851 moves) and compared it with the labels Lichess gives:

| Lichess label | Moves | Drop range (median) |
|---|---|---|
| Inaccuracy | 292 | 0.0 – 10.0 (6.7) |
| Mistake | 140 | 2.7 – 15.0 (11.7) |
| Blunder | 195 | 7.4 – 98.9 (25.1) |
| no label | 3,224 | max 13.3; only 3 moves ≥ 10, none ≥ 15 |

Lichess clearly uses 5 / 10 / 15-point steps, so the same thresholds were used. The labels outside these ranges (15 mistakes and 6 blunders) all involve a *mate in N* score, which Lichess judges with separate rules. A unit test checks that, on real games, the detector finds at least 80% of Lichess' mistakes and blunders with under 1% false alarms.

The one known difference is 39…Kc4 in game `WJZTfIvV`: Black's chances fall from 79% to 68% (−11.8 points). This is a mistake by our rule, but Lichess does not flag it. Our guess is that Lichess is more lenient in positions that are still clearly winning.

### 3. Time pressure

- **Clock before the move.** For each of the analysed player's moves, we take the time they had **while thinking**: the clock after their previous move. The clock after the move would mix in the time they just spent.
- **Share of the starting time.** The clock is expressed as a share of the starting time, so bullet, blitz and rapid games can be compared.
- **Buckets.** Moves are grouped into four buckets: > 50%, 25–50%, 10–25% and < 10% of the clock.
- **Test.** Moves with **less than 25%** of the clock are compared with the rest using a one-sided **two-proportion z-test** ([`timePressure.ts`](alperkagankaya-lichesspressure-panel/src/analysis/timePressure.ts)).

The answer is one of four:

| Verdict | When |
|---|---|
| **Yes** | Higher error rate under time pressure and p < 0.05 |
| **Slightly, but not clearly** | Higher, but p ≥ 0.05 (could be chance) |
| **No** | Not higher |
| **Not enough data** | Fewer than 10 moves in one of the two groups |

### Example result

For **EricRosen** (IM), over his last 50 analysed blitz games (1,935 of his moves):

- With less than 25% of the clock left, 6.4% of his moves were mistakes or blunders (37 of 577).
- Otherwise, the rate was 6.9% (94 of 1,358).
- The verdict is **No**.
- The bucket rates are 6%, 8%, 6% and 7%, so there is no upward trend.

The analysis reports what the data shows, even when the answer is "no".

![Clicking a worst move opens it on the board](docs/screenshots/worst-move-on-board.png)

### Limitations

- Only games that someone asked Lichess to analyse can be used, so the sample may not be random.
- Low clock time happens mostly late in the game, when positions are often more complex or already decided. This comparison does not separate these effects; [the AI model](#the-ai-model) does.
- The z-test treats moves as independent, although moves from the same game are related.

---

## The AI model

All model code is in [`alperkagankaya-lichesspressure-panel/src/ai/`](alperkagankaya-lichesspressure-panel/src/ai). It is written from scratch in TypeScript, with no machine-learning library, and runs in the browser on the data the Grafana query returned.

![AI model tab: verdict, effect of each factor, predicted-risk curve, validation](docs/screenshots/ai-model.png)

### Why a model

The z-test above compares moves with little time against all other moves. But low clock time comes together with other things: the game is later, and the position is often already won or lost. If those things also change how often a player errs, the simple comparison can show an effect that is not there, or hide one that is. A model that sees all factors at once can estimate the effect of the clock **with the position held equal**.

### Inputs and target

Every move of the analysed player is one training example ([`features.ts`](alperkagankaya-lichesspressure-panel/src/ai/features.ts)). The inputs describe the situation **before** the move, that is, what the player faced while thinking:

| Factor (label in the panel) | Value | Reported per |
|---|---|---|
| **Less time — like-for-like** | Time left as a share of the starting time | 10% less of the starting clock |
| **Later in the game** | Move number | 10 moves later |
| **One side clearly ahead** | Distance of the mover's winning chances from 50% | 10 points further from 50–50 |
| **More complex position** | Number of possible (legal) moves, counted with chess.js on the FEN from the data source | 10 more possible moves |

The target is 1 if the move was a mistake or blunder (by the thresholds above), otherwise 0. A factor that is missing or constant in the data is left out automatically.

### Model and training

**Logistic regression**: P(error) = 1 / (1 + e^−(β₀ + β₁x₁ + … + β₄x₄)). It was chosen on purpose over a black-box model: every coefficient has a meaning that can be checked and explained.

- **Training** ([`logistic.ts`](alperkagankaya-lichesspressure-panel/src/ai/logistic.ts)): Newton's method (IRLS), with inputs standardised first and a very small ridge penalty (λ = 0.0001) for stability. 50 games train in about 0.3 seconds.
- **Uncertainty**: the inverse of the Hessian matrix is the covariance of the coefficients. It gives a standard error, a 95% confidence interval and a p-value for each factor ([`model.ts`](alperkagankaya-lichesspressure-panel/src/ai/model.ts)).
- **Readable effects**: each coefficient is turned into an **odds ratio** for a readable step, for example "×1.10 per 10% less of the starting clock".
- **Risk curve**: the predicted error risk as the clock runs from 100% to 0%, with the other factors at their average. The 95% band comes from the delta method.
- **Like-for-like vs. all moves mixed**: the same model is also trained with the clock only (*Less time — all moves mixed* in the panel). The full model compares moves in similar situations (*Less time — like-for-like*). The difference between the two clock effects shows how much the position changes the picture.
- **Verdict**: "Yes" if the adjusted clock effect is above 1 with p < 0.05, otherwise "No clear effect".
- **Minimum data**: 100 moves, 15 errors and 5 games. Below that the tab asks for more games instead of guessing.

### Validation

- **5-fold cross-validation by game** ([`model.ts`](alperkagankaya-lichesspressure-panel/src/ai/model.ts)): each game is in exactly one test fold, so the model is always tested on games it has never seen. (Splitting by move would leak information between moves of the same game.)
- **AUC** ([`metrics.ts`](alperkagankaya-lichesspressure-panel/src/ai/metrics.ts)): how often an error gets a higher predicted risk than a non-error (0.5 = guessing). It is compared with the clock-only model.
- **Log-loss**: compared with always predicting the average error rate.
- **Synthetic tests** where the right answer is known (seeded random games):
  - a real clock effect is found, and its true size lies inside the 95% confidence interval;
  - when errors depend only on the move number, the clock-only model wrongly finds a clock effect, while the full model correctly does not;
  - with no effect at all, the verdict is "no clear effect" and the AUC is close to 0.5.

  Over 20 different random seeds, the real effect was found every time. The confounded and the no-effect cases got the right verdict in 19 of 20 runs each, which matches the 5% false-alarm rate expected at p < 0.05. The unit tests use one fixed seed, so they give the same result on every run.

### Result for EricRosen

Same 50 analysed blitz games as above (1,935 moves, 131 mistakes or blunders):

| Factor | Odds ratio (95% CI) | p |
|---|---|---|
| **Less time — like-for-like** (per 10% less of the starting clock) | **×1.10 (1.01–1.20)** | **0.027** |
| Later in the game (per 10 moves) | ×1.07 (0.87–1.30) | 0.54 |
| One side clearly ahead (per 10 points further from 50–50) | ×0.79 (0.71–0.89) | < 0.001 |
| More complex position (per 10 more possible moves) | ×1.31 (1.08–1.58) | 0.005 |
| *Less time — all moves mixed (per 10% less of the starting clock)* | *×1.03 (0.98–1.09)* | *0.24* |

- **With all moves mixed together, there is no clear effect**, in line with the z-test ("No").
- **Comparing like with like (similar situations), less time does raise the odds of an error.** The predicted risk in an average position goes from 3.9% with a full clock to 9.6% with an empty one.
- Why the simple view misses it: when the clock runs low the game is often already decided. In a decided position even a bad move hardly changes the winning chances, so few moves count as errors (odds ratio 0.79). This hides the clock effect until the model accounts for it.
- More complex positions, with more possible moves, lead to more errors (×1.31). The stage of the game adds nothing once the other factors are known.
- **Prediction quality is modest:** the cross-validated AUC is 0.59, against 0.48 for the clock alone, and the log-loss is 0.244 against 0.248 for always guessing the average. Single errors are hard to predict from four numbers. The model is meant to **explain which factors matter**, not to forecast single moves, and the panel says so.

Live results change as the player plays new games.

### Limitations

- p = 0.027 is a fairly weak result from one player's 50 games. More games, or other players, are needed before calling it a general finding.
- Four factors are tested at once, so one of them could be "significant" by chance.
- The number of legal moves is a simple stand-in for how hard a position is.
- The confidence intervals treat moves as independent. Moves from the same game are related, so the true intervals are somewhat wider. Cross-validation by game avoids this problem for the quality measures.
- Mistakes are measured with Lichess' engine evaluations, which come from a fixed engine depth.

---

## How it was built

Developed with the help of Claude (Anthropic), an AI coding assistant, as permitted by the course syllabus.

The project was built in five steps. Each step was checked in a running Grafana (Docker) before the next one began.

1. **Minimal panel.** Scaffolded with `@grafana/create-plugin`. Showed the credit line, verified that the plugin loads in Grafana 13.2.4, and added a first unit test and e2e test.
2. **Data source.** Before writing the parser, the real Lichess responses were inspected. This revealed the field formats and two surprises:
   - Lichess returns **404 for the default `curl` User-Agent**. This is solved with a header on the data proxy route.
   - Checkmate is reported as `{"mate": 0}` without a sign, so the winner is taken from the side that moved.

   The e2e tests also caught that Grafana does not apply the query defaults when an existing query is switched to a new data source. The data source now fills in the defaults itself.
3. **Board and chart.** Used react-chessboard v5, whose API is a single `options` object; this was checked in its type definitions. The evaluation chart is plain SVG, so the click-to-move behaviour is fully under our control. Two problems flagged by the React lint rules were fixed: a variable changed during render, and state set inside an effect.
4. **Analysis.** Thresholds were chosen from data (see above). The detector was validated against Lichess' labels, and the statistics were tested with synthetic games where the right answer is known.
5. **AI model.** Logistic regression was chosen because its results can be explained. It was first tried on 50 real games to check that it trains quickly and gives a meaningful answer, then tested on synthetic data where the true effect is known (including a deliberately confounded case), and only then given its own tab.

Other choices:

- **One frontend-only data source** (no Go backend). Grafana's data proxy is enough for a public REST API.
- **One long table** (one row per move) instead of one frame per game. Any Grafana panel can show it, and it can be filtered with standard transformations.
- **Pure functions** for parsing, analysis and formatting, kept apart from the React components. This keeps the logic easy to test.
- **One Docker Compose file at the project root.** It loads both plugins into one Grafana, so a single command starts the whole project.

---

## Tests

| Plugin | Unit tests (Jest) | E2E tests (Playwright, real Grafana) |
|---|---|---|
| Panel | 70 | 6 |
| Data source | 29 | 6 |
| **Total** | **99** | **12** |

The unit tests cover:

- parsing real and hand-written Lichess games (including checkmate and the final FEN)
- request building and every error message
- the data source with a mocked HTTP client
- move classification, including agreement with Lichess on real games
- the z-test against known normal-distribution values
- every verdict, using synthetic games
- the AI model: the linear-algebra helpers, recovering known coefficients from generated data, AUC and log-loss, the input features, cross-validation by game, and the synthetic clock-effect, confounding and no-effect cases
- formatting, layout, chart click mapping, and the panel's tabs and navigation

The e2e tests use saved real Lichess responses instead of the live API, so they always see the same data.

```bash
# in either plugin folder
npm run test:ci      # unit tests
npm run typecheck    # TypeScript
npm run lint         # ESLint

# e2e: Grafana must be running (docker compose up -d in the project root)
npx playwright install chromium   # once
npm run e2e
```

---

## Project structure

```
lichess-time-pressure-analyzer/
├── README.md                              ← this file
├── docker-compose.yaml                    ← one Grafana with both plugins
├── provisioning/
│   ├── datasources/datasources.yml        ← "Lichess" data source
│   └── dashboards/lichess.json            ← demo dashboard (optional deliverable)
├── docs/screenshots/                      ← screenshots used in this README
├── alperkagankaya-lichess-datasource/     ← DATA SOURCE PLUGIN
│   ├── package.json                       ← build scripts (npm run build / dev / test:ci / e2e)
│   ├── src/plugin.json                    ← plugin metadata + data proxy route
│   ├── src/datasource.ts                  ← query() and testDatasource()
│   ├── src/lichess/request.ts             ← request URL + error messages
│   ├── src/lichess/parse.ts               ← NDJSON → rows (chess.js replay) → data frame
│   ├── src/components/                    ← QueryEditor, ConfigEditor
│   └── tests/                             ← Playwright e2e tests
└── alperkagankaya-lichesspressure-panel/  ← PANEL PLUGIN
    ├── package.json
    ├── src/plugin.json
    ├── src/module.ts                      ← panel options
    ├── src/constants.ts                   ← "Developed by Alper Kağan Kaya, Fall 2026"
    ├── src/data/games.ts                  ← data frame → games
    ├── src/analysis/                      ← winChance, blunders, timePressure, describe
    ├── src/ai/                            ← logistic regression, features, model, metrics
    ├── src/components/                    ← LichessPanel, GameView, PressureView, ModelView,
    │                                         ChessBoardView, EvalChart, CreditFooter
    └── tests/                             ← Playwright e2e tests + saved Lichess games
```

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Panel says "No Lichess games to show" | The user may have no **analysed** games of that speed. Try another speed, or a player such as `EricRosen`. |
| "Lichess rate limit reached (HTTP 429)" | Lichess limits anonymous requests. Wait a minute, or lower the number of games. |
| "Could not reach Lichess" | Check the internet connection, and the Lichess URL under *Connections → Data sources → Lichess*. |
| Port 3000 already in use | Stop the other service, or change `3000:3000` in `docker-compose.yaml` (for example to `3001:3000`). |
| Plugin not listed in Grafana | Make sure both `npm run build` commands finished and the `dist/` folders exist, then run `docker compose restart`. |
| A changed dashboard does not appear | Run `docker compose down && docker compose up -d`. Grafana keeps no data between runs, and everything is provisioned again. |

---

## Bonus points claimed

As the assignment asks, these are the bonuses I believe the project earns, with where to find the evidence.

| Category (assignment table) | Claim | Evidence |
|---|---|---|
| **Datasource add** (5) | New data source plugin | `alperkagankaya-lichess-datasource/` |
| **Datasource ops** (1/3/5) | REST API; 3 query parameters; NDJSON → table conversion with FEN replay; error handling (404/429/unreachable); settings page with Save & test; data proxy route; dashboard variable support | [Features](#data-source-plugin-alperkagankaya-lichess-datasource) |
| **Datasource usage** (1) | Panel reads the data source; the second panel reuses the query through Grafana's `-- Dashboard --` data source | `provisioning/dashboards/lichess.json` |
| **Panel ops** (1–15) | Real query data; 6 options; click, drag, keyboard and hover interactivity; responsive layout; three tabs; board with move highlighting; SVG evaluation chart; analysis view; model view with forest plot and risk curve | [Features](#panel-plugin-alperkagankaya-lichesspressure-panel) |
| **AI** (1–10) | Logistic regression written from scratch and trained in the browser on the Grafana query data; confidence intervals and p-values; cross-validation by game; validated on synthetic data with a known answer. Research question: does time pressure cause errors once the position is held equal? On real games it found an effect that the simple comparison misses. | [The AI model](#the-ai-model) |
| **Test** (1) | 99 unit tests + 12 Playwright e2e tests | [Tests](#tests) |
| **Good code** (1–3) | TypeScript; pure, tested logic kept apart from the UI; lint and typecheck clean | `src/` folders |
| **Documentation** (1) | This README | – |
| **GitHub** (1) | Public repository: <https://github.com/alperkagankaya-blip/lichess-time-pressure-analyzer> | – |
| **YouTube** (1) | Demo video: <https://youtu.be/B3QBkWd5HVQ> | – |
| **UI/UX quality** (+) | Light and dark themes, wide and narrow layouts, errors shown in the panel, clear verdict sentence | screenshots |

---

## Credits

- [Lichess API](https://lichess.org/api) – game data and the computer analysis (Stockfish evaluations). The winning-chance formula follows Lichess.
- [Grafana plugin tools](https://grafana.com/developers/plugin-tools) – `@grafana/create-plugin` scaffold, `@grafana/ui`, `@grafana/plugin-e2e`.
- [react-chessboard](https://github.com/Clariity/react-chessboard) and [chess.js](https://github.com/jhlywa/chess.js).
- Player names in the screenshots are public Lichess accounts. Games are loaded live from Lichess and not stored, except three games saved as test data.
