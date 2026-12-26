/**
 * A small running system. It writes down what was where, from when to when, and draws nothing.
 * Every drawing is a function of this log and a time t, which is what makes rewind work.
 *
 * A request is written as a story: a generator that goes somewhere, waits for a thread, works and
 * comes back. `yield*` lets time pass. All times are in ms of the story, not of the screen.
 */

/** ring = going out, full = coming back, quick = a quick stand-in answer, fail = failed. */
export type Look = 'ring' | 'full' | 'quick' | 'fail';
/** A dot is a request, a page is a message or data to save, and a check is a small question between machines. */
export type Shape = 'dot' | 'page' | 'check';
/** What the yellow item is doing. With three values: the words change after some ms. */
export type Say = string | [first: string, after: number, then: string];

export interface Seg {
  k: 'go' | 'stay' | 'wait';
  t0: number;
  t1: number;
  look: Look;
  say?: Say;
  /** go: from a to b. */
  a?: string;
  b?: string;
  /** go: how many others stood in line where it turned round. */
  skip?: number;
  /** stay and wait: where. */
  at?: string;
  slot?: number;
  /** stay: it only waits for others, so this is no work. */
  idle?: boolean;
  /** It did not travel here. Its caller stopped waiting for it. */
  snap?: boolean;
  /** wait: inside a part, such as a queue, and not on the road in front of it. */
  inside?: boolean;
  /** wait: those who came earlier. */
  ahead?: Seg[];
}

type Cmd = { ms: number } | { park: (resume: (value?: unknown) => void) => void };
export type Proc<T = void> = Generator<Cmd, T, any>;
type Task = { kill: () => void };

export interface Entry<T = unknown> { t: number; v: T }
export interface Hold { at: string; slot: number; t0: number; t1: number }

const KEEP = 1150; // How long finished requests stay in the log.
const REST = 10; // How long after one yellow request the next one starts.

export class Req {
  t0: number;
  end: number | null = null;
  segs: Seg[] = [];
  holds: Hold[] = [];
  /** How long it has waited for a call, against how long it may. */
  timers: { at: string; slot: number; t0: number; t1: number; ms: number }[] = [];
  states: Entry<string>[] = [];
  hero = false;
  look: Look = 'ring';
  result: Look = 'full';
  /** Said after it has ended. */
  done = '';
  /** Free notes for the lesson. */
  data: Record<string, any> = {};
  root: Req;
  /** How many of this request and its messages are still on their way, and when the last one ended. */
  open = 0;
  over: number | null = null;
  private slots = new Map<string, number>();
  private snap = false;
  private skip = 0;

  constructor(readonly w: World, readonly id: number, readonly kind: string, public place: string, readonly shape: Shape, readonly follow: boolean, parent?: Req) {
    this.t0 = w.now;
    this.root = parent?.root ?? this;
    this.root.open++;
    this.root.over = null;
  }

  private log(s: Omit<Seg, 't0' | 't1' | 'look'>, ms: number) {
    const p = this.segs.at(-1);
    if (p && p.t1 > this.w.now) p.t1 = this.w.now;
    this.segs.push({ ...s, look: this.look, t0: this.w.now, t1: this.w.now + ms, ...(this.snap && { snap: true }) });
    this.snap = false;
  }

  *go(b: string, say?: Say, ms = this.w.hop): Proc {
    this.log({ k: 'go', a: this.place, b, say, skip: this.skip }, ms);
    this.skip = 0;
    yield { ms };
    this.place = b;
  }

  *work(ms: number, say?: Say): Proc {
    this.log({ k: 'stay', at: this.place, slot: this.slots.get(this.place) ?? 0, say }, ms);
    yield { ms };
  }

  /** Stays where it is while it waits for something else. */
  *idle(what: Proc<any>, say?: Say): Proc<any> {
    this.log({ k: 'stay', at: this.place, slot: this.slots.get(this.place) ?? 0, say, idle: true }, Infinity);
    return yield* what;
  }

  *pause(ms: number, say?: Say): Proc {
    this.log({ k: 'stay', at: this.place, slot: this.slots.get(this.place) ?? 0, say, idle: true }, ms);
    yield { ms };
  }

