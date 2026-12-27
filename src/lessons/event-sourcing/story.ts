import type { Story } from '../lesson';
import { NEVER } from '../time';

/** 0 = a plain table. 1 = with events. */
export type Version = 0 | 1;
export const VERSIONS: Version[] = [0, 1];

/** One saved change. It is written between t0 and t1. */
export interface ShopEvent { n: number; type: string; amt: number; ref: string; t0: number; t1: number }
/** The number in the table, from the moment t. It is written between t0 and t. */
export interface Row { t0: number; t: number; v: number }
/** Someone reads: the one row of the table, or the events from..to. */
export interface Read { r: Version; t0: number; t1: number; from: number; to: number }

/** Moments that the picture has to know about. */
export type Mark =
  | 'others' | 'look'
  | 'shelf' | 'blind' | 'twins' | 'fixed' | 'typed' // the count is wrong
  | 'oversold' | 'right' // two sales at once
  | 'snap' | 'quick'; // too many events

/** What one of the two sales says, in two lines, from the moment t. */
export interface SaleState { r: Version; k: 0 | 1; t: number; words: [string, string] }
/** A sale on its way to save something. */
export interface SaleMove { r: Version; k: 0 | 1; t0: number; t1: number; refused?: boolean }

export interface EventsStory extends Story {
  /** The count of the events is never stored. It is always added up from the events saved so far. */
  ev: ShopEvent[];
  table: Row[];
  shop: { t: number; s: string }[];
  reads: Read[];
  /** Events on their way to other services. */
  msgs: { t0: number; t1: number }[];
  marks: { k: Mark; t0: number; t1: number }[];
  sales: SaleState[];
  moves: SaleMove[];
  /** The table has a number before the story begins. */
  started: boolean;
  /** The event that the reader looks back to. Set by the slider, not by the story. */
  look: number | null;
}

export const EVENTS_OF_YEARS = 9400, SNAPSHOT = 9000;

export const saved = (p: EventsStory, t: number) => p.ev.filter((e) => e.t1 <= t);
export const count = (events: ShopEvent[]) => events.reduce((x, e) => x + e.amt, 0);

