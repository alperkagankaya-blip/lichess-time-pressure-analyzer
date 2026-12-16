# Lichess Time Pressure

Does a chess player make more mistakes when the clock runs low? This panel answers that for any Lichess player.

Developed by Alper Kağan Kaya, Fall 2026 – MIS 233 final project.

## Features

- **Game tab:** chessboard, evaluation chart with the player's clock, mistake and blunder markers. Click the chart, use the arrow keys or **Next error** to move through the game.
- **Time pressure tab:** mistake and blunder rate by share of the clock left, a verdict with a two-proportion z-test, and the worst moves played under time pressure (click one to see it on the board).
- **AI model tab:** a logistic regression trained in the browser on the loaded games. It estimates the effect of the clock with the position held equal (stage of the game, how clearly one side is ahead, how complex the position is), with 95% confidence intervals, a predicted-risk curve and cross-validation by game. The Game tab shows the model's risk for each move.
- **Options:** default view (Game, Time pressure or AI model), board theme, board orientation, clock line, mistake and blunder thresholds.

## Requirements

Use it with the **Lichess** data source plugin (`alperkagankaya-lichess-datasource`), which provides one row per move with `gameId`, `ply`, `fen`, `eval`, `clock` and related columns.
