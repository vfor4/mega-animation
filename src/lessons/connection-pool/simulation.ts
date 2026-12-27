/** The simulation of a connection pool: requests take connections, use them, and give them back (or not). */

/** What a request does, one part after the other: a query, or a call to somewhere else. */
export type Part = { kind: 'query'; work: number } | { kind: 'outside'; time: number };
export type RequestKind = 'quick' | 'slow' | 'error' | 'payment';
/** What happens with a connection. `taken`: a request is on its way to it. `forgotten`: nobody gives it back. */
export type State = 'free' | 'taken' | 'query' | 'outside' | 'forgotten' | 'failed';
export interface Change { t: number; state: State; n: number; kind?: RequestKind; label?: string }
export interface Arrival { t: number; kind: RequestKind; parts: Part[] }
/** Everything that can be counted, for one moment. */
export interface Moment {
  t: number; inUse: number; waiting: number; queries: number; done: number; errors: number; average: number;
  /** The numbers of the requests that wait, and of the ones at the payment service. */
  line: number[]; away: number[];
}
export interface Rules {
  size: number; length: number;
  /** The database stops queries that take this long. */
  stopAfter?: number;
  /** A request gives up when it has waited this long. */
  giveUpAfter?: number;
  /** After an error, the code doesn't give the connection back. */
  forgets?: boolean;
  /** The connection goes back before a call to somewhere else. */
  givesBackFirst?: boolean;
}

export const FLIGHT = .4, CORES = 4;
const TICK = .02, ERROR_TIME = .6, PAUSE = .08;

interface Request extends Arrival { n: number; part: number; left: number; waitsSince: number }
/** Who has a connection. `until`: the end of the way, or of an error. */
interface Holder { r: Request; state: State; since: number; until: number }

export const latestChange = (list: Change[], t: number) => list.findLast((e) => e.t <= t + 1e-9)!;

export function simulate(arrivals: Arrival[], rules: Rules) {
  const { size, length } = rules, requests = arrivals.toSorted((a, b) => a.t - b.t).map((a, i): Request => ({ ...a, n: i + 1, part: 0, left: 0, waitsSince: a.t }));
  const connections: Change[][] = Array.from({ length: size }, () => [{ t: -1, state: 'free', n: 0 }]), flights: { t0: number; t1: number; to: number; n: number }[] = [], log: Moment[] = [];
  const holders: (Holder | null)[] = Array(size).fill(null), line: Request[] = [], away: { r: Request; back: number }[] = [];
  let next = 0, done = 0, errors = 0, total = 0;

  const change = (k: number, t: number, state: State, r?: Request, label?: string) => connections[k].push({ t, state, n: r?.n ?? 0, kind: r?.kind, label });
  const free = (k: number, t: number) => {
    holders[k] = null;
    change(k, t, 'free');
  };
  const begin = (h: Holder, k: number, t: number) => {
    const part = h.r.parts[h.r.part];
    h.r.left = part.kind === 'query' ? part.work : part.time;
    h.state = part.kind;
    h.since = t;
    change(k, t, part.kind, h.r);
  };
  const fail = (h: Holder, k: number, t: number, label: string) => {
    h.state = 'failed';
    h.until = t + ERROR_TIME;
    change(k, t, 'failed', h.r, label);
  };
  const running = () => holders.filter((h) => h?.state === 'query').length;

  /** One tick for a connection that somebody has. */
  const work = (h: Holder, k: number, t: number, speed: number) => {
    const { r } = h;
    if (h.state === 'forgotten') return;
    if (h.state === 'taken') {
      if (t >= h.until) begin(h, k, t);
      return;
    }
    if (h.state === 'failed') {
      if (t >= h.until) {
        errors++;
        free(k, t);
      }
      return;
    }
    r.left -= TICK * (h.state === 'query' ? speed : 1);
    if (rules.stopAfter && r.kind === 'slow' && t - h.since >= rules.stopAfter) return fail(h, k, t, 'stopped');
    if (r.left > 0) return;
    if (r.kind === 'error') {
      if (!rules.forgets) return fail(h, k, t, 'error');
      h.state = 'forgotten';
      errors++;
      change(k, t, 'forgotten', r);
      return;
    }
    const part = r.parts[++r.part];
    if (!part) {
      done++;
      total += t - r.t;
      free(k, t);
    } else if (part.kind === 'outside' && rules.givesBackFirst) {
      r.part++;
      away.push({ r, back: t + part.time });
      free(k, t);
    } else begin(h, k, t);
  };

  for (let t = 0; t <= length + 1e-9; t += TICK) {
    const join = (r: Request) => {
      r.waitsSince = t;
      line.push(r);
    };
    while (next < requests.length && requests[next].t <= t) join(requests[next++]);
    for (let i = away.length; i--;) if (away[i].back <= t) join(away.splice(i, 1)[0].r);
    if (rules.giveUpAfter) {
      for (let i = line.length; i--;) {
        if (t - line[i].waitsSince < rules.giveUpAfter) continue;
        line.splice(i, 1);
        errors++;
      }
    }
    // More queries than cores share them, and switching between many costs extra time.
    const n = running(), speed = n <= CORES ? 1 : CORES / n / (1 + .11 * Math.max(0, n - 6));
    holders.forEach((h, k) => { if (h) work(h, k, t, speed); });
    for (let k = 0; k < size && line.length; k++) {
      if (holders[k] || t - connections[k].at(-1)!.t < PAUSE) continue;
      const r = line.shift()!;
      holders[k] = { r, state: 'taken', since: t, until: t + FLIGHT };
      change(k, t, 'taken', r);
      flights.push({ t0: t, t1: t + FLIGHT, to: k, n: r.n });
    }
    log.push({ t, inUse: holders.filter(Boolean).length, waiting: line.length, queries: running(), done, errors, average: done ? total / done : 0, line: line.map((r) => r.n), away: away.map((a) => a.r.n) });
  }
  return { connections, flights, log, at: (t: number) => log[Math.max(0, Math.min(log.length - 1, Math.floor(t / TICK + 1e-6)))] };
}
