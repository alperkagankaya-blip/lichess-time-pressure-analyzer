# Lichess

Loads a Lichess player's computer-analysed games into Grafana.

Developed by Alper Kağan Kaya, Fall 2026 – MIS 233 final project.

## Query options

- **Username** – any Lichess username; dashboard variables such as `$username` work.
- **Games** – how many recent analysed games to load (1–100).
- **Speed** – bullet, blitz, rapid, or all three.

## Output

One table with one row per move (ply 0 is the start position): `gameStart`, `gameId`, `ply`, `moveNumber`, `color`, `san`, `fen`, `eval` (centipawns, White's view; mate = ±10000), `mate`, `clock` (seconds left after the move), `judgment` (Lichess' label), `isPlayerMove`, `playerColor`, `white`, `black`, `result`, `speed`, `opening`.

## Settings

- **Lichess URL** – defaults to `https://lichess.org`. No account or token is needed.

Errors are reported clearly: unknown user, rate limit (HTTP 429), or Lichess unreachable.
