import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

const NAME: Record<string, string> = { sA: 'shard A', sB: 'shard B', sC: 'shard C', sD: 'shard D' };
const COPY_ROUNDS = 7;
/** Twelve groups of customers. Every fourth one moves when shard D is added. Eight of them live in the same country. */
const HOME = ['sA', 'sB', 'sC'];
const moves = (g: number) => g % 4 === 3;
const country = (g: number) => (g < 8 ? 'sA' : g < 10 ? 'sB' : 'sC');

function build(start: Record<string, string>): World {
  const w = new World({ hop: 13, stations: { app: { slots: 12, line: 8 }, sA: { slots: 2, line: 6 }, sB: { slots: 2, line: 6 }, sC: { slots: 2, line: 6 }, sD: { slots: 2, line: 6 } }, start: { ...start, move: 'old', done: 0 } });
  let gen = 0;
  const homes = (g: number): string[] => {
    if (w.get('shards') === 'one') return ['sA'];
    if (w.get('by') === 'country') return [country(g)];
    const old = HOME[g % 3];
    if (!moves(g) || w.get('move') === 'old') return [old];
    return w.get('move') === 'copy' ? [old, 'sD'] : ['sD'];
  };

  /** Copies the groups that move, piece by piece, while the shop is open. */
  function* moving(mine: number): Proc {
    for (let i = 0; i < COPY_ROUNDS; i++) {
      const jobs = HOME.map((s) => w.spawn('copy', s, function* (r) { r.look = 'full'; yield* r.go('app', undefined, 16); yield* r.go('sD', undefined, 16); }, { shape: 'page' }));
      yield* w.all(jobs);
      if (gen !== mine) return;
      w.put('done', i + 1);
    }
    w.move(4);
    w.put('move', 'new');
    yield* w.wait(60);
    if (gen === mine) w.move(6);
  }
  function plan() {
    const wanted = w.get('fourth') === 'yes' && w.get('shards') === 'three' && w.get('by') === 'customer';
    if (!wanted) { gen++; w.put('move', 'old'); w.put('done', 0); return; }
    if (w.get('move') !== 'old') return;
    const mine = ++gen;
    w.move(2);
    w.put('move', 'copy');
    w.run(moving(mine));
  }
  for (const key of ['fourth', 'shards', 'by']) w.on(key, plan);

  const save = (s: string) => function* (r: Req): Proc {
    yield* r.go(s, `goes to ${NAME[s]}, where this customer lives`);
    const ok = yield* r.in(s, () => r.work(30, `is being saved in ${NAME[s]}`), { say: `is waiting in line at ${NAME[s]}` });
    if (!ok) r.fail(); else r.answer();
    yield* r.go('app', ok ? 'is saved' : `was refused, because the line at ${NAME[s]} is full`);
  };
  w.traffic(() => (w.get('traffic') === 'high' ? 0.135 : 0.05), function* (r) {
    const g = Math.floor(w.rnd() * 12);
    yield* r.go('app', 'brings a new order');
    const served = yield* r.in('app', function* () {
      yield* r.work(3, 'is being handled: the shop looks up where this customer lives');
      const to = homes(g);
      if (w.get('shards') === 'three' && w.get('by') === 'customer' && moves(g)) w.move(to.length === 2 ? 3 : to[0] === 'sD' ? 5 : 1);
      if (to.length === 1) return yield* save(to[0])(r);
      const both = to.map((s) => r.send('part', save(s), { shape: 'page' }));
      yield* r.idle(w.all(both), 'is saved in both shards, because this customer is moving');
      if (both.some((b) => b.look === 'fail')) r.fail(); else r.answer();
    });
    if (!served) r.fail();
    if (r.look === 'fail') r.done = 'came back with an error';
    yield* r.go('u', r.look === 'fail' ? 'is on its way back with an error' : 'is saved, and the user will hear it');
  }, { from: 'u', shape: () => 'page' });
  return w;
}

