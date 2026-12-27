import type { Story } from '../lesson';

export type Service = 'order' | 'stock' | 'pay' | 'ship';
export type Lane = 'cust' | Service;
export type LogMark = 'done' | 'failed' | 'undone';

interface Span { t0: number; t1: number }
/** A message on its way from one lane to another. */
export interface Message extends Span { k: 'msg'; a: Lane; b: Lane; s: string; call?: boolean; reply?: boolean }
/** A service works on its own database. `T` numbers a commit, and `undo` names the commit that this one takes back. */
export interface Commit extends Span { k: 'tx'; v: Service; s: string; ok: boolean; set?: string; T?: number; undo?: number; pivot?: boolean }
/** A message waits in the broker before it is delivered again. */
export interface Wait extends Span { k: 'wait'; v: Service }

export interface SagaStory extends Story {
  ev: (Message | Commit | Wait)[];
  /** The saga log. `i` is the place: order, stock, payment, shipping. */
  log: { i: number; v: LogMark; t: number }[];
}

/** Lists every event of one run. */
export function plan(bad: string): SagaStory {
  const ev: SagaStory['ev'] = [], steps: SagaStory['steps'] = [], log: SagaStory['log'] = [];
  let t = .6;

  const step = (s: string) => steps.push({ t, s });
  const note = (i: number, v: LogMark) => log.push({ i, v, t });
  const msg = (a: Lane, b: Lane, s: string, o: Pick<Message, 'call' | 'reply'> = {}) => {
    ev.push({ k: 'msg', a, b, s, t0: t, t1: t + 1.05, ...o });
    t += 1.05;
  };
  const tx = (v: Service, s: string, ok: boolean, o: Pick<Commit, 'set' | 'T' | 'undo' | 'pivot'> = {}, d = 1.1) => {
    ev.push({ k: 'tx', v, s, ok, t0: t, t1: t + d, ...o });
    t += d + .2;
  };
  const wait = (v: Service, d: number) => {
    ev.push({ k: 'wait', v, t0: t - .2, t1: t + d });
    t += d;
  };
  /** Long enough to read the sentence. */
  const hold = (d = 1) => {
    const now = steps[steps.length - 1];
    t = Math.max(t + d, now.t + now.s.length / 15);
  };
  const reply = { reply: true };

  const cancel = (s: string) => {
    step(s);
    tx('order', 'cancel', true, { set: 'cancelled', undo: 0 });
    note(0, 'undone');
    msg('order', 'cust', 'cancelled');
  };

  const run = () => {
    step('An order comes in. The Order service saves it as pending and answers the customer right away.');
    msg('cust', 'order', 'place order', { call: true });
    tx('order', 'create', true, { set: 'pending', T: 0 });
    note(0, 'done');
    msg('order', 'cust', 'order received', reply);
    hold();

    if (bad === 'stock') {
      step('Next, Stock. Nothing is left, so it refuses, and no change is saved.');
      msg('order', 'stock', 'reserve');
      tx('stock', 'reserve', false);
      msg('stock', 'order', 'sold out', reply);
      note(1, 'failed');
      hold();
      return cancel('Only the order has to be undone. It becomes cancelled, and Payment was never asked.');
    }
    step('Next, Stock. It sets one item aside and commits that in its own database.');
    msg('order', 'stock', 'reserve');
    tx('stock', 'reserve', true, { set: 'held', T: 1 });
    msg('stock', 'order', 'reserved', reply);
    note(1, 'done');
    hold();

    if (bad === 'card') {
      step('The bank declines the card. Stock and the order are already saved, so a plain rollback can’t help.');
      msg('order', 'pay', 'charge $48');
      tx('pay', 'charge', false);
      msg('pay', 'order', 'declined', reply);
      note(2, 'failed');
      hold(1.4);
      step('So the saga undoes the steps in reverse. First, Stock puts the item back, with a new commit of its own.');
      msg('order', 'stock', 'release');
      tx('stock', 'release', true, { set: 'free', undo: 1 });
      msg('stock', 'order', 'released', reply);
      note(1, 'undone');
      hold();
      return cancel('Then the order itself. It becomes cancelled, and the customer hears about it.');
    }
    step('Payment charges the card. This is the point of no return: from here, the saga only moves forward.');
    msg('order', 'pay', 'charge $48');
    tx('pay', 'charge', true, { set: 'charged', T: 2, pivot: true });
    msg('pay', 'order', 'charged', reply);
    note(2, 'done');
    hold();

    if (bad === 'ship') {
      step('Shipping fails. The card is already charged, so there is no going back. The message is delivered again, with a longer wait each time.');
      msg('order', 'ship', 'book parcel');
      tx('ship', 'book', false, {}, .7);
      wait('ship', 1.8);
      tx('ship', 'book', false, {}, .7);
      wait('ship', 3.6);
      step('The third try works. Every try carried the same id, so only one parcel is booked.');
      tx('ship', 'book', true, { set: 'booked', T: 3 });
      msg('ship', 'order', 'booked', reply);
      note(3, 'done');
      hold();
      step('The order becomes confirmed. To the customer, it only took a little longer.');
    } else {
      step('Shipping books the parcel. That is the last of four separate commits.');
      msg('order', 'ship', 'book parcel');
      tx('ship', 'book', true, { set: 'booked', T: 3 });
      msg('ship', 'order', 'booked', reply);
      note(3, 'done');
      hold();
      step('The order becomes confirmed. No lock was ever held across the services.');
    }
    tx('order', 'confirm', true, { set: 'confirmed' });
    msg('order', 'cust', 'confirmed');
  };

  run();
  hold(.9);
  return { bad, ev, steps, log, end: t };
}
