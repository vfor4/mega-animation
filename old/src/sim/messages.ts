import { follow } from '../log/query';
import { roadName, type PartId } from '../log/types';
import { Simulation, type Job as AnyJob } from './simulation';

/** What the reader or a step can change while the traffic runs. */
export interface MessageSettings {
  /** Orders a second. */
  rate: number;
  /** `one`: the first of them crashes in the middle of its work. */
  shipping: 'ok' | 'one' | 'down';
  /** How many copies of Shipping take messages from the same queue. */
  workers: 1 | 2;
  /** Email and Reports want to know about every order too. */
  everyone: boolean;
  /** `broken`: now and then comes a message that Shipping cannot use. `cancel`: some orders are cancelled at once. */
  odd: 'no' | 'broken' | 'cancel';
  /** Messages about the same order go to the same worker. */
  together: boolean;
}

/** All times are in ms, and all of them are examples. */
export const MESSAGES = { hop: 18, ordersWork: 6, toBroker: 12, sort: 3, toQueue: 12, take: 14, work: 16, quick: 5, tries: 3, oddOnes: 9, shelf: 6 };

interface Message extends AnyJob {
  queue: Queue;
  /** How often Shipping has tried a message that it cannot use. */
  broken?: number;
  /** The message about the same order that was sent before this one. */
  after?: Message;
  /** Another one about the same order follows. This one is a lot of work. */
  cancelled?: boolean;
  worker?: Worker;
  done?: boolean;
}

interface Worker {
  id: PartId;
  queue: Queue;
  /** What it works on, and maybe the next one, which is already on its way. */
  jobs: Message[];
  /** It can take another message now. */
  free: boolean;
  health: 'ok' | 'down';
}

const worker = (id: PartId, queue: Queue): Worker => ({ id, queue, jobs: [], free: true, health: 'ok' });

interface Queue {
  id: PartId;
  /** Who takes from it, to say it in words. */
  reader: string;
  line: Message[];
}

const queue = (id: PartId, reader: string): Queue => ({ id, reader, line: [] });

const DONE_IN_ORDER = 'is done after its order: the parcel stays here';
const DONE_TOO_EARLY = 'was faster than its order: nothing to cancel yet, and the parcel goes out anyway';

/** Orders puts a message about each order into a queue, and does not wait for anybody. */
export class MessageTraffic extends Simulation<MessageSettings> {
  private readonly queues = { shipping: queue('q1', 'Shipping'), email: queue('q2', 'Email'), reports: queue('q3', 'Reports') };
  private readonly workers: Worker[] = [
    worker('ship1', this.queues.shipping),
    worker('ship2', this.queues.shipping),
    worker('email', this.queues.email),
    worker('reports', this.queues.reports),
  ];
  /** The first worker crashes as soon as it has something to do. */
  private crashes = false;
  private orders = 0;
  /** Messages that were put aside. */
  private aside: Message[] = [];

  constructor(settings: MessageSettings, seed = 3) {
    super(settings, seed);
    for (const w of this.workers.slice(0, 2)) {
      w.health = settings.shipping === 'down' || (settings.shipping === 'one' && w.id === 'ship1') ? 'down' : 'ok';
      this.initially(w.id, 'health', w.health);
    }
    this.begin();
  }

  protected visible({ workers, everyone, odd }: MessageSettings) {
    const two = workers === 2;
    return new Map([
      ['dead', odd === 'broken'],
      [roadName('q1', 'dead'), odd === 'broken'],
      ['ship2', two],
      ['q2', everyone],
      ['q3', everyone],
      ['email', everyone],
      ['reports', everyone],
      [roadName('q1', 'ship2'), two],
      [roadName('broker', 'q2'), everyone],
      [roadName('broker', 'q3'), everyone],
    ]);
  }

  protected atOnce({ shipping }: MessageSettings) {
    if (shipping === this.set.shipping) return;
    this.set = { ...this.set, shipping };
    const [first, second] = this.workers;
    this.crashes = shipping === 'one' && first.health === 'ok';
    if (shipping === 'ok') this.turn(first, 'ok');
    this.turn(second, shipping === 'down' ? 'down' : 'ok');
    if (shipping === 'down') this.turn(first, 'down');
    this.moveUp(first.queue);
  }

