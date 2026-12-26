import { sayCall } from '../views/say';
import type { Lesson } from './lesson';
import { pattern, Story } from './story';

/* All times are examples, in ms. */
const NET = 20; // One way between the app and Orders.
const HOP = 14; // One way between two services.
const WORK = 14;
const SLOW = 110;
const RETRY = 40; // How long Orders waits before it asks again.

type Way = 'chain' | 'both' | 'later';
type Health = 'ok' | 'slow' | 'down';

function ask(s: Story, way: Way, stock: Health, comesBack = false) {
  const work = stock === 'slow' ? SLOW : WORK;
  s.field('orders', '');
  const j = s.send('app');
  j.ask('orders', NET, { label: 'Buy a book', say: 'brings a new order' });
  if (way === 'later') return acceptFirst(s, j, stock, comesBack);

  j.work(5, 'is at Orders, which needs a yes from Customers and from Stock');
  const customers = (aside: boolean) => {
    const c = aside ? s.send('orders', { aside }) : j;
    c.ask('customers', HOP, { label: 'May Ana buy this?', say: 'asks Customers, while Orders waits' });
    c.work(WORK, 'is at Customers');
    c.answer('orders', HOP, { label: 'Yes', say: 'brings a yes from Customers' });
  };
  const toStock = () => {
    j.ask('stock', HOP, { label: 'Is there a book?', say: way === 'both' ? 'asks Stock. At the same time Orders asks Customers' : 'now asks Stock, and Orders waits again' });
    if (stock === 'down') return j.fail('orders', HOP, { label: 'No answer', say: 'gets no answer, because Stock is down' });
    j.work(work, stock === 'slow' ? 'is at Stock, which is slow today. Everybody else has to wait' : 'is at Stock');
    j.answer('orders', HOP, { label: 'Yes', say: 'brings a yes from Stock' });
  };
  if (way === 'both') s.together(() => customers(true), toStock);
  else {
    customers(false);
    j.work(3, 'is back at Orders. One down, one to go');
    toStock();
  }
  if (stock === 'down') {
    j.fail('app', NET, { label: 'Order failed', say: 'has to tell Ana that the order failed' });
    return j.work(4, 'has failed. Orders and Customers work well, but that did not help');
  }
  j.waited('waits at Orders until both answers are there');
  j.work(4, 'is at Orders, which has both answers now');
  s.field('orders', 'confirmed');
  j.answer('app', NET, { label: 'Order confirmed', say: 'brings the answer to Ana' });
  j.work(4, `is done. Ana waited ${Math.round(j.request.end - j.request.start)} ms`);
}

/** Orders says yes at once, and does the rest while Ana does something else. */
function acceptFirst(s: Story, j: ReturnType<Story['send']>, stock: Health, comesBack: boolean) {
  j.work(5, 'is at Orders, which writes the order down as pending');
  s.field('orders', 'pending');
  const start = j.request.start;
  j.answer('app', NET, { label: 'Accepted', say: 'tells Ana that the order is accepted. Nobody else was asked yet' });
  j.work(8, `is done after ${Math.round(s.now - start)} ms. Ana can go on, and Orders does the rest now`);

  const c = s.send('orders');
  c.ask('customers', HOP, { label: 'May Ana buy this?', say: 'is the work that is left: Orders asks Customers' });
  c.work(WORK, 'is at Customers');
  c.answer('orders', HOP, { label: 'Yes', say: 'brings a yes from Customers' });
  c.work(3, 'is back at Orders');
  if (stock === 'down') {
    for (const again of [false, true]) {
      c.ask('stock', HOP, { label: 'Is there a book?', say: again ? 'tries Stock again' : 'asks Stock' });
      c.fail('orders', HOP, { label: 'No answer', say: 'gets no answer, because Stock is down' });
      if (again && !comesBack) return c.work(6, 'waits at Orders. The order is still pending, and Orders will try again later');
      if (again) {
        s.health('stock', 'ok');
      }
      c.work(RETRY, 'waits at Orders and will try again. Ana does not notice');
    }
  }
  c.ask('stock', HOP, { label: 'Is there a book?', say: stock === 'down' ? 'tries Stock once more' : 'asks Stock' });
  c.work(stock === 'slow' ? SLOW : WORK, stock === 'slow' ? 'is at Stock, which is slow today. Ana is not waiting for it' : 'is at Stock');
  c.answer('orders', HOP, { label: 'Yes', say: 'brings a yes from Stock' });
  s.field('orders', 'confirmed');
  c.work(4, 'is at Orders, which marks the order as confirmed');
  c.answer('app', NET, { label: 'Order confirmed', say: 'tells Ana the good news' });
  c.work(4, 'is done. Ana had her first answer long ago');
}

