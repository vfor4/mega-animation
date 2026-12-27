import type { Story } from '../lesson';
import { NEVER } from '../time';

/** 0 = one copy of the data. 1 = one copy for changes, and a list for questions. */
export type Version = 0 | 1;
export const VERSIONS: Version[] = [0, 1];

export const ITEMS = ['mug', 'plate', 'bowl', 'cup'];
/** What happened before the story begins: the item, and how many came or went. */
const PAST: [number, number][] = [[0, 10], [1, 12], [2, 8], [3, 9], [0, -3], [2, -1], [3, -4], [1, -2], [0, -2], [2, -1], [2, 1], [3, -2], [0, -4], [1, -1], [2, -2]];

interface Span { t0: number; t1: number }
/** A saved change of item i. Events from before the story have a time below zero. */
export interface StockEvent extends Span { n: number; i: number; amt: number }
/** A change goes through the updater: it is there between m0 and m1, and in the list at t1. */
export interface Move extends Span { i: number; label: string; m0: number; m1: number; /** The number of the event. */ n?: number }
/** The top shop works out an answer from all events, or from those of one item. */
export interface Scan extends Span { ns: number[]; only: number | null }
/** A question to the list, and the rows that answer it. */
export interface Ask extends Span { rows: number[]; old?: boolean }
export interface Says extends Span { r: Version; v: ['safe' | 'wait' | 'failed', string] }

export interface CqrsStory extends Story {
  /** The run in which the data is spread over three services. */
  three: boolean;
  /** The list for questions is never set by hand. It is always worked out from the events that the updater has handled. */
  ev: StockEvent[];
  moves: Move[];
  shop: { t: number; s: string }[];
  scans: Scan[];
  asks: Ask[];
  says: Says[];
  /** Sales that are refused. */
  bounces: (Span & { i: number })[];
  /** What the three services save. */
  services: (Span & { i: number })[];
  /** The updater, or Shipping, is down. */
  down: [number, number] | null;
  /** The second list is being made. */
  build: [number, number] | null;
}