/** Lists every event of one run, for both versions on one clock. */
export function plan(bad: string): EventsStory {
  const p: EventsStory = {
    bad, ev: [], table: [{ t0: 0, t: 0, v: 0 }], steps: [], shop: [], reads: [], msgs: [], marks: [], sales: [], moves: [],
    started: false, end: 0, look: null,
  };
  const { ev, table, steps } = p;
  let t = .5;

  const step = (s: string) => steps.push({ t, s });
  /** Long enough to read the sentence. */
  const hold = (d = .6) => {
    const now = steps[steps.length - 1];
    t = Math.max(t + d, now.t + now.s.length / 15);
  };
  const say = (s: string) => p.shop.push({ t, s });
  const mark = (k: Mark, d?: number) => p.marks.push({ k, t0: t, t1: d ? t + d : NEVER });

  const write = (v: number) => table.push({ t0: t, t: t + 1.1, v });
  const save = (type: string, amt: number, ref: string, o: { eventOnly?: boolean } = {}) => {
    ev.push({ n: ev.length + 1, type, amt, ref, t0: t, t1: t + 1.1 });
    if (!o.eventOnly) write(table[table.length - 1].v + amt);
    p.msgs.push({ t0: t + 1.3, t1: t + 2.2 });
    t += 1.1;
  };
  const replay = () => {
    const d = .42 * ev.length;
    p.reads.push({ r: 1, t0: t, t1: t + d, from: 1, to: ev.length });
    t += d;
  };
  const read = (r: Version, d: number, from: number, to: number) => {
    p.reads.push({ r, t0: t, t1: t + d, from, to });
    t += d;
  };

  const intro = () => {
    step('A shop sells mugs. The top version saves only the current count. The bottom one saves each change as an “event”, and never edits it.');
    say('10 mugs arrive');
    save('Arrived', 10, 'delivery');
    t += 1;
    say('2 mugs are sold');
    save('Sold', -2, 'order 80');
    hold();
    step('Where is the count at the bottom? It isn’t stored. It’s added up from the events: 10 arrived, 2 sold, so 8. This is called a replay.');
    t += .6;
    replay();
    hold();
  };
  const MORE = 'More happens. The top version overwrites its number each time, so the old one is gone. The bottom one only adds.';

  if (bad === 'none') {
    intro();
    step(MORE);
    say('1 mug is sold');
    save('Sold', -1, 'order 81');
    t += .8;
    say('1 mug comes back');
    save('Returned', 1, 'order 80');
    t += .8;
    say('3 mugs are sold');
    save('Sold', -3, 'order 82');
    hold();
    step('Each saved event also goes out to other services that listen. Saving and telling are one step, so a crash can’t come between them.');
    mark('others', 4);
    t += 1;
    say('1 mug is sold');
    save('Sold', -1, 'order 83');
    t += 1;
    hold();
    step('Both versions say 4. Only the bottom one can tell you how it got there. Try “Look back” to see any past moment.');
    mark('look');
    hold(2);
  }

  if (bad === 'wrong') {
    intro();
    step(MORE);
    say('1 mug is sold');
    save('Sold', -1, 'order 81');
    t += .8;
    save('Sold', -1, 'order 81');
    t += .8;
    say('1 mug comes back');
    save('Returned', 1, 'order 80');
    hold();
    step('Someone counts the mugs on the shelf: 8. But both versions say 7. What went wrong?');
    say('there are 8 mugs on the shelf');
    mark('shelf');
    hold();
    step('Top: there is only the number 7. Nothing shows how it got there, so nobody can tell.');
    mark('blind');
    hold();
    step('Bottom: read through the events, and there it is. Order 81 was recorded twice, as events 3 and 4.');
    replay();
    mark('twins');
    hold();
    step('Event 4 isn’t deleted, because events never change. Instead, a new event corrects it by adding 1 back.');
    t += .6;
    save('Corrected', 1, 'fixes 4', { eventOnly: true });
    t += .4;
    replay();
    mark('fixed');
    hold();
    step('Top: someone simply types in 8. The number is right again, but nobody will know why it changed.');
    t += .6;
    write(8);
    t += 1.1;
    mark('typed');
    hold();
    step('Now move “Look back” to see the count at any past moment. The top version can’t do that.');
    mark('look');
    hold(2);
  }

  if (bad === 'race') {
    // These seven were saved long ago.
    ([['Arrived', 10, 'delivery'], ['Sold', -2, 'order 80'], ['Sold', -3, 'order 81'], ['Returned', 1, 'order 80'], ['Sold', -2, 'order 82'], ['Sold', -2, 'order 83'], ['Sold', -1, 'order 84']] as const)
      .forEach(([type, amt, ref], i) => ev.push({ n: i + 1, type, amt, ref, t0: i - 20, t1: i - 19.1 }));
    p.started = true;
    table[0].v = 1;
    const says = (r: Version, k: 0 | 1, ...words: [string, string]) => p.sales.push({ r, k, t, words });
    const move = (r: Version, k: 0 | 1, d: number, refused?: boolean) => p.moves.push({ r, k, t0: t, t1: t + d, refused });

    step('One mug is left, and two customers want it at the same moment. Both sales read the count: 1.');
    say('two customers want the last mug');
    t += 1;
    read(1, 2.4, 1, 7);
    for (const k of [0, 1] as const) {
      says(0, k, 'read: 1 left', '');
      says(1, k, 'read: 1 left', 'at event 7');
    }
    hold();
    step('Top: each sale takes 1 away and writes 0. Both say “sold”, so the shop has sold a mug it doesn’t have.');
    for (const k of [0, 1] as const) {
      t += .5;
      move(0, k, 1.1);
      write(0);
      t += 1.1;
      says(0, k, 'wrote 0', 'sold');
    }
    mark('oversold');
    hold();
    step('Bottom: each sale also says which event it saw last, number 7. Sale A adds event 8. Nothing came in between, so it’s saved.');
    t += 1;
    ev.push({ n: 8, type: 'Sold', amt: -1, ref: 'sale A', t0: t, t1: t + 1.3 });
    move(1, 0, 1.3);
    t += 1.3;
    says(1, 0, 'saved: event 8', 'sold');
    hold();
    step('Sale B also saw number 7, so it wants to be event 8 too. That place is taken now, and the save is refused.');
    t += 1;
    move(1, 1, 2.2, true);
    t += 1.1;
    says(1, 1, 'refused:', '8 is taken');
    t += 1.1;
    hold();
    step('Sale B reads again. This time the count is 0, so it tells the customer that the mug is sold out.');
    t += .4;
    read(1, 2.6, 1, 8);
    says(1, 1, 'read: 0 left', 'told: sold out');
    mark('right');
    hold();
    step('A plain table can do this check too, if you add a version number to it. Event stores usually have it built in.');
    hold(1.5);
  }

  if (bad === 'many') {
    p.started = true;
    table[0].v = 37;
    step('This mug has been sold for years: 9,400 events. The top version still reads just one number.');
    say('how many mugs are left?');
    t += .8;
    read(0, .4, 0, 1);
    hold();
    step('The bottom version starts at event 1 and replays them all to find the count. That gets slower every year.');
    t += .5;
    read(1, 6, 0, EVENTS_OF_YEARS);
    hold();
    step('So now and then it saves a snapshot: a note that says “after event 9,000, the count was 41”.');
    t += .6;
    mark('snap');
    hold();
    step('Next time, it starts from the snapshot and replays only the last 400 events.');
    say('how many mugs are left?');
    t += 1;
    read(1, 1, SNAPSHOT, EVENTS_OF_YEARS);
    mark('quick');
    hold();
    step('The snapshot is only a shortcut. The events are still the real data, so if a snapshot is lost, it can be made again.');
    hold(1.2);
  }

  p.end = t;
  return p;
}
