import { roadName } from '../log/types';
import { sayCall } from '../views/say';
import type { Lesson } from './lesson';
import { pattern, roadsFrom, Story } from './story';

/* All times are examples, in ms. */
const NET = 20; // One way between the shop app and the servers.
const HOP = 12; // One way between two services.
const DATA = 10; // One way to a database.
const WORK = 7;

const OWN_DATA = [...roadsFrom('pay', 'paydb'), ...roadsFrom('stock', 'stockdb')];
const SPLIT = ['router', 'pay', 'stock', 'paydb', 'stockdb', roadName('app', 'router'), ...roadsFrom('router', 'shop', 'pay', 'stock'), ...roadsFrom('shop', 'pay', 'stock'), ...OWN_DATA];

/** Somebody buys a book. In one program all parts are just next to each other. */
function buyInside(s: Story) {
  const j = s.send('app');
  j.ask('shop', NET, { label: 'Buy a book', say: 'asks the shop for a book' });
  j.work(WORK, 'is in Orders, one part of the program', 0);
  j.work(WORK, 'is now in Payments. A call inside one program takes almost no time', 1);
  j.work(WORK, 'is now in Stock, still in the same program', 2);
  j.ask('data', DATA, { label: 'Save all of it', say: 'brings everything to the one database of the shop' });
  j.work(WORK, 'is being saved: the order, the payment and the stock together');
  j.answer('shop', DATA, { say: 'is saved' });
  j.answer('app', NET, { label: 'Order 7 is ready', say: 'brings the answer to the app' });
  j.work(4, 'is done after one trip to the shop, and no calls to other servers');
}

/** The same with three services. Orders has to ask the others over the network. */
function buySplit(s: Story, payments: 'ok' | 'down') {
  const j = s.send('app');
  j.ask('router', NET, { label: 'Buy a book', say: 'asks the shop for a book' });
  j.work(3, 'is at the router, which knows who does what');
  j.ask('shop', HOP, { say: 'goes to Orders' });
  j.work(WORK, 'is in Orders, which needs the two others', 0);
  j.ask('pay', HOP, { label: 'Take 40 €', say: 'asks Payments, now over the network' });
  if (payments === 'down') {
    j.fail('shop', HOP, { say: 'gets no answer, because Payments is down' });
    j.fail('router', HOP, { say: 'goes back without a payment' });
    j.fail('app', NET, { label: 'Not now', say: 'tells the app that nobody can pay now' });
    return j.work(4, 'has failed: buying needs Payments. Looking at orders would still work');
  }
  j.work(WORK, 'is at Payments');
  j.ask('paydb', DATA, { say: 'goes to the database that only Payments may use' });
  j.work(4, 'is being saved');
  j.answer('pay', DATA, { say: 'is saved' });
  j.answer('shop', HOP, { label: 'Paid', say: 'is paid' });
  j.work(3, 'is back at Orders', 0);
  j.ask('stock', HOP, { label: 'One book', say: 'asks Stock, also over the network' });
  j.work(WORK, 'is at Stock');
  j.ask('stockdb', DATA, { say: 'goes to the database that only Stock may use' });
  j.work(4, 'is being saved');
  j.answer('stock', DATA, { say: 'is saved' });
  j.answer('shop', HOP, { label: 'Reserved', say: 'has its book' });
  j.ask('data', DATA, { say: 'saves the order itself' });
  j.work(4, 'is being saved');
  j.answer('shop', DATA, { say: 'is saved' });
  j.answer('router', HOP, { say: 'goes back' });
  j.answer('app', NET, { label: 'Order 7 is ready', say: 'brings the answer to the app' });
  j.work(4, 'is done, after many short trips between the services. That is slower than one program');
}