function story() {
  const s = new Story();
  s.step('Ask and wait', 'Ask the others, and wait', 'Orders needs a yes from two other services. It calls Customers, waits, then calls Stock, and waits again. All these times add up, and Ana waits for the sum.', () => ask(s, 'chain', 'ok'));

  s.step('One is down', 'One goes out, and all go out', 'Stock is down. Orders and Customers are fine, but the order fails all the same, like old Christmas lights: one goes out, and the whole string is dark. The more services must answer, the more often that happens.', () => {
    s.health('stock', 'down');
    s.pause(6);
    ask(s, 'chain', 'down');
  });

  s.step('Ask both', 'Ask both at the same time', 'Stock works again. Orders now asks both services at once, so Ana waits only for the slower one. That is faster, but both must still answer. If one of them is down, the order still fails.', () => {
    s.health('stock', 'ok');
    s.pause(6);
    ask(s, 'both', 'ok');
  });

  s.step('Accept first', 'Accept now, finish later', 'Orders writes the order down as pending and answers at once: accepted. Then it asks the others, while Ana does something else. A little later she gets the final answer.', () => ask(s, 'later', 'ok'));

  s.step('Down again', 'Now a break does not hurt', 'Stock is down again, but Ana still gets her “accepted”. Orders tries again until Stock is back. The price: the first answer is not the final one, so the app must be able to show a pending order.', () => {
    s.health('stock', 'down');
    s.pause(6);
    ask(s, 'later', 'down', true);
  });
  return s.told();
}

function oneOrder(way: string, stock: string) {
  const s = new Story();
  s.initially('stock', 'health', stock);
  ask(s, way as Way, stock as Health);
  return s.run();
}

const LONGEST = Math.max(...['chain', 'later'].flatMap((way) => ['slow', 'down'].map((stock) => oneOrder(way, stock).end)));

export const waiting: Lesson = {
  id: 'waiting',
  title: 'Waiting for each other',
  idea: 'If a service must wait for others before it can answer, it is only as fast and as reliable as all of them together.',
  reading: [pattern('Remote procedure invocation', 'communication-style/rpi'), pattern('Self-contained service', 'decomposition/self-contained-service')],
  map: {
    parts: [
      { id: 'app', kind: 'browser', name: 'Ana’s app', along: 0, across: 0.5 },
      { id: 'orders', kind: 'service', name: 'Orders', along: 0.45, across: 0.5 },
      { id: 'customers', kind: 'service', name: 'Customers', along: 1, across: 0.2 },
      { id: 'stock', kind: 'service', name: 'Stock', along: 1, across: 0.8 },
    ],
    roads: [
      { a: 'app', b: 'orders' },
      { a: 'orders', b: 'customers' },
      { a: 'orders', b: 'stock' },
    ],
    height: { wide: 300, tall: 430 },
    wideFrom: 760,
  },
  mapLabel: 'Animated map. An order travels from the app to Orders, which asks Customers and Stock before or after it answers.',
  rows: [
    { id: 'app', name: 'Ana’s app' },
    { id: 'orders', name: 'Orders' },
    { id: 'customers', name: 'Customers' },
    { id: 'stock', name: 'Stock' },
  ],
  trailLabel: 'Timeline of the same order, with one row for each service. It shows when Ana gets her answer and what happens after that.',
  trailInPlay: true,
  msPerSecond: 22,
  followed: 'Yellow order',
  say: sayCall,
  key: [['request', 'question'], 'answer', 'failed'],
  lesson: {
    kind: 'script',
    ...story(),
    play: { action: 'Place an order', run: ({ way, stock }) => ({ log: oneOrder(way, stock), axisEnd: LONGEST }) },
  },
  play: {
    title: 'Try it yourself',
    text: 'Make Stock slow or stop it, and place an order in each of the three ways. Watch when Ana gets her first answer. The timeline shows it best.',
    controls: [
      { kind: 'choice', id: 'way', name: 'Orders asks the others', options: [{ value: 'chain', name: 'One by one' }, { value: 'both', name: 'At once' }, { value: 'later', name: 'Later' }], start: 'chain' },
      { kind: 'choice', id: 'stock', name: 'Stock', options: [{ value: 'ok', name: 'Works' }, { value: 'slow', name: 'Slow' }, { value: 'down', name: 'Down' }], start: 'slow' },
    ],
  },
  points: [
    { title: 'Every call can fail', text: 'If three services each work 99% of the time and all must answer, only about 97% of the orders work.' },
    { title: 'Ask at the same time', text: 'If two questions do not depend on each other, ask them together. You wait only for the slower one.' },
    { title: 'Answer first if you can', text: 'Say “accepted”, and finish the work later. Then a break somewhere else does not reach the user.' },
  ],
  challenge: {
    question: 'A shop shows “Order failed” each time Stock is restarted, about once a day for a minute. Orders asks Customers and Stock at the same time. What helps most?',
    options: [
      { text: 'Ask one by one instead', reply: 'No. It would be slower, and the order would still fail when Stock does not answer.' },
      { text: 'Make Customers faster', reply: 'That does not change anything for Stock. Orders waits for the slowest answer, and a missing answer never comes.' },
      { text: 'Accept the order and ask Stock later', right: true, reply: 'Yes. The order waits as pending for a minute, and Orders tries again. Ana sees “accepted” at once.' },
    ],
    watch: { way: 'later', stock: 'down' },
  },
  note: 'All times are examples, and the animation runs about 45 times slower than real life. If Stock says no in the end, Orders has to cancel and tell Ana. How that works across several services is a later lesson, Saga.',
};
