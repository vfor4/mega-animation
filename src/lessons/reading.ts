import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, trouble, troubleBand, userRow, users } from './parts';

const WORDS = { slow: 'slow', down: 'down' };
const NAME: Record<string, string> = { orders: 'Orders', cust: 'Customers', ship: 'Delivery' };
const ALL = Object.keys(NAME);

function build(start: Record<string, string>): World {
  const w = new World({ hop: 12, stations: { page: { slots: 8, line: 6 }, orders: { slots: 3 }, cust: { slots: 3 }, ship: { slots: 3 }, view: { slots: 3 } }, start: { ...start, real: 70, copy: 0, state: 'none' } });
  let build = 0;

  function look() { if (w.get('way') === 'copy' && w.get('state') !== 'building') w.put('state', w.get('copy') >= w.get('real') ? 'fresh' : 'behind'); }
  w.on('way', (v) => {
    const mine = ++build;
    if (v === 'ask') { w.put('state', 'none'); w.put('copy', 0); return; }
    // The copy starts empty. Every service sends what it has.
    w.put('state', 'building');
    w.run((function* (): Proc {
      const real = w.get('real');
      yield* w.wait(16);
      for (let i = 0; i < 2; i++) yield* w.all(ALL.map((s) => w.spawn('fill', s, function* (r) { r.look = 'full'; yield* r.go('view', undefined, 22); }, { shape: 'page' })));
      if (build !== mine) return;
      w.move(1);
      w.put('copy', Math.max(real, w.get('copy')));
      w.put('state', 'fresh');
      look();
    })());
  });

  const ask = (at: string) => function* (r: Req): Proc {
    yield* r.go(at, `asks ${NAME[at]}`);
    const how = at === 'cust' ? w.get('cust') : 'ok';
    if (how === 'down') r.fail();
    else { yield* r.in(at, () => r.work(how === 'slow' ? 130 : 12 + 8 * w.rnd(), [`is being answered by ${NAME[at]}`, 40, `is stuck at ${NAME[at]}`])); r.answer(); }
    yield* r.go('page', r.look === 'fail' ? `failed, because ${NAME[at]} is down` : `brings the answer of ${NAME[at]}`);
  };
  w.traffic(() => 0.04, function* (r) {
    yield* r.go('page', 'wants to see “my orders”');
    const served = yield* r.in('page', function* () {
      yield* r.work(4, 'is being handled by the page service');
      if (w.get('way') === 'copy' && w.get('state') !== 'building') {
        yield* r.go('view', 'asks the copy');
        const old = w.get('state') === 'behind';
        w.move(old ? 5 : 2);
        yield* r.in('view', () => r.work(7, 'is found in the copy, already put together'));
        r.data.old = old;
        r.answer();
        yield* r.go('page', old ? 'brings back a page that is a little old' : 'brings back the whole page');
      } else {
        const parts = ALL.map((at) => r.send('part', ask(at)));
        yield* r.idle(w.all(parts), 'waits for the answers of three services');
        if (parts.some((p) => p.look === 'fail')) r.fail('could not be shown'); else r.answer();
      }
      yield* r.work(4, r.look === 'fail' ? 'cannot be shown, because one part is missing' : 'is ready');
    }, { say: 'is waiting in line at the page service' });
    if (!served) r.fail('could not be shown');
    if (r.look !== 'fail') r.done = `was shown after ${Math.round(w.now + w.hop - r.t0)} ms${r.data.old ? ', with slightly old data' : ''}`;
    yield* r.go('u', r.look === 'fail' ? 'is on its way back with an error' : 'is on its way back with the page');
  }, { from: 'u' });

  // Something changes in the services all the time, and each change is an event.
  w.run((function* (): Proc {
    const held: (() => void)[] = [];
    w.on('events', (v) => { if (v === 'ok') for (const go of held.splice(0)) w.later(go); });
    for (let i = 0; ; i++) {
      yield* w.wait(70 + 50 * w.rnd());
      const at = ALL[i % 3];
      w.add('real');
      if (w.get('way') === 'copy') { w.move(w.get('state') === 'fresh' ? 3 : 6); look(); }
      const number = w.get('real');
      const send = () => {
        if (w.get('way') !== 'copy') return;
        w.spawn('event', at, function* (r) {
          r.look = 'full';
          yield* r.go('view', undefined, 24);
          if (w.get('way') !== 'copy' || number <= w.get('copy')) return;
          w.put('copy', number);
          const was = w.get('state');
          look();
          if (was === 'behind' && w.get('state') === 'fresh') w.move(4);
        }, { shape: 'page' });
      };
      if (w.get('events') === 'ok') send(); else held.push(send);
    }
  })());
  return w;
}

