import { roadName, type Request } from '../log/types';
import { Simulation, type Job as AnyJob } from './simulation';

/** What the reader or a step can change while the traffic runs. */
export interface FailingSettings {
  /** Requests a second. */
  rate: number;
  /** `shaky`: some calls fail, but the next try often works. */
  payments: 'ok' | 'slow' | 'shaky' | 'down';
  timeout: boolean;
  retry: boolean;
  breaker: boolean;
  /** Calls to Payments may use only some of the places at Orders. */
  bulkhead: boolean;
}

/** All times are in ms, and all of them are examples. */
export const FAILING = {
  hop: 16,
  ordersWork: 6,
  call: 20,
  paymentsWork: 18,
  slowWork: 170,
  slots: 4,
  line: 8,
  /** The share of requests that need Payments. The others only look at an order. */
  pays: 0.55,
  timeout: 70,
  shaky: 0.4,
  tries: 3,
  /** The breaker opens after this many failures in a row. */
  breaksAfter: 4,
  /** And it lets one call through after this long. */
  rest: 170,
  /** With separate places, this many are for requests that need Payments, and so many of those may stand in line. */
  forPayments: 3,
  lineForPayments: 3,
};

interface Job extends AnyJob {
  slot: number;
  tries: number;
  /** Counts the calls, so that an answer or a timeout only counts for its own call. */
  call: number;
  /** Where it is in Payments. */
  inside: 'no' | 'line' | number;
}

const { slots, hop, call } = FAILING;

/** Orders calls Payments, and keeps a place for every request that waits for the answer. */
export class FailingTraffic extends Simulation<FailingSettings> {
  private readonly orders = { id: 'orders', slots: Array<Job | null>(slots).fill(null), line: [] as Job[] };
  /** When each place in Payments is free again. Work goes on there, also if nobody waits for it any more. */
  private readonly payments = { id: 'pay', taken: Array<boolean>(slots).fill(false), line: [] as Job[] };
  private breaker: 'none' | 'closed' | 'open' | 'trying' = 'none';
  private failures = 0;
  private opened = 0;

  constructor(settings: FailingSettings, seed = 11) {
    super(settings, seed);
    this.breaker = settings.breaker ? 'closed' : 'none';
    this.initially(ROAD, 'breaker', this.breaker);
    this.initially('pay', 'health', settings.payments);
    this.initially('orders', 'wall', wall(settings));
    this.begin();
  }

  protected visible() {
    return new Map<string, boolean>();
  }

  protected atOnce({ payments }: FailingSettings) {
    if (payments !== this.set.payments) this.change('pay', 'health', payments);
    if (payments !== 'down') return;
    for (const job of this.payments.line.splice(0)) this.answer(job, false, 'is down');
  }

  protected changed(before: FailingSettings) {
    if (before.breaker !== this.set.breaker) this.turn(this.set.breaker ? 'closed' : 'none');
    if (before.bulkhead === this.set.bulkhead) return;
    this.change('orders', 'wall', wall(this.set));
    this.callNext();
  }

  private turn(to: typeof this.breaker) {
    this.failures = 0;
    if (to === this.breaker) return;
    this.breaker = to;
    this.change(ROAD, 'breaker', to);
    if (to !== 'open') return;
    this.opened = this.now;
    this.events.after(FAILING.rest, () => this.breaker === 'open' && this.now - this.opened >= FAILING.rest - 0.01 && this.turn('trying'));
  }

  /* ---------- the life of a request ---------- */

  protected arrive() {
    const pays = this.random() < FAILING.pays;
    const request = this.newRequest(pays);
    const job: Job = { request, turn: 0, slot: -1, tries: 0, call: 0, inside: 'no' };
    this.go(job, 'users', 'orders', hop, 'request', () => this.reach(job), pays ? 'wants to pay' : 'wants to look at an order');
  }

  private reach(job: Job) {
    const { orders } = this;
    const slot = this.placeFor(job);
    if (slot >= 0) return this.serve(job, slot);
    const crowded = this.set.bulkhead && job.request.write && orders.line.filter((other) => other.request.write).length >= FAILING.lineForPayments;
    if (orders.line.length < FAILING.line && !crowded) return this.wait(job, orders);
    this.failed(job, 'orders', 'full');
    this.go(job, 'orders', 'users', hop, 'failed', () => (job.request.end = this.now), crowded ? 'is turned away, because all places for payments are taken' : undefined);
  }

  /** A free place at Orders that this request may use, or -1. Whoever only looks takes the last one first. */
  private placeFor({ request }: Job) {
    const { slots: places } = this.orders;
    if (!this.set.bulkhead) return places.indexOf(null);
    if (request.write) return places.slice(0, FAILING.forPayments).indexOf(null);
    return places.lastIndexOf(null);
  }

  /** The first in line who may use a free place gets it. */
  private callNext() {
    const { line } = this.orders;
    for (let i = 0; i < line.length; ) {
      const slot = this.placeFor(line[i]);
      if (slot >= 0) this.serve(line.splice(i, 1)[0], slot);
      else i++;
    }
  }

