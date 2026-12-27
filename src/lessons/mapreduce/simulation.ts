import { makeAgenda } from '../events';
import { NEVER } from '../time';
import { places, spot, type Move } from './places';

export const MAPS = 6, REDUCES = 4, WORKERS = 4;
/** How long a message takes, and how long the master waits for a silent worker. */
export const MESSAGE = .5, SILENT = 2.6;
const FETCH = .9, LOCAL = .3, SORT = .5, REDUCE = 1.2;

/** Which machines hold a copy of each split. */
const COPIES = [[0, 2], [1, 0], [2, 3], [3, 1], [0, 1], [2, 3]];
export const splitsOn = (worker: number) => COPIES.flatMap((c, i) => (c.includes(worker) ? [i] : []));

/** What the master knows about a task, over time. */
export type State = 'idle' | 'run' | 'done';
export interface Task { i: number; state: State; log: { t: number; state: State; w: number[] }[] }

/** One worker that does one task. A task can be done more than once. */
export interface Run {
  type: 'map' | 'reduce'; id: number; w: number; backup: boolean;
  t0: number; end: number; ok: boolean | null;
  /** Map: when it starts to work, and the split it has to get from another machine first. */
  start: number; read?: { t0: number; t1: number };
  /** Reduce: which files it knows about, which it fetches, and what it has. */
  known: Record<number, { from: number; t: number }>; fetch: { m: number; t0: number; t1: number }[]; got: number[]; busy: boolean;
  /** Reduce: when it starts to sort, to add up, and when its temporary file is there. */
  sort: number; add: number; temp: number;
}
export interface Message { w: number; dir: 1 | -1; s: string; line: number; t0: number; t1: number }

export interface Job {
  offset: number;
  maps: Task[]; reduces: Task[]; runs: Run[]; messages: Message[]; moves: Move[];
  /** The map results on the disks of the workers. */
  disk: { w: number; m: number; t: number }[];
  end: number;
  deadAt: number[];
  /** When the master gives a dead worker up. */
  givenUpAt: number[];
  big: (reduce: number) => number;
  lastMap: number;
}
interface Setup {
  /** The job starts at this moment. */
  offset?: number;
  mapTimes?: number[];
  /** How much bigger the part for a reduce task is. */
  big?: Job['big'];
  slow?: { w: number; t: number; factor: number };
  die?: { w: number; t: number };
  /** The master starts backup tasks near the end. */
  backup?: boolean;
}

/** Files on the network must not cover each other at these widths. */
const WIDTHS = [358, 662, 984].map(places);

