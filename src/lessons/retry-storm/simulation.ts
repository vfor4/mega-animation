/** The simulation of a server and its users, who only wait for a certain time and then maybe try again. */

/** How long a message is on its way, and how long a user waits for an answer. */
export const TRAVEL = .45, PATIENCE = 2;
/** The server can handle this many requests per second. */
export const CAPACITY = 5;
const TICK = .02, SLOW_WORK = .9;

interface User { sent: number; next?: number; state: 'new' | 'waits' | 'pauses' | 'done' | 'gone'; current?: Request }
/** One request. It leaves at t0 in one of the lanes, and its answer comes back from b0 to b1. */
export interface Request {
  user: User;
  /** The first try is 1. */
  number: number;
  t0: number; arrives: number; lane: number;
  b0?: number; b1?: number; backLane: number;
  /** The server did the work. If not, it said no. */
  ok?: boolean;
  /** The answer still helped the user. */
  useful?: boolean;
  state: 'going' | 'in line' | 'in work' | 'coming back' | 'over';
}
/** Everything that can be seen, for one moment. In the line, true means that somebody still waits for it. */
export interface Moment { t: number; line: boolean[]; work?: { useful: boolean; a: number; b: number }; done: number; gone: number; waiting: number }

export interface Rules {
  length: number;
  /** When each user comes. */
  users: number[];
  /** The server is slow, or down, in this time. */
  slow?: [from: number, to: number];
  down?: [from: number, to: number];
  /** The server says no if this many requests are in line. */
  longestLine?: number;
  /** For each normal request, the app may send this many retries. */
  budget?: number;
  /** How long a user waits before the next try, after this many. Undefined: the user gives up. */
  retry(tries: number, random: () => number, pay: () => boolean): number | undefined;
}

const during = (span: [number, number] | undefined, t: number) => !!span && t >= span[0] && t < span[1];

export function simulate(rules: Rules) {
  const requests: Request[] = [], line: Request[] = [], log: Moment[] = [], answers: { t: number; useful: boolean }[] = [], lanes = Array<number>(6).fill(-9), backLanes = Array<number>(3).fill(-9);
  const users = rules.users.map((next): User => ({ sent: 0, next, state: 'new' })), count = (...states: User['state'][]) => users.filter((u) => states.includes(u.state)).length;
  let seed = 11, saved = rules.budget ? 1 : 0, work: { request: Request; a: number; b: number } | undefined;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pay = () => {
    if (saved < 1) return false;
    saved--;
    return true;
  };

  /** The lane that has been empty for the longest time, so that messages don't cover each other. */
  const lane = (all: number[], t: number) => {
    let i = 0;
    all.forEach((v, j) => { if (v < all[i] - 1e-9) i = j; });
    all[i] = Math.max(t, all[i] + .13);
    return { lane: i, start: all[i] };
  };
  const send = (user: User, t: number) => {
    const { lane: i, start } = lane(lanes, t);
    user.current = { user, number: ++user.sent, t0: start, arrives: start + TRAVEL, lane: i, backLane: 0, state: 'going' };
    user.next = undefined;
    user.state = 'waits';
    requests.push(user.current);
  };
  const reply = (r: Request, t: number, ok: boolean) => {
    const { lane: i, start } = lane(backLanes, t);
    Object.assign(r, { b0: start, b1: start + TRAVEL, backLane: i, ok, state: 'coming back' });
  };
  const fail = (user: User, t: number) => {
    user.current = undefined;
    const pause = rules.retry(user.sent, random, pay);
    user.state = pause === undefined ? 'gone' : 'pauses';
    if (pause !== undefined) user.next = t + pause;
  };
  const isUseful = (r: Request) => r.user.current === r;

  for (let t = 0; t <= rules.length + 1e-9; t += TICK) {
    for (const u of users) {
      if (u.next === undefined || u.next > t) continue;
      if (!u.sent && rules.budget) saved = Math.min(2, saved + rules.budget);
      send(u, t);
    }
    const isDown = during(rules.down, t);
    for (const r of requests) {
      if (r.state === 'going' && r.arrives <= t) {
        if (isDown || line.length >= (rules.longestLine ?? Infinity)) reply(r, t + .02, false);
        else {
          r.state = 'in line';
          line.push(r);
        }
      }
      if (r.state === 'coming back' && r.b1! <= t) {
        r.state = 'over';
        if (isUseful(r)) {
          if (r.ok) {
            r.user.state = 'done';
            r.useful = true;
            r.user.current = undefined;
          } else fail(r.user, t);
        }
      }
      // Too late: the user doesn't wait any more. But the server doesn't know that.
      if (isUseful(r) && t - r.t0 >= PATIENCE && r.state !== 'over') fail(r.user, t);
    }
    if (work && t >= work.b) {
      answers.push({ t, useful: isUseful(work.request) });
      reply(work.request, t, true);
      work = undefined;
    }
    if (!work && !isDown && line.length) {
      const request = line.shift()!;
      request.state = 'in work';
      work = { request, a: t, b: t + (during(rules.slow, t) ? SLOW_WORK : 1 / CAPACITY) };
    }
    log.push({ t, line: line.map(isUseful), work: work && { useful: isUseful(work.request), a: work.a, b: work.b }, done: count('done'), gone: count('gone'), waiting: count('waits', 'pauses') });
  }
  // Some answers are still on their way at the end.
  for (const r of requests) if (r.ok && isUseful(r)) r.useful = true;
  return { requests, answers, slow: rules.slow, down: rules.down, log, at: (t: number) => log[Math.max(0, Math.min(log.length - 1, Math.floor(t / TICK + 1e-6)))] };
}
export type Run = ReturnType<typeof simulate>;
