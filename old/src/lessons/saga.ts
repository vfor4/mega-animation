import { roadName } from '../log/types';
import { sayCall } from '../views/say';
import type { Lesson } from './lesson';
import { alone, pattern, Story } from './story';

/* All times are examples, in ms. */
const NET = 20;
const HOP = 18;
const WORK = 12;

type Wrong = 'nothing' | 'money' | 'stock';
const BETWEEN = roadName('pay', 'stock');

/** A new order, and everything as it was before. */
function begin(s: Story, wrong: Wrong) {
  s.field('orders', 'no order');
  s.field('pay', 'nothing paid');
  s.field('stock', wrong === 'stock' ? 'books: 0' : 'books: 1');
  s.pause(4);
  const j = s.send('app');
  j.ask('orders', NET, { label: 'Buy a book', say: 'is a new order' });
  s.field('orders', 'pending');
  j.work(WORK / 2, 'is at Orders, which saves it as pending');
  return j;
}

/** Orders tells everybody what to do, step by step. */
function withLeader(s: Story, wrong: Wrong, undo = true) {
  const j = begin(s, wrong);
  j.ask('pay', HOP, { label: 'Take 40 €', say: 'is step 1: Orders tells Payments to take the money' });
  if (wrong === 'money') {
    j.work(WORK, 'is at Payments, but the card has no money left');
    j.fail('orders', HOP, { label: 'No money', say: 'brings a no from Payments' }, 'error');
    s.field('orders', 'cancelled');
    j.work(WORK / 2, 'is at Orders, which cancels the order. No other step was done, so there is nothing to undo');
    j.fail('app', NET, { label: 'Order cancelled', say: 'tells the user' });
    return j.work(4, 'is over: the order is cancelled, and nobody has paid');
  }
  s.field('pay', '40 € taken');
  j.work(WORK, 'is saved in the database of Payments. This step is finished');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that the money is there' });
  j.work(WORK / 3, 'is at Orders, which starts the next step');
  j.ask('stock', HOP, { label: 'Keep one book', say: 'is step 2: Orders tells Stock to keep a book' });
  if (wrong === 'stock') {
    j.work(WORK, 'is at Stock, but the last book is gone');
    j.fail('orders', HOP, { label: 'No book left', say: 'brings a no from Stock' }, 'error');
    if (!undo) return j.work(WORK, 'is stuck: the money is taken, but there is no book');
    j.work(WORK / 2, 'is at Orders, which now has to undo step 1');
    j.ask('pay', HOP, { label: 'Give 40 € back', say: 'is the undo step: Orders tells Payments to give the money back' });
    s.field('pay', '40 € given back');
    j.work(WORK, 'is saved as a new payment, back to the customer');
    j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that the money is back' });
    s.field('orders', 'cancelled');
    j.work(WORK / 2, 'is at Orders, which cancels the order');
    j.fail('app', NET, { label: 'Order cancelled', say: 'tells the user' });
    return j.work(4, 'is over: the order is cancelled, and the money is back');
  }
  s.field('stock', 'one kept');
  j.work(WORK, 'is saved in the database of Stock. This step is finished too');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that a book is kept' });
  s.field('orders', 'confirmed');
  j.work(WORK / 2, 'is at Orders, which confirms the order');
  j.answer('app', NET, { label: 'Order confirmed', say: 'tells the user' });
  j.work(4, 'is done: three services, three databases, one order');
}

/** Everybody listens to what has happened, and does their own step. */
function withoutLeader(s: Story, wrong: Wrong) {
  begin(s, wrong);
  /** An event travels from one service to another one that listens. */
  const event = (from: string, to: string, label: string, say: string, aside = false) => {
    const m = s.send(from, { message: true, aside });
    m.ask(to, HOP + 4, { label: `“${label}”`, say });
    return m;
  };
  const cancelled = () => {
    const a = s.send('orders', { aside: true });
    a.fail('app', NET, { say: '' });
  };
  const m = event('orders', 'pay', 'New order 7', 'is an event: Orders says what has happened, and Payments listens');
  if (wrong === 'money') {
    m.work(WORK, 'is at Payments, but the card has no money left');
    const no = event('pay', 'orders', 'Payment failed', 'is the next event. Orders listens to it');
    s.field('orders', 'cancelled');
    no.work(WORK / 2, 'is at Orders, which cancels the order. Stock has never heard of it');
    s.meanwhile(cancelled);
    return no.work(NET, 'is over: the order is cancelled, and nobody has paid');
  }
  s.field('pay', '40 € taken');
  m.work(WORK, 'is at Payments, which takes the money without being told');
  const paid = event('pay', 'stock', 'Order 7 is paid', 'is the next event. Stock listens to it');
  if (wrong === 'stock') {
    paid.work(WORK, 'is at Stock, but the last book is gone');
    s.meanwhile(() => {
      event('stock', 'orders', 'No book left', '', true);
      s.field('orders', 'cancelled');
      cancelled();
    });
    const no = event('stock', 'pay', 'No book left', 'goes to everybody who listens: to Payments, and also to Orders');
    s.field('pay', '40 € given back');
    no.work(WORK, 'is at Payments, which gives the money back');
    return no.work(NET, 'is over: Orders has cancelled the order, and the money is back');
  }
  s.field('stock', 'one kept');
  paid.work(WORK, 'is at Stock, which keeps a book');
  const kept = event('stock', 'orders', 'Book is kept', 'is the last event. Orders listens to it');
  s.field('orders', 'confirmed');
  kept.work(WORK / 2, 'is at Orders, which confirms the order');
  s.meanwhile(() => s.send('orders', { aside: true }).answer('app', NET, { say: '' }));
  kept.work(NET, 'is done, and nobody was in charge');
}

