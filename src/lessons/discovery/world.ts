import { NEVER } from '../time';

/** A copy checks in this often, and is taken off the list after this long without a check-in. */
export const BEAT = 2, EXPIRE = 6;
/** A caller gets a new list this often, and makes a call this often. */
const FETCH = 2, EVERY = 1.2;
/** How long a message travels, a good call takes, and a caller waits for an answer that never comes. */
export const GO = .3;
const OKAY = .6, LATE = .9;

/** A copy of Payment. It runs from a to b. */
export interface Copy {
  id: number; a: number; b: number;
  /** When it starts to run. This is long ago if it runs before the story begins. */
  live: number;
  beats: { t0: number; t1: number; ok: boolean }[];
  /** It says goodbye before it shuts down. */
  bye?: { t0: number; t1: number };
}
interface Try { id: number; t0: number; t1: number; ok: boolean }
export interface Caller {
  mode: 'fixed' | 'list' | 'router';
  calls: { t0: number; t1: number; ok: boolean; tries: Try[] }[];
  lists: { t: number; ids: number[] }[];
  fetches: { t0: number; tm: number; t1: number; ok: boolean }[];
}

export interface World {
  copies: Copy[];
  /** Left, and right. */
  callers: Caller[];
  /** When the registry is down. */
  down: [number, number] | null;
  registryUp(s: number): boolean;
  /** When the registry last heard from a copy. */
  heard(c: Copy, s: number): number;
  /** Is the copy on the list? This follows only from the check-ins that arrived. */
  listed(c: Copy, s: number): boolean;
  alive(c: Copy, s: number): boolean;
}

const old = (id: number) => -12 + id * .5;
const COPIES: Record<string, [id: number, from: number, to?: number, bye?: boolean][]> = {
  normal: [[1, 6.4], [2, 6.9], [3, 7.4]],
  crash: [[1, old(1), 4], [2, old(2)], [3, old(3)], [4, 16.5]],
  busy: [[1, old(1)], [2, old(2)], [3, 4.2], [4, 5.4, 17.4, true]],
  reg: [[1, old(1)], [2, old(2)], [3, old(3)], [4, 9.4]],
  router: [[1, old(1)], [2, old(2), 8.6], [3, old(3)]],
};

/** Copies of Payment that start and stop, a registry they check in with, and two callers. */
export function makeWorld(bad: string, end: number): World {
  const down: World['down'] = bad === 'reg' ? [4, 16] : null, registryUp = (s: number) => !down || s < down[0] || s >= down[1];

  const copies = COPIES[bad].map(([id, a, b = NEVER, bye]): Copy => {
    const beats: Copy['beats'] = [];
    for (let k = 0, t = a + .2; t < Math.min(b, end); t = a + .2 + ++k * BEAT) beats.push({ t0: t, t1: t + .4, ok: registryUp(t + .4) });
    return { id, a, b, live: bad === 'normal' ? -20 : a, beats, bye: bye ? { t0: b - .5, t1: b - .1 } : undefined };
  });

  const heard = (c: Copy, s: number) => {
    let last = -NEVER;
    for (const b of c.beats) if (b.ok && b.t1 <= s) last = b.t1;
    // After a break, the registry gives everyone on its list a fresh start.
    return down && s >= down[1] && last > -1e8 && last < down[1] ? down[1] : last;
  };
  const listed = (c: Copy, s: number) => {
    const at = down && s >= down[0] && s < down[1] ? down[0] - 1e-6 : s, last = heard(c, at);
    return last > -1e8 && !(c.bye && c.bye.t1 <= at) && at - last <= EXPIRE;
  };
  const alive = (c: Copy, s: number) => s >= c.live && s < c.b;

  const callers = (bad === 'router' ? ['list', 'router'] as const : ['fixed', 'list'] as const).map((mode, r): Caller => {
    const c: Caller = { mode, calls: [], lists: [], fetches: [] };
    if (mode !== 'fixed') {
      for (let t = bad === 'normal' ? 10.4 : -3 + r * .3; t < end; t += FETCH) {
        const tm = t + GO, ok = registryUp(tm);
        c.fetches.push({ t0: t, tm, t1: tm + GO, ok });
        if (ok) c.lists.push({ t: tm + GO, ids: copies.filter((x) => listed(x, tm)).map((x) => x.id) });
      }
    }
    let turn = 0;
    for (let t = r ? (bad === 'normal' ? 12.1 : mode === 'router' ? 1 : 1.3) : .7; t < end; t += EVERY) {
      const tries: Try[] = [];
      let s = mode === 'router' ? t + GO : t, ok = false;
      const call = (id: number) => {
        const copy = copies.find((x) => x.id === id), good = !!copy && alive(copy, s + GO), t1 = s + (good ? OKAY : LATE);
        tries.push({ id, t0: s, t1, ok: good });
        s = t1;
        return good;
      };
      if (mode === 'fixed') ok = call(1);
      else {
        const ids = c.lists.findLast((l) => l.t <= s)?.ids ?? [];
        if (!ids.length) continue;
        for (let j = 0; j < ids.length && !ok; j++) ok = call(ids[turn++ % ids.length]);
      }
      c.calls.push({ t0: t, t1: mode === 'router' ? s + GO : s, ok, tries });
    }
    return c;
  });
  return { copies, callers, down, registryUp, heard, listed, alive };
}
