import { NEVER } from '../time';

/** How long a statement takes. */
export const STATEMENT = .85;
/** How long it takes until the database notices that two transactions wait for each other. */
const NOTICE = 1.7;

export const LEVELS = { ru: 'Read Uncommitted', rc: 'Read Committed', rr: 'Repeatable Read', s: 'Serializable' };
export type Level = keyof typeof LEVELS;
export type Value = number | string;
export type Who = 'A' | 'B';

/** What a program has read so far: the value of each row, and the last version number. */
interface Memory { values: Value[]; num: number }

/** One statement of a transaction. */
export interface Statement {
  kind: 'read' | 'count' | 'write' | 'lock' | 'insert' | 'note' | 'commit' | 'rollback' | 'crash';
  at: number;
  /** Its text on a computer and on a phone. It may contain the value. */
  long: string | ((v: Value) => string);
  short: string | ((v: Value) => string);
  row?: number;
  /** Write: the new value, computed by the program or by the database. */
  set?: (memory: Memory) => Value;
  plus?: number;
  /** Write only if the version number is still the same. */
  check?: boolean;
  /** Insert: the new value. */
  value?: Value;
  /** Count: the answer, from all rows it can see. */
  sum?: (values: Value[]) => Value;
  /** The answer isn't money. */
  plain?: boolean;
  /** Read: show the version number too. */
  numbered?: boolean;
}
/** `after`: this one is a retry, and only starts when that transaction has failed. */
export interface Plan { who: Who; statements: Statement[]; after?: number }

/** One version of a row: written at t, valid from c, thrown away at `dead`. */
export interface Version { v: Value; num: number; by: Transaction | null; t: number; c: number; dead: number }
export interface Transaction extends Plan {
  t0?: number; end: number; ok: boolean | null;
  /** When it looked at what is valid. */
  snapshots: number[];
}
/** A statement that has run, or was stopped. */
export interface Executed extends Statement {
  i: number; by: Transaction; who: Who; t0: number; t1: number;
  shown?: Value; result?: Value; num?: number;
  error?: 'error' | '0 rows' | 'crash';
  /** From when until when it waited for a lock, and since when it has one. */
  waits?: number; goesOn?: number; lockedAt?: number;
  /** The version it read or wrote. */
  from?: number; to?: number;
}
export interface Run {
  rows: Version[][]; transactions: Transaction[]; done: Executed[];
  /** The snapshot stays the same for the whole transaction. */
  fixed: boolean;
  /** Which version of a row a transaction would read right now, or -1. */
  sees(who: Who, row: number, s: number): number;
}

