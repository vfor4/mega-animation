import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

const FULL = 7; // So many buggy payments fill the memory.
const RESTART = 130;

function build(start: Record<string, string>): World {
  const w = new World({ hop: 13, stations: { old: { slots: 8, line: 6 }, pay: { slots: 4, line: 4 }, db1: { slots: 4 }, db2: { slots: 4 } }, start: { ...start, pick: 'old', oldDown: false, payDown: false, oldMem: 0, payMem: 0, place: 'inside' } });
  let n = 0;
  const NAME: Record<string, string> = { old: 'the shop program', pay: 'the payment service' };

  w.on('share', (v, was) => {
    const to = { none: 'inside', some: 'both', all: 'outside' }[v as 'none'];
    if (was === 'none') w.move(2);
    if (v === 'all') w.move(5);
    if (v === 'none') w.move(4);
    w.put('place', to);
    if (v === 'all') w.at(w.now + 70, () => { if (w.get('share') === 'all') w.move(7); });
  });
  w.on('bug', () => { w.put('oldMem', 0); w.put('payMem', 0); });

  /** The payment code has a bug: it never gives its memory back. */
  function leak(at: string) {
    if (w.get('bug') === 'no') return;
    w.add(`${at}Mem`);
    if (w.get(`${at}Mem`) < FULL || w.get(`${at}Down`)) return;
    w.put(`${at}Down`, true);
    w.at(w.now + RESTART, () => { w.put(`${at}Down`, false); w.put(`${at}Mem`, 0); });
  }
  function* handle(r: Req, at: string): Proc {
    const db = at === 'old' ? 'db1' : 'db2';
    yield* r.go(at, `is sent to ${NAME[at]}`);
    const crash = () => { if (w.get(`${at}Down`)) r.fail('came back with an error'); return r.look === 'fail'; };
    if (crash()) return yield* r.go('door', `failed, because ${NAME[at]} is restarting`);
    const ok = yield* r.in(at, function* () {
      yield* r.work(12, `is being handled by ${NAME[at]}`);
      if (r.kind === 'pay') { leak(at); w.move({ inside: 1, both: 3, outside: 6 }[w.get('place') as 'both']); }
      if (crash()) return;
      yield* r.go(db, `needs data from ${at === 'old' ? 'the shared database' : 'the database of the payment service'}`, 9);
      yield* r.in(db, () => r.work(9, 'is being saved'));
      r.answer();
      yield* r.go(at, 'brings the data back', 9);
      if (crash()) return;
      yield* r.work(5, 'has its answer');
    }, { say: `is waiting in line at ${NAME[at]}` });
    if (!ok) r.fail('came back with an error');
    yield* r.go('door', r.look === 'fail' ? `failed, because ${NAME[at]} ${ok ? 'crashed' : 'is full'}` : 'has its answer and is on its way back');
  }
  w.traffic(() => 0.07, function* (r) {
    yield* r.go('door', r.kind === 'pay' ? 'wants to pay' : 'wants to look at a book');
    const share = w.get('share');
    const at = r.kind === 'pay' && (share === 'all' || (share === 'some' && n++ % 4 === 0)) ? 'pay' : 'old';
    w.put('pick', at);
    yield* handle(r, at);
    yield* r.go('u', r.look === 'fail' ? 'is on its way back with an error' : 'has its answer and is on its way back');
  }, { from: 'u', kind: (i) => (i % 2 ? 'look' : 'pay'), shape: (k) => (k === 'pay' ? 'page' : 'dot'), follow: (k) => k === 'pay' });
  return w;
}

const memory = (at: string) => (s: Snap) => (s.v('bug') === 'yes' ? `memory ${Math.min(100, Math.round((s.v(`${at}Mem`) / FULL) * 100))}% full` : undefined);
const down = (at: string) => (s: Snap) => s.v(`${at}Down`) && 'restarts';
const band = (key: string) => ({ key, show: (v: boolean) => (v ? { word: 'restarts', tone: 'bad' as const } : null) });

