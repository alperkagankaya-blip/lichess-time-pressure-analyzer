import { Game } from '../data/games';
import { syntheticGame } from '../analysis/testGames';

/** Small seeded random generator (mulberry32), so the "random" test data is the same on every run. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Synthetic games (test helper only). In each game the player uses time at a different speed, so the
 * clock is related to the move number but not the same thing. `errorChance(clockShare, moveNumber)`
 * decides how likely each move is to be a mistake: this is the "truth" the model should find.
 */
export function simulatedGames(
  count: number,
  errorChance: (clockShare: number, moveNumber: number) => number,
  seed = 7,
  movesPerGame = 40
): Game[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, g) => {
    const secondsPerMove = 0.4 + random() * 2.1;
    const moves = Array.from({ length: movesPerGame }, (_, i) => {
      const clock = Math.max(1, Math.round(100 - i * secondsPerMove));
      return { clock, error: random() < errorChance(clock / 100, i + 1) };
    });
    return syntheticGame(`sim-${g}`, moves);
  });
}

export const logistic = (z: number) => 1 / (1 + Math.exp(-z));
