import type { Story } from '../lesson';

/** 0 = save, then send. 1 = with an outbox. */
export type Version = 0 | 1;
export const VERSIONS: Version[] = [0, 1];

export type Kind =
  | 'take' | 'save' // an order comes in, and is saved
  | 'send' | 'deliver' | 'bounce' | 'lost' // the message to Shipping
  | 'read' | 'mark' // the relay finds a message, and ticks it off
  | 'crash' | 'down';

export interface Event {
  k: Kind; r: Version; t0: number; t1: number;
  /** The order. */
  n: number;
  who?: 'svc' | 'relay';
  /** Shipping has this one already. */
  dup?: boolean;
}

export interface OutboxStory extends Story {
  ev: Event[];
  /** The orders of this run. */
  ns: number[];
}

/** Lists every event of one run, for both versions on one clock. */
export function plan(bad: string): OutboxStory {
  const ev: Event[] = [], steps: OutboxStory['steps'] = [], ns = bad === 'down' ? [72, 73] : [72];
  let t = .5;

  const step = (s: string) => steps.push({ t, s });
  /** `after` starts the event a little later than now. */
  const add = (k: Kind, r: Version, d: number, n: number, after = 0, o: Pick<Event, 'who' | 'dup'> = {}) => {
    ev.push({ k, r, t0: t + after, t1: t + after + d, n, ...o });
  };
  /** Long enough to read the sentence. */
  const hold = (d = .8) => {
    const now = steps[steps.length - 1];
    t = Math.max(t + d, now.t + now.s.length / 15);
  };
  const save = (n: number) => {
    for (const r of VERSIONS) add('take', r, 1, n);
    t += 1;
    for (const r of VERSIONS) add('save', r, 1.5, n);
    t += 1.6;
  };
  const sendItself = (n: number) => {
    add('send', 0, 1, n);
    add('deliver', 0, 1, n, 1);
  };
  const relay = (n: number, o: Pick<Event, 'dup'> = {}) => {
    add('read', 1, .9, n);
    add('send', 1, .9, n, .9);
    add('deliver', 1, .9, n, 1.8, o);
    t += 2.8;
  };
  const mark = (n: number) => {
    add('mark', 1, .8, n);
    t += .8;
  };

  step('An order comes in. The top version saves just the order. The bottom one saves the order and a message for Shipping, in one commit.');
  save(72);
  hold();

  if (bad === 'none') {
    step('Top: the service sends the message itself, as a separate step. Bottom: a relay finds the message in the outbox and sends it.');
    sendItself(72);
    relay(72);
    hold();
    step('The relay ticks the message off. Both versions work, as long as nothing breaks.');
    mark(72);
  }

  if (bad === 'svc') {
    step('Both services crash at the same moment: after the save, before any message is sent.');
    for (const r of VERSIONS) add('crash', r, 5.6, 72, 0, { who: 'svc' });
    add('lost', 0, .01, 72);
    hold();
    step('Top: the message was only in memory, so it’s gone. The order is saved, but Shipping will never hear about it.');
    t += 1;
    hold();
    step('Bottom: the message was saved with the order, so it survived. On its next check, the relay finds it and sends it.');
    relay(72);
    hold();
    step('The relay ticks it off. Shipping heard late, but it did hear.');
    mark(72);
  }

  if (bad === 'relay') {
    step('Both messages go out and Shipping gets them. In the bottom version, the relay did the sending.');
    sendItself(72);
    relay(72);
    hold();
    step('Now the relay crashes: after sending the message, but before ticking it off.');
    add('crash', 1, 4.8, 72, 0, { who: 'relay' });
    t += 4.8;
    hold(.4);
    step('The relay restarts. The outbox still says “not sent”, so it sends the same message again.');
    relay(72, { dup: true });
    hold();
    step('Shipping already has order 72, so it ignores the copy. The outbox may repeat a message, but it doesn’t lose one.');
    mark(72);
  }

  if (bad === 'down') {
    step('The broker goes down, so both sends fail. The top service gives up and its message is gone. The bottom one is still in the outbox.');
    const from = t;
    t += .5;
    add('bounce', 0, 1.8, 72);
    add('lost', 0, .01, 72, 1.8);
    add('read', 1, .9, 72);
    add('bounce', 1, 1.8, 72, .9);
    t += 2.8;
    hold();
    step('Another order comes in. Top: a second message is lost. Bottom: the messages simply wait in line.');
    save(73);
    add('bounce', 0, 1.8, 73);
    add('lost', 0, .01, 73, 1.8);
    t += 1.9;
    hold();
    for (const r of VERSIONS) ev.push({ k: 'down', r, t0: from, t1: t, n: 0 });
    step('The broker is back. The relay sends both messages, oldest first, and ticks them off.');
    t += .3;
    for (const n of ns) {
      relay(n);
      mark(n);
    }
    hold();
    step('Bottom: Shipping has both orders. Top: it has none, and nothing will ever send them again.');
  }

  hold(1.2);
  return { bad, ev, steps, ns, end: t };
}
