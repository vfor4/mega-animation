import { NEVER, pace, type PacedStory, type Said } from '../time';

export const SERVICES = ['Page', 'Order', 'Stock', 'Payment', 'Bank'];

/** The report of one service: which one, which span called it, and when it started and ended, in real seconds. */
export interface Span { i: number; s: number; p: number; a: number; b: number }
type Kind = 'normal' | 'slow' | 'many' | 'fixed';
const SPANS: Record<Kind, [service: number, caller: number, start: number, end: number][]> = {
  normal: [[0, -1, 0, .5], [1, 0, .03, .47], [2, 1, .07, .15], [3, 1, .19, .43], [4, 3, .24, .39]],
  slow: [[0, -1, 0, 3], [1, 0, .05, 2.95], [2, 1, .12, .24], [3, 1, .3, 2.85], [4, 3, .4, 2.75]],
  many: [[0, -1, 0, 2.2], [1, 0, .05, 2.15], ...Array.from({ length: 8 }, (_, k): [number, number, number, number] => [2, 1, .1 + k * .2, .27 + k * .2]), [3, 1, 1.75, 2.1], [4, 10, 1.8, 2.05]],
  fixed: [[0, -1, 0, .8], [1, 0, .05, .75], [2, 1, .1, .3], [3, 1, .36, .7], [4, 3, .41, .65]],
};

/** What a service did itself: its span without the time it waited for the services it called. */
export function ownWork(spans: Span[], x: Span): [number, number][] {
  const out: [number, number][] = [];
  let t = x.a;
  for (const called of spans.filter((k) => k.p === x.i).sort((a, b) => a.a - b.a)) {
    if (called.a > t + 1e-9) out.push([t, called.a]);
    t = Math.max(t, called.b);
  }
  if (x.b > t + 1e-9) out.push([t, x.b]);
  return out;
}

/** One click that goes through the services. It starts at r0, and U says how much it is slowed down. */
export interface Run { kind: Kind; r0: number; U: number; spans: Span[]; length: number; /** Payment loses the ID. */ cut?: boolean }

export type Mark = 'done' | 'ids' | 'ask' | 'wait1' | 'blame' | 'stairs' | 'cut' | 'gap';

/** One of many clicks: how long it took, and whether each of the two ways keeps its trace. */
export interface Click { i: number; slow: boolean; fail: boolean; d: number; a: number; b: number; keptAtStart: boolean; keptAtEnd: boolean }

export interface TracingStory extends PacedStory {
  runs: Run[];
  marks: { k: Mark; a: number; b: number }[];
  shop: { t: number; s: string }[];
  many: Click[] | null;
}

