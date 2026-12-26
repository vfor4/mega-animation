import { roadName } from '../log/types';
import { sayCall } from '../views/say';
import type { Lesson } from './lesson';
import { pattern, roadsFrom, Story } from './story';

/* All times are examples, in ms. */
const NET = 20;
const HOP = 14;
const WORK = 10;
const SLOW = 110;
const JOIN = 8;

type Health = 'ok' | 'slow' | 'down';
const SERVICES = ['orders', 'pay', 'ship'] as const;
const NAMES = { orders: 'Orders', pay: 'Payments', ship: 'Shipping' };
const ASKING = roadsFrom('gateway', ...SERVICES);
const VIEW = ['view', roadName('gateway', 'view'), ...roadsFrom('view', ...SERVICES)];
const LOCAL = roadName('orders', 'pay');

/** The page asks all three services and puts the answers together. */
function askEveryone(s: Story, shipping: Health, big = false) {
  s.change('app', 'page', 'empty');
  const j = s.send('app');
  j.ask('gateway', NET, { label: big ? 'All late parcels over 100 €' : 'My orders', say: big ? 'asks for all parcels that are late and cost more than 100 €' : 'asks for the page with all orders of Ana' });
  j.work(4, 'is at the gateway, which needs three services for this page');
  const work = big ? { orders: 40, pay: 50, ship: 45 } : { orders: WORK, pay: WORK, ship: shipping === 'slow' ? SLOW : WORK };
  s.together(
    ...(['orders', 'pay'] as const).map((id) => () => {
      const a = s.send('gateway', { aside: true });
      a.ask(id, HOP, { say: '' });
      a.work(work[id], '');
      a.answer('gateway', HOP * (big ? 2 : 1), { say: '' });
    }),
    () => {
      j.ask('ship', HOP, { label: big ? 'All late parcels' : 'Where are the parcels?', say: 'goes to Shipping. The two others are asked at the same time' });
      if (shipping === 'down') return j.fail('gateway', HOP, { label: 'No answer', say: 'gets no answer, because Shipping is down' });
      j.work(work.ship, big ? 'is at Shipping, which does not know the prices, so it has to send all late parcels' : shipping === 'slow' ? 'is at Shipping, which is slow. The two others have answered long ago' : 'is at Shipping');
      j.answer('gateway', HOP * (big ? 2 : 1), { label: big ? '9,000 parcels' : 'Delivered', say: big ? 'brings 9,000 parcels, and most of them are not needed' : 'brings the answer of Shipping' });
    },
  );
  j.waited('waits at the gateway for the other answers');
  j.work(big ? 60 : JOIN, big ? 'is at the gateway, which compares thousands of orders, prices and parcels, to find just 12' : shipping === 'down' ? 'is at the gateway, which has only two of three answers' : 'is at the gateway, which puts the three answers together');
  j.answer('app', NET, { label: big ? '12 parcels' : shipping === 'down' ? 'Page with a gap' : 'The page', say: 'brings the page to the app' });
  s.change('app', 'page', 'full');
  const ms = Math.round(j.request.end - j.request.start);
  j.work(4, shipping === 'down' ? 'is done, but the page does not say where the parcels are' : `is done after ${ms} ms`);
}

/** The page reads from a copy that is made for it. */
function readView(s: Story, old: boolean) {
  s.change('app', 'page', 'empty');
  const j = s.send('app');
  j.ask('gateway', NET, { label: 'My orders', say: 'asks for the page with all orders of Ana' });
  j.work(4, 'is at the gateway, which now asks only one place');
  j.ask('view', HOP, { label: 'All about Ana', say: 'goes to the copy that was made for this page' });
  j.work(WORK, 'is looked up. Everything about one order is already in one row');
  j.answer('gateway', HOP, { label: old ? 'On its way' : 'Delivered', say: old ? 'brings an answer that is a little old' : 'brings the whole answer' });
  j.work(3, 'is at the gateway, with nothing left to put together');
  j.answer('app', NET, { label: old ? 'On its way' : 'The page', say: 'brings the page to the app' });
  s.change('app', 'page', 'full');
  const ms = Math.round(j.request.end - j.request.start);
  j.work(4, old ? `is done after ${ms} ms, but it says “on its way”, and the parcel has already arrived` : `is done after ${ms} ms, and no other service had to answer`);
}

/** A service tells the copy what has changed. */
function tellView(s: Story, from: (typeof SERVICES)[number], label: string, { aside = false, ms = HOP } = {}) {
  const m = s.send(from, { message: true, aside });
  m.work(4, `is at ${NAMES[from]}, where something has changed`);
  m.ask('view', ms, { label: `“${label}”`, say: `is an event from ${NAMES[from]}, on its way to the copy` });
  s.change('view', 'role', label.replace('Parcel 7 ', '').replace('Order 7 ', ''));
  m.work(6, 'is written into the copy, in the row of order 7');
}

