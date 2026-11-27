// Single-zero (European) wheel order, clockwise from 0.
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
export const POCKETS = WHEEL_ORDER.length; // 37
export const SEG = (Math.PI * 2) / POCKETS;

const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function pocketColor(n) {
  if (n === 0) return 'green';
  return RED.has(n) ? 'red' : 'black';
}

export function pocketIndex(n) {
  const i = WHEEL_ORDER.indexOf(n);
  if (i < 0) throw new Error(`Number ${n} is not on a roulette wheel (0–36).`);
  return i;
}