  private serve(job: Job, slot: number) {
    this.orders.slots[slot] = job;
    job.slot = slot;
    job.request.holds.push({ at: 'orders', slot, t0: this.now, t1: Infinity });
    const pays = job.request.write;
    this.work(job, 'orders', slot, FAILING.ordersWork, 'request', () => (pays ? this.callPayments(job) : this.leave(job, 'answer')), pays ? 'is at Orders, which needs Payments for this' : 'is at Orders, which can answer this alone');
  }

  private callPayments(job: Job) {
    if (this.breaker === 'open' || (this.breaker === 'trying' && this.failures < 0)) {
      this.failed(job, 'orders', 'open');
      return this.work(job, 'orders', job.slot, 3, 'failed', () => this.leave(job, 'failed'), 'is stopped by the breaker: Orders does not even call Payments');
    }
    const trial = this.breaker === 'trying';
    if (trial) this.failures = -1; // Only this one goes through.
    const id = ++job.call;
    job.tries++;
    this.go(job, 'orders', 'pay', call, 'request', () => id === job.call && this.reachPayments(job), trial ? 'is the one call that the breaker lets through, as a test' : job.tries > 1 ? `tries again. This is call number ${job.tries}` : 'makes Orders call Payments');
    if (this.set.timeout) this.events.after(FAILING.timeout - call, () => id === job.call && this.giveUp(job));
  }

  private reachPayments(job: Job) {
    if (this.set.payments === 'down') return this.answer(job, false, 'finds nobody, because Payments is down');
    const slot = this.payments.taken.indexOf(false);
    if (slot >= 0) return this.pay(job, slot);
    if (this.payments.line.length >= FAILING.line) return this.answer(job, false, 'is turned away, because the line at Payments is full');
    job.inside = 'line';
    this.wait(job, this.payments);
  }

  private pay(job: Job, slot: number) {
    const id = job.call;
    const slow = this.set.payments === 'slow';
    const ms = (slow ? FAILING.slowWork : FAILING.paymentsWork) * (0.85 + 0.3 * this.random());
    this.payments.taken[slot] = true;
    job.inside = slot;
    job.request.holds.push({ at: 'pay', slot, t0: this.now, t1: this.now + ms });
    this.stay(job, 'pay', slot, slow ? 'is at Payments, which is very slow. Its place at Orders stays taken' : 'is at Payments');
    this.events.after(ms, () => {
      this.payments.taken[slot] = false;
      if (id === job.call) {
        const works = this.set.payments !== 'down' && !(this.set.payments === 'shaky' && this.random() < FAILING.shaky);
        this.answer(job, works, works ? 'brings the answer of Payments back' : 'comes back with an error');
      }
      const next = this.payments.line.shift();
      if (next) this.pay(next, slot);
    });
  }

  /** Orders does not wait any longer. */
  private giveUp(job: Job) {
    if (job.inside === 'line') this.payments.line.splice(this.payments.line.indexOf(job), 1);
    this.answer(job, false, `is given up: Orders has waited for ${FAILING.timeout} ms`, 'late');
  }

  private answer(job: Job, works: boolean, say: string, why: 'late' | 'error' = 'error') {
    job.inside = 'no';
    job.call++; // From now on neither the timeout nor the old answer counts.
    this.go(job, 'pay', 'orders', call, works ? 'answer' : 'failed', () => this.back(job, works, why), say);
  }

  private back(job: Job, works: boolean, why: 'late' | 'error') {
    if (this.breaker === 'trying') this.turn(works ? 'closed' : 'open');
    else if (works) this.failures = 0;
    else if (this.breaker === 'closed' && ++this.failures >= FAILING.breaksAfter) this.turn('open');
    if (works) return this.work(job, 'orders', job.slot, 3, 'answer', () => this.leave(job, 'answer'), 'is paid');
    if (this.set.retry && job.tries < FAILING.tries && this.breaker !== 'open')
      return this.work(job, 'orders', job.slot, 9 * job.tries, 'failed', () => this.callPayments(job), 'has failed, and Orders waits a moment before it tries again');
    this.failed(job, 'pay', why);
    this.work(job, 'orders', job.slot, 3, 'failed', () => this.leave(job, 'failed'), 'has failed, and Orders gives up');
  }

  private failed(job: Job, at: string, why: NonNullable<Request['failed']>['why']) {
    job.request.failed = { t: this.now, at, why };
  }

  private leave(job: Job, carries: 'answer' | 'failed') {
    const { orders } = this;
    const hold = job.request.holds.find((h) => h.at === 'orders');
    if (hold) hold.t1 = this.now;
    orders.slots[job.slot] = null;
    this.go(job, 'orders', 'users', hop, carries, () => (job.request.end = this.now), carries === 'answer' ? 'is on its way back with the answer' : undefined);
    this.callNext();
  }
}

const ROAD = roadName('orders', 'pay');
/** Where the wall between the places stands. */
const wall = ({ bulkhead }: FailingSettings) => (bulkhead ? `${FAILING.forPayments}` : '');