/** One MapReduce job: a master that hands out tasks, and four workers that do them. */
export function simulate({ offset = 0, mapTimes = [2.6, 3.6, 4.6, 5.6, 2.8, 4.1], big = () => 1, slow, die, backup }: Setup = {}): Job {
  const { at, run } = makeAgenda(1e-9);
  const makeTasks = (n: number) => Array.from({ length: n }, (_, i): Task => ({ i, state: 'idle', log: [{ t: -1, state: 'idle', w: [] }] }));
  const maps = makeTasks(MAPS), reduces = makeTasks(REDUCES), runs: Run[] = [], messages: Message[] = [], moves: Move[] = [], disk: Job['disk'] = [];
  const free = [0, 1, 2, 3], deadAt = [NEVER, NEVER, NEVER, NEVER], givenUpAt = [NEVER, NEVER, NEVER, NEVER];
  let end = NEVER, news = 0;

  const setState = (x: Task, t: number, state: State, w: number[]) => {
    x.state = state;
    x.log.push({ t, state, w });
  };
  const send = (t: number, w: number, dir: Message['dir'], s: string, line: number) => messages.push({ w, dir, s, line, t0: t, t1: t + MESSAGE });
  const slower = (w: number, t: number) => (slow && w === slow.w && t >= slow.t ? slow.factor : 1);
  const lastOf = (x: Task) => x.log.at(-1)!;
  const dead = (w: number, t: number) => deadAt[w] <= t;

  const covers = (m: Move, G: (typeof WIDTHS)[number]) => {
    for (let u = 0; u <= 1; u += .05) {
      const s = m.t0 + (m.t1 - m.t0) * u, a = spot(G, m, s);
      for (const o of moves) {
        if (s < o.t0 || s >= o.t1) continue;
        const b = spot(G, o, s);
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 1) return true;
      }
    }
    return false;
  };
  /** Sends a file. It waits a moment when another one is in its way. */
  const move = (file: Omit<Move, 't0' | 't1'>, t: number, time: number) => {
    const m: Move = { ...file, t0: t, t1: t + time };
    for (let i = 0; i < 25; i++) {
      m.t0 = t + i * .06;
      m.t1 = m.t0 + time;
      if (!WIDTHS.some((G) => covers(m, G))) break;
    }
    moves.push(m);
    return m;
  };

  /** When only one reduce task is left, a second worker may do it too. */
  const straggler = (k: number, t: number) => {
    const done = reduces.filter((r) => r.state === 'done');
    if (!backup || reduces.length - done.length !== 1 || t < Math.max(...done.map((r) => lastOf(r).t)) + 1.3) return;
    return reduces.find((r) => r.state === 'run' && lastOf(r).w.length < 2 && !lastOf(r).w.includes(k));
  };

  /** The master gives each free worker a task: first map tasks, if possible where the split already is. */
  const assign = (t: number) => {
    for (const k of [...free]) {
      if (givenUpAt[k] <= t) continue;
      const map = maps.find((m) => m.state === 'idle' && COPIES[m.i].includes(k)) || maps.find((m) => m.state === 'idle');
      const reduce = map ? undefined : reduces.find((r) => r.state === 'idle'), second = map || reduce ? undefined : straggler(k, t), task = map || reduce || second;
      if (!task) continue;
      free.splice(free.indexOf(k), 1);
      setState(task, t, 'run', second ? [...lastOf(task).w, k] : [k]);
      send(t, k, 1, (map ? 'map ' : 'red ') + task.i, 0);
      const e: Run = {
        type: map ? 'map' : 'reduce', id: task.i, w: k, backup: !!second, t0: t + MESSAGE, end: NEVER, ok: null,
        start: NEVER, known: {}, fetch: [], got: [], busy: false, sort: NEVER, add: NEVER, temp: NEVER,
      };
      if (!map) maps.forEach((m) => { if (m.state === 'done') e.known[m.i] = { from: lastOf(m).w[0], t: t + MESSAGE }; });
      runs.push(e);
      at(t + MESSAGE, (u) => (map ? doMap(e, u) : fetchNext(e, u)));
    }
  };

  const doMap = (e: Run, t: number) => {
    const copies = COPIES[e.id];
    e.start = t;
    if (!copies.includes(e.w)) {
      const from = copies.find((k) => deadAt[k] > t)!, file = move({ from, to: e.w, s: `s${e.id}` }, t, FETCH * 1.4);
      e.read = { t0: t, t1: file.t1 };
      e.start = file.t1;
    }
    at(e.start + mapTimes[e.id] * slower(e.w, t), (u) => {
      if (dead(e.w, u)) return;
      e.end = u;
      e.ok = true;
      disk.push({ w: e.w, m: e.id, t: u });
      send(u, e.w, -1, `done ${e.id}`, 1);
      at(u + MESSAGE, (z) => {
        setState(maps[e.id], z, 'done', [e.w]);
        free.push(e.w);
        // The master tells everyone who is reducing where the new files are.
        const line = 2 + news++ % 2;
        runs.filter((r) => r.type === 'reduce' && r.end > z && deadAt[r.w] > z).forEach((r) => {
          send(z, r.w, 1, `m${e.id} W${e.w + 1}`, line);
          at(z + MESSAGE, (y) => {
            r.known[e.id] = { from: e.w, t: y };
            if (!r.busy) fetchNext(r, y);
          });
        });
        assign(z);
      });
    });
  };

  /** A reduce task gets its part of every map result, one after the other. */
  const fetchNext = (e: Run, t: number) => {
    if (dead(e.w, t) || e.got.length === MAPS) return;
    const i = Array.from({ length: MAPS }, (_, i) => (i + e.id) % MAPS).find((i) => !e.got.includes(i) && e.known[i] && deadAt[e.known[i].from] > t);
    if (i == null) return;
    e.busy = true;
    const { from } = e.known[i], time = from === e.w ? LOCAL : FETCH * big(e.id) * slower(e.w, t);
    const file = from === e.w ? { t0: t, t1: t + time } : move({ from, to: e.w, s: `${i}-${e.id}`, big: big(e.id) }, t, time);
    e.fetch.push({ m: i, t0: file.t0, t1: file.t1 });
    at(file.t1, (u) => {
      e.busy = false;
      if (dead(e.w, u)) return;
      e.got.push(i);
      if (e.got.length < MAPS) fetchNext(e, u);
      else addUp(e, u);
    });
  };

  const addUp = (e: Run, t: number) => {
    const factor = big(e.id) * slower(e.w, t);
    e.sort = t;
    e.add = t + SORT * big(e.id) * slower(e.w, t);
    at(e.add, (u) => { if (!dead(e.w, u)) e.temp = move({ out: true, from: e.w, to: e.w, s: `out ${e.id}` }, u, MESSAGE).t1; });
    at(e.add + REDUCE * factor, (u) => {
      if (dead(e.w, u)) return;
      e.end = u;
      e.ok = true;
      send(u, e.w, -1, 'done', 1);
      at(u + MESSAGE, (z) => {
        free.push(e.w);
        if (reduces[e.id].state !== 'done') {
          setState(reduces[e.id], z, 'done', [e.w]);
          if (reduces.every((r) => r.state === 'done')) end = z;
          if (backup) at(z + 1.4, assign);
        }
        assign(z);
      });
    });
  };

  if (die) {
    const { w } = die;
    at(die.t, (t) => {
      deadAt[w] = t;
      for (const e of runs) if (e.w === w && e.end > t) Object.assign(e, { end: t, ok: false });
      at(t + SILENT, (u) => {
        givenUpAt[w] = u;
        if (free.includes(w)) free.splice(free.indexOf(w), 1);
        // Finished map tasks have to run again too, because their files are gone.
        for (const x of [...maps, ...reduces]) if (lastOf(x).w[0] === w && (x.state === 'run' || (x.state === 'done' && maps.includes(x)))) setState(x, u, 'idle', []);
        assign(u);
      });
    });
  }
  at(.9, assign);
  run(80);

  shift([messages, moves, disk, runs, ...runs.map((e) => [...e.fetch, ...Object.values(e.known), ...(e.read ? [e.read] : [])]), ...[...maps, ...reduces].map((x) => x.log)].flat(), offset);
  return {
    offset, maps, reduces, runs, messages, moves, disk, end: end + offset, deadAt: deadAt.map((t) => t + offset), givenUpAt: givenUpAt.map((t) => t + offset), big,
    lastMap: Math.max(...maps.map((m) => m.log.find((l) => l.state === 'done')!.t)),
  };
}

/** Moves all times, for a job that starts later. */
function shift(list: object[], by: number) {
  for (const o of list as Record<string, unknown>[]) {
    for (const k of ['t', 't0', 't1', 'end', 'start', 'sort', 'add', 'temp']) {
      const v = o[k];
      if (typeof v === 'number' && v < NEVER / 10) o[k] = v + by;
    }
  }
}