/** Lists every event of one run, for both versions on one clock. */
export function plan(bad: string): CqrsStory {
  const three = bad === 'three';
  const p: CqrsStory = {
    bad, three, ev: three ? [] : PAST.map(([i, amt], k) => ({ n: k + 1, i, amt, t0: -40 + k, t1: -39.1 + k })),
    moves: [], shop: [], scans: [], asks: [], says: [], bounces: [], services: [], steps: [], down: null, build: null, end: 0,
  };
  const { ev, moves, says, steps } = p;
  let t = .5;

  const step = (s: string) => steps.push({ t, s });
  /** Long enough to read the sentence. */
  const hold = (d = .6) => {
    const now = steps[steps.length - 1];
    t = Math.max(t + d, now.t + now.s.length / 15);
  };
  const say = (s: string) => p.shop.push({ t, s });
  const quiet = (r: Version) => says.forEach((q) => { if (q.r === r && q.t1 > t) q.t1 = t; });
  const told = (r: Version, v: Says['v'], d = NEVER) => {
    quiet(r);
    says.push({ r, t0: t, t1: t + d, v });
  };
  const sale = (i: number, amt: number) => {
    const n = ev.length + 1;
    ev.push({ n, i, amt, t0: t, t1: t + 1.1 });
    t += 1.1;
    return n;
  };
  const update = (n: number, d = .9) => {
    const { i, amt } = ev[n - 1];
    moves.push({ n, i, label: (amt < 0 ? '−' : '+') + Math.abs(amt), t0: t, m0: t + d, m1: t + d + .35, t1: t + 2 * d + .35 });
    t += 2 * d + .35;
  };
  const scan = (only: number | null, d: number) => {
    p.scans.push({ t0: t, t1: t + d, ns: ev.filter((e) => only == null || e.i === only).map((e) => e.n), only });
    t += d;
  };
  const ask = (rows: number[], old = false) => p.asks.push({ t0: t, t1: t + 2.6, rows, old });

  if (!three) {
    step(bad === 'none'
      ? 'Top: one copy, stored as events. Each small bar is one event. Bottom: two copies, events for changes and a ready-made list for questions.'
      : 'Top: one copy. Bottom: two, with events for changes and a ready-made list for questions. An updater keeps the list up to date.');
    hold();
  }

  if (bad === 'none') {
    step('A question: what is running low? Top: a count isn’t stored, so it has to add up the events of every item. That’s 15 events.');
    say('“What is running low?”');
    t += .8;
    scan(null, 4.2);
    told(0, ['wait', 'read 15 events'], 9);
    hold();
    step('Bottom: the list already has every count, sorted. The answer is simply its first two rows.');
    t += .3;
    ask([0, 1]);
    told(1, ['safe', 'read 2 rows'], 6);
    t += 2.6;
    hold();
    step('Now a sale. The bottom shop saves it in the copy for changes. Then the updater sees the new event and changes the list.');
    say('1 bowl is sold');
    const n = sale(2, -1);
    t += .7;
    update(n, 1.1);
    hold();
    step('So each copy has one job. The left one checks and saves changes. The right one only answers questions.');
    hold();
    step('A change is called a “command” and a question a “query”. CQRS is short for Command Query Responsibility Segregation.');
    hold(1.2);
  }

  if (bad === 'old') {
    step('Sara buys the last mug. It’s saved in the copy for changes. But the updater hasn’t got to it yet, so the list still says 1.');
    say('Sara buys the last mug');
    const n = sale(0, -1);
    hold();
    step('Sara refreshes the page. Top says 0, which is right. Bottom still says 1. This is the price of two copies: an answer can be old.');
    say('“Is there a mug left?”');
    t += .8;
    ask([0], true);
    told(1, ['failed', 'says 1 left, but it’s 0'], 7);
    scan(0, 1.6);
    told(0, ['safe', 'says 0 left'], 8);
    t += 1;
    hold();
    step('Tom also sees that old “1 left” and tries to buy it. A sale never trusts the list. It checks the copy for changes, so it’s refused.');
    say('Tom tries to buy a mug');
    t += .5;
    p.bounces.push({ t0: t, t1: t + 2.6, i: 0 });
    t += 1.3;
    told(0, ['safe', 'refused: sold out'], 7);
    told(1, ['safe', 'refused: sold out'], 7);
    t += 1.3;
    hold();
    step('A moment later the updater catches up, and the list says 0 too. An old answer is annoying, but it can’t sell a mug twice.');
    quiet(1);
    update(n, 1.1);
    hold();
    step('One common fix: after a sale, show Sara the result of the sale itself, instead of asking the list again.');
    hold(1.2);
  }

  if (bad === 'stop') {
    step('The updater crashes. Nothing that was saved is lost, but the list stops changing.');
    t += .6;
    const from = t;
    hold();
    step('Sales go on, because a sale doesn’t need the list. But now the list falls further and further behind.');
    say('1 cup is sold');
    sale(3, -1);
    t += .5;
    say('1 bowl is sold');
    sale(2, -1);
    t += .5;
    say('2 plates are sold');
    sale(1, -2);
    hold();
    step('The updater starts again. It wrote down the last event it handled, number 15, so it knows to go on from 16.');
    t += .5;
    p.down = [from, t];
    t += .5;
    hold();
    step('It works through them in order, and the list is right again. If it ever gets an event twice, the number tells it to skip it.');
    update(16);
    update(17);
    update(18);
    hold(1.2);
  }

  if (bad === 'new') {
    step('The owner has a new question: what sells best? The stock list can’t say. It only knows what’s left, not what was sold.');
    say('“What sells best?”');
    hold();
    step('Top: it reads all the events again, every time someone asks.');
    t += .4;
    scan(null, 3.6);
    told(0, ['wait', 'read 15 events'], 12);
    hold();
    step('Bottom: make a second list. The updater reads every event once, from number 1, and adds up the sales.');
    t += .6;
    p.build = [t, t + 5];
    t += 5;
    hold();
    step('From now on the answer is ready. And the next sale updates both lists.');
    ask([0]);
    t += 2.4;
    say('2 cups are sold');
    const n = sale(3, -2);
    t += .4;
    update(n);
    hold();
    step('You can have a list for every question. Each one is only a copy, so you can throw it away and build it again from the events.');
    hold(1.2);
  }

  if (three) {
    step('Real systems often spread their data out. To show one order, a page needs three services: Order, Payment and Shipping.');
    say('order 72 comes in');
    const from = t;
    for (const i of [0, 1, 2]) p.services.push({ i, t0: from + i * 1.2, t1: from + i * 1.2 + .9 });
    t += 3.6;
    hold();
    for (const i of [0, 1, 2]) {
      const b = from + i * 1.2 + 1.1;
      moves.push({ i, label: '72', t0: b, m0: b + .8, m1: b + 1.1, t1: b + 1.9 });
    }
    step('Bottom: each service sends out an event when something changes. The updater puts them together in one list, ready for the page.');
    hold();
    step('Now the customer opens the page, just when Shipping is down. Top: the page has to ask all three, so it can’t be shown.');
    say('“Where is my order?”');
    p.down = [t, NEVER];
    t += .8;
    scan(null, 3);
    told(0, ['failed', 'no answer from Shipping']);
    hold();
    step('Bottom: the page reads one list. Shipping is still down, but the page shows the last thing it heard.');
    t += .3;
    ask([0, 1, 2]);
    told(1, ['safe', 'read 1 list']);
    t += 2.6;
    hold();
    step('That’s why CQRS is common with microservices. Each service has its own database, so none can answer for all.');
    hold(1.2);
  }

  p.end = t;
  return p;
}

/** How many events are saved, are in the stock list, and are in the second list. */
export const savedEvents = (p: CqrsStory, t: number) => p.ev.filter((e) => e.t1 <= t).length;
export const listedEvents = (p: CqrsStory, t: number) => (p.three ? 0 : PAST.length) + p.moves.filter((m) => m.n && m.t1 <= t).length;
export function builtEvents(p: CqrsStory, t: number) {
  if (!p.build || t < p.build[0]) return 0;
  const [a, b] = p.build;
  return t < b ? Math.floor((t - a) / (b - a) * PAST.length) : listedEvents(p, t);
}

/** Worked out from the first n events: how many of an item are left, and how many were sold. */
export const left = (p: CqrsStory, i: number, n: number) => p.ev.filter((e) => e.i === i && e.n <= n).reduce((a, e) => a + e.amt, 0);
export const sold = (p: CqrsStory, i: number, n: number) => p.ev.filter((e) => e.i === i && e.n <= n && e.amt < 0).reduce((a, e) => a - e.amt, 0);

export type Row = [name: string, value: number];
export const stockList = (p: CqrsStory, n: number) => ITEMS.map((name, i): Row => [name, left(p, i, n)]).sort((a, b) => a[1] - b[1]);
export const bestSellers = (p: CqrsStory, n: number) => ITEMS.map((name, i): Row => [name, sold(p, i, n)]).sort((a, b) => b[1] - a[1]);