/** Somebody only looks at old orders. */
function look(s: Story, split: boolean, broken: boolean, aside = false) {
  const j = s.send('app', { aside });
  if (split) {
    j.ask('router', NET, { label: 'Show my orders', say: 'asks for a list of orders' });
    j.work(3, 'is at the router, which knows that Orders has the list');
    j.ask('shop', HOP, { say: 'goes to Orders' });
  } else j.ask('shop', NET, { label: 'Show my orders', say: 'asks for a list of orders, and does not need Payments at all' });
  if (broken && !split) {
    j.fail('app', NET, { label: 'Error', say: 'gets an error, because the whole program is down' });
    return j.work(4, 'has failed, only because of a mistake in Payments');
  }
  j.work(WORK, 'is in Orders', 0);
  j.ask('data', DATA, { say: 'looks up the orders' });
  j.work(4, 'is being looked up');
  j.answer('shop', DATA, { say: 'has its list' });
  if (split) j.answer('router', HOP, { say: 'goes back' });
  j.answer('app', NET, { label: 'Your orders', say: 'brings the list to the app' });
  j.work(4, split && broken ? 'is done. Payments is down, but this request did not need it' : 'is done');
}

function story() {
  const s = new Story();
  s.hidden(...SPLIT);
  s.initially('shop', 'modules', 'Orders,Payments,Stock');

  s.step('One program', 'Everything in one program', 'This online shop is one program with three parts and one database. That is called a monolith. It is simple and fast: parts call each other directly, and everything is saved together. Many shops never need more.', () => buyInside(s));

  s.step('One mistake', 'One mistake stops everything', 'A mistake in Payments uses up all the memory, so the whole program stops. Now nobody can even look at their orders. Releasing is hard too: for one small change in Payments, the teams must test and restart everything.', () => {
    s.change('shop', 'faulty', 'Payments');
    s.pause(8);
    s.health('shop', 'down');
    s.pause(6);
    look(s, false, true);
  });

  s.step('Move one out', 'Move one part out', 'Nobody rewrites a whole shop at once: that takes long and helps nobody until it is ready. So a router goes in front, and only Payments becomes a program of its own, a service. All other requests still go to the old shop.', () => {
    s.health('shop', 'ok');
    s.change('shop', 'faulty', '');
    s.hide(roadName('app', 'shop'));
    s.change('shop', 'modules', 'Orders,Stock');
    s.show('router', 'pay', roadName('app', 'router'), ...roadsFrom('router', 'shop', 'pay'), roadName('pay', 'data'));
    s.meanwhile(() => {
      s.pause(16);
      look(s, true, false, true);
    });
    const j = s.send('app');
    j.ask('router', NET, { label: 'Pay order 7', say: 'wants to pay' });
    j.work(4, 'is at the router, which knows that payments have moved');
    j.ask('pay', HOP, { say: 'goes to the new Payments service' });
    j.work(WORK, 'is at Payments');
    j.ask('data', DATA + 6, { say: 'still uses the database of the old shop' });
    j.work(WORK, 'is being saved');
    j.answer('pay', DATA + 6, { say: 'is saved' });
    j.answer('router', HOP, { say: 'goes back' });
    j.answer('app', NET, { label: 'Paid', say: 'brings the answer to the app' });
    j.work(4, 'is done. The app did not notice that anything has moved');
  });

  s.step('Shared data', 'A shared database ties them together', 'Payments still uses the database of the shop. The shop team changes a table there, and Payments breaks, although nobody touched Payments. Two programs that share a database cannot change on their own.', () => {
    s.change('data', 'role', 'table changed');
    s.pause(10);
    const j = s.send('app');
    j.ask('router', NET, { label: 'Pay order 8', say: 'wants to pay' });
    j.work(3, 'is at the router');
    j.ask('pay', HOP, { say: 'goes to Payments' });
    j.work(WORK, 'is at Payments, which still expects the old table');
    j.ask('data', DATA + 6, { say: 'looks for the old table' });
    j.work(5, 'does not find the table it knows');
    j.fail('pay', DATA + 6, { label: 'No such table', say: 'comes back without an answer' }, 'error');
    j.fail('router', HOP, { say: 'has failed' });
    j.fail('app', NET, { label: 'Error', say: 'tells the app that it did not work' });
    j.work(4, 'has failed, because another team changed the shared database');
  });

  s.step('Own data', 'Every service owns its data', 'Payments gets its own database, and nobody else may look inside. The shop now has to ask Payments if order 7 is paid. That costs an extra trip, but each team can change its own tables whenever it wants.', () => {
    s.change('data', 'role', '');
    s.hide(roadName('pay', 'data'));
    s.show('paydb', roadName('pay', 'paydb'), roadName('shop', 'pay'));
    const j = s.send('app');
    j.ask('router', NET, { label: 'Is order 7 paid?', say: 'asks about order 7' });
    j.work(3, 'is at the router');
    j.ask('shop', HOP, { say: 'goes to Orders in the shop' });
    j.work(WORK, 'is in Orders, which may not look into the database of Payments', 0);
    j.ask('pay', HOP, { label: 'Is it paid?', say: 'asks Payments instead' });
    j.work(4, 'is at Payments');
    j.ask('paydb', DATA, { say: 'is looked up in the database of Payments' });
    j.work(4, 'is being looked up');
    j.answer('pay', DATA, { say: 'is found' });
    j.answer('shop', HOP, { label: 'Yes', say: 'brings a yes' });
    j.work(3, 'is back in Orders', 0);
    j.answer('router', HOP, { say: 'goes back' });
    j.answer('app', NET, { label: 'It is paid', say: 'brings the answer to the app' });
    j.work(4, 'is done. Only Payments has touched its own data');
  });

  s.step('Piece by piece', 'Now a mistake stays small', 'Stock moves out in the same way, and the old shop only does orders. When Payments breaks again, people can still look at their orders. The price: more programs to run, and more calls over the network.', () => {
    s.change('shop', 'modules', 'Orders');
    s.show('stock', 'stockdb', ...roadsFrom('router', 'stock'), ...roadsFrom('stock', 'stockdb'), roadName('shop', 'stock'));
    s.health('pay', 'down');
    s.pause(6);
    s.meanwhile(() => {
      const j = s.send('app', { aside: true });
      j.ask('router', NET, { say: 'wants to pay' });
      j.ask('pay', HOP, { say: 'goes to Payments' });
      j.fail('router', HOP, { say: 'has failed' });
      j.fail('app', NET, { say: 'has failed' });
    });
    s.pause(8);
    look(s, true, true);
  });
  return s.told();
}

