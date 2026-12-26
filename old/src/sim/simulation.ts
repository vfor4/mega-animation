import type { Carries, Log, PartId, Request, Stretch } from '../log/types';
import { Events } from './events';
import { seeded } from './random';

const KEEP = 900; // How long the log remembers a finished request.
const REST = 45; // The yellow request stays for a moment before the next one is marked.
const PART_READY = 18;
const LATE_PARTS_READY = 34;

/** A request on its way, with what the simulation has to know about it. */
export interface Job {
  request: Request;
  /** Counts up when work is cut short, so that its end no longer counts. */
  turn: number;
}

/** Live traffic that never stops. `S` is what the reader or a step can change while it runs. */
export interface Live<S> {
  readonly log: Log;
  readonly now: number;
  run(t: number): void;
  /** Changes the system from now on. */
  apply(settings: S): void;
}

/**
 * What all live traffic has in common: requests that arrive, parts that come and go, and the log.
 * It draws nothing. It only writes down what was where, from when to when.
 */
export abstract class Simulation<S extends { rate: number }> implements Live<S> {
  readonly log: Log = { start: 0, end: 0, requests: [], checks: [], copies: [], follow: [], changes: [] };
  protected readonly events = new Events();
  protected readonly random: () => number;
  private readonly shown = new Map<string, boolean>();
  private ids = 0;
  private arrivals = 0;
  private plan = 0;

  constructor(
    protected set: S,
    seed: number,
  ) {
    this.random = seeded(seed);
  }

  /** A new request comes in. */
  protected abstract arrive(): void;
  /** Which parts and roads are on the map with these settings. */
  protected abstract visible(settings: S): Map<string, boolean>;
  /** What changes at once, before new parts have appeared. */
  protected abstract atOnce(settings: S): void;
  /** The new settings are in use. */
  protected abstract changed(before: S): void;
  /** How long a new part waits for the others before it appears, in ms. */
  protected appearsAfter(_name: string) {
    return 0;
  }
  protected onShow(_name: string, _on: boolean) {}
  /** How long the yellow mark stays on a request that has ended. */
  protected restOf(_request: Request) {
    return REST;
  }

  /** Called at the end of a constructor, when all parts exist. */
  protected begin() {
    for (const [name, on] of this.visible(this.set)) {
      this.shown.set(name, on);
      this.initially(name, 'shown', on ? 'yes' : 'no');
    }
    this.initially('users', 'crowd', crowd(this.set.rate));
    this.nextArrival();
  }

  get now() {
    return this.events.now;
  }

  run(t: number) {
    this.events.runUntil(t);
    this.log.end = this.now;
    this.forget();
  }

  /** Changes the system from now on. New parts appear first, and are used a moment later. */
  apply(settings: S) {
    const plan = ++this.plan;
    this.atOnce(settings);

    const later = [...this.visible(settings)].filter(([name, on]) => !name.includes('~') && this.shown.get(name) !== on);
    const fresh = later.filter(([, on]) => on).map(([name]) => name);
    const wait = !fresh.length ? 0 : fresh.some((name) => this.appearsAfter(name)) ? LATE_PARTS_READY : PART_READY;
    const when = (ms: number, run: () => void) => (ms ? this.events.after(ms, () => plan === this.plan && run()) : run());

    for (const name of fresh) when(this.appearsAfter(name), () => this.show(name, true));
    when(wait, () => {
      const before = this.set;
      this.set = settings;
      this.showRoads();
      if (before.rate !== settings.rate) {
        this.nextArrival();
        if (crowd(before.rate) !== crowd(settings.rate)) this.change('users', 'crowd', crowd(settings.rate));
      }
      this.changed(before);
    });
    // A part that is no longer used goes away when the last requests have left it.
    const old = later.filter(([, on]) => !on);
    if (old.length) this.events.after(60, () => plan === this.plan && old.forEach(([name]) => this.show(name, false)));
  }

  protected showRoads() {
    for (const [name, on] of this.visible(this.set)) if (name.includes('~')) this.show(name, on);
  }

  private show(name: string, on: boolean) {
    if (this.shown.get(name) === on) return;
    this.shown.set(name, on);
    this.change(name, 'shown', on ? 'yes' : 'no');
    this.onShow(name, on);
  }

  protected initially(of: string, key: string, value: string) {
    this.log.changes.push({ t: -Infinity, of, key, value });
  }

  protected change(of: string, key: string, value: string) {
    this.log.changes.push({ t: this.now, of, key, value });
  }

  /* ---------- requests ---------- */

  private nextArrival() {
    const arrivals = ++this.arrivals;
    this.events.after(((0.55 + 0.9 * this.random()) / this.set.rate) * 1000, () => {
      if (arrivals !== this.arrivals) return;
      this.arrive();
      this.nextArrival();
    });
  }

  /** Starts a request. If nobody is marked yellow, or with `mark`, this one is. */
  protected newRequest(write = false, mark = false): Request {
    const request: Request = { ...this.message(), ...(write && { write }) };
    this.log.requests.push(request);
    const marked = this.log.requests.find((r) => r.id === this.log.follow.at(-1));
    if (mark || !marked || this.now - marked.end > this.restOf(marked)) this.log.follow.push(request.id);
    return request;
  }

  protected message(): Request {
    return { id: ++this.ids, start: this.now, end: Infinity, stretches: [], holds: [] };
  }

  /** Adds a stretch. The one before it ends here. */
  private write({ stretches }: Request, stretch: Stretch) {
    const last = stretches.at(-1);
    if (last && last.t1 > this.now) {
      if (last.kind === 'work') last.planned = last.t1;
      last.t1 = this.now;
      if (last.t0 === last.t1) stretches.pop();
    }
    stretches.push(stretch);
  }

  protected go({ request }: Pick<Job, 'request'>, from: PartId, to: PartId, ms: number, carries: Carries, then: () => void, say?: string) {
    this.write(request, { kind: 'go', from, to, carries, t0: this.now, t1: this.now + ms, ...(say && { say }) });
    this.events.after(ms, then);
  }

  protected work(job: Job, at: PartId, slot: number | null, ms: number, carries: Carries, then: () => void, say?: string) {
    const turn = ++job.turn;
    this.write(job.request, { kind: 'work', at, slot, carries, t0: this.now, t1: this.now + ms, ...(say && { say }) });
    this.events.after(ms, () => turn === job.turn && then());
  }

  /** Stays in this slot until something else happens to it. */
  protected stay({ request }: Pick<Job, 'request'>, at: PartId, slot: number, say: string) {
    this.write(request, { kind: 'work', at, slot, carries: 'request', t0: this.now, t1: Infinity, say });
  }

  protected wait<J extends Job>(job: J, station: { id: PartId; line: J[] }) {
    this.write(job.request, { kind: 'wait', at: station.id, carries: 'request', t0: this.now, t1: Infinity });
    station.line.push(job);
  }

  /** Drops what is too old to rewind to, but keeps the last value of everything. */
  private forget() {
    const old = this.now - KEEP;
    if (old <= 0) return;
    this.log.start = old;
    const { changes } = this.log;
    for (const list of ['requests', 'checks', 'copies'] as const) this.log[list] = this.log[list].filter((r) => r.end > old);
    if (changes.length < 300) return;
    const last = new Map(changes.filter((c) => c.t <= old).map((c) => [`${c.of} ${c.key}`, c]));
    this.log.changes = changes.filter((c) => c.t > old || last.get(`${c.of} ${c.key}`) === c);
  }
}

/** How many browsers to draw for this much traffic. */
const crowd = (rate: number) => (rate < 40 ? '1' : rate < 100 ? '2' : '3');