  /** Takes a slot in `at`, does something and gives the slot back. False if even the line was full. */
  *in(at: string, body: () => Proc<any>, o: { pool?: [from: number, to: number]; line?: number; say?: Say; queue?: string } = {}): Proc<boolean> {
    const { w } = this;
    const node = w.node(at);
    const pool = o.pool ?? [0, node.n];
    const same = () => node.waiters.filter((x) => x.pool[0] === pool[0]);
    const line = o.line ?? node.line;
    if (w.free(at, pool) < 0 && same().length >= line) {
      this.skip = line;
      return false;
    }
    const me = { r: this, pool, dynamic: !o.pool, got: -1, resume: () => {} };
    const ahead = same().map((x) => x.r.segs.at(-1)!);
    node.waiters.push(me);
    let hold: Hold | null = null;
    try {
      w.grant(at);
      if (me.got < 0) {
        this.log({ k: 'wait', at: o.queue ?? at, ahead, say: o.say, ...(o.queue && { inside: true }) }, Infinity);
        yield { park: (go) => (me.resume = go) };
      }
      this.slots.set(at, me.got);
      this.holds.push((hold = { at, slot: me.got, t0: w.now, t1: Infinity }));
      yield* body();
      return true;
    } finally {
      const i = node.waiters.indexOf(me);
      if (i >= 0) node.waiters.splice(i, 1);
      if (me.got >= 0) {
        node.slots[me.got] = null;
        if (hold) hold.t1 = w.now;
        w.later(() => w.grant(at));
      }
    }
  }

  /** Does something, but gives up after some ms. It is then back where it started. */
  *within(ms: number | null, body: Proc<any>): Proc<boolean> {
    if (ms === null) {
      yield* body;
      return true;
    }
    const { w, place } = this;
    const timer = { at: place, slot: this.slots.get(place) ?? 0, t0: w.now, t1: Infinity, ms };
    this.timers.push(timer);
    let task: Task | null = null;
    try {
      const ok: boolean = yield {
        park: (resume) => {
          let over = false;
          const end = (v: boolean) => { if (!over) { over = true; resume(v); } };
          task = w.run(body, () => end(true));
          w.at(w.now + ms, () => { if (!over) { task!.kill(); end(false); } });
        },
      };
      if (!ok) { this.place = place; this.snap = true; }
      return ok;
    } finally {
      timer.t1 = w.now;
      (task as Task | null)?.kill();
    }
  }

  /** Sends a message of its own, which is yellow too if this one is. */
  send(kind: string, story: (r: Req) => Proc<any>, o: { shape?: Shape; from?: string } = {}): Req {
    return this.w.spawn(kind, o.from ?? this.place, story, { shape: o.shape ?? 'dot', parent: this });
  }

  fail(done?: string) { this.look = this.result = 'fail'; if (done) this.done = done; }
  quick(done?: string) { this.look = this.result = 'quick'; if (done) this.done = done; }
  answer(done?: string) { this.look = this.result = 'full'; if (done) this.done = done; }
  /** Asks again after a failure. */
  again() { this.look = 'ring'; }
  state(v: string) { this.states.push({ t: this.w.now, v }); }
  move(n: number, v?: string) { this.w.moves.push({ t: this.w.now, n, r: this.root }); if (v) this.root.states.push({ t: this.w.now, v }); }
}

interface Waiter { r: Req; pool: [number, number]; dynamic: boolean; got: number; resume: () => void }
export interface Station { n: number; line: number; slots: (Req | null)[]; waiters: Waiter[] }
export interface Setup { hop?: number; seed?: number; stations: Record<string, { slots: number; line?: number }>; start: Record<string, unknown> }

export class World {
  now = 0;
  hop: number;
  reqs: Req[] = [];
  moves: { t: number; n: number; r?: Req }[] = [];
  hero: Req | null = null;
  readonly logs = new Map<string, Entry[]>();
  private events: { t: number; fn: () => void }[] = [];
  private stations = new Map<string, Station>();
  private hooks = new Map<string, ((v: any, was: any) => void)[]>();
  private ids = 0;
  private seed: number;

  constructor(o: Setup) {
    this.hop = o.hop ?? 14;
    this.seed = o.seed ?? 21;
    for (const [id, { slots, line = Infinity }] of Object.entries(o.stations)) this.stations.set(id, { n: slots, line, slots: Array(slots).fill(null), waiters: [] });
    for (const [key, v] of Object.entries(o.start)) this.logs.set(key, [{ t: -1, v }]);
  }

