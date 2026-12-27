import type { Story } from '../lesson';

/** 0 = no key. 1 = with a key. */
export type Version = 0 | 1;
export const VERSIONS: Version[] = [0, 1];

/** Order waits, a request, a reply, Payment works, and the moment when Order can only see its own side. */
export type Kind = 'wait' | 'req' | 'rep' | 'work' | 'blind';
export type WaitEnd = 'timeout' | 'paid' | 'busy';

export interface Event {
  k: Kind; r: Version; t0: number; t1: number;
  /** Of a wait: how it ended. */
  end?: WaitEnd;
  /** Of a message: it never arrives. */
  lost?: boolean;
  /** Of a reply: what it says, and whether it is a saved answer. */
  s?: 'paid' | 'still working';
  saved?: boolean;
  /** Of work: it charges the card, it saves the key, it holds the key meanwhile, or it finds the key. */
  charge?: boolean; key?: boolean; busy?: boolean; seen?: boolean;
  /** Of work: it runs beside other work. */
  beside?: boolean;
}

export interface IdempotencyStory extends Story {
  ev: Event[];
  /** Where a moment stands in the picture, from 0 to 1. Waiting for the reader takes little room. */
  pos(t: number): number;
}

const FOREVER = 1e6;

/** Lists every event of one run, for both versions on one clock. */
export function plan(bad: string): IdempotencyStory {
  const ev: Event[] = [], steps: IdempotencyStory['steps'] = [], pauses: [number, number][] = [];
  let t = .4;

  const step = (s: string) => steps.push({ t, s });
  const add = (k: Kind, r: Version, d: number, o: Partial<Event> = {}, after = 0) => {
    const e: Event = { k, r, t0: t + after, t1: t + after + d, ...o };
    ev.push(e);
    return e;
  };
  /** Long enough to read the sentence. */
  const hold = (d = .6) => {
    const now = steps[steps.length - 1], end = Math.max(t + d, now.t + now.s.length / 15);
    pauses.push([t, end]);
    t = end;
  };

  const waits: Event[] = [];
  const ask = (r: Version, o: Partial<Event> = {}) => {
    waits[r] = add('wait', r, FOREVER);
    add('req', r, 1.1, o);
  };
  const askBoth = (o?: Partial<Event>) => VERSIONS.forEach((r) => ask(r, o));
  const stop = (r: Version, end: WaitEnd, after = 0) => {
    waits[r].t1 = t + after;
    waits[r].end = end;
  };
  const stopBoth = (end: WaitEnd) => VERSIONS.forEach((r) => stop(r, end));
  const reply = (r: Version, s: Event['s'], o: Partial<Event> = {}, after = 0) => add('rep', r, 1.1, { s, ...o }, after);
  const replyBoth = (o?: Partial<Event>) => VERSIONS.forEach((r) => reply(r, 'paid', o));
  const chargeBoth = () => {
    add('work', 0, 1.1, { charge: true });
    add('work', 1, 1.1, { charge: true, key: true });
  };
  const blind = () => {
    step('This is all Order can see: it asked, and nothing came back. Was the customer charged? It can’t tell.');
    const from = t;
    hold();
    for (const r of VERSIONS) ev.push({ k: 'blind', r, t0: from, t1: t });
  };

  step('Order asks Payment to charge $48. On the right, the request also carries a key: one id for this one payment.');
  askBoth(bad === 'req' ? { lost: true } : {});

  if (bad === 'none') {
    t += 1.1;
    hold();
    step('Payment charges the card. On the right, it saves the key along with the result, in case the same request comes again.');
    chargeBoth();
    t += 1.2;
    hold();
    step('The reply arrives. Both versions charge once, so the missing key goes unnoticed.');
    replyBoth();
    t += 1.1;
    stopBoth('paid');
  }

  if (bad === 'req') {
    t += 1.1;
    hold();
    step('The request gets lost on the way. Payment never sees it, so nobody is charged. After a while, Order gives up waiting.');
    t += 1.6;
    stopBoth('timeout');
    hold();
    blind();
    step('It tries again. On the right, it sends the same key.');
    askBoth();
    t += 1.1;
    hold();
    step('Payment has never seen this request, so it charges the card. This time the retry was needed: without it, the order would never be paid for.');
    chargeBoth();
    t += 1.2;
    replyBoth();
    t += 1.1;
    stopBoth('paid');
  }

  if (bad === 'rep') {
    t += 1.1;
    hold();
    step('Payment charges the card. On the right, it saves the key along with the result.');
    chargeBoth();
    t += 1.2;
    hold();
    step('The reply gets lost on the way back. After a while, Order gives up waiting.');
    replyBoth({ lost: true });
    t += 2;
    stopBoth('timeout');
    hold();
    blind();
    step('It tries again. On the right, it sends the same key.');
    askBoth();
    t += 1.1;
    hold();
    step('Left: this looks like a new payment, so the card is charged again. Right: the key is already saved, so Payment only repeats its first answer.');
    add('work', 0, 1.1, { charge: true });
    add('work', 1, .5, { seen: true });
    reply(1, 'paid', { saved: true }, .6);
    t += 1.2;
    reply(0, 'paid');
    stop(1, 'paid', .5);
    t += 1.1;
    stop(0, 'paid');
    hold();
    step('Order gets the same good news in both. The mistake shows up only on the customer’s bank statement.');
  }

  if (bad === 'slow') {
    const slow = [add('work', 0, FOREVER, { charge: true }, 1.1), add('work', 1, FOREVER, { charge: true, key: true, busy: true }, 1.1)];
    t += 1.3;
    hold();
    step('Payment is slow this time. It’s still working when Order gives up waiting.');
    t += 1.4;
    stopBoth('timeout');
    hold();
    blind();
    step('Order tries again while the first try is still running. Left: a second charge starts. Right: the key is in use, so Payment answers “still working”.');
    askBoth();
    t += 1.1;
    const second = add('work', 0, FOREVER, { charge: true, beside: true });
    add('work', 1, .4, { seen: true, beside: true });
    reply(1, 'still working', {}, .4);
    t += 1.5;
    stop(1, 'busy');
    hold();
    step('Now the slow work finishes. Left: both charges go through. Right: there is only one.');
    t += .5;
    for (const e of slow) e.t1 = t;
    t += 1.5;
    second.t1 = t;
    reply(0, 'paid');
    t += 1.1;
    stop(0, 'paid');
    hold();
    step('Right: Order waits a little, then asks a third time with the same key. The answer is ready now, and nothing new is charged.');
    ask(1);
    t += 1.1;
    add('work', 1, .5, { seen: true });
    t += .6;
    reply(1, 'paid', { saved: true });
    t += 1.1;
    stop(1, 'paid');
  }

  hold(1);
  const shrink = (u: number) => {
    let s = u;
    for (const [a, b] of pauses) s -= .88 * Math.max(0, Math.min(u, b) - a);
    return s;
  };
  const all = shrink(t);
  return { bad, ev, steps, end: t, pos: (u) => shrink(u) / all };
}
