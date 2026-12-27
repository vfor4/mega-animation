import { makeAgenda } from '../events';
import { NEVER } from '../time';

/** 0 = no breaker. 1 = with a breaker. */
export type Version = 0 | 1;
export const VERSIONS: Version[] = [0, 1];

// The numbers of this small world. Times are in seconds.
export const THREADS = 8;
/** A call to Payment, a view that needs no Payment, and how long a call waits for an answer. */
const CALL = .7, VIEW = .5;
export const TIMEOUT = 2.2;
/** How long Order waits before its second and its third try. */
const WAITS = [1, 2];
/** The breaker looks at the last calls. It opens at half, but not before it has seen enough. */
export const WINDOW = 10, ENOUGH = 5;
export const OPEN_FOR = 8, TESTS = 3;
/** A message needs this long to reach Payment. */
export const TRAVEL = .25;
/** The time between two requests, and when things start to go wrong. */
const GAP = .6;
export const START = 6;

export interface Call {
  t0: number; t1: number;
  res: 'ok' | 'error' | 'timeout' | 'refused';
  /** The test round this call belongs to, while the breaker is half-open. */
  test?: number;
}

export interface Request {
  kind: 'view' | 'buy';
  /** When it comes in, and when it leaves. */
  t: number; t1: number;
  /** How it leaves. "away" = no free thread, "later" = the breaker refused the call. */
  out?: 'ok' | 'error' | 'later' | 'away';
  /** The thread that works on it. */
  slot?: number;
  tries: Call[];
  waits: { t0: number; t1: number }[];
}

export type BreakerState = 'closed' | 'open' | 'half';

/** Everything that happened in one version. Each list is in order of time. */
export interface Run {
  reqs: Request[];
  states: { t: number; s: BreakerState }[];
  /** The last calls that the breaker looks at. True = it worked. */
  windows: { t: number; w: boolean[] }[];
  tests: Call[];
  busy: { t: number; n: number }[];
}

/** Runs one version of the Order service. Both versions get the same requests and the same Payment. */
export function simulate(r: Version, bad: string, down: [number, number], end: number): Run {
  const { at, run } = makeAgenda();
  const reqs: Request[] = [], tests: Call[] = [], slots: (Request | null)[] = Array(THREADS).fill(null);
  const states: Run['states'] = [{ t: 0, s: 'closed' }], windows: Run['windows'] = [{ t: 0, w: [] }];
  let state: BreakerState = 'closed', last: boolean[] = [], sent = 0, good = 0, round = 0, blip = bad === 'blip';

  const change = (t: number, s: BreakerState) => {
    state = s;
    states.push({ t, s });
    if (s === 'open') {
      const mine = ++round;
      at(t + OPEN_FOR, (u) => { if (mine === round && state === 'open') change(u, 'half'); });
    }
    if (s === 'half') sent = good = 0;
    if (s === 'closed') {
      last = [];
      windows.push({ t, w: [] });
    }
  };

  /** The breaker hears how a call went. */
  const record = (t: number, c: Call) => {
    if (!r) return;
    if (c.test) {
      if (state !== 'half' || c.test !== round) return;
      if (c.res !== 'ok') change(t, 'open');
      else if (++good === TESTS) change(t, 'closed');
      return;
    }
    if (state !== 'closed') return;
    last = [...last, c.res === 'ok'].slice(-WINDOW);
    windows.push({ t, w: last });
    if (last.length >= ENOUGH && last.filter((ok) => !ok).length / last.length >= .5) change(t, 'open');
  };

  const leave = (q: Request, t: number, out: Request['out']) => {
    q.t1 = t;
    q.out = out;
    slots[q.slot!] = null;
  };

  const call = (q: Request, t: number) => {
    if (r && (state === 'open' || (state === 'half' && sent >= TESTS))) {
      q.tries.push({ t0: t, t1: t + .4, res: 'refused' });
      at(t + .4, (u) => leave(q, u, 'later'));
      return;
    }
    const c: Call = { t0: t, t1: t + CALL, res: 'ok' };
    q.tries.push(c);
    if (r && state === 'half') {
      c.test = round;
      sent++;
      tests.push(c);
    }
    if (blip && t >= START) {
      blip = false;
      c.res = 'error';
    } else if (t + TRAVEL >= down[0] && t + TRAVEL < down[1]) {
      c.res = 'timeout';
      c.t1 = t + TIMEOUT;
    }
    at(c.t1, (u) => {
      record(u, c);
      if (c.res === 'ok') return leave(q, u, 'ok');
      const wait = WAITS[q.tries.length - 1];
      if (wait == null) return leave(q, u, 'error');
      q.waits.push({ t0: u, t1: u + wait });
      at(u + wait, (v) => call(q, v));
    });
  };

  for (let i = 0, t = .4; t < end; i++, t += GAP) {
    at(t, (u) => {
      const q: Request = { kind: i % 3 === 2 ? 'view' : 'buy', t: u, t1: NEVER, tries: [], waits: [] };
      reqs.push(q);
      const free = slots.indexOf(null);
      if (free < 0) {
        q.out = 'away';
        q.t1 = u;
        return;
      }
      slots[free] = q;
      q.slot = free;
      if (q.kind === 'view') at(u + VIEW, (v) => leave(q, v, 'ok'));
      else at(u + .1, (v) => call(q, v));
    });
  }
  run(end);

  const inside = reqs.filter((q) => q.slot != null);
  const moments = [...new Set(inside.flatMap((q) => [q.t, q.t1]))].filter((t) => t <= end).sort((a, b) => a - b);
  const busy = [{ t: 0, n: 0 }, ...moments.map((t) => ({ t, n: inside.filter((q) => q.t <= t && q.t1 > t).length }))];
  return { reqs, states, windows, tests, busy };
}