/** One request on its own, for free play. */
function one(shape: string, payments: string, want: string) {
  const s = new Story();
  const split = shape === 'split';
  const broken = payments === 'down';
  if (split) {
    s.hidden(roadName('app', 'shop'), roadName('pay', 'data'));
    s.initially('shop', 'modules', 'Orders');
    if (broken) s.initially('pay', 'health', 'down');
  } else {
    s.hidden(...SPLIT);
    if (broken) {
      s.initially('shop', 'health', 'down');
      s.initially('shop', 'faulty', 'Payments');
    }
  }
  if (want === 'look') look(s, split, broken);
  else if (split) buySplit(s, broken ? 'down' : 'ok');
  else if (!broken) buyInside(s);
  else {
    const j = s.send('app');
    j.ask('shop', NET, { label: 'Buy a book', say: 'asks the shop for a book' });
    j.fail('app', NET, { label: 'Error', say: 'gets an error, because the whole program is down' });
    j.work(4, 'has failed: one mistake in Payments stopped the whole shop');
  }
  return s.run();
}

const LONGEST = one('split', 'ok', 'buy').end;

export const splittingUp: Lesson = {
  id: 'splitting-up',
  title: 'Splitting up',
  idea: 'Cut one big program into services that each own their data, one piece at a time, so that a mistake or a change in one of them does not touch the others.',
  related: { text: 'What a database does when it breaks is in the lesson', id: 'database' },
  reading: [pattern('Monolith', 'monolithic'), pattern('Microservices', 'microservices'), pattern('Database per service', 'data/database-per-service'), pattern('Strangler application', 'refactoring/strangler-application')],
  map: {
    parts: [
      { id: 'app', kind: 'browser', name: 'Shop app', along: 0, across: 0.5 },
      { id: 'router', kind: 'service', name: 'Router', along: 0.3, across: 0.5 },
      { id: 'pay', kind: 'service', name: 'Payments', along: 0.66, across: 0.12 },
      { id: 'shop', kind: 'monolith', name: 'The shop', modules: ['Orders', 'Payments', 'Stock'], along: 0.66, across: 0.5 },
      { id: 'stock', kind: 'service', name: 'Stock', along: 0.66, across: 0.88 },
      { id: 'paydb', kind: 'database', name: 'Payments data', along: 0.96, across: 0.12, slots: 0 },
      { id: 'data', kind: 'database', name: 'Shop data', along: 0.96, across: 0.5, slots: 0 },
      { id: 'stockdb', kind: 'database', name: 'Stock data', along: 0.96, across: 0.88, slots: 0 },
    ],
    roads: [
      { a: 'app', b: 'shop' },
      { a: 'app', b: 'router' },
      { a: 'router', b: 'shop' },
      { a: 'router', b: 'pay' },
      { a: 'router', b: 'stock' },
      { a: 'pay', b: 'shop' },
      { a: 'shop', b: 'stock' },
      { a: 'shop', b: 'data' },
      { a: 'pay', b: 'data' },
      { a: 'pay', b: 'paydb' },
      { a: 'stock', b: 'stockdb' },
    ],
    height: { wide: 430, tall: 600 },
    wideFrom: 820,
  },
  mapLabel: 'Animated map. A request travels from the shop app into one big program with one database. Step by step, payments and stock move out into services with their own databases.',
  msPerSecond: 20,
  followed: 'Yellow request',
  say: sayCall,
  key: ['request', 'answer', 'failed'],
  lesson: {
    kind: 'script',
    ...story(),
    play: { action: 'Send the request', run: ({ shape, payments, want }) => ({ log: one(shape, payments, want), axisEnd: LONGEST }) },
  },
  play: {
    title: 'Try it yourself',
    text: 'Send the same request to one program and to three services. Which is faster? Then break Payments, and see what still works.',
    controls: [
      { kind: 'choice', id: 'shape', name: 'The shop is', options: [{ value: 'one', name: 'One program' }, { value: 'split', name: 'Three services' }], start: 'one' },
      { kind: 'choice', id: 'payments', name: 'Payments', options: [{ value: 'ok', name: 'Works' }, { value: 'down', name: 'Broken' }], start: 'ok' },
      { kind: 'choice', id: 'want', name: 'Request', options: [{ value: 'buy', name: 'Buy' }, { value: 'look', name: 'See orders' }], start: 'buy' },
    ],
  },
  points: [
    { title: 'Start with one program', text: 'One team with a new product is usually faster with a monolith. Split when teams block each other, or when one part needs to grow or fail alone.' },
    { title: 'One owner for all data', text: 'Each service has its own database. The others must ask, so nobody breaks when a table changes.' },
    { title: 'Move out piece by piece', text: 'A router in front sends each request to the old program or to a new service. The shop stays open all the time.' },
  ],
  challenge: {
    question: 'Two services share one database, because that was quicker to build. Which problem will they have first?',
    options: [
      { text: 'The database is too small', reply: 'Not the first problem. Databases can hold a lot, and you know how to copy and split them from the last lesson.' },
      { text: 'One team changes a table and breaks the other service', right: true, reply: 'Yes. They are two programs, but they still have to change together. With one owner for each table, that cannot happen. Watch what still works when only Payments is broken.' },
      { text: 'Calls between them are too slow', reply: 'No. Sharing a database even saves calls. That is why it is so tempting.' },
    ],
    watch: { shape: 'split', payments: 'down', want: 'look' },
  },
  note: 'All times are examples, and the animation runs about 50 times slower than real life. In real life every service and every database runs on several machines, which is not drawn here.',
};