  private turn(w: Worker, health: Worker['health']) {
    if (w.health === health) return;
    w.health = health;
    this.change(w.id, 'health', health);
    if (health === 'ok') return this.take(w);
    const m = w.jobs.find((job) => job.request.stretches.at(-1)?.kind === 'work');
    if (m) this.giveBack(w, m);
  }

  /** A message that was not finished goes back, to the front of its queue. */
  private giveBack(w: Worker, m: Message) {
    this.toFront(w, m, 'request', 'goes back to the queue: Shipping has never said “done”');
  }

  private toFront(w: Worker, m: Message, carries: 'request' | 'failed', say: string) {
    m.turn++;
    m.worker = undefined;
    this.drop(w, m);
    this.go(m, w.id, w.queue.id, MESSAGES.take, carries, () => {
      w.queue.line.unshift(m);
      this.moveUp(w.queue);
      this.workers.forEach((other) => this.take(other));
    }, say);
  }

  /** Nobody can use this message. It must not block the others for ever. */
  private putAside(w: Worker, m: Message) {
    this.drop(w, m);
    this.go(m, w.id, w.queue.id, MESSAGES.take, 'failed', () =>
      this.go(m, w.queue.id, 'dead', MESSAGES.take, 'failed', () => {
        this.work(m, 'dead', this.aside.length, MESSAGES.work * 2, 'failed', () => {
          // It stays there, but the yellow mark goes on to somebody else.
          m.request.end = this.now;
          if (this.set.odd !== 'broken') return;
          const kept = { ...m, request: { ...this.message(), write: true } };
          this.log.requests.push(kept.request);
          this.aside.push(kept);
          if (this.aside.length > MESSAGES.shelf) this.aside.shift()!.request.end = this.now; // Somebody has looked at it.
          this.aside.forEach((other, i) => this.stay(other, 'dead', i, 'waits until a person looks at it'));
        }, 'is put aside, where a person can look at it. The queue goes on');
      }, `has failed ${MESSAGES.tries} times, so the broker puts it aside`),
    'comes back for the last time');
    this.take(w);
  }

  private drop(w: Worker, m: Message) {
    w.jobs.splice(w.jobs.indexOf(m), 1);
    if (!w.jobs.length) w.free = true;
  }

  protected changed() {
    if (this.set.odd !== 'broken') for (const m of this.aside.splice(0)) m.request.end = this.now;
    this.workers.forEach((w) => this.take(w));
  }

  /* ---------- the order ---------- */

  protected arrive() {
    const request = this.newRequest();
    const job: AnyJob = { request, turn: 0 };
    this.go(job, 'users', 'orders', MESSAGES.hop, 'request', () =>
      this.work(job, 'orders', 0, MESSAGES.ordersWork, 'request', () => {
        this.tell(this.log.follow.at(-1) === request.id);
        this.go(job, 'orders', 'users', MESSAGES.hop, 'answer', () => (request.end = this.now), 'is on its way back: the order is accepted');
      }, 'is at Orders, which saves it and writes a message about it'),
    'is a new order');
  }

  /** Orders tells the broker, and the broker puts one copy into every queue. */
  private tell(marked: boolean) {
    const { shipping, email, reports } = this.queues;
    const odd = this.set.odd !== 'no' && this.orders++ % MESSAGES.oddOnes === 1 ? this.set.odd : 'no';
    const first = this.letter(shipping, marked);
    if (odd === 'broken') {
      first.broken = 0;
      follow(this.log, first.request, this.now);
    }
    if (odd === 'cancel') {
      first.cancelled = true;
      this.events.after(8, () => this.cancel(first));
    }
    this.go(first, 'orders', 'broker', MESSAGES.toBroker, 'request', () =>
      this.work(first, 'broker', 0, MESSAGES.sort, 'request', () => {
        this.toQueue(first);
        if (this.set.everyone) for (const q of [email, reports]) this.toQueue(this.letter(q, false));
      }, 'is at the broker, which keeps messages safe until somebody takes them'),
    'is now a message: “a new order”. The user has the answer already');
  }

