import { winChance } from '../analysis/winChance';
import { formatClock, formatEval, moveLabel } from './format';

describe('formatEval', () => {
  it('shows pawns with a sign', () => {
    expect(formatEval(140, null)).toBe('+1.4');
    expect(formatEval(-35, null)).toBe('-0.3');
    expect(formatEval(0, null)).toBe('0.0');
  });

  it('shows mate and unknown values', () => {
    expect(formatEval(10000, 3)).toBe('#3');
    expect(formatEval(-10000, -2)).toBe('#-2');
    expect(formatEval(null, null)).toBe('–');
  });
});

describe('formatClock', () => {
  it('shows minutes and seconds', () => {
    expect(formatClock(245)).toBe('4:05');
    expect(formatClock(42)).toBe('0:42');
  });

  it('adds tenths under 10 seconds', () => {
    expect(formatClock(8.4)).toBe('0:08.4');
  });
});

describe('moveLabel', () => {
  it('uses "." for White and "…" for Black', () => {
    expect(moveLabel(12, 'white', 'Nf3')).toBe('12. Nf3');
    expect(moveLabel(12, 'black', 'Nc6')).toBe('12… Nc6');
    expect(moveLabel(0, '', '')).toBe('Start position');
  });
});

describe('winChance', () => {
  it('is 50% for an equal position and symmetric', () => {
    expect(winChance(0)).toBe(50);
    expect(winChance(300) + winChance(-300)).toBeCloseTo(100);
  });

  it('approaches 100% for winning and mating positions', () => {
    expect(winChance(300)).toBeCloseTo(75.1, 1);
    expect(winChance(10000)).toBeGreaterThan(99.9);
  });
});