export function plan(bad: string): TracingStory {
  const said: Said[] = [], runs: Run[] = [], marks: TracingStory['marks'] = [], shop: TracingStory['shop'] = [];
  const step = (from: number, s: string) => said.push({ from, s });
  const say = (t: number, s: string) => shop.push({ t, s });
  const mark = (k: Mark, a: number, b = NEVER) => marks.push({ k, a, b });
  /** Returns the moment when the click is done. */
  const run = (kind: Kind, r0: number, U: number, cut?: boolean) => {
    const spans = SPANS[kind].map(([s, p, a, b], i) => ({ i, s, p, a, b })), length = spans[0].b;
    runs.push({ kind, r0, U, spans, length, cut });
    return r0 + length * U;
  };
  let end = 0, many: Click[] | null = null;

  if (bad === 'normal') {
    const e = run('normal', 2.6, 16);
    say(0, 'Sara clicks “Buy”');
    step(0, 'Sara clicks “Buy”. Her click goes through five services. Each one knows only its own part of the trip.');
    step(2.2, 'So the first service gives the click an ID: a7. Every service passes that ID along with each call it makes.');
    step(6.4, 'Each service also reports when it started, when it finished, and who called it. One report like that is called a span.');
    step(e + .3, 'All spans with ID a7 make a trace: one picture of the whole trip. Filled is own work, hollow is waiting for another service.');
    mark('done', e);
    step(e + 4, 'The ID also goes into the logs. So out of thousands of lines, you can find just the ones about Sara’s click.');
    mark('ids', e + 4.6);
    end = e + 8;
  }

  if (bad === 'slow') {
    const e = run('slow', .5, 2.7);
    say(0, 'Sara clicks “Buy”, and waits…');
    say(e, '“That took 3 seconds!”');
    step(0, 'Sara clicks “Buy”, and waits. And waits.');
    step(e, 'Look at the logs, one box per service. Page, Order, Payment and Bank all wrote a slow line. So who is to blame?');
    mark('ask', e + .4, e + 4);
    step(e + 4, 'The trace shows it. Order took 2.9 s, but its bar is mostly hollow: it was only waiting for Payment.');
    mark('wait1', e + 4.3, e + 8);
    step(e + 8, 'Payment was waiting too. The long filled part is at the bottom: the bank itself worked for 2.4 s. That’s where to look.');
    mark('blame', e + 8.6);
    step(e + 12, 'Without the trace, you might have spent days making Order faster, and saved almost nothing.');
    end = e + 15;
  }

  if (bad === 'many') {
    const e = run('many', .5, 3.6);
    say(0, 'Sara buys 8 different things');
    say(e + 7.5, 'the same 8 things again');
    step(0, 'Sara buys 8 different things. Order asks Stock about each one, one after the other.');
    step(e + .2, 'Stock’s own log looks fine: every call was fast. But 8 fast calls in a row still made Sara wait more than 1.5 s.');
    mark('stairs', e + .6, e + 7.4);
    step(e + 4, 'In the trace, you see the row of small blocks at once. Programmers call this the “N+1” problem.');
    const f = run('fixed', e + 7.8, 5);
    step(e + 7.4, 'The fix: ask about all 8 in one call. Same things, same services, but now it takes 0.8 s instead of 2.2 s.');
    end = f + 3;
  }

  if (bad === 'lost') {
    const e = run('slow', .5, 2.7, true);
    say(0, 'Sara clicks “Buy”, and waits…');
    mark('cut', .5 + .3 * 2.7, e + 11.3);
    step(0, 'This time, Payment uses an old library that doesn’t understand the ID. Watch what happens when Order calls it.');
    step(e, 'Payment didn’t see the ID, so it made up a new one: k3. Now there are two traces, and nothing says they belong together.');
    step(e + 4, 'Look only at trace a7: Order waits 2.5 s, but you can’t see for whom. Payment and Bank are missing from it.');
    mark('gap', e + 4.3, e + 7.6);
    step(e + 8, 'So every service has to pass the ID on, in the same standard way. One that doesn’t is enough to break the picture.');
    const f = run('slow', e + 11.6, 1.6);
    step(e + 11.2, 'Payment gets a new library, and the next click makes one whole trace again.');
    end = f + 2;
  }

  if (bad === 'keep') {
    many = Array.from({ length: 40 }, (_, i) => {
      const slow = i === 17, fail = i === 28, a = .8 + i * .3;
      return { i, slow, fail, d: slow ? 3 : .3 + i * 7 % 5 * .08, a, b: a + (slow ? 3 : 1), keptAtStart: i % 10 === 3, keptAtEnd: slow || fail || i % 13 === 5 };
    });
    say(0, 'thousands of clicks a minute');
    step(0, 'Each small bar is one click, and its height is how long it took. A busy shop has far too many to keep every trace.');
    step(3.4, 'Top: decide at the start, by chance. Keep 1 in 10. This is simple and cheap.');
    step(6.2, 'But look: one click was very slow, and one failed. The top version threw both away before it could know.');
    step(9.6, 'Bottom: hold every trace until it ends, then decide. Keep all the slow and failed ones, and a few normal ones.');
    step(13.4, 'The price: the bottom version has to remember every trace until it’s finished, which is harder to build and run.');
    end = 17;
  }

  return { ...pace(bad, said, end, 1.1), runs, marks, shop, many };
}
