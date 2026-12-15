import { toDataFrame } from '@grafana/data';
import { framesToGames, gameLabel } from './games';
import { makeLichessFrame, scholarsMate, shortGame } from '../testUtils';

describe('framesToGames', () => {
  const games = framesToGames([makeLichessFrame([scholarsMate, shortGame])]);

  it('groups the rows into games', () => {
    expect(games.map((g) => g.id)).toEqual(['game-1', 'game-2']);
    expect(games[0].positions).toHaveLength(8);
    expect(games[1].positions).toHaveLength(3);
  });

  it('keeps move details for every position', () => {
    expect(games[0].positions[6]).toMatchObject({ ply: 6, san: 'Nf6', color: 'black', clock: 15, judgment: 'Blunder' });
    expect(games[0].positions[0]).toMatchObject({ ply: 0, eval: null, isPlayerMove: false });
    expect(games[1].playerColor).toBe('black');
  });

  it('sorts positions by ply even if rows arrive out of order', () => {
    const frame = makeLichessFrame([shortGame]);
    const reversed = toDataFrame({ fields: frame.fields.map((f) => ({ ...f, values: [...f.values].reverse() })) });
    expect(framesToGames([reversed])[0].positions.map((p) => p.ply)).toEqual([0, 1, 2]);
  });

  it('ignores frames that do not come from the Lichess data source', () => {
    expect(framesToGames([toDataFrame({ fields: [{ name: 'Value', values: [1, 2] }] })])).toEqual([]);
  });
});

describe('gameLabel', () => {
  it('shows players, result and opening', () => {
    const [game] = framesToGames([makeLichessFrame([scholarsMate])]);
    expect(gameLabel(game)).toBe("Hero – Villain · 1-0 · King's Pawn Game");
  });
});
