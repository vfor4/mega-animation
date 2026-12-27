/** A bucket of tokens. The log says how many tokens were left after each request. */
export interface Bucket { size: number; rate: number; log: { t: number; left: number }[] }

export const makeBucket = (size: number, rate: number, left = size, t = 0): Bucket => ({ size, rate, log: [{ t, left }] });
export function tokens(b: Bucket, t: number) {
  const last = b.log.findLast((e) => e.t <= t) || b.log[0];
  return Math.min(b.size, last.left + Math.max(0, t - last.t) * b.rate);
}
/** A request takes one token, if there is one. */
export function take(b: Bucket, t: number) {
  const left = tokens(b, t), ok = left >= 1 - 1e-9;
  b.log.push({ t, left: ok ? left - 1 : left });
  return ok;
}
/** How many whole tokens there are. */
export const whole = (left: number) => Math.floor(left + 1e-6);
