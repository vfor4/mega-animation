import { makeAgenda } from '../events';
import { NEVER } from '../time';

/** How long a message is on its way between the queue and a worker. */
export const GO = .5;
/** After this many tries, a message is set aside. */
const TRIES = 3;

/** A worker takes a message at t0, has it at a, is finished with it at t1, and the queue knows that at `back`. */
export interface Try { w: number; t0: number; a: number; t1: number; back: number; res: 'done' | 'fail' | 'crash' }

/** A message is sent at t0, is in the queue from t1, and is removed at `out`. */
export interface Message {
  id: number; t0: number; t1: number; out: number;
  /** It fails every time. */
  bad?: boolean;
  /** It was set aside. */
  dead?: boolean;
  tries: Try[];
  /** Workers can see it from this moment, unless one of them has it. */
  visible: number;
  held: boolean;
}
/** A worker starts at a. */
export interface Worker { i: number; a: number; busy: boolean; down: number }

export type Arrival = [id: number, t: number, bad?: boolean];
interface Setup {
  arrivals: Arrival[];
  workers: number[];
  /** How long the work takes. */
  D: number;
  /** Worker w crashes this long after it got this message. */
  crash?: { w: number; id: number; after: number };
  /** Nobody takes messages during this time. */
  off?: [number, number];
}
export interface Queue { messages: Message[]; workers: Worker[] }

/** How long a message stays hidden before the queue gives up on a worker. */
export const HIDDEN = 9;

/** One queue: messages arrive, free workers take the first one they can see, and "done" removes it. */
export function simulate({ arrivals, workers: starts, D, crash, off }: Setup): Queue {
  const { at, run } = makeAgenda();
  const messages = arrivals.map(([id, t, bad]): Message => ({ id, bad, t0: t, t1: t + .6, visible: t + .6, tries: [], held: false, out: NEVER }));
  const workers = starts.map((a, i): Worker => ({ i, a, busy: true, down: NEVER }));

  const wake = (t: number) => {
    for (const w of workers) {
      if (w.busy || (off && t >= off[0] && t < off[1])) continue;
      const m = messages.find((m) => m.t1 <= t + 1e-9 && m.out > t && !m.held && m.visible <= t + 1e-9);
      if (!m) return;
      take(w, m, t);
    }
  };
  const take = (w: Worker, m: Message, t: number) => {
    w.busy = m.held = true;
    const a = t + GO;
    const release = (u: number) => {
      m.held = false;
      m.visible = u;
    };
    const free = (u: number) => {
      w.busy = false;
      wake(u);
    };
    if (crash && crash.w === w.i && crash.id === m.id && !m.tries.length) {
      w.down = a + crash.after;
      m.tries.push({ w: w.i, t0: t, a, t1: w.down, back: t + HIDDEN, res: 'crash' });
      at(t + HIDDEN, (u) => { release(u); wake(u); });
      return;
    }
    const t1 = a + (m.bad ? .9 : D), back = t1 + GO;
    m.tries.push({ w: w.i, t0: t, a, t1, back, res: m.bad ? 'fail' : 'done' });
    at(back, (u) => {
      if (m.bad && m.tries.length < TRIES) release(u);
      else {
        m.dead = m.bad;
        m.out = u;
      }
      free(u);
    });
  };

  messages.forEach((m) => at(m.t1, wake));
  workers.forEach((w) => at(w.a, (u) => { w.busy = false; wake(u); }));
  if (off) at(off[1], wake);
  run(200);
  return { messages, workers };
}

/** The try that hides a message right now. */
export const currentTry = (m: Message, s: number) => m.tries.findLast((y) => s >= y.t0 && s < y.back);
export const inQueue = (m: Message, s: number) => s >= m.t1 && s < m.out;
export const waiting = (q: Queue, s: number) => q.messages.filter((m) => inQueue(m, s) && !currentTry(m, s)).length;
/** What worker i has right now. */
export function held(q: Queue, i: number, s: number) {
  for (const m of q.messages) {
    const y = currentTry(m, s);
    if (y && y.w === i && s >= y.a) return { m, y };
  }
  return null;
}
/** All moments when the length of the line may change. */
export const changes = (q: Queue) => q.messages.flatMap((m) => [m.t1, m.out, ...m.tries.flatMap((y) => [y.t0, y.back])]);