export const splittingUp: Lesson = {
  id: 'splitting-up',
  title: 'Splitting up',
  heading: 'How to split a big program',
  idea: 'In one big program, a mistake in one corner can stop everything. You can move one part out into its own service, while the shop stays open the whole time.',
  follow: 'Yellow payment',
  start: { share: 'none', bug: 'no' },
  build,
  map: {
    label: 'Animated map. A router sends each request to the big shop program or to a new payment service. Each has its own database.',
    height: [370, 640],
    nodes: [
      users([0.04, 130], [0.5, 30]),
      { id: 'door', kind: 'dial', name: 'Router', wide: [0.3, 130], tall: [0.5, 150], label: ['below', 'right'], state: (s) => ({ v: s.v('pick'), was: s.was('pick'), since: s.since('pick') }) },
      { id: 'old', kind: 'panel', name: 'Shop program', slots: 8, cols: 4, rows: 2, hw: 76, wide: [0.67, 110], tall: [0.27, 350], text: (s) => ['catalog, stock, orders', s.v('place') === 'outside' ? 'no payments any more' : 'and payments'], bad: down('old'), note: memory('old') },
      { id: 'pay', kind: 'panel', name: 'Payment service', slots: 4, cols: 4, wide: [0.67, 285], tall: [0.78, 350], when: ['share', 'some', 'all'], bad: down('pay'), note: memory('pay') },
      { id: 'db1', kind: 'database', name: 'Shop data', slots: 4, wide: [1, 110], tall: [0.27, 560] },
      { id: 'db2', kind: 'database', name: 'Payment data', slots: 4, wide: [1, 285], tall: [0.78, 560], when: ['share', 'some', 'all'] },
    ],
    roads: [{ a: 'u', b: 'door' }, { a: 'door', b: 'old', stub: 30, out: [-10, -10] }, { a: 'door', b: 'pay', stub: 30, out: [12, 12] }, { a: 'old', b: 'db1' }, { a: 'pay', b: 'db2' }],
  },
  trail: {
    label: 'Time trail of the same requests. One row for users, the router, both programs and their databases.',
    rows: [userRow(), { id: 'door', name: 'Router', h: 12 }, { id: 'old', name: 'Shop program', short: 'Shop', slots: 8, band: band('oldDown') }, { id: 'db1', name: 'Shop data', slots: 4 }, { id: 'pay', name: 'Payment service', short: 'Payment', slots: 4, band: band('payDown') }, { id: 'db2', name: 'Payment data', short: 'Pay data', slots: 4 }],
  },
  figures: [
    { name: 'Books shown', value: (s) => s.good('look') },
    { name: 'Payments done', value: (s) => s.good('pay') },
    { name: 'Payments in the new service', value: (s) => ({ none: '0%', some: '25%', all: '100%' })[s.v<string>('share')]! },
  ],
  steps: [
    { tab: 'One program', title: 'One program does everything', text: 'Circles look at books, small pages want to pay. One program handles both, with one database. For a small team this is the best way to start.', set: { share: 'none', bug: 'no' } },
    { tab: 'One bug', title: 'A bug in payments stops the whole shop', text: 'The payment code never gives its memory back. When the memory is full, the program crashes and restarts. For that time, nobody can even look at a book.', set: { bug: 'yes' } },
    { tab: 'A second path', title: 'Move payments out, a few at a time', text: 'A new payment service with its own database runs next to the old program. The router sends one payment in four there. If something is wrong, one switch brings them all back.', set: { bug: 'no', share: 'some' } },
    { tab: 'All of them', title: 'All payments go to the new service', text: 'It has worked well, so the router sends all payments there. The old payment code gets no more requests and can be deleted.', set: { share: 'all' } },
    { tab: 'Same bug', title: 'The same bug, but only payments stop', text: 'Now the payment service fills its memory and crashes. Payments fail for a moment, but everybody can still look at books. The damage stays in one place.', set: { bug: 'yes' } },
  ],
  controls: [
    { key: 'share', name: 'Payments go to', options: [['none', 'Old program'], ['some', '1 in 4 to new'], ['all', 'New service']] },
    { key: 'bug', name: 'Payment code', options: [['no', 'Works'], ['yes', 'Has a bug']] },
  ],
  key: [['ring', 'looks at a book'], ['page', 'wants to pay'], ['full', 'answer'], ['fail', 'failed']],
  states: {
    title: 'What a service needs',
    text: 'Cutting the code in two is the easy part. <strong>It is only a service if it can live alone</strong>: start, change, break and grow without the others.',
    cards: [
      { title: 'Its own job', drawing: ink.box(4, 8, 60, 48) + ink.box(86, 8, 60, 48) + ink.path('M18 32h32M100 32h32'), text: 'Cut along the business: payments, stock, delivery. Not along the technology, such as “all the screens” and “all the tables”.' },
      { title: 'Its own data', drawing: ink.path('M14 14v34c0 5 9 8 20 8s20-3 20-8V14M96 14v34c0 5 9 8 20 8s20-3 20-8V14') + '<ellipse cx="34" cy="14" rx="20" ry="7"/><ellipse cx="116" cy="14" rx="20" ry="7"/>', text: 'Nobody else reads its tables. Others must ask. So it can change its tables without asking every team.' },
      { title: 'Its own team', drawing: ink.node(32, 18, 9) + ink.node(118, 18, 9) + ink.path('M14 54c0-14 8-20 18-20s18 6 18 20M100 54c0-14 8-20 18-20s18 6 18 20'), text: 'One team builds it and runs it, and decides when to release. This freedom is the main reason to split.' },
    ],
  },
  flow: {
    title: 'How one part moves out',
    text: 'This is called the strangler fig pattern, after a plant that grows around an old tree. The yellow box shows where the payments are right now.',
    label: 'Live state diagram with the states inside, both and outside, and seven numbered moves.',
    height: 330,
    boxes: {
      inside: { name: 'Inside', at: [0, 160], sub: () => ({ text: 'only old code' }) },
      both: { name: 'Both', at: [0.5, 160], sub: () => ({ text: '1 in 4 to new' }) },
      outside: { name: 'Outside', at: [1, 160], sub: () => ({ text: 'only the service' }) },
    },
    arrows: [
      { from: ['inside', 't', -0.25], to: ['inside', 't', 0.25], label: 'payment' },
      { from: ['inside', 'r', -0.45], to: ['both', 'l', -0.45], label: 'try it' },
      { from: ['both', 't', -0.25], to: ['both', 't', 0.25], label: 'payment' },
      { from: ['both', 'l', 0.5], to: ['inside', 'r', 0.5], label: 'go back', words: [0, 24, 'center'] },
      { from: ['both', 'r'], to: ['outside', 'l'], label: 'all' },
      { from: ['outside', 't', -0.25], to: ['outside', 't', 0.25], label: 'payment' },
      { from: ['outside', 'b', 0.25], to: ['outside', 'b', -0.25], label: 'old code deleted', words: [0, 24, 'center'] },
    ],
    state: (s) => s.v('place'),
    live: (s) => ({ inside: 'All payments are handled by the old program.', both: 'Both can handle payments. The router sends one in four to the new service.', outside: 'All payments go to the new service. The shop program does not know how to pay any more.' })[s.v<string>('place')]!,
    controls: ['share'],
    moves: [
      { title: 'A payment in the old program', text: 'Before you change anything, put a router in front. At first it sends everything to the old program, so nothing is different for the users.', watch: [{ share: 'none' }] },
      { title: 'The new service starts small', text: 'It gets only a few payments. Many teams start with their own employees, or with one country.', set: 'nginx: <code>split_clients</code>, Kubernetes Gateway API: <code>weight</code>', watch: ['100 ms', { share: 'some' }] },
      { title: 'Both handle payments', text: 'Compare them: the number of errors, the time, and the amounts. The two databases must agree too, so changes are copied while both are in use.', watch: [{ share: 'some' }] },
      { title: 'Something is wrong: go back', text: 'This takes a second, because the old code is still there. That is what makes the whole move safe.', watch: [{ share: 'some' }, 3, { share: 'none' }] },
      { title: 'All payments move', text: 'In real life you go from 25% to 50% and then to 100%, with some days in between.', watch: [{ share: 'some' }, 3, { share: 'all' }] },
      { title: 'A payment in the new service', text: 'The team can now release it alone, as often as it wants.', watch: [{ share: 'all' }] },
      { title: 'The old code is deleted', text: 'Don’t forget this step. As long as old code is there, somebody will use it again, and you have to care for both.', watch: [{ share: 'all' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['When not to split', 'With one small team, services cost more than they give: more machines, more releases, and calls that can fail. A well-ordered single program is a good choice for years.'],
      ['Two databases, no common step', 'An order and its payment are now saved in two places. They cannot be saved in one go any more. The lesson <a href="#/saga">Saga</a> shows what to do.'],
      ['Moving the data is the hard part', 'Copy the old payments first, keep the copy up to date, compare, and switch at the end. It works like <a href="#/sharding">adding a shard</a>.'],
      ['Beware of the distributed monolith', 'If you must release three services together for each change, you have all the costs of services and none of the freedom.'],
      ['Which part first?', 'Take one that has a clear border, and that changes often or needs more power than the rest. Not the hardest one, because you are still learning.'],
      ['A call is not a method', 'Inside one program, a method call always works and takes nothing. Between services, it can be slow, fail, or happen twice.'],
    ],
  },
  code: {
    title: 'The router in Java',
    java: `
@Component
class PaymentRouter {
    private final OldPayments old;
    private final PaymentClient service;
    private volatile int percent;                // 0 at first, 100 at the end

    PaymentRouter(OldPayments old, PaymentClient service,
                  @Value("\${payments.new-service-percent:0}") int percent) {
        this.old = old;
        this.service = service;
        this.percent = percent;
    }

    Receipt pay(Payment payment) {
        return usesNewService(payment.customerId())
            ? service.pay(payment)
            : old.pay(payment);
    }

    /** The same customer always takes the same path. */
    private boolean usesNewService(String customerId) {
        return Math.floorMod(customerId.hashCode(), 100) < percent;
    }

    /** One switch to go back, without a new release. */
    void change(int newPercent) { percent = newPercent; }
}`,
    notes: [
      { text: 'This is a <a href="https://spring.io/projects/spring-boot">Spring</a> class inside the old program. The same idea also works in a proxy such as nginx, in front of both.' },
      { title: 'By customer, not by chance', text: 'If each payment took a random path, a customer could pay in one system and look for the receipt in the other.' },
      { title: 'Both speak the same language', text: 'The old and the new code return the same <code>Receipt</code>. The rest of the shop does not notice which one did the work.' },
    ],
  },
  points: [
    ['Start with one program', 'Split when teams block each other, or when one part needs to grow or fail alone. Not because it is modern.'],
    ['One owner for all data', 'Each service has its own database. A shared one ties the services together again, and you win nothing.'],
    ['Piece by piece', 'With a router in front, each step is small and can be undone. Nobody needs a big day on which everything changes.'],
  ],
  challenge: {
    question: 'Send one payment in four to the new service and switch the bug on. Which of the two crashes first, and does the shop still have the old problem?',
    answer: 'The old program crashes first, because it still handles three payments out of four. When it does, nobody can look at books. Moving only a part of the payments is a test of the new service. It is not yet a protection.',
  },
  sources: [
    ['Strangler fig application', 'https://martinfowler.com/bliki/StranglerFigApplication.html', 'Martin Fowler'],
    ['Decompose by business capability', 'https://microservices.io/patterns/decomposition/decompose-by-business-capability.html', 'Chris Richardson'],
    ['Monolith first', 'https://martinfowler.com/bliki/MonolithFirst.html', 'Martin Fowler'],
  ],
};