/** A small database that keeps several versions of each row, and follows PostgreSQL's rules. `first`: the rows at the start, or null for one that comes later. */
export function simulate(first: (Value | null)[], plans: Plan[], level: Level): Run {
  interface Live extends Transaction { i: number; memory: Memory; ready: number; read: number[]; wrote: number[]; current: Executed | null; waitsFor: Live | null }
  const rows = first.map((v): Version[] => (v == null ? [] : [{ v, num: 1, by: null, t: -9, c: -9, dead: NEVER }])), lockedBy: (Live | undefined)[] = [], done: Executed[] = [], fixed = level === 'rr' || level === 's';
  const transactions = plans.map((p): Live => ({ ...p, i: 0, memory: { values: [], num: 0 }, ready: 0, end: NEVER, ok: null, snapshots: [], read: [], wrote: [], current: null, waitsFor: null }));

  const visible = (x: Transaction, row: number, snapshot: number, t: number) => rows[row].findLast((v) => v.t <= t && v.dead > t && (v.by === x || level === 'ru' || v.c <= snapshot));
  /** Commits, or throws away everything that it wrote. */
  const finish = (x: Live, t: number, ok: boolean) => {
    x.end = t;
    x.ok = ok;
    for (const v of rows.flat()) {
      if (v.by !== x || v.c < NEVER || v.dead < NEVER) continue;
      if (ok) v.c = t;
      else v.dead = t;
    }
  };

  /** Who comes next, and when. */
  const next = () => {
    let first: { x: Live; t: number } | null = null;
    for (const x of transactions) {
      if (x.end < NEVER || x.i >= x.statements.length || (x.waitsFor && x.waitsFor.end >= NEVER)) continue;
      const { at } = x.statements[x.i];
      let start = at;
      if (x.after != null) {
        const failed = transactions[x.after];
        if (failed.end >= NEVER || failed.ok) continue;
        x.t0 ??= failed.end + .9;
        start = x.t0 + .7 + at;
      }
      const t = x.waitsFor ? x.waitsFor.end + .25 : Math.max(start, x.ready);
      if (!first || t < first.t) first = { x, t };
    }
    return first;
  };

  for (let turn = next(); turn; turn = next()) {
    const { x, t } = turn, o = x.statements[x.i], row = o.row ?? 0;
    if (!x.current) {
      x.current = { ...o, i: 0, by: x, who: x.who, t0: t, t1: NEVER };
      done.push(x.current);
      x.t0 ??= t - .7;
    }
    const e = x.current;
    const complete = (t1: number, result?: Value) => {
      e.t1 = t1;
      e.result = result;
      x.ready = t1 + .35;
      x.i++;
      x.current = x.waitsFor = null;
    };
    const fail = (t1: number, error: Executed['error'], end = t1) => {
      e.error = error;
      complete(t1);
      finish(x, end, false);
    };
    const looks = ['read', 'count', 'write', 'lock', 'insert'].includes(o.kind);
    if (looks && !x.waitsFor && (!fixed || !x.snapshots.length)) x.snapshots.push(t);
    const snapshot = fixed ? x.snapshots[0] : x.waitsFor ? t : x.snapshots.at(-1)!;

    if (o.kind === 'read') {
      const v = visible(x, row, snapshot, t)!;
      x.memory.values[row] = v.v;
      x.memory.num = v.num;
      x.read.push(row);
      Object.assign(e, { shown: v.v, num: v.num, from: rows[row].indexOf(v) });
      complete(t + STATEMENT, v.v);
    } else if (o.kind === 'count') {
      const values = rows.flatMap((_, r) => visible(x, r, snapshot, t)?.v ?? []);
      rows.forEach((_, r) => x.read.push(r));
      e.shown = o.sum!(values);
      complete(t + STATEMENT, e.shown);
    } else if (o.kind === 'insert') {
      rows[row].push({ v: o.value!, num: 1, by: x, t: t + STATEMENT, c: NEVER, dead: NEVER });
      x.wrote.push(row);
      Object.assign(e, { shown: o.value, to: 0 });
      complete(t + STATEMENT);
    } else if (o.kind === 'write' || o.kind === 'lock') {
      const now = x.waitsFor ? t : t + STATEMENT, newest = rows[row].filter((v) => v.dead >= NEVER).at(-1)!, inTheWay = [newest.by as Live | null, lockedBy[row]].find((y) => y && y !== x && y.end > now);
      const value = () => (o.plus ? (newest.v as number) + o.plus : o.set!(x.memory));
      if (inTheWay) {
        x.waitsFor = inTheWay;
        e.waits = now;
        if (o.set) e.shown = o.set(x.memory);
        if (inTheWay.waitsFor === x) {
          // A deadlock: each waits for the other. This one is stopped.
          e.goesOn = now + NOTICE;
          fail(e.goesOn, 'error');
        }
        continue;
      }
      if (x.waitsFor) e.goesOn = t;
      if (fixed && newest.c > snapshot && newest.by !== x) {
        // Somebody changed the row after the snapshot.
        e.shown ??= value();
        fail(now, 'error');
      } else if (o.kind === 'lock') {
        lockedBy[row] = x;
        x.memory.values[row] = newest.v;
        x.read.push(row);
        Object.assign(e, { shown: newest.v, from: rows[row].indexOf(newest), lockedAt: now });
        complete(t + STATEMENT, newest.v);
      } else if (o.check && newest.num !== x.memory.num) {
        e.shown = value();
        fail(now, '0 rows', now + .4);
      } else {
        e.shown = value();
        rows[row].push({ v: e.shown, num: newest.num + 1, by: x, t: now, c: NEVER, dead: NEVER });
        x.wrote.push(row);
        e.to = rows[row].length - 1;
        complete(now, o.plus && e.goesOn ? e.shown : undefined);
      }
    } else if (o.kind === 'note') complete(t + .5);
    else {
      const end = t + STATEMENT;
      // Serializable: two transactions must not both change what the other one has read.
      const tangled = level === 's' && o.kind === 'commit' && transactions.some((y) => y !== x && y.ok && y.end > (x.snapshots[0] ?? NEVER) && x.read.some((r) => y.wrote.includes(r)) && y.read.some((r) => x.wrote.includes(r)));
      if (tangled) fail(end, 'error');
      else if (o.kind === 'crash') fail(end, 'crash');
      else {
        complete(end);
        finish(x, end, o.kind === 'commit');
      }
    }
  }

  done.sort((a, b) => a.t0 - b.t0).forEach((o, i) => { o.i = i; });
  const sees: Run['sees'] = (who, row, s) => {
    const x = transactions.find((x) => x.who === who && x.t0! <= s && s < x.end);
    if (!x || (fixed && !(x.snapshots[0] <= s))) return -1;
    return rows[row].indexOf(visible(x, row, fixed ? x.snapshots[0] : s, s)!);
  };
  return { rows, transactions, done, sees, fixed };
}
