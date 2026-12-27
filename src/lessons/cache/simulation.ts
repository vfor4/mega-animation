import { makeAgenda } from '../events';
import { NEVER } from '../time';

/** How long a question or an answer is on its way, and how long the Shop thinks before it asks. */
export const HOP = .55;
const THINK = .25;
/** The Shop shows this many customers at once. */
export const ROWS = 7;
/** The database does this many questions at a time. */
const AT_ONCE = 3;
const PRICES: Record<string, number> = { mug: 8, lamp: 30, bag: 20, pen: 2 };

export type Span = [from: number, to: number];
export const inside = (spans: Span[], t: number) => spans.some(([a, b]) => t >= a && t < b);

/** What a customer looks at, or a new price that the owner sets (and `del`: deletes the copy too). */
export type Order = [t: number, item: string, change?: { set: number; del?: boolean }];
export interface Request {
  id: number; item: string; t0: number; row: number;
  set?: number; del?: boolean;
  /** What happens to it over time. */
  log: { t: number; s: string }[];
  end?: number;
  res?: 'ok' | 'done' | 'fail' | 'sorry';
  /** The price it got, where that came from, and if it was an old one. */
  v?: number; from?: 'cache' | 'db' | 'shared' | 'write'; old?: boolean;
  asksDatabase?: boolean;
}
/** Something on its way between the Shop and the cache or the database. */
export interface Chip { r: number; to: 'cache' | 'db'; dir: 1 | -1; t0: number; t1: number; s: string }
/** A copy in the cache: what, its price, when it runs out, and when it was last asked for. */
export interface Copy { k: string; v: number; exp: number; used: number }
type History<T> = { t: number; v: T }[];

export interface Shop {
  requests: Request[];
  chips: Chip[];
  prices: History<Record<string, number>>;
  copies: History<(Copy | null)[]>;
  /** How many questions the database works on, how many wait, and what they ask for. */
  load: { t: number; n: number; w: number; list: string[] }[];
}
export interface Setup {
  orders: Order[];
  /** How long a copy lives. */
  ttl?: number;
  /** How long the database needs for one question, and when it is slower. */
  work?: number; slow?: Span[];
  /** What is in the cache at first: item, last asked for, runs out. */
  init?: [item: string, used: number, exp?: number][];
  /** When the Shop shares one answer, and when it lets only a few questions through. */
  share?: Span[]; limit?: Span[];
  down?: Span[]; dbDown?: Span[];
}