const groups = (id: string) => (s: Snap): string[] => {
  const by = s.v('by');
  let n = 0;
  for (let g = 0; g < 12; g++) {
    if (s.v('shards') === 'one') n += id === 'sA' ? 1 : 0;
    else if (by === 'country') n += country(g) === id ? 1 : 0;
    else if (moves(g) && s.v('move') === 'new') n += id === 'sD' ? 1 : 0;
    else n += HOME[g % 3] === id ? 1 : 0;
  }
  if (id === 'sD' && s.v('move') === 'copy') return [`copying ${Math.round((s.v('done') / COPY_ROUNDS) * 100)}%`];
  return [`${Math.round((n / 12) * 100)}% of all`];
};
const busy = (id: string) => (s: Snap) => s.waiting(id) > 2 && 'busy';
const shard = (id: string, letter: string, x: [number, number], tall: [number, number]) => ({ id, kind: 'database' as const, name: `Shard ${letter}`, slots: 2, rows: 1, hw: 48, wide: x, tall, text: groups(id), bad: busy(id) });

export const sharding: Lesson = {
  id: 'sharding',
  title: 'Sharding',
  heading: 'How sharding splits the data',
  idea: 'Copies help with reads, but every copy must do every write. When there are too many writes, split the customers over several databases, so that each one saves only its own part.',
  follow: 'Yellow order',
  start: { traffic: 'normal', shards: 'one', by: 'customer', fourth: 'no' },
  build,
  map: {
    label: 'Animated map. A shop sends each order to one of up to four databases, depending on the customer.',
    height: [430, 590],
    nodes: [
      users([0.04, 200], [0.5, 30]),
      { id: 'app', kind: 'panel', name: 'Shop', slots: 12, cols: 4, wide: [0.42, 200], tall: [0.5, 180], label: ['below', 'right'] },
      shard('sA', 'A', [0.86, 55], [0.14, 370]),
      { ...shard('sB', 'B', [1, 165], [0.5, 370]), when: ['shards', 'three'] },
      { ...shard('sC', 'C', [0.86, 265], [0.86, 370]), when: ['shards', 'three'] },
      { ...shard('sD', 'D', [1, 370], [0.5, 520]), when: ['move', 'copy', 'new'] },
    ],
    roads: [{ a: 'u', b: 'app' }, { a: 'app', b: 'sA', out: [-22, -28], stub: 60 }, { a: 'app', b: 'sB', out: [-8, 0], stub: 60 }, { a: 'app', b: 'sC', out: [8, 28], stub: 60 }, { a: 'app', b: 'sD', out: [24, 14], stub: 60 }],
  },
  trail: {
    label: 'Time trail of the same orders. One row for users, the shop and each shard.',
    rows: [userRow(), { id: 'app', name: 'Shop', h: 60, slots: 12 }, ...['A', 'B', 'C', 'D'].map((l) => ({ id: `s${l}`, name: `Shard ${l}`, slots: 2, line: true }))],
  },
  figures: [
    { name: 'Orders saved', value: (s) => s.good('request') },
    { name: 'Longest line', value: (s) => `${Math.max(...['sA', 'sB', 'sC', 'sD'].map((id) => s.waiting(id)))}` },
    { name: 'Time for one order', value: (s) => s.time('request') },
  ],
  steps: [
    { tab: 'One database', title: 'One database saves all orders', text: 'Each small page is a new order. The database saves two at a time, and that is enough for now.', set: { traffic: 'normal', shards: 'one', by: 'customer', fourth: 'no' } },
    { tab: 'Too many writes', title: 'Too many writes for one machine', text: 'The shop is a success. The line in front of the database is always full. A read replica would not help, because it has to save each order too.', set: { traffic: 'high' } },
    { tab: 'Split by customer', title: 'Split the customers over three shards', text: 'The shop calculates from the customer number where an order belongs. Each shard has a third of the customers, and nobody waits for long.', set: { shards: 'three' } },
    { tab: 'A bad key', title: 'A bad key makes one shard hot', text: 'Now we split by country instead. Most customers live in the same one, so shard A gets most of the orders while the others are bored.', set: { by: 'country' } },
    { tab: 'Add a shard', title: 'Add a fourth shard while the shop is open', text: 'Back to the customer number, with one more shard. A quarter of the customers move. First their data is copied, and new orders go to both places. Then the shop switches.', set: { by: 'customer', fourth: 'yes' } },
  ],
  controls: [
    { key: 'traffic', name: 'Traffic', options: [['normal', 'Normal'], ['high', 'High']] },
    { key: 'shards', name: 'Shards', options: [['one', 'One'], ['three', 'Three']] },
    { key: 'by', name: 'Split by', options: [['customer', 'Customer'], ['country', 'Country']] },
    { key: 'fourth', name: 'Fourth shard', options: [['no', 'No'], ['yes', 'Add it']] },
  ],
  key: [['page', 'new order'], ['pagefull', 'saved order, or data that moves'], ['fail', 'refused']],
  states: {
    title: 'How to choose the key',
    text: 'The key decides where a row lives. <strong>You can hardly change it later</strong>, so look at the biggest customers and the most common questions first.',
    cards: [
      { title: 'By a calculated number', drawing: ink.node(14, 12) + ink.node(14, 32) + ink.node(14, 52) + ink.path('M14 12l70 20M14 32l70-20M14 52h70') + ink.box(88, 2, 56, 16) + ink.box(88, 24, 56, 16) + ink.box(88, 46, 56, 16), text: 'A hash of the customer number spreads everybody evenly. But neighbours are no longer next to each other.' },
      { title: 'By a range', drawing: ink.box(4, 20, 42, 24) + ink.box(54, 20, 42, 24) + ink.box(104, 20, 42, 24) + ink.path('M16 32h18M66 32h18M116 32h18'), text: 'A to H, I to P, Q to Z, or by date. Good for lists in order. But today’s orders all go to the last shard.' },
      { title: 'By a table', drawing: ink.box(36, 4, 78, 56) + ink.path('M36 23h78M36 42h78M75 4v56'), text: 'A small table says where each customer lives. You can move a single big one. But everybody asks this table first.' },
    ],
  },
  flow: {
    title: 'How a customer moves to a new shard',
    text: 'A shard is added while the shop is open. The yellow box shows where the customers are who have to move, one quarter of all.',
    label: 'Live state diagram with the states old shard, both shards and new shard, and six numbered moves.',
    height: 330,
    boxes: {
      old: { name: 'Old shard', at: [0, 165], sub: () => ({ text: 'A, B or C' }) },
      copy: { name: 'Both', at: [0.5, 165], sub: (s, on) => ({ bar: on ? s.v('done') / COPY_ROUNDS : 0, text: 'old data is copied' }) },
      new: { name: 'New shard', at: [1, 165], sub: () => ({ text: 'only D' }) },
    },
    arrows: [
      { from: ['old', 't', -0.25], to: ['old', 't', 0.25], label: 'order' },
      { from: ['old', 'r'], to: ['copy', 'l'], label: 'copy' },
      { from: ['copy', 't', -0.25], to: ['copy', 't', 0.25], label: 'order, saved twice' },
      { from: ['copy', 'r'], to: ['new', 'l'], label: 'switch' },
      { from: ['new', 't', -0.25], to: ['new', 't', 0.25], label: 'order' },
      { from: ['new', 'b', 0.25], to: ['new', 'b', -0.25], label: 'old copy deleted', words: [0, 24, 'center'] },
    ],
    state: (s) => (s.v('shards') === 'one' || s.v('by') === 'country' ? null : s.v('move')),
    live: (s) => (s.v('shards') === 'one' ? 'There is only one database. Watch a move, or add the fourth shard here.' : s.v('by') === 'country' ? 'The data is split by country now. Watch a move to go back to the customer number.' : ({ old: 'These customers still live in shard A, B or C.', copy: `Shard D has ${Math.round((s.v('done') / COPY_ROUNDS) * 100)}% of the old data. New orders of these customers go to both shards.`, new: 'These customers live in shard D now. The other three quarters never moved.' })[s.v<string>('move')]!),
    controls: ['fourth'],
    needs: { shards: 'three', by: 'customer' },
    moves: [
      { title: 'An order goes to its shard', text: 'The shop calculates the shard from the customer number. No search is needed, and each customer always ends up in the same place.', watch: [{ shards: 'three' }] },
      { title: 'The copy starts', text: 'Shard D is empty at first. The old rows are copied in the background, slowly, so that the shop has enough power left for its customers.', watch: [{ shards: 'three' }, '100 ms', { fourth: 'yes' }] },
      { title: 'New orders go to both', text: 'While the copy runs, new orders keep coming. They are saved in the old and in the new shard, so that nothing is missing later.', watch: [{ traffic: 'high', shards: 'three', fourth: 'yes' }] },
      { title: 'The switch', text: 'Everything is there. First the shop compares both sides, then it reads and writes only in shard D. If something looks wrong, it can still go back.', watch: [{ shards: 'three', fourth: 'yes' }] },
      { title: 'An order in the new shard', text: 'For the customer nothing has changed. The other shards have a quarter less to do now.', watch: [{ shards: 'three', fourth: 'yes' }, 4] },
      { title: 'The old copy is deleted', text: 'This comes last, when everybody is sure. Until then, the old rows are only a safety net.', watch: [{ shards: 'three', fourth: 'yes' }, 4] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Questions across all shards', '“How much did we sell today?” must ask every shard and add the answers. It is as slow as the slowest one. Keep a separate copy for such reports.'],
      ['No common transaction', 'Moving money between two customers in different shards is not one safe step any more. Choose the key so that things that change together live together.'],
      ['Don’t use “number % shards”', 'If you go from three to four shards, <code>id % 3</code> becomes <code>id % 4</code>, and three quarters of all rows move. Use many small buckets and move only some of them.'],
      ['One giant customer', 'Even a perfect key does not help if a single customer has half of the orders. Give this one a shard of their own.'],
      ['Each shard needs a standby', 'With four machines, one of them breaks four times as often. In real systems each shard is a small group with a master and its copies.'],
      ['Do it late', 'Sharding makes everything harder. A bigger machine, a cache, better indexes and read replicas come first, and are enough for most companies.'],
    ],
  },
  code: {
    title: 'Finding the shard in Java',
    java: `
class Shards {
    private static final int BUCKETS = 1024;     // never changes
    private final DataSource[] home = new DataSource[BUCKETS];

    Shards(List<DataSource> databases) {
        for (int b = 0; b < BUCKETS; b++) home[b] = databases.get(b % databases.size());
    }

    /** The same customer always gets the same bucket. */
    static int bucketOf(String customerId) {
        var crc = new CRC32();
        crc.update(customerId.getBytes(StandardCharsets.UTF_8));
        return (int) (crc.getValue() % BUCKETS);
    }

    DataSource of(String customerId) {
        return home[bucketOf(customerId)];
    }

    /** Call this after the rows of the bucket were copied. */
    void move(int bucket, DataSource newHome) {
        home[bucket] = newHome;
    }
}

void save(Order order) throws SQLException {
    try (var db = shards.of(order.customerId()).getConnection()) {
        insert(db, order);
    }
}`,
    notes: [
      { text: 'The trick is the step in between. Customers belong to <strong>buckets</strong> forever, and only the buckets move. A new shard takes a few buckets from each of the others.' },
      { title: 'All servers must agree', text: 'Here the list is in memory. In a real system it lives in one shared place, because two servers with different lists would save the same customer in two places.' },
      { title: 'You may not need this code', text: 'Vitess for MySQL, Citus for PostgreSQL, MongoDB and Cassandra do this for you. The choice of the key is still yours.' },
    ],
  },
  points: [
    ['Copy for reads, split for writes', 'If reading is the problem, add replicas. Only when writing is the problem, split the data.'],
    ['The key is everything', 'A good key spreads the work evenly and keeps together what is used together. Most problems with sharding are problems with the key.'],
    ['Plan the next shard now', 'You will need more of them one day. With many small buckets, only a few have to move.'],
  ],
  challenge: {
    question: 'Use high traffic and three shards, split by country. A colleague wants to add more shards to help shard A. Why won’t that work here?',
    answer: 'All customers of one country must live in the same shard, because the country is the key. More shards take the small countries away, but the big one stays in shard A. Only another key helps, such as the customer number, or country and customer together.',
  },
  sources: [
    ['Sharding pattern', 'https://learn.microsoft.com/azure/architecture/patterns/sharding', 'Microsoft Azure Architecture Center'],
    ['Choose a shard key', 'https://www.mongodb.com/docs/manual/core/sharding-choose-a-shard-key/', 'MongoDB'],
    ['Resharding', 'https://vitess.io/docs/user-guides/configuration-advanced/resharding/', 'Vitess'],
  ],
};
