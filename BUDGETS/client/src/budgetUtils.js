export const HISTORY_LIMIT = 30;

// keeps sums like 0.1 + 0.2 from turning into 0.30000000000000004
export const round2 = (n) => Math.round(n * 100) / 100;