  rnd() {
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /* ---------- values that the drawings can read, such as "payment is slow" ---------- */
  get<T = any>(key: string): T { return this.logs.get(key)?.at(-1)?.v as T; }
  put(key: string, v: unknown) {
    const log = this.logs.get(key) ?? [];
    this.logs.set(key, log);
    const was = log.at(-1)?.v;
    if (was === v) return;
    log.push({ t: this.now, v });
    for (const fn of this.hooks.get(key) ?? []) fn(v, was);
  }
  add(key: string, n = 1) { this.put(key, (this.get<number>(key) ?? 0) + n); }
  on(key: string, fn: (v: any, was: any) => void) { this.hooks.set(key, [...(this.hooks.get(key) ?? []), fn]); }

  /* ---------- time ---------- */
  at(t: number, fn: () => void) {
    let i = this.events.length;
    while (i && this.events[i - 1].t > t) i--;
    this.events.splice(i, 0, { t, fn });
  }
  later(fn: () => void) { this.at(this.now, fn); }

  advance(to: number) {
    while (this.events.length && this.events[0].t <= to) {
      const e = this.events.shift()!;
      this.now = e.t;
      e.fn();
    }
    this.now = to;
    this.forget();
  }

  run(p: Proc<any>, done?: (v: any) => void): Task {
    let dead = false;
    const next = (v?: unknown) => {
      if (dead) return;
      const s = p.next(v);
      if (s.done) { dead = true; done?.(s.value); }
      else if ('ms' in s.value) this.at(this.now + s.value.ms, () => next());
      else s.value.park(next);
    };
    next();
    return { kill: () => { if (!dead) { dead = true; p.return(undefined); } } };
  }

  *wait(ms: number): Proc { yield { ms }; }
  /** Waits until a value is as wished. */
  *until(key: string, ok: (v: any) => boolean): Proc {
    if (ok(this.get(key))) return;
    yield { park: (go) => { let over = false; this.on(key, (v) => { if (!over && ok(v)) { over = true; this.later(() => go()); } }); } };
  }
  /** Waits until all of these have ended. */
  *all(reqs: Req[]): Proc { for (const r of reqs) if (r.end === null) yield { park: (go) => r.w.ends.set(r, [...(r.w.ends.get(r) ?? []), go]) }; }
  private ends = new Map<Req, ((v?: unknown) => void)[]>();

  /* ---------- requests ---------- */
  spawn(kind: string, from: string, story: (r: Req) => Proc<any>, o: { shape?: Shape; parent?: Req; follow?: boolean } = {}): Req {
    const r = new Req(this, ++this.ids, kind, from, o.shape ?? 'dot', o.follow ?? false, o.parent);
    this.reqs.push(r);
    if (r.follow && (!this.hero || (this.hero.over !== null && this.now - this.hero.over > REST))) this.mark(r);
    this.run(story(r), () => {
      r.end = this.now;
      if (!--r.root.open) r.root.over = this.now;
      for (const go of this.ends.get(r) ?? []) this.later(() => go());
      this.ends.delete(r);
    });
    return r;
  }

  mark(r: Req) {
    r = r.root;
    if (this.hero && this.hero.over === null) this.hero.hero = false;
    // The reader can also pick one in the past. Only one is yellow at any time.
    for (const q of this.reqs) if (q.hero && q.t0 < (r.over ?? Infinity) && (q.over ?? Infinity) > r.t0) q.hero = false;
    this.hero = r;
    r.hero = true;
  }

  /** Requests that keep coming. The rate is in requests per ms. */
  traffic(rate: () => number, story: (r: Req) => Proc<any>, o: { from: string; kind?: (n: number) => string; shape?: (kind: string) => Shape; follow?: (kind: string) => boolean }) {
    let n = 0;
    const plan = () => this.at(this.now + (0.55 + 0.9 * this.rnd()) / rate(), () => {
      const kind = o.kind?.(n++) ?? 'request';
      this.spawn(kind, o.from, story, { shape: o.shape?.(kind), follow: o.follow?.(kind) ?? true });
      plan();
    });
    plan();
  }

  /* ---------- places with a limited number of slots ---------- */
  node(id: string) { const s = this.stations.get(id); if (!s) throw new Error(`${id} has no slots`); return s; }
  free(id: string, [from, to]: [number, number]) { const { slots, n } = this.node(id); for (let i = from; i < Math.min(to, n); i++) if (!slots[i]) return i; return -1; }
  grant(id: string) {
    const node = this.node(id);
    for (const w of [...node.waiters]) {
      if (!node.waiters.includes(w)) continue;
      const i = this.free(id, w.dynamic ? [0, node.n] : w.pool);
      if (i < 0) continue;
      node.waiters.splice(node.waiters.indexOf(w), 1);
      node.slots[i] = w.r;
      w.got = i;
      w.resume();
    }
  }
  /** Changes how many slots there are, up to the number that it was built with. */
  resize(id: string, n: number) { const node = this.node(id); node.n = n; while (node.slots.length < n) node.slots.push(null); this.grant(id); }

  move(n: number) { this.moves.push({ t: this.now, n }); }

  private forget() {
    const old = this.now - KEEP;
    if (this.reqs.length && this.reqs[0].end !== null && this.reqs[0].end < old) {
      this.reqs = this.reqs.filter((r) => {
        const keep = r.end === null || r.end >= old || r.root.over === null;
        if (!keep) for (const s of r.segs) s.ahead = undefined;
        return keep;
      });
    }
    if (this.moves.length > 800) this.moves.splice(0, 400);
    for (const [key, log] of this.logs) if (log.length > 500) { const i = Math.max(0, log.findIndex((e) => e.t > old) - 1); this.logs.set(key, log.slice(i)); }
  }
}