function story() {
  const s = new Story();
  s.hidden(...VIEW, LOCAL);

  s.step('Ask everyone', 'One page, three owners', 'Ana opens the page with her orders. The orders, the payments and the parcels belong to three services, and nobody may look into their databases. So the gateway asks all three and puts the answers together. That is called API composition.', () => askEveryone(s, 'ok'));

  s.step('One is slow', 'The page is as slow as the slowest', 'Shipping is slow today, so the whole page is slow. If Shipping were down, the page would have a gap. For small pages that is often fine, because this way is simple and always shows the newest data.', () => {
    s.health('ship', 'slow');
    s.pause(6);
    askEveryone(s, 'slow');
  });

  s.step('A hard question', 'Some questions are too big', 'Which parcels are late and cost more than 100 €? Shipping knows what is late, and Payments knows the price. So thousands of rows travel to the gateway, only to find twelve. In one database this would be one simple question.', () => {
    s.health('ship', 'ok');
    s.pause(6);
    askEveryone(s, 'ok', true);
  });

  s.step('A copy to read', 'Build a copy that is made for reading', 'A new database holds just what this page needs, already put together. Every service sends an event when something changes, and the copy is updated. Writing and reading now use different data. That is called CQRS.', () => {
    s.hide(...ASKING);
    s.show(...VIEW);
    tellView(s, 'orders', 'Order 7 placed', { ms: HOP + 6 });
    tellView(s, 'pay', 'Order 7 paid', { ms: HOP + 6 });
    tellView(s, 'ship', 'Parcel 7 on its way', { ms: HOP + 6 });
  });

  s.step('One fast read', 'Now the page needs one question', 'The page reads from the copy. It asks one place and gets everything. Even now, when Shipping is down, the page is fast and complete. The hard question from before is easy here too.', () => {
    s.health('ship', 'down');
    s.pause(6);
    readView(s, false);
  });

  s.step('A little late', 'The copy is a little behind', 'The parcel arrives, and Shipping sends an event. Ana opens the page while that event is still on its way, and sees the old answer. A moment later she looks again, and it is right. Is that good enough? For this page, yes.', () => {
    s.health('ship', 'ok');
    s.pause(6);
    s.meanwhile(() => tellView(s, 'ship', 'Parcel 7 delivered', { aside: true, ms: 100 }));
    readView(s, true);
    s.settle();
    s.pause(6);
    readView(s, false);
  });

  s.step('A small copy', 'A small copy inside a service', 'Orders must know how much Ana may spend, and that belongs to Payments. Payments sends every change, and Orders keeps its own small copy. So Orders can say yes at once, even while Payments is down.', () => {
    s.hide(...VIEW);
    s.show(LOCAL, roadName('gateway', 'orders'));
    const m = s.send('pay', { message: true });
    m.work(4, 'is at Payments, where the limit of Ana has changed');
    m.ask('orders', HOP + 6, { label: '“Ana: up to 200 €”', say: 'is an event for Orders' });
    s.field('orders', 'Ana: 200 €');
    m.work(8, 'is written into the small copy at Orders');
    s.health('pay', 'down');
    s.pause(6);
    const j = s.send('app');
    j.ask('gateway', NET, { label: 'Buy for 40 €', say: 'is a new order' });
    j.work(3, 'is at the gateway');
    j.ask('orders', HOP, { say: 'goes to Orders' });
    j.work(WORK, 'is at Orders, which looks into its own copy: up to 200 €, so 40 € is fine');
    j.answer('gateway', HOP, { label: 'Yes', say: 'is accepted' });
    j.answer('app', NET, { label: 'Order accepted', say: 'brings the answer to Ana' });
    j.work(4, 'is done. Payments is down, and nobody had to ask it');
  });
  return s.told();
}

function onePage(from: string, shipping: string, events: string) {
  const s = new Story();
  s.hidden(LOCAL, ...(from === 'view' ? ASKING : VIEW));
  s.initially('view', 'role', 'on its way');
  s.initially('ship', 'health', shipping);
  if (from !== 'view') askEveryone(s, shipping as Health);
  else {
    // The parcel has just arrived. A service that is down now has sent its event before.
    const fast = events === 'fast' || shipping === 'down';
    if (shipping === 'down') s.change('view', 'role', 'delivered');
    else s.meanwhile(() => tellView(s, 'ship', 'Parcel 7 delivered', { aside: true, ms: fast ? HOP : 100 }));
    readView(s, !fast);
  }
  return s.run();
}

const LONGEST = onePage('services', 'slow', 'fast').end;