/** One Shop, one cache with 3 places, and one database. */
export function simulate({ orders, ttl = NEVER, work = 1.6, slow = [], init = [], share = [], limit = [], down = [], dbDown = [] }: Setup, length: number): Shop {
  const { at, run } = makeAgenda(1e-9);
  const requests: Request[] = [], chips: Chip[] = [], price = { ...PRICES }, prices: Shop['prices'] = [{ t: -99, v: { ...price } }];
  const cache: (Copy | null)[] = [null, null, null], copies: Shop['copies'] = [], load: Shop['load'] = [{ t: -99, n: 0, w: 0, list: [] }];
  /** Customers who wait for the answer that the first one gets. */
  const shared: Record<string, { first: Request; others: Request[] }> = {};
  let working: Request[] = [], line: Request[] = [];

  const saveCache = (t: number) => copies.push({ t, v: cache.map((c) => c && { ...c }) });
  const saveLoad = (t: number) => load.push({ t, n: working.length, w: line.length, list: working.map((r) => r.item) });
  const placeOf = (item: string) => cache.findIndex((c) => c?.k === item);
  const send = (r: Request, to: Chip['to'], dir: Chip['dir'], t: number, s: string) => chips.push({ r: r.row, to, dir, t0: t, t1: t + HOP, s });
  const say = (r: Request, t: number, s: string) => r.log.push({ t, s });
  const finish = (r: Request, t: number, res: NonNullable<Request['res']>, v?: number, from?: Request['from']) => {
    if (r.end) return;
    Object.assign(r, { end: t, res, v, from, old: res === 'ok' && v !== price[r.item] });
    say(r, t, res);
  };
  /** A copy is thrown away when its time is up, unless there is a newer one by then. */
  const expire = (i: number, t: number) => {
    const copy = cache[i];
    at(t, (u) => {
      if (cache[i] !== copy) return;
      cache[i] = null;
      saveCache(u);
    });
  };

  init.forEach(([k, used, exp], i) => { cache[i] = { k, v: PRICES[k], exp: exp ?? NEVER, used }; });
  saveCache(-99);

  /** The database starts on the next questions, as long as it has room. */
  const workOn = (t: number) => {
    while (working.length < AT_ONCE && line.length) {
      const r = line.shift()!;
      working.push(r);
      at(t + (r.set ? .8 : inside(slow, t) ? 4.5 : work), (u) => {
        if (!working.includes(r)) return;
        working = working.filter((x) => x !== r);
        if (r.set) {
          price[r.item] = r.set;
          prices.push({ t: u, v: { ...price } });
        }
        const v = price[r.item];
        workOn(u);
        saveLoad(u);
        send(r, 'db', -1, u, r.set ? 'ok' : `$${v}`);
        at(u + HOP, (z) => answer(r, z, v));
      });
    }
    saveLoad(t);
  };

  /** Puts a copy into the cache. When it is full, the one that nobody asked for the longest leaves. */
  const store = (r: Request, t: number, v: number) => {
    send(r, 'cache', 1, t, `$${v}`);
    at(t + HOP, (u) => {
      if (inside(down, u)) return;
      let i = placeOf(r.item);
      if (i < 0) i = cache.indexOf(null);
      if (i < 0) i = cache.reduce((best, c, j) => (c!.used < cache[best]!.used ? j : best), 0);
      cache[i] = { k: r.item, v, exp: u + ttl, used: u };
      saveCache(u);
      if (ttl < NEVER) expire(i, u + ttl);
    });
  };

  /** The answer of the database is back at the Shop. */
  const answer = (r: Request, t: number, v: number) => {
    if (r.set && r.del) {
      say(r, t, 'del');
      send(r, 'cache', 1, t, 'x');
      at(t + HOP, (u) => {
        const i = placeOf(r.item);
        if (i >= 0) {
          cache[i] = null;
          saveCache(u);
        }
        finish(r, u, 'done', r.set, 'write');
      });
      return;
    }
    if (r.set) return finish(r, t, 'done', r.set, 'write');
    finish(r, t, 'ok', v, 'db');
    if (!inside(down, t)) store(r, t, v);
    if (shared[r.item]?.first === r) {
      shared[r.item].others.forEach((x) => finish(x, t, 'ok', v, 'shared'));
      delete shared[r.item];
    }
  };

  const askDatabase = (r: Request, t: number) => {
    if (inside(share, t) && !r.set) {
      if (shared[r.item]) {
        shared[r.item].others.push(r);
        say(r, t, 'share');
        return;
      }
      shared[r.item] = { first: r, others: [] };
    }
    if (inside(limit, t) && requests.filter((x) => x.asksDatabase && !x.end).length >= AT_ONCE) return finish(r, t, 'sorry');
    r.asksDatabase = true;
    say(r, t, 'db');
    send(r, 'db', 1, t, r.set ? `$${r.set}` : '?');
    at(t + HOP, (u) => {
      if (inside(dbDown, u)) {
        at(u + .3, (z) => finish(r, z, 'fail'));
        return;
      }
      line.push(r);
      workOn(u);
    });
  };

  const askCache = (r: Request, t: number) => {
    say(r, t, 'cache');
    send(r, 'cache', 1, t, '?');
    at(t + HOP, (u) => {
      if (inside(down, u)) {
        at(u + .25, (z) => askDatabase(r, z));
        return;
      }
      const copy = cache[placeOf(r.item)];
      if (copy) {
        const { v } = copy;
        copy.used = u;
        saveCache(u);
        send(r, 'cache', -1, u, `$${v}`);
        at(u + HOP, (z) => finish(r, z, 'ok', v, 'cache'));
      } else {
        send(r, 'cache', -1, u, 'no');
        at(u + HOP, (z) => askDatabase(r, z));
      }
    });
  };

  /** A free row in the Shop, or else the row of the customer who was finished first. */
  const freeRow = (t: number) => {
    for (let i = 0; i < ROWS; i++) if (!requests.some((x) => x.row === i && !(x.end! + 1.1 <= t))) return i;
    const done = requests.filter((x) => x.end && x.end + HOP <= t && !requests.some((y) => y.row === x.row && y.t0 > x.t0));
    return done.sort((a, b) => a.end! - b.end!)[0]?.row ?? ROWS;
  };

  orders.forEach(([t, item, change], id) => at(t, (u) => {
    const r: Request = { id, item, t0: u, row: freeRow(u), log: [], ...change };
    requests.push(r);
    say(r, u, 'new');
    at(u + THINK, (z) => (r.set ? askDatabase(r, z) : askCache(r, z)));
  }));
  init.forEach(([, , exp], i) => { if (exp != null) expire(i, exp); });
  for (const [a] of dbDown) at(a, (u) => {
    [...working, ...line].forEach((r) => finish(r, u, 'fail'));
    working = [];
    line = [];
    saveLoad(u);
  });
  for (const [a] of down) at(a, (u) => {
    cache.fill(null);
    saveCache(u);
  });
  run(length + 8);
  return { requests, chips, prices, copies, load };
}
