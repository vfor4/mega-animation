import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

const TTL = 170;
const READ = 40;

function build(start: Record<string, string>): World {
  const w = new World({ hop: 12, stations: { app: { slots: 8, line: 6 }, db: { slots: 2 } }, start: { ...start, A: 'missing', B: 'missing', C: 'missing', D: 'missing', price: 10, kept: 10 } });
  const gen: Record<string, number> = {};
  const move = (k: string, n: number) => { if (k === 'A') w.move(n); };
  function forget(k: string) {
    const was = w.get(k);
    if (was === 'missing' || was === 'loading') return;
    move(k, was === 'old' ? 7 : 8);
    gen[k] = (gen[k] ?? 0) + 1;
    w.put(k, 'missing');
  }
  w.on('cache', (v) => { if (v === 'off') for (const k of 'ABCD') { gen[k] = (gen[k] ?? 0) + 1; w.put(k, 'missing'); } });

  function* load(r: Req, k: string): Proc {
    yield* r.go('db', 'goes to the database');
    let price = 0;
    yield* r.in('db', function* () { yield* r.work(READ, 'is being read in the database'); price = w.get('price'); }, { say: 'is waiting in line at the database' });
    r.answer();
    yield* r.go('app', 'brings the product back from the database');
    r.data.price = price;
    if (w.get('cache') === 'off' || w.get(k) !== 'loading') return;
    move(k, 2);
    if (k === 'A') w.put('kept', price);
    w.put(k, k === 'A' && price !== w.get('price') ? 'old' : 'fresh');
    const mine = (gen[k] = (gen[k] ?? 0) + 1);
    w.at(w.now + TTL * (0.85 + 0.3 * w.rnd()), () => { if (gen[k] === mine) forget(k); });
  }
  function* read(r: Req): Proc {
    const k = r.kind;
    if (w.get('cache') === 'off') return yield* load(r, k);
    yield* r.go('cache', 'asks the cache first', 9);
    const s = w.get(k);
    if (s === 'fresh' || s === 'old') {
      move(k, s === 'fresh' ? 3 : 6);
      r.data.hit = true;
      r.data.old = s === 'old';
      r.answer();
      return yield* r.go('app', s === 'old' ? 'was found in the cache, but the price is old' : 'was found in the cache', 9);
    }
    yield* r.go('app', 'was not in the cache', 9);
    if (w.get(k) === 'loading') {
      move(k, 4);
      if (w.get('guard') === 'one') { yield* r.idle(w.until(k, (v) => v === 'fresh' || v === 'old'), 'waits, because another request is already loading this product'); r.answer(); r.data.hit = true; return; }
    } else if (w.get(k) === 'missing') { move(k, 1); w.put(k, 'loading'); }
    yield* load(r, k);
  }
  w.traffic(() => 0.064, function* (r) {
    yield* r.go('app', 'is going to the shop');
    const served = yield* r.in('app', function* () { yield* r.work(3, 'is being handled by the shop'); yield* read(r); yield* r.work(3, 'has its answer and is on its way back'); }, { say: 'is waiting in line at the shop' });
    if (!served) r.fail('came back with an error');
    r.done = r.look === 'fail' ? r.done : `was answered in ${Math.round(w.now + w.hop - r.t0)} ms${r.data.old ? ', with an old price' : ''}`;
    yield* r.go('u', served ? 'has its answer and is on its way back' : 'was refused, because the shop is full');
  }, { from: 'u', kind: () => { const x = w.rnd(); return x < 0.7 ? 'A' : x < 0.8 ? 'B' : x < 0.9 ? 'C' : 'D'; } });

  // From time to time, somebody changes the price of product A.
  w.run((function* (): Proc {
    for (;;) {
      yield* w.wait(330);
      w.spawn('change', 'u', function* (r) {
        yield* r.go('app');
        yield* r.go('db');
        yield* r.work(3);
        w.put('price', w.get('price') === 10 ? 12 : 10);
        if (w.get('A') === 'fresh') { w.move(5); w.put('A', 'old'); }
        r.answer();
        yield* r.go('app');
        if (w.get('cache') === 'on' && w.get('change') === 'delete') { yield* r.go('cache', undefined, 9); forget('A'); yield* r.go('app', undefined, 9); }
        yield* r.go('u');
      }, { shape: 'page' });
    }
  })());
  return w;
}

