import { makeAgenda } from '../events';
import { NEVER } from '../time';

export const PARTITIONS = 4;
/** How often the flags are saved, how long a worker may be silent, and how long a partition takes to change hands. */
const SAVE = 2.6, MOVE = .9;
export const SILENT = 5;

/** A message is written at t0 and is in its partition from t1, at place i. */
export interface Message { id: string; t0: number; t1: number; p: number; i: number }
/** Worker w reads message i of a partition. */
export interface Reading { i: number; w: number; t0: number; t1: number; ok: boolean }
type History<T> = { t: number; v: T }[];

export interface Partition {
  p: number;
  messages: Message[];
  reads: Reading[];
  /** Over time: how far it is read, how far that is saved (the flag), and which worker reads it. */
  read: History<number>; flag: History<number>; owner: History<number | null>;
}
/** A team of workers, called a consumer group. */
export interface Team { name: string; partitions: Partition[]; start: number; die?: { w: number; t: number; to: number } }

interface Setup {
  name: string;
  messages: Message[][];
  /** How long a worker needs for one message. */
  D: number;
  /** Who reads which partition, and when that changes. */
  owners: number[];
  joins?: { t: number; owners: number[] }[];
  /** Worker w stops at t, and `to` takes over its partitions. */
  die?: Team['die'];
  start?: number;
}

export const valueAt = <T>(h: History<T>, s: number) => h.findLast((x) => x.t <= s)!.v;

/** One team that reads the partitions. */
export function simulate({ name, messages, D, owners, joins = [], die, start = 0 }: Setup): Team {
  const { at, run } = makeAgenda();
  const workers: Record<number, { busy: boolean; dead: number }> = {}, worker = (k: number) => (workers[k] ??= { busy: false, dead: NEVER });

  interface Live extends Partition { pos: number; saved: number; own: number | null; next: number | null }
  const partitions = messages.map((list, p): Live => ({
    p, messages: list, reads: [], pos: 0, saved: 0, own: owners[p], next: null,
    read: [{ t: -1, v: 0 }], flag: [{ t: -1, v: 0 }], owner: [{ t: -1, v: owners[p] }],
  }));
  const setOwner = (x: Live, t: number, v: number | null) => {
    x.own = v;
    x.owner.push({ t, v });
  };
  const setPosition = (x: Live, t: number, v: number) => {
    x.pos = v;
    x.read.push({ t, v });
  };
  const save = (x: Live, t: number) => {
    if (x.saved === x.pos) return;
    x.saved = x.pos;
    x.flag.push({ t, v: x.saved });
  };

  /** A free worker takes the message that has waited longest in its partitions. */
  const work = (k: number, t: number) => {
    const me = worker(k);
    if (me.busy || t >= me.dead || t < start) return;
    const x = partitions.filter((x) => x.own === k && x.pos < x.messages.length && x.messages[x.pos].t1 <= t + 1e-9)
      .sort((a, b) => a.messages[a.pos].t1 - b.messages[b.pos].t1)[0];
    if (!x) return;
    me.busy = true;
    const r: Reading = { i: x.pos, w: k, t0: t, t1: t + D, ok: true };
    x.reads.push(r);
    at(t + D, (u) => {
      if (u >= me.dead) {
        r.ok = false;
        r.t1 = me.dead;
        return;
      }
      me.busy = false;
      setPosition(x, u, x.pos + 1);
      if (x.next != null) handOver(x, u);
      work(k, u);
    });
  };
  /** A partition changes hands: the old worker saves, and then there is a short pause. */
  const handOver = (x: Live, t: number) => {
    save(x, t);
    const to = x.next!;
    x.next = null;
    setOwner(x, t, null);
    at(t + MOVE, (u) => {
      setOwner(x, u, to);
      work(to, u);
    });
  };

  partitions.forEach((x) => x.messages.forEach((m) => at(m.t1, (u) => { if (x.own != null) work(x.own, u); })));
  for (const j of joins) {
    at(j.t, (u) => partitions.forEach((x) => {
      if (x.own === j.owners[x.p]) return;
      x.next = j.owners[x.p];
      // Whoever is still busy with a message finishes it first.
      const last = x.reads.at(-1);
      if (!last || last.t1 <= u || !last.ok) handOver(x, u);
    }));
  }
  if (start) at(start, (u) => partitions.forEach((x) => work(x.own!, u)));
  for (let t = start + SAVE; t < 90; t += SAVE) at(t, (u) => partitions.forEach((x) => { if (x.own != null && u < worker(x.own).dead) save(x, u); }));
  if (die) {
    worker(die.w).dead = die.t;
    // No sign of life for a while: someone else goes on from the last saved flag.
    at(die.t + SILENT, (u) => partitions.forEach((x) => {
      if (x.own !== die.w) return;
      if (x.pos !== x.saved) setPosition(x, u, x.saved);
      setOwner(x, u, die.to);
      work(die.to, u);
    }));
  }
  run(80);
  return { name, partitions, start, die };
}
