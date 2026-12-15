import { framesToGames } from '../data/games';
import { makeLichessFrame, scholarsMate, scholarsMateBlack } from '../testUtils';
import { classifyDrop, classifyGame } from './blunders';
import { realGames } from './testGames';

describe('classifyDrop', () => {
  it('uses the Lichess-like default thresholds (10 = mistake, 15 = blunder)', () => {
    expect(classifyDrop(9.9)).toBe('ok');
    expect(classifyDrop(10)).toBe('mistake');
    expect(classifyDrop(15)).toBe('blunder');
    expect(classifyDrop(-20)).toBe('ok'); // the move improved the position
  });

  it('accepts custom thresholds', () => {
    expect(classifyDrop(25, { mistake: 30, blunder: 40 })).toBe('ok');
  });
});

describe('classifyGame', () => {
  it('finds 3…Nf6?? as a blunder by Black and measures it from Black’s side', () => {
    const [game] = framesToGames([makeLichessFrame([scholarsMate])]);
    const moves = classifyGame(game.positions);
    const nf6 = moves.find((m) => m.position.san === 'Nf6')!;
    expect(nf6.moveClass).toBe('blunder');
    expect(nf6.drop).toBeGreaterThan(45); // ~51% -> ~0% for Black
    expect(moves.filter((m) => m.moveClass !== 'ok').map((m) => m.position.san)).toEqual(['Nf6']);
  });

  it('uses the clock BEFORE the move (the time the player had to think)', () => {
    const [game] = framesToGames([makeLichessFrame([scholarsMateBlack])]);
    const nf6 = classifyGame(game.positions).find((m) => m.position.san === 'Nf6')!;
    expect(nf6.clockBefore).toBe(10); // Black's clock after 2…Nc6, not the 8 s left after 3…Nf6
    expect(nf6.clockShare).toBeCloseTo(10 / 180);
  });

  it('agrees with Lichess’ own Mistake/Blunder labels on real games', () => {
    const moves = realGames().flatMap((g) => classifyGame(g.positions));
    const lichessErrors = moves.filter((m) => m.position.judgment === 'Mistake' || m.position.judgment === 'Blunder');
    const lichessOk = moves.filter((m) => m.position.judgment === '');

    const found = lichessErrors.filter((m) => m.moveClass !== 'ok').length;
    const falseAlarms = lichessOk.filter((m) => m.moveClass !== 'ok').length;

    expect(lichessErrors.length).toBeGreaterThan(5);
    expect(found / lichessErrors.length).toBeGreaterThanOrEqual(0.8);
    // Lichess sometimes stays quiet in positions that are still clearly winning
    // (e.g. 39…Kc4 in WJZTfIvV: Black's chances 79% -> 68%); our rule is stricter there.
    expect(falseAlarms / lichessOk.length).toBeLessThan(0.01);
  });
});