const LETTERS = ['A', 'B', 'C', 'D'];
const recent = (s: Snap) => s.w.reqs.filter((r) => LETTERS.includes(r.kind) && r.end !== null && r.end <= s.t && r.end > s.t - 300);

export const cache: Lesson = {
  id: 'cache',
  title: 'Cache',
  heading: 'How a cache works',
  idea: 'Many users ask for the same thing. A cache remembers the answers, so the database has less to do. The hard part is to know when an answer is too old.',
  follow: 'Yellow request',
  start: { cache: 'off', guard: 'all', change: 'wait' },
  build,
  map: {
    label: 'Animated map. Users call a shop, which asks a cache and a database for products.',
    height: [350, 540],
    nodes: [
      users([0.04, 175], [0.5, 30]),
      { id: 'app', kind: 'panel', name: 'Shop', slots: 8, cols: 4, wide: [0.44, 175], tall: [0.5, 215], label: ['below', 'right'] },
      { id: 'cache', kind: 'panel', name: 'Cache', wide: [1, 62], tall: [0.2, 430], hw: 62, rows: 2, when: ['cache', 'on'], text: (s) => [['fresh', 'old'].includes(s.v('A')) ? `A costs ${s.v('kept')}` : 'A is missing', `${LETTERS.slice(1).filter((k) => s.v(k) === 'fresh').join(', ') || 'nothing'} too`], bad: (s) => s.v('A') === 'old' && 'is old' },
      { id: 'db', kind: 'database', name: 'Database', slots: 2, wide: [0.98, 262], tall: [0.76, 430], rows: 1, text: (s) => [`A costs ${s.v('price')}`], hw: 52 },
    ],
    roads: [{ a: 'u', b: 'app', stub: 60 }, { a: 'app', b: 'cache', out: [-15, -18] }, { a: 'app', b: 'db', out: [15, 18], stub: 100 }],
  },
  trail: {
    label: 'Time trail of the same requests. One row for users, the cache, the shop and the database.',
    rows: [userRow(), { id: 'cache', name: 'Cache: product A', short: 'Cache', h: 24, band: { key: 'A', show: (v) => ({ fresh: { word: 'fresh', tone: 'pale' as const }, old: { word: 'old', tone: 'bad' as const }, loading: { word: 'loading', tone: 'soft' as const } })[v as 'old'] ?? null } }, { id: 'app', name: 'Shop', slots: 8, line: true }, { id: 'db', name: 'Database', slots: 2, line: true }],
  },
  figures: [
    { name: 'Answered from the cache', value: (s) => { const all = recent(s); return all.length ? `${Math.round((all.filter((r) => r.data.hit).length / all.length) * 100)}%` : '–'; } },
    { name: 'Time for one request', value: (s) => { const all = recent(s); return all.length ? `${Math.round(all.reduce((n, r) => n + r.end! - r.t0, 0) / all.length)} ms` : '–'; } },
    { name: 'Waiting at the database', value: (s) => `${s.waiting('db')}` },
  ],
  steps: [
    { tab: 'No cache', title: 'The same question, again and again', text: 'Most users look at product A. Each time, the shop asks the database for it, and the database can read only two things at once. A line grows in front of it, and some users are refused.', set: { cache: 'off', guard: 'all', change: 'wait' } },
    { tab: 'Add a cache', title: 'Remember the answers', text: 'The shop now looks into the cache first. If the product is there, the answer comes back quickly and the database notices nothing. The first request still has to load it.', set: { cache: 'on' } },
    { tab: 'All at once', title: 'When a popular entry runs out', text: 'An entry is kept for a limited time. When product A runs out, everybody misses at the same moment and goes to the database. Let only the first one load it, and the others wait for that answer.', set: { guard: 'one' } },
    { tab: 'Old prices', title: 'Delete what has changed', text: 'A small page changes the price of product A. So far, the cache kept the old price until its time was over. Now the shop deletes the entry right after the change.', set: { change: 'delete' } },
  ],
  controls: [
    { key: 'cache', name: 'Cache', options: [['off', 'Off'], ['on', 'On']] },
    { key: 'guard', name: 'After a miss', options: [['all', 'All load it'], ['one', 'One loads it']] },
    { key: 'change', name: 'When a price changes', options: [['wait', 'Wait'], ['delete', 'Delete the entry']] },
  ],
  key: [['ring', 'request going out'], ['full', 'answer coming back'], ['page', 'a new price'], ['fail', 'failed']],
  states: {
    title: 'Hit, miss and expiry',
    text: 'A cache is only useful when the same thing is asked for often. <strong>Look at the share of hits first</strong>: with 90% hits, the database gets one request in ten.',
    cards: [
      { title: 'Hit', drawing: ink.node(12) + ink.path('M12 32h60M72 32H30') + ink.box(82, 14, 60, 36) + ink.path('M98 32l9 9 18-18'), text: 'The answer is there. It comes from memory, which is much faster than a database that has to search.' },
      { title: 'Miss', drawing: ink.node(12) + ink.path('M12 32h44') + ink.box(62, 14, 36, 36) + ink.path('M98 32h40M130 24l8 8-8 8'), text: 'The answer is not there. The request makes one trip more than without a cache, and leaves the answer for the next one.' },
      { title: 'Expiry', drawing: ink.path('M75 6a26 26 0 1 1-26 26') + ink.path('M75 16v16l12 8'), text: 'After some time an entry is thrown away. This time is called TTL. It is the longest that an old answer can stay.' },
    ],
  },
  flow: {
    title: 'The life of one entry',
    text: 'The yellow box shows what the cache knows about <strong>product A</strong> right now. Open a move to read about it, then watch it.',
    label: 'Live state diagram of a cache entry with the states missing, loading, fresh and old, and eight numbered moves.',
    height: 500,
    boxes: {
      missing: { name: 'Missing', at: [0, 140] },
      loading: { name: 'Loading', at: [1, 140], sub: () => ({ text: 'on its way' }) },
      fresh: { name: 'Fresh', at: [1, 390], sub: (s, on) => ({ bar: on ? Math.max(0, 1 - s.since('A') / TTL) : 0, text: 'time left' }) },
      old: { name: 'Old', at: [0, 390], sub: () => ({ text: 'price is wrong' }) },
    },
    arrows: [
      { from: ['missing', 'r'], to: ['loading', 'l'], label: 'first miss' },
      { from: ['loading', 'b', 0.3], to: ['fresh', 't', 0.3], label: 'loaded', words: [18, 0] },
      { from: ['fresh', 'b', -0.2], to: ['fresh', 'b', 0.2], label: 'hit', words: [0, 21, 'center'], reach: 45 },
      { from: ['loading', 't', -0.2], to: ['loading', 't', 0.2], label: 'one more miss' },
      { from: ['fresh', 'l', 0.2], to: ['old', 'r', 0.2], label: 'price changes', words: [0, 24, 'center'] },
      { from: ['old', 'b', -0.2], to: ['old', 'b', 0.2], label: 'old answer', words: [0, 21, 'center'], reach: 45 },
      { from: ['old', 't', -0.3], to: ['missing', 'b', -0.3], label: 'time is over, or deleted', words: [18, 0] },
      { from: ['fresh', 't', -0.5], to: ['missing', 'b', 0.5], label: 'time is over', words: [18, -8], reach: 80 },
    ],
    state: (s) => (s.v('cache') === 'off' ? null : s.v('A')),
    live: (s) => (s.v('cache') === 'off' ? 'There is no cache yet. Watch a move, or choose here what happens after a miss.' : ({ missing: 'Missing. The next request for product A has to load it.', loading: 'Loading. The product is on its way from the database.', fresh: `Fresh. The cache says ${s.v('kept')}, and so does the database.`, old: `Old. The cache says ${s.v('kept')}, but the price is ${s.v('price')} now.` })[s.v<string>('A')]!),
    controls: ['guard', 'change'],
    needs: { cache: 'on' },
    moves: [
      { title: 'The first miss', text: 'Nobody has asked for the product yet, or its time is over. This request pays for all the others that come after it.', set: 'Caffeine: the loader that you pass to <code>build</code>', watch: [{ cache: 'on' }] },
      { title: 'It is loaded', text: 'The shop puts the answer into the cache and starts the clock.', set: 'Redis: <code>SET product:A … EX 300</code>', watch: [{ cache: 'on' }] },
      { title: 'A hit', text: 'The answer is read from memory. The database is not asked, and the user waits only for the trips.', watch: [{ cache: 'on' }] },
      { title: 'One more miss', text: 'The product is already being loaded, but it is not there yet. If all of them go to the database now, a popular product can bring it down. This is called a <strong>cache stampede</strong>.', set: 'Caffeine lets only one thread load a key', watch: [{ cache: 'on' }] },
      { title: 'The price changes', text: 'The new price is in the database, but the cache has not heard of it. From now on it gives a wrong answer, quickly.', watch: [{ cache: 'on' }] },
      { title: 'An old answer', text: 'Is this bad? For a picture or a list of news, a few minutes don’t matter. For a price in the shopping cart, ask the database.', watch: [{ cache: 'on' }, 5] },
      { title: 'The old entry goes away', text: 'Either its time is over, or the shop deletes it after the change. Deleting is safer than writing the new value, because two changes at once could arrive in the wrong order.', set: 'Caffeine: <code>invalidate(key)</code>, Redis: <code>DEL</code>', watch: [{ cache: 'on', change: 'delete' }, 5] },
      { title: 'A fresh entry runs out', text: 'The cache cannot know that the value is still right. It throws it away to be safe, and the next request loads it again.', set: 'Caffeine: <code>expireAfterWrite</code>', watch: [{ cache: 'on', guard: 'one' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['The cache is full one day', 'Memory is small. When there is no room, something has to go, usually what nobody used for the longest time (LRU).'],
      ['An empty cache is dangerous', 'After a restart, every request is a miss. A database that is used to 10% of the traffic suddenly gets all of it. Fill the cache slowly, or limit the requests.'],
      ['Don’t let all entries end together', 'Entries that were loaded at the same moment also run out at the same moment. Add a small random time to each TTL. The demo does this too.'],
      ['Inside or outside the program', 'A cache in the program is the fastest, but each server has its own, and they can disagree. A shared one such as Redis costs a trip, but all servers see the same.'],
      ['Remember “not found” too', 'If somebody asks for products that don’t exist, each request misses. Keep the answer “there is no such product” for a short time.'],
      ['A tiny gap remains', 'A slow request can read the old price, and put it into the cache just after the entry was deleted. The TTL makes sure that even this mistake ends.'],
    ],
  },
  code: {
    title: 'The same cache in Java',
    java: `
LoadingCache<String, Product> products = Caffeine.newBuilder()
    .maximumSize(10_000)                         // when full, drop what is rarely used
    .expireAfterWrite(Duration.ofMinutes(5))     // the longest an old price can stay
    .refreshAfterWrite(Duration.ofMinutes(1))    // load again before it runs out
    .recordStats()                               // so that you can see the hits
    .build(id -> database.findProduct(id));      // only one thread loads each id

Product find(String id) {
    return products.get(id);
}

void changePrice(String id, Money price) {
    database.updatePrice(id, price);             // first the database
    products.invalidate(id);                     // then the cache
}`,
    notes: [
      { text: 'This uses <a href="https://github.com/ben-manes/caffeine">Caffeine</a>, a cache inside the program. Spring Boot uses it when it finds it.' },
      { title: 'Refresh is not expiry', text: 'With <code>refreshAfterWrite</code>, one request starts to load the new value in the background, and everybody still gets the old one. Popular entries never run out that way.' },
      { title: 'First the database, then the cache', text: 'The other way round, a request between the two steps would load the old price again.' },
      { title: 'It knows only this program', text: 'If you have three servers, <code>invalidate</code> reaches one of them. The other two wait for the TTL.' },
    ],
  },
  points: [
    ['Cache what is asked for often', 'A few popular things get most of the requests. A cache for things that are asked for once only costs time.'],
    ['Decide how old is too old', 'Every cache can give an old answer. Choose the TTL for each kind of data, and delete entries when you know better.'],
    ['Protect the database', 'The dangerous moments are an empty cache and a popular entry that runs out. Let one request load, and the others wait.'],
  ],
  challenge: {
    question: 'Turn the cache on and let all requests load after a miss. Look at the row “Database” in the trail when product A runs out. Why would a longer TTL not solve this problem?',
    answer: 'It would happen less often, but it would still happen, and with old prices for longer. The number of requests in that moment depends on how popular the product is, not on the TTL. Only “one loads it” makes it a single request.',
  },
  sources: [
    ['Cache-Aside pattern', 'https://learn.microsoft.com/azure/architecture/patterns/cache-aside', 'Microsoft Azure Architecture Center'],
    ['Caching challenges and strategies', 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/', 'Amazon Builders’ Library'],
    ['Caffeine wiki', 'https://github.com/ben-manes/caffeine/wiki', 'Ben Manes'],
  ],
};
