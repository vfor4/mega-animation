import { NEVER, pace, type PacedStory, type Said } from '../time';
import { makeBucket, take, type Bucket } from './bucket';

/** How long a request is on its way, how long a "minute" is, and how long a question to the shared counter takes. */
export const HOP = .5, MINUTE = 7, ASK = .4;
/** So many requests are fine per minute. */
export const LIMIT = 5;

export type Customer = 'A' | 'B' | 'C';
export const CUSTOMERS: Customer[] = ['A', 'B', 'C'];

/** A request is sent at t0, the limiter decides at t1, and the customer knows it at t2. */
export interface Request {
  id: number; who: Customer; t0: number; t1: number; t2: number; ok: boolean;
  /** Its place in the customer's box. */
  cell: number;
  server: number;
  /** The server asks the shared counter first. */
  asks: boolean;
}

export interface LimiterStory extends PacedStory {
  requests: Request[];
  bucket: Bucket | null;
  /** One bucket per customer, from the moment of the fix. */
  own: Record<Customer, Bucket> | null;
  fix: number;
}

/** n moments, d seconds apart. */
const every = (t: number, d: number, n: number) => Array.from({ length: n }, (_, i) => +(t + i * d).toFixed(3));

export function plan(bad: string): LimiterStory {
  const said: Said[] = [], step = (from: number, s: string) => said.push({ from, s });
  const requests: Request[] = [];
  const add = (t0: number, more: Partial<Request> = {}) => requests.push({ id: requests.length, who: 'A', t0, t1: t0 + HOP, t2: t0 + HOP + HOP, ok: false, cell: 0, server: 0, asks: false, ...more });
  /** Lets the limiter decide about each request, in order. */
  const decide = (allow: (r: Request) => boolean) => requests.sort((a, b) => a.t1 - b.t1).forEach((r) => { r.ok = allow(r); });
  let length = 0, bucket: Bucket | null = null, own: LimiterStory['own'] = null, fix = NEVER;

  if (bad === 'pace') {
    const b = bucket = makeBucket(5, 1);
    every(3.4, 1.3, 4).forEach((t) => add(t));
    every(9.4, .4, 20).forEach((t) => add(t));
    decide((r) => take(b, r.t1));
    requests.forEach((r, i) => { r.cell = i; });
    length = 19.5;
    step(0, 'Every request costs one token. The bucket has space for 5 tokens. Every second, a new one drops in, if there’s space.');
    step(3, 'At a normal pace, there’s always a token. The request takes one and goes through to the API.');
    step(9.1, 'Now the customer gets faster. Tokens leave the bucket more quickly than new ones drop in.');
    step(12.7, 'The bucket is empty, so the next request is refused straight away. The error is number 429, “Too Many Requests”.');
    step(15.2, 'From now on, only one request per second gets through, because that’s how fast the tokens come. Asking faster doesn’t help.');
  }

  if (bad === 'burst') {
    const b = bucket = makeBucket(5, 1, 1.4);
    every(6.4, .1, 8).forEach((t, cell) => add(t, { cell }));
    // The refused ones try again.
    [9, 10.4, 11.8].forEach((t, i) => add(t, { cell: 5 + i }));
    decide((r) => take(b, r.t1));
    length = 19;
    step(0, 'Nobody asks anything for a while. The bucket fills up, and then it stays at 5. A sixth token wouldn’t fit in.');
    step(5.9, 'Suddenly, 8 requests come at once. For 5 of them there’s a token waiting. A short rush like this is called a burst.');
    step(8.2, 'The other 3 were refused. A good app waits a little and tries again, and then there are new tokens.');
    step(13.4, 'So there are two settings. The size of the bucket says how big a rush can be. The speed says how much is fine over a longer time.');
  }

  if (bad === 'greedy') {
    fix = 11.6;
    const b = bucket = makeBucket(5, 1), each = own = { A: makeBucket(3, 1, 3, fix), B: makeBucket(3, 1, 3, fix), C: makeBucket(3, 1, 3, fix) };
    [.5, 3.2, 7.12, 8.95, 10].forEach((t) => add(t, { who: 'B' }));
    [1.7, 4.3, 7.9, 9.5].forEach((t) => add(t, { who: 'C' }));
    every(3.6, .35, 19).forEach((t) => add(t));
    every(12.2, .35, 17).forEach((t) => add(t));
    [12.9, 14.6, 16.3, 17.8].forEach((t) => add(t, { who: 'B' }));
    [13.6, 15.4, 17].forEach((t) => add(t, { who: 'C' }));
    decide((r) => take(r.t1 < fix ? b : each[r.who], r.t1));
    const count = { A: 0, B: 0, C: 0 };
    requests.sort((a, b) => a.t0 - b.t0).forEach((r) => { r.cell = count[r.who]++; });
    length = 20;
    step(0, 'Three customers share one bucket. B and C only ask now and then.');
    step(3.2, 'Customer A has a broken program that asks again and again. It takes almost every token.');
    step(7, 'Now B and C are refused too, although they did nothing wrong.');
    step(11.3, 'The fix: every customer gets a bucket of their own. Customer A can only empty A’s bucket.');
    step(15, 'B and C don’t notice A any more. So a limiter doesn’t only protect the API, it also protects customers from each other.');
  }

  if (bad === 'window') {
    fix = 14;
    [5.3, 7.35, 19.3, 21.35].forEach((start) => every(start, .28, 5).forEach((t) => add(t - HOP)));
    add(26.6 - HOP);
    const used: number[] = [], minute = (t: number) => Math.floor(t / MINUTE);
    decide((r) => {
      const ok = used.filter((t) => (r.t1 < fix ? minute(t) === minute(r.t1) : t > r.t1 - MINUTE)).length < LIMIT;
      if (ok) used.push(r.t1);
      return ok;
    });
    requests.forEach((r, i) => { r.cell = i; });
    length = 29;
    step(0, 'A simpler limiter just counts: 5 requests per minute. When a new minute starts on the clock, it starts again at zero.');
    step(4.6, 'Someone sends 5 requests just before 12:01. That’s allowed. Then the clock jumps, and the counter goes back to zero.');
    step(6.9, 'And 5 more, just after. Every minute was fine by itself, but the API got 10 requests in half a minute.');
    step(13.7, 'The fix: don’t look at the clock. Always count the last 60 seconds.');
    step(18.6, 'The same trick again. This time, the 5 requests from before 12:03 still count, so the next 5 are refused.');
    step(25.6, 'Only when the oldest ones are more than 60 seconds ago, there’s space again.');
  }

  if (bad === 'many') {
    fix = 9.6;
    const counted = [0, 0, 0];
    let shared = 0;
    every(1.6, .26, 15).forEach((t, i) => add(t, { cell: i, server: i % 3 }));
    every(10.9, .26, 15).forEach((t, i) => add(t, { cell: i, server: i % 3, asks: true, t2: t + HOP + 2 * ASK + HOP }));
    decide((r) => (r.asks ? ++shared : ++counted[r.server]) <= LIMIT);
    length = 20;
    step(0, 'A big API runs on several servers. Here, a customer may send 5 requests a minute, and each one goes to one of 3 servers.');
    step(3.6, 'But each server only counts its own requests. Nobody sees more than 5, so all 15 go through: 3 times too many.');
    step(9.3, 'The fix: one shared counter. Now it’s a new minute, and before a server lets a request in, it asks the counter.');
    step(13.4, 'Exactly 5 get through, no matter which server they land on. The others are refused.');
    step(16.6, 'That has a price: one more question for every request. So the shared counter has to be very fast, and it must not go down.');
  }

  return { ...pace(bad, said, length, 1.15), requests, bucket, own, fix };
}

/** How many requests got through in the last 60 seconds. */
export const inLastMinute = (p: LimiterStory, s: number) => p.requests.filter((r) => r.ok && r.t1 <= s && r.t1 > s - MINUTE).length;
/** How many the limiter has counted: since the minute started, and after the fix in the last 60 seconds. */
export const counted = (p: LimiterStory, s: number) =>
  s >= p.fix ? inLastMinute(p, s) : p.requests.filter((r) => r.ok && r.t1 <= s && Math.floor(r.t1 / MINUTE) === Math.floor(s / MINUTE)).length;