const behind = (s: Snap) => Math.max(0, s.v('real') - s.v('copy'));

export const reading: Lesson = {
  id: 'reading',
  title: 'Reading from many services',
  heading: 'How to read from many services',
  idea: 'One page shows data from three services. You can ask all three each time, or keep a copy that is made for this page. The copy is fast and always there, but a little behind.',
  follow: 'Yellow page',
  start: { way: 'ask', cust: 'ok', events: 'ok' },
  build,
  map: {
    label: 'Animated map. A page service asks three services for data, or reads from a copy that the services keep up to date with events.',
    height: [430, 640],
    nodes: [
      users([0.04, 195], [0.5, 30]),
      { id: 'page', kind: 'panel', name: 'Page service', slots: 8, cols: 4, wide: [0.33, 195], tall: [0.5, 170], label: ['below', 'right'] },
      { id: 'view', kind: 'database', name: 'Copy for this page', slots: 3, rows: 1, hw: 58, wide: [0.63, 335], tall: [0.5, 375], when: ['way', 'copy'], text: (s) => [s.v('state') === 'building' ? 'is being filled' : `${s.v('copy')} changes`], note: (s) => (s.v('state') === 'behind' ? `${behind(s)} behind` : undefined), label: ['below', 'below'] },
      { id: 'orders', kind: 'panel', name: 'Orders', slots: 3, wide: [1, 55], tall: [0.14, 550] },
      { id: 'cust', kind: 'panel', name: 'Customers', slots: 3, wide: [1, 195], tall: [0.5, 550], bad: trouble('cust', WORDS) },
      { id: 'ship', kind: 'panel', name: 'Delivery', slots: 3, wide: [1, 335], tall: [0.86, 550] },
    ],
    roads: [
      { a: 'u', b: 'page' },
      { a: 'page', b: 'orders', out: [-20, -34], stub: 60, when: ['way', 'ask'] }, { a: 'page', b: 'cust', stub: 60, when: ['way', 'ask'] }, { a: 'page', b: 'ship', out: [20, 34], stub: 60, when: ['way', 'ask'] },
      { a: 'page', b: 'view', out: [16, 0] }, { a: 'orders', b: 'view', thin: true }, { a: 'cust', b: 'view', thin: true }, { a: 'ship', b: 'view', thin: true },
    ],
  },
  trail: {
    label: 'Time trail of the same pages. One row for users, the page service, the copy and each service.',
    rows: [userRow(), { id: 'page', name: 'Page service', short: 'Page', slots: 8 }, { id: 'view', name: 'Copy', slots: 3, band: { key: 'state', show: (v) => ({ building: { word: 'being filled', tone: 'soft' as const }, behind: { word: 'behind', tone: 'bad' as const }, fresh: { word: 'up to date', tone: 'pale' as const } })[v as 'fresh'] ?? null } }, { id: 'orders', name: 'Orders', slots: 3 }, { id: 'cust', name: 'Customers', slots: 3, band: troubleBand('cust', WORDS) }, { id: 'ship', name: 'Delivery', slots: 3 }],
  },
  figures: [
    { name: 'Time for one page', value: (s) => s.time('request') },
    { name: 'Pages shown', value: (s) => s.good('request') },
    { name: 'Changes that the copy misses', value: (s) => (['none', 'building'].includes(s.v('state')) ? '–' : `${behind(s)}`) },
  ],
  steps: [
    { tab: 'Ask everybody', title: 'Ask all three, and put it together', text: 'For each page, the page service asks Orders, Customers and Delivery at the same time. The data is always new, and there is nothing to keep up to date.', set: { way: 'ask', cust: 'ok', events: 'ok' } },
    { tab: 'One is slow', title: 'The page is as slow as the slowest', text: 'Customers has a bad day, and every page waits for it. If it is down, there is no page at all, although the two others have answered.', set: { cust: 'slow' } },
    { tab: 'Keep a copy', title: 'Keep a copy that fits the page', text: 'A database now holds exactly what the page shows, already put together. Small pages are events: whenever something changes, the service tells the copy.', set: { way: 'copy', cust: 'ok' } },
    { tab: 'One is down', title: 'The copy does not need the others', text: 'Customers is down, and nobody who reads a page notices. One question to one database is enough, however many services the data comes from.', set: { cust: 'down' } },
    { tab: 'Late events', title: 'A copy is always a little behind', text: 'The events are held up now. Pages are still fast, but they show old data, and the number of missed changes grows. Decide for each page if that is fine.', set: { cust: 'ok', events: 'late' } },
  ],
  controls: [
    { key: 'way', name: 'The page service', options: [['ask', 'Asks everybody'], ['copy', 'Has a copy']] },
    { key: 'cust', name: 'Customers', options: [['ok', 'Healthy'], ['slow', 'Slow'], ['down', 'Down']] },
    { key: 'events', name: 'Events', options: [['ok', 'Arrive'], ['late', 'Are held up']] },
  ],
  key: [['ring', 'question'], ['full', 'answer'], ['pagefull', 'event: something has changed'], ['fail', 'failed']],
  states: {
    title: 'Three ways to get the data',
    text: 'In one big database you would write a single query with two joins. <strong>Between services there are no joins</strong>, so somebody has to do that work.',
    cards: [
      { title: 'Ask and combine', drawing: ink.node(12) + ink.path('M12 32h30M42 32l60-22M42 32h60M42 32l60 22') + ink.box(104, 2, 40, 16) + ink.box(104, 24, 40, 16) + ink.box(104, 46, 40, 16), text: 'Simple and always new. Good for a few answers from fast services. It is called API composition.' },
      { title: 'A copy for reading', drawing: ink.node(12) + ink.path('M12 32h34') + ink.box(48, 12, 46, 40) + ink.path('M144 10l-46 16M144 32H98M144 54L98 38', ink.dash), text: 'One place to write, another one to read, connected by events. It is called CQRS.' },
      { title: 'A few fields, kept close', drawing: ink.box(8, 6, 78, 52) + ink.path('M20 20h54M20 32h54') + `<rect x="18" y="40" width="58" height="11" fill="currentColor" stroke="none"/>` + ink.path('M144 46H92', ink.dash), text: 'Orders keeps the name of the customer with each order. Often this small copy is all that you need.' },
    ],
  },
  flow: {
    title: 'How far behind is the copy?',
    text: 'The yellow box shows the state of the copy right now. It changes between “up to date” and “behind” all the time, and that is normal.',
    label: 'Live state diagram of the copy with the states being filled, up to date and behind, and six numbered moves.',
    height: 330,
    boxes: {
      building: { name: 'Being filled', at: [0, 155], sub: () => ({ text: 'not ready yet' }) },
      fresh: { name: 'Up to date', at: [0.5, 155] },
      behind: { name: 'Behind', at: [1, 155], sub: (s, on) => ({ text: on ? `${behind(s)} ${behind(s) === 1 ? 'change' : 'changes'} missing` : 'an event is missing' }) },
    },
    arrows: [
      { from: ['building', 'r'], to: ['fresh', 'l'], label: 'ready' },
      { from: ['fresh', 't', -0.25], to: ['fresh', 't', 0.25], label: 'page is read' },
      { from: ['fresh', 'r', -0.45], to: ['behind', 'l', -0.45], label: 'a change' },
      { from: ['behind', 'l', 0.5], to: ['fresh', 'r', 0.5], label: 'event', words: [0, 24, 'center'] },
      { from: ['behind', 't', -0.25], to: ['behind', 't', 0.25], label: 'old page is read' },
      { from: ['behind', 'b', 0.25], to: ['behind', 'b', -0.25], label: 'one more change', words: [0, 24, 'center'] },
    ],
    state: (s) => (s.v('state') === 'none' ? null : s.v('state')),
    live: (s) => ({ none: 'There is no copy yet. Watch a move, or choose here how the events arrive.', building: 'The copy is being filled. Until it is ready, the page service still asks everybody.', fresh: `The copy knows all ${s.v('real')} changes.`, behind: `The services have made ${s.v('real')} changes, and the copy knows ${s.v('copy')} of them.` })[s.v<string>('state')]!,
    controls: ['events', 'cust'],
    needs: { way: 'copy' },
    moves: [
      { title: 'The copy is ready', text: 'At first it is empty, so it is filled with all old data. You can throw it away and build it again at any time, because the truth is in the services.', watch: [{ way: 'copy' }] },
      { title: 'A page is read', text: 'One simple question by a single key. The work of putting the data together was done before, when the event came in.', watch: [{ way: 'copy' }] },
      { title: 'Something changes', text: 'Delivery sends out a parcel and saves this in its own database. For a moment, the copy does not know it.', watch: [{ way: 'copy' }] },
      { title: 'The event arrives', text: 'The copy changes one row. In a healthy system, this takes less than a second.', watch: [{ way: 'copy' }] },
      { title: 'An old page is read', text: 'The page still says “packed”, although the parcel is on its way. Most users will never notice.', watch: [{ way: 'copy', events: 'late' }] },
      { title: 'One more change', text: 'If events are held up, the gap grows. Watch how old the last event is, and send an alarm when it is minutes instead of seconds.', watch: [{ way: 'copy', events: 'late' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['“I just changed it!”', 'A user saves a new address, reloads, and sees the old one. Show the new value right away in the app, or read this one page from the service itself.'],
      ['Events come twice, or late', 'Give each event a number. The copy ignores what it has seen, and does not replace new data with older data. See <a href="#/outbox">No lost messages</a>.'],
      ['A page with a gap', 'When you ask everybody and Delivery is down, you can still show the orders and write “delivery date not known right now”. That is better than an error.'],
      ['Several copies', 'A list for customers, a search, a report for the boss: each can have its own copy, in the kind of database that fits best.'],
      ['Change the page, build a new copy', 'When the page needs a new field, fill a second copy next to the old one, and switch when it is ready. Nobody has to wait.'],
      ['Start simple', 'A copy means more code, more events and more to watch. Begin with asking, and add a copy when a page is really too slow.'],
    ],
  },
  code: {
    title: 'Both ways in Java',
    java: `
// Ask everybody, at the same time.
OrderPage ask(UUID orderId) {
    var order = supplyAsync(() -> orders.find(orderId));
    var customer = supplyAsync(() -> customers.findByOrder(orderId));
    var delivery = supplyAsync(() -> deliveries.findByOrder(orderId))
        .completeOnTimeout(Delivery.UNKNOWN, 300, TimeUnit.MILLISECONDS)   // a gap is fine here
        .exceptionally(error -> Delivery.UNKNOWN);
    return new OrderPage(order.join(), customer.join(), delivery.join());
}

// Keep a copy: change one row for each event.
@KafkaListener(topics = "deliveries", groupId = "order-pages")
void on(DeliveryChanged event) {
    db.update("""
        update order_pages
        set delivery_state = ?, delivery_version = ?
        where order_id = ? and delivery_version < ?""",      // never go back to older data
        event.state(), event.version(), event.orderId(), event.version());
}

// Reading is easy now.
OrderPage read(UUID orderId) {
    return db.queryForObject("select * from order_pages where order_id = ?", toPage, orderId);
}`,
    notes: [
      { text: 'The first way needs only Java. The second one uses Spring with Kafka and a normal table. <code>supplyAsync</code> is a static import from <code>CompletableFuture</code>.' },
      { title: 'Why a version?', text: 'It solves two problems at once. An event that comes twice changes nothing, and one that comes too late cannot destroy newer data.' },
      { title: 'What if the row is missing?', text: 'The delivery can be faster than the order. In real code, insert the row if it is not there yet, and let the order fill in the rest.' },
    ],
  },
  points: [
    ['Start with asking', 'Putting a few answers together is simple, and the data is new. Use it as long as it is fast enough.'],
    ['Copy for hard questions', 'When a page needs a lot from many services, build a copy with exactly what it shows.'],
    ['Every copy is a little behind', 'Events need time to arrive. Decide for each page if a slightly old answer is fine.'],
  ],
  challenge: {
    question: 'Let the page service use its copy and set Customers to Down. The pages still work. What exactly is broken now, and who will notice it first?',
    answer: 'Nobody can change customer data, because that needs the service itself. So the first one to notice is somebody who wants to save a new address. Reading and writing no longer fail together, which is one of the main reasons for CQRS.',
  },
  sources: [
    ['API composition', 'https://microservices.io/patterns/data/api-composition.html', 'Chris Richardson'],
    ['Command query responsibility segregation', 'https://microservices.io/patterns/data/cqrs.html', 'Chris Richardson'],
    ['CQRS', 'https://martinfowler.com/bliki/CQRS.html', 'Martin Fowler'],
  ],
};