export const reading: Lesson = {
  id: 'reading',
  title: 'Reading from many services',
  idea: 'Ask every service for its part and put the answers together, or keep a copy that is made for reading and is always a little behind.',
  reading: [pattern('API composition', 'data/api-composition'), pattern('CQRS', 'data/cqrs'), pattern('Command-side replica', 'data/command-side-replica')],
  map: {
    parts: [
      { id: 'app', kind: 'browser', name: 'Ana’s app', along: 0, across: 0.5 },
      { id: 'gateway', kind: 'service', name: 'API gateway', along: 0.3, across: 0.5 },
      { id: 'view', kind: 'database', name: 'Copy to read', along: 0.64, across: 0.5, slots: 0 },
      { id: 'orders', kind: 'service', name: 'Orders', along: 1, across: 0.14 },
      { id: 'pay', kind: 'service', name: 'Payments', along: 1, across: 0.5 },
      { id: 'ship', kind: 'service', name: 'Shipping', along: 1, across: 0.86 },
    ],
    roads: [
      { a: 'app', b: 'gateway' },
      { a: 'gateway', b: 'view' },
      { a: 'gateway', b: 'orders' },
      { a: 'gateway', b: 'pay' },
      { a: 'gateway', b: 'ship' },
      { a: 'view', b: 'orders' },
      { a: 'view', b: 'pay' },
      { a: 'view', b: 'ship' },
      { a: 'orders', b: 'pay' },
    ],
    height: { wide: 360, tall: 560 },
    wideFrom: 820,
  },
  mapLabel: 'Animated map. A page needs data from Orders, Payments and Shipping. First the gateway asks all three. Later it reads from one copy, which the services keep up to date with events.',
  rows: [
    { id: 'app', name: 'Ana’s app' },
    { id: 'gateway', name: 'API gateway' },
    { id: 'view', name: 'Copy to read' },
    { id: 'orders', name: 'Orders', h: 22, gap: 18 },
    { id: 'pay', name: 'Payments', h: 22, gap: 18 },
    { id: 'ship', name: 'Shipping', h: 22 },
  ],
  trailLabel: 'Timeline of the same page, with one row for each part. It shows how long the page waits for the slowest answer.',
  trailInPlay: true,
  msPerSecond: 22,
  followed: 'Yellow dot',
  say: sayCall,
  key: ['request', 'answer', ['message', 'event'], 'failed'],
  lesson: {
    kind: 'script',
    ...story(),
    play: { action: 'Open the page', run: ({ from, shipping, events }) => ({ log: onePage(from, shipping, events), axisEnd: LONGEST }) },
  },
  play: {
    title: 'Try it yourself',
    text: 'A parcel has just been delivered. Open the page in both ways, and make Shipping slow or stop it. Then let the events arrive late. When is the page fast, and when is it right?',
    controls: [
      { kind: 'choice', id: 'from', name: 'The page asks', options: [{ value: 'services', name: 'Three services' }, { value: 'view', name: 'The copy' }], start: 'services' },
      { kind: 'choice', id: 'shipping', name: 'Shipping', options: [{ value: 'ok', name: 'Works' }, { value: 'slow', name: 'Slow' }, { value: 'down', name: 'Down' }], start: 'slow' },
      { kind: 'choice', id: 'events', name: 'Events arrive', options: [{ value: 'fast', name: 'Fast' }, { value: 'late', name: 'Late' }], start: 'fast' },
    ],
  },
  points: [
    { title: 'Start with asking', text: 'Putting a few answers together is simple, and the data is new. Use it as long as it is fast enough.' },
    { title: 'Copy for hard questions', text: 'When a page needs a lot from many services, build a copy with exactly what it shows.' },
    { title: 'Every copy is a little behind', text: 'Events need time to arrive. Decide for each page if a slightly old answer is fine.' },
  ],
  challenge: {
    question: 'Ana changes her address and lands on her profile page, which reads from a copy. It shows the old address, and she types it in again. What is the best fix?',
    options: [
      { text: 'Show her the address she has just typed in, until the copy has it', right: true, reply: 'Yes. The app knows what she has changed. The copy will have it a moment later. Try it with late events, and see how old the answer can be.' },
      { text: 'Delete the copy and always ask all services', reply: 'It would be right, but every page gets slower and breaks with each service, only for this one moment.' },
      { text: 'Send the events twice', reply: 'They do not arrive sooner. And a receiver that knows its messages ignores the second one.' },
    ],
    watch: { from: 'view', shipping: 'ok', events: 'late' },
  },
  note: 'All times and numbers are examples, and the animation runs about 45 times slower than real life. The events really travel through a broker, as in the lesson Messages. The gateway is drawn as the one who puts the answers together, but this can also be a service of its own.',
};
