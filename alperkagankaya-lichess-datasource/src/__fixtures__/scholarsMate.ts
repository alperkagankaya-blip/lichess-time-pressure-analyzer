import { LichessGame } from '../lichess/types';

/**
 * Hand-written game in the Lichess export format: 1.e4 e5 2.Bc4 Nc6 3.Qh5 Nf6?? 4.Qxf7#
 * Black plays the blunder 3...Nf6 with only 15 seconds left on the clock.
 */
export const scholarsMate: LichessGame = {
  id: 'test0001',
  speed: 'blitz',
  createdAt: 1797208794423,
  status: 'mate',
  winner: 'white',
  players: {
    white: { user: { name: 'Hero', id: 'hero' }, rating: 1500 },
    black: { user: { name: 'Villain', id: 'villain' }, rating: 1500 },
  },
  opening: { eco: 'C20', name: "King's Pawn Game" },
  moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
  analysis: [
    { eval: 30 },
    { eval: 25 },
    { eval: 20 },
    { eval: 30 },
    { eval: 10 },
    { mate: 1, judgment: { name: 'Blunder', comment: 'Checkmate is now unavoidable.' } },
    { mate: 0 },
  ],
  // centiseconds left for the player who just moved
  clocks: [18000, 18000, 17500, 17200, 17000, 1500, 16500],
  clock: { initial: 180, increment: 0 },
};