function story() {
  const s = new Story();
  s.hidden(BETWEEN);
  s.initially('orders', 'field', 'no order');
  s.initially('pay', 'field', 'nothing paid');
  s.initially('stock', 'field', 'books: 1');

  s.step('Step by step', 'One order, three databases', 'Orders, Payments and Stock each have their own database, so nobody can save everything in one go. Instead, the order goes through several small steps, and each service saves its own. Such a chain of steps is called a saga.', () => withLeader(s, 'nothing'));

  s.step('Stuck', 'What if a later step fails?', 'Payments has taken the money. Then Stock says: no book left. The first step is already saved, and no database can roll it back for us. Without a plan, the customer has paid for nothing.', () => withLeader(s, 'stock', false));

  s.step('Undo', 'Every step has an undo step', 'Now Orders has a plan. When Stock says no, it goes back through the steps that are done and undoes them: Payments gives the money back. Nothing is deleted. The money went out and came back, and both can be seen.', () => withLeader(s, 'stock'));

  s.step('No leader', 'The same without a leader', 'So far Orders was in charge. That is called orchestration. There is another way: each service says what has happened, and the others listen and do their part. That is called choreography, like dancers who watch each other.', () => {
    s.show(BETWEEN);
    withoutLeader(s, 'nothing');
  });

  s.step('Undo together', 'Undo without a leader', 'Stock says that no book is left. Payments listens and gives the money back. Orders listens and cancels. It works, but no single place shows the whole plan. With many steps that gets hard to follow.', () => withoutLeader(s, 'stock'));
  return s.told();
}

function oneSaga(way: string, wrong: string) {
  const s = new Story();
  if (way === 'leader') s.hidden(BETWEEN);
  s.initially('orders', 'field', 'no order');
  s.initially('pay', 'field', 'nothing paid');
  s.initially('stock', 'field', wrong === 'stock' ? 'books: 0' : 'books: 1');
  if (way === 'leader') withLeader(s, wrong as Wrong);
  else withoutLeader(s, wrong as Wrong);
  return s.run();
}

export const saga: Lesson = {
  id: 'saga',
  title: 'Saga',
  idea: 'When one job needs several services, let each do its own small step, and give every step an undo step for the case that a later one fails.',
  related: { text: 'What happens when an undo fails or Orders crashes is in the lesson', id: 'saga-trouble' },
  reading: [pattern('Saga', 'data/saga'), pattern('Database per service', 'data/database-per-service')],
  map: {
    parts: [
      { id: 'app', kind: 'browser', name: 'Shop app', along: 0, across: 0.5 },
      { id: 'orders', kind: 'service', name: 'Orders', along: 0.42, across: 0.5 },
      { id: 'pay', kind: 'service', name: 'Payments', along: 1, across: 0.16 },
      { id: 'stock', kind: 'service', name: 'Stock', along: 1, across: 0.84 },
    ],
    roads: [
      { a: 'app', b: 'orders' },
      { a: 'orders', b: 'pay' },
      { a: 'orders', b: 'stock' },
      { a: 'pay', b: 'stock' },
    ],
    height: { wide: 340, tall: 470 },
    wideFrom: 760,
  },
  mapLabel: 'Animated map. An order goes through steps at Orders, Payments and Stock. When a step fails, the steps before it are undone.',
  msPerSecond: 20,
  followed: 'Yellow order',
  say: sayCall,
  key: ['request', 'answer', ['message', 'event'], ['failed', 'a no']],
  lesson: {
    kind: 'script',
    ...story(),
    play: { action: 'Place an order', run: ({ way, wrong }) => alone(oneSaga(way, wrong)) },
  },
  play: {
    title: 'Try it yourself',
    text: 'Choose what goes wrong, and run it with and without a leader. Do both ways end with the same words in the three boxes?',
    controls: [
      { kind: 'choice', id: 'way', name: 'Who decides', options: [{ value: 'leader', name: 'Orders leads' }, { value: 'events', name: 'Nobody leads' }], start: 'leader' },
      { kind: 'choice', id: 'wrong', name: 'What goes wrong', options: [{ value: 'nothing', name: 'Nothing' }, { value: 'money', name: 'No money' }, { value: 'stock', name: 'No book' }], start: 'stock' },
    ],
  },
  points: [
    { title: 'Small steps, each one saved', text: 'There is no big “save all” across services. Every service saves its own part and then the next one starts.' },
    { title: 'Undo, not delete', text: 'An undo step is a new action, such as giving money back. For a while others can see the half-finished order, so call it pending.' },
    { title: 'With or without a leader', text: 'With a leader the plan is in one place. Without one the services know less about each other. For long chains a leader is easier to follow.' },
  ],
  challenge: {
    question: 'A saga has four steps: take the money, keep a book, print a label, send an email. Which one should come last?',
    options: [
      { text: 'Take the money', reply: 'Then a book is kept and a label is printed for people who cannot pay. Money can also be given back, so it does not have to be last.' },
      { text: 'Send the email', right: true, reply: 'Yes. You cannot take back an email. Steps without an undo come last, when nothing else can fail.' },
      { text: 'It does not matter', reply: 'It does. If a later step fails, everything before it must be undone, and not every step can be.' },
    ],
    watch: { way: 'leader', wrong: 'stock' },
  },
  note: 'All times are examples, and the animation runs about 50 times slower than real life. The messages really go through a broker with queues, and through an outbox, as in the last two lessons. That is left out here. Often Stock is asked before the money is taken; this order makes the undo step easier to see.',
};
