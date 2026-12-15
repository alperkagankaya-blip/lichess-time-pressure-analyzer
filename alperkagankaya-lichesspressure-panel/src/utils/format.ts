/** "+1.4", "-0.3", "#3", "#-2" (mate), or "–" when unknown. */
export function formatEval(centipawns: number | null, mate: number | null): string {
  if (mate !== null) {
    return mate === 0 ? '#' : `#${mate}`;
  }
  if (centipawns === null) {
    return '–';
  }
  const pawns = centipawns / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/** "4:05", "0:42", and with tenths under 10 seconds: "0:08.4". */
export function formatClock(seconds: number | null): string {
  if (seconds === null) {
    return '–';
  }
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  if (seconds < 10) {
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }
  return `${m}:${String(Math.floor(s)).padStart(2, '0')}`;
}

/** "12." for a White move, "12…" for a Black move. */
export function moveLabel(moveNumber: number, color: string, san: string): string {
  if (!san) {
    return 'Start position';
  }
  return `${moveNumber}${color === 'black' ? '…' : '.'} ${san}`;
}

/** Winning chances lost by a move: "−24% win chance". */
export function formatDrop(drop: number): string {
  return `${drop >= 0 ? '−' : '+'}${Math.abs(Math.round(drop))}% win chance`;
}

/** "12.4%" (or "–" without data). */
export function formatPercent(rate: number | null, digits = 1): string {
  return rate === null ? '–' : `${(rate * 100).toFixed(digits)}%`;
}

/** "p = 0.012", "p < 0.001". */
export function formatPValue(p: number | null): string {
  if (p === null) {
    return 'p = –';
  }
  return p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`;
}
