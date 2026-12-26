import type { Go, Hold, Log, PartId, Request } from '../log/types';

/** Turns fixed steps into a log. Each call adds something and moves the time on. */
export class Script {
  now: number;
  private readonly start: number;
  private readonly requests: Request[] = [];
  private readonly changes: Log['changes'] = [];
  private readonly follow: number[] = [];
  /** The end of what runs in the meantime. */
  private last = -Infinity;

  constructor(start = 0) {
    this.now = start;
    this.start = start;
  }

  /** A value that is true from the beginning. */
  initially(of: string, key: string, value: string) {
    this.changes.unshift({ t: -Infinity, of, key, value });
  }

  change(of: string, key: string, value: string) {
    this.changes.push({ t: this.now, of, key, value });
  }

  pause(ms: number) {
    this.now += ms;
  }

  /** Runs these side by side: each one starts now. Then the time goes on from where the last one ended. */
  together(...all: (() => void)[]) {
    const start = this.now;
    const ends = all.map((play) => {
      this.now = start;
      play();
      return this.now;
    });
    this.now = Math.max(start, ...ends);
  }

  /** Runs this from now on, while the time of the story does not move. Whatever comes next happens at the same time. */
  meanwhile(play: () => void) {
    const start = this.now;
    play();
    this.last = Math.max(this.last, this.now);
    this.now = start;
  }

  /** Waits until everything that runs in the meantime has ended. */
  settle() {
    this.now = Math.max(this.now, this.last);
  }

  /** A message is drawn as a small page. An `aside` is never marked yellow. */
  send(from: PartId, { message = false, aside = false } = {}): Journey {
    const request: Request = { id: this.requests.length + 1, start: this.now, end: this.now, stretches: [], holds: [], ...(message && { write: true }) };
    this.requests.push(request);
    if (!aside) this.follow.push(request.id);
    return new Journey(this, request, from);
  }

  log(): Log {
    return {
      start: this.start,
      end: Math.max(this.now, this.last),
      requests: [...this.requests].sort((a, b) => a.start - b.start),
      checks: [],
      copies: [],
      follow: this.follow,
      changes: [...this.changes].sort((a, b) => (a.t === b.t ? 0 : a.t - b.t)),
    };
  }
}

type Message = Pick<Go, 'topic' | 'label' | 'say'>;

/** One request on its way through the system. */
export class Journey {
  private carries: Go['carries'] = 'request';
  private open: Hold[] = [];

  constructor(
    private readonly script: Script,
    readonly request: Request,
    private place: PartId,
  ) {}

  /** The part keeps a slot for this request until the request ends. */
  hold(slot = 0) {
    const hold = { at: this.place, slot, t0: this.script.now, t1: this.script.now };
    this.request.holds.push(hold);
    this.open.push(hold);
  }

  work(ms: number, say: string, slot = 0) {
    this.request.stretches.push({ kind: 'work', at: this.place, slot, carries: this.carries, say, ...this.pass(ms) });
  }

  ask(to: PartId, ms: number, message: Message) {
    this.go(to, ms, 'request', message);
  }

  answer(to: PartId, ms: number, message: Message) {
    this.go(to, ms, 'answer', message);
  }

  /** Goes back without what it came for. */
  fail(to: PartId, ms: number, message: Message, why: NonNullable<Request['failed']>['why'] = 'down') {
    this.request.failed ??= { t: this.script.now, at: this.place, why };
    this.go(to, ms, 'failed', message);
  }

  /** Has been waiting here since it came, while others were on their way. */
  waited(say: string, slot = 0) {
    const t0 = this.request.end;
    if (this.script.now > t0) this.request.stretches.push({ kind: 'work', at: this.place, slot, carries: this.carries, say, t0, t1: this.script.now });
    this.request.end = this.script.now;
  }

  private go(to: PartId, ms: number, carries: Go['carries'], message: Message) {
    this.carries = carries;
    this.request.stretches.push({ kind: 'go', from: this.place, to, carries, ...message, ...this.pass(ms) });
    this.place = to;
  }

  private pass(ms: number) {
    const t0 = this.script.now;
    this.script.pause(ms);
    this.request.end = this.script.now;
    for (const h of this.open) h.t1 = this.script.now;
    return { t0, t1: this.script.now };
  }
}