  /** The user has changed their mind. */
  private cancel(first: Message) {
    const m: Message = { ...this.letter(this.queues.shipping, false), after: first };
    follow(this.log, m.request, this.now);
    this.go(m, 'orders', 'broker', MESSAGES.toBroker, 'request', () =>
      this.work(m, 'broker', 0, MESSAGES.sort, 'request', () => this.toQueue(m), 'is at the broker, right behind the message about the order'),
    'is a second message about the same order: “please cancel”');
  }

  private letter(q: Queue, marked: boolean): Message {
    const request = marked ? this.newRequest(true, true) : { ...this.message(), write: true };
    if (!marked) this.log.requests.push(request);
    return { request, turn: 0, queue: q };
  }

  private toQueue(m: Message) {
    this.go(m, 'broker', m.queue.id, MESSAGES.toQueue, 'request', () => {
      m.queue.line.push(m);
      const waiting = m.queue.line.length;
      for (const w of this.workers) if (w.queue === m.queue) this.take(w);
      if (m.queue.line.length === waiting) this.moveUp(m.queue);
    }, `goes to the queue of ${m.queue.reader}`);
  }

  /* ---------- the queue ---------- */

  private ready({ id, free, health }: Worker) {
    return free && health === 'ok' && (id !== 'ship2' || this.set.workers === 2);
  }

  /** With this rule, a second message about an order waits for the worker that has the first one. */
  private mayTake(w: Worker, { after }: Message) {
    return !after || after.done || !this.set.together || after.worker === w;
  }

  /** Everybody in the queue takes the place that is right for them now. */
  private moveUp(q: Queue) {
    q.line.forEach((m, i) => {
      const ahead = i === 0 ? 'is next' : i === 1 ? 'has one message ahead of it' : `has ${i} messages ahead of it`;
      const down = !this.workers.some((w) => w.queue === q && w.health === 'ok' && (w.id !== 'ship2' || this.set.workers === 2));
      this.stay(m, q.id, i, down ? `waits safely in the queue until Shipping is back, and ${ahead}` : `waits in the queue, and ${ahead}`);
    });
    this.change(q.id, 'waiting', `${q.line.length}`);
  }

  private take(w: Worker) {
    if (!this.ready(w)) return;
    const i = w.queue.line.findIndex((other) => this.mayTake(w, other));
    if (i < 0) return;
    const [m] = w.queue.line.splice(i, 1);
    m.worker = w;
    w.free = false;
    w.jobs.push(m);
    this.moveUp(w.queue);
    const name = w.queue.reader;
    const parcel = w.queue === this.queues.shipping && !m.after;
    const ms = parcel ? MESSAGES.work * (m.cancelled ? 2.4 : 0.85 + 0.3 * this.random()) : MESSAGES.quick;
    this.go(m, w.queue.id, w.id, MESSAGES.take, 'request', () => {
      if (w.health === 'down') return this.giveBack(w, m);
      if (this.crashes && w.id === 'ship1') {
        this.crashes = false;
        follow(this.log, m.request, this.now);
        this.events.after(ms / 2, () => this.set.shipping === 'one' && this.turn(w, 'down'));
      }
      // The next one leaves the queue early, so that it arrives when this one is finished.
      this.events.after(Math.max(0, ms - MESSAGES.take), () => {
        if (w.jobs[0] !== m) return;
        w.free = true;
        this.take(w);
      });
      this.work(m, w.id, 0, ms, 'request', () => {
        if (m.broken !== undefined && this.set.odd === 'broken') {
          if (++m.broken >= MESSAGES.tries) return this.putAside(w, m);
          return this.toFront(w, m, 'failed', `has no address, so Shipping gives it back. That was try ${m.broken} of ${MESSAGES.tries}`);
        }
        m.done = true;
        this.drop(w, m);
        this.take(w);
        if (!m.after) return (m.request.end = this.now);
        const inOrder = m.after.done;
        // The words stay for a moment, because this is what the reader waits for.
        this.work(m, w.id, 1, MESSAGES.work, inOrder ? 'answer' : 'failed', () => (m.request.end = this.now), inOrder ? DONE_IN_ORDER : DONE_TOO_EARLY);
      }, m.after ? 'is at Shipping, which looks for the order' : m.broken !== undefined ? 'is at Shipping, which looks for an address' : name === 'Shipping' ? 'is at Shipping, which packs the parcel' : `is at ${name}`);
    }, `is taken by ${name}`);
  }
}
