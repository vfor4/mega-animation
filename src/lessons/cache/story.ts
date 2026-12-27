import { pace, type PacedStory, type Said } from '../time';
import { simulate, type Order, type Setup, type Shop, type Span } from './simulation';

export interface CacheStory extends PacedStory, Shop {
  down: Span[];
  dbDown: Span[];
  ttl?: number;
}

/** One customer after the other, d seconds apart. */
const every = (t: number, d: number, items: string[]) => items.map((item, i): Order => [+(t + i * d).toFixed(3), item]);
const mugs = (n: number) => Array<string>(n).fill('mug');

export function plan(bad: string): CacheStory {
  const said: Said[] = [], step = (from: number, s: string) => said.push({ from, s });
  let setup: Setup = { orders: [] }, length = 0;

  if (bad === 'hit') {
    length = 21;
    setup = { ttl: 7, orders: [...every(.45, 1, mugs(1)), ...every(6.2, 1.1, mugs(5)), [13.1, 'mug'], [18.4, 'mug']] };
    step(0, 'A customer opens the page of a mug. The Shop needs its price, and first looks in the cache: a small and very fast memory.');
    step(1.4, 'It isn’t there. That’s called a miss. So the Shop has to ask the database, which is much slower.');
    step(4.5, 'The Shop puts a copy into the cache. The next customers get the price from there. That’s a hit: fast, and no work for the database.');
    step(11.9, 'Each copy has a time limit: the thin bar. When it runs out, the copy is thrown away, and the next customer is a miss again.');
    step(17.4, 'That’s on purpose. This way, an old copy can’t stay forever.');
  }

  if (bad === 'old') {
    length = 26;
    setup = {
      ttl: 8, init: [['mug', 0, 8.6]],
      orders: [[.4, 'mug'], [1.6, 'mug', { set: 10 }], [4.6, 'mug'], [5.7, 'mug'], [6.8, 'mug'], [8.9, 'mug'], [14.6, 'mug', { set: 12, del: true }], [18.2, 'mug'], [23.2, 'mug']],
    };
    step(0, 'The mug is in the cache with a price of $8. Now the owner changes the price in the database to $10.');
    step(4.2, 'But the cache doesn’t know. Customers still see the old price, until the time limit runs out.');
    step(8.5, 'Now the copy is gone, and the next customer sees $10. For a mug, that delay may be fine. For a bank balance, it isn’t.');
    step(14.2, 'Better: whoever changes the price also throws the copy away. First change the database, then delete the copy.');
    step(18, 'The next customer is a miss, and gets the right price straight away.');
    step(22.8, 'The order matters. If the copy is deleted first, a customer in between can bring the old price back into the cache.');
  }

  if (bad === 'rush') {
    length = 28;
    setup = {
      ttl: 6, share: [[17, 99]], init: [['mug', 0, 5.3]],
      orders: [...every(.4, .75, mugs(5)), ...every(4.9, .16, ['mug', 'mug', 'mug', 'mug', 'lamp', 'mug']), ...every(14.4, .8, mugs(3)), ...every(18.35, .16, mugs(6)), [25, 'mug']],
    };
    step(0, 'The mug is on sale, and many customers open its page. The cache answers them all. The database has nothing to do.');
    step(5.1, 'Then the copy runs out. Everyone misses at the same moment, and everyone asks the database the same question.');
    step(7.4, 'The database can only do 3 questions at a time. The others have to wait, even the customer who only wants a lamp.');
    step(12.2, 'This is called a stampede. In a real shop it can be thousands of questions, enough to bring the database down.');
    step(18.2, 'The fix: only the first one asks. The others wait a moment and share its answer. One question instead of six.');
  }

  if (bad === 'full') {
    length = 22;
    setup = {
      init: [['mug', -1], ['lamp', -7], ['bag', -3]],
      orders: [[.6, 'mug'], [2, 'bag'], [3.4, 'mug'], [5.4, 'pen'], [11.6, 'mug'], [12.6, 'pen'], [14.4, 'lamp'], [20, 'lamp']],
    };
    step(0, 'A cache can’t hold everything. This one only has space for 3 copies, and it’s full.');
    step(5.2, 'A customer looks at a pen. It isn’t in the cache, so it comes from the database, as usual. But where can the copy go?');
    step(9.2, 'One of the others has to leave. Most caches throw out the one that nobody has asked for the longest: the lamp.');
    step(14, 'Now someone wants the lamp again. That’s a miss, and this time the bag has to go.');
    step(18.8, 'This rule is called LRU, “least recently used”. What people often ask for stays in, and the rest leaves.');
  }

  if (bad === 'down') {
    const mixed = (n: number) => Array.from({ length: n }, (_, i) => ['mug', 'bag', 'mug', 'lamp'][i % 4]);
    length = 33;
    setup = {
      work: 2, slow: [[4, 10]], init: [['mug', -1], ['lamp', -3], ['bag', -2]], down: [[4.3, 13.6], [20.2, 99]], dbDown: [[9.4, 13.6]], limit: [[19, 99]],
      orders: [...every(.4, .75, mixed(4)), ...every(4.45, .33, mixed(7)), [10.7, 'mug'], [11.7, 'bag'], [13.8, 'mug'], [14.3, 'bag'], [14.8, 'lamp'], [18.4, 'mug'], ...every(20.45, .6, mixed(17))],
    };
    step(0, 'The cache answers almost everything. That’s why this shop gets by with a small database.');
    step(4.2, 'The cache goes down. The database is fine, but now every single question goes there.');
    step(7.6, 'That’s too much. The questions pile up, everything gets slow, and in the end the database goes down too.');
    step(13.5, 'Both are back. The cache starts empty, so it first has to fill up again.');
    step(20, 'The cache goes down again. This time, the Shop lets only 3 questions through at once. The others get “sorry, try later”.');
    step(26, 'Not nice, but the database stays up, and some customers still get an answer. A shop must be able to live without its cache.');
  }

  return { ...pace(bad, said, length, 1.15), ...simulate(setup, length), down: setup.down ?? [], dbDown: setup.dbDown ?? [], ttl: setup.ttl };
}
