/**
 * Converts an engine evaluation (centipawns, White's view) into White's winning chances in percent.
 * This is the formula Lichess uses for its evaluation graph and accuracy:
 *   win% = 50 + 50 · (2 / (1 + e^(−0.00368208 · cp)) − 1)
 * It squeezes big advantages together: +3 → +4 pawns changes little, 0 → +1 changes a lot.
 */
export function winChance(centipawns: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * centipawns)) - 1);
}
