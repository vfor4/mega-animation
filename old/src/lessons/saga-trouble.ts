import { roadName } from '../log/types';
import type { Journey } from '../script/script';
import { sayCall } from '../views/say';
import type { Lesson } from './lesson';
import { alone, pattern, Story } from './story';

/* All times are examples, in ms. */
const NET = 20;
const HOP = 18;
const NOTE = 13;
const WORK = 12;
const SHORT = 4;
const LATER = 26; // Before Orders tries again.

interface Setup {
  /** `ship`: Shipping says no. `undo`: and then Payments is down, just when the money has to go back. */
  wrong: 'nothing' | 'ship' | 'undo';
  /** Orders crashes while Payments takes the money. */
  crash: boolean;
  /** Orders writes down which steps are done. */
  notes: boolean;
}

const NOTES = ['notes', roadName('orders', 'notes')];

function fields(s: Story, orders: string, stock: string, pay: string, ship: string) {
  s.field('orders', orders);
  s.field('stock', stock);
  s.field('pay', pay);
  s.field('ship', ship);
}

const begin = (s: Story) => {
  fields(s, 'no order', 'books: 1', 'nothing paid', 'no parcel');
  s.change('notes', 'role', 'empty');
  s.pause(SHORT);
};

/** Saves how far the saga is, before the next step starts. */
function write(s: Story, j: Journey, on: boolean, text: string) {
  if (!on) return;
  j.ask('notes', NOTE, { label: text, say: `is written down first: ${text}` });
  s.change('notes', 'role', text);
  j.work(SHORT, `is written down: ${text}`);
  j.answer('orders', NOTE, { say: 'goes on. Now Orders may crash, and still knows how far it was' });
}

/** The whole saga: keep a book, take the money, send a parcel. */
function order(s: Story, { wrong, crash, notes }: Setup) {
  begin(s);
  let j = s.send('app');
  j.ask('orders', NET, { label: 'Buy a book', say: 'is order 7, on its way to Orders' });
  s.field('orders', 'pending');
  j.work(WORK / 2, 'is at Orders, which saves it as pending');

  j.ask('stock', HOP, { label: 'Keep one book', say: 'is step 1: Orders tells Stock to keep a book' });
  s.field('stock', 'one kept');
  j.work(WORK, 'is saved in the database of Stock. Step 1 is done');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that a book is kept' });
  write(s, j, notes, 'step 1 done');

  j.ask('pay', HOP, { label: 'Take 40 €', say: 'is step 2: Orders tells Payments to take the money' });
  s.field('pay', '40 € taken');
  j.work(WORK, 'is saved in the database of Payments. Step 2 is done');
  if (crash) {
    s.health('orders', 'down');
    j.answer('orders', HOP, { label: 'Done', say: 'is the answer of Payments, but Orders has just crashed' });
    j.work(LATER, 'is lost: nobody is there to hear the answer');
    s.health('orders', 'ok');
    j = s.send('orders');
    if (!notes) return j.work(LATER, 'is stuck: Orders is back and sees a pending order, but does not know how far it was');
    j.work(WORK / 2, 'is at Orders, which is back and looks into its notes');
    j.ask('notes', NOTE, { label: 'How far was I?', say: 'asks the notes how far the order was' });
    j.work(SHORT, 'is found: step 1 is done, and nobody knows about step 2');
    j.answer('orders', NOTE, { label: 'Step 1 is done', say: 'brings the answer: go on with step 2' });
    j.ask('pay', HOP, { label: 'Take 40 € for order 7', say: 'is step 2 again, with the same order number' });
    j.work(WORK, 'is at Payments, which has order 7 in its list already, so it takes nothing twice');
  }
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that the money is there' });
  write(s, j, notes, 'steps 1, 2 done');

  j.ask('ship', HOP, { label: 'Send a parcel', say: 'is step 3: Orders tells Shipping to send a parcel' });
  if (wrong !== 'nothing') {
    s.field('ship', 'no van');
    j.work(WORK, 'is at Shipping, but no van goes to this address');
    j.fail('orders', HOP, { label: 'No van goes there', say: 'brings a no from Shipping' }, 'error');
    write(s, j, notes, 'undo 2, 1');
    return undo(s, j, wrong === 'undo', notes);
  }
  s.field('ship', 'parcel sent');
  j.work(WORK, 'is at Shipping, which sends the parcel. Step 3 is done');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that the parcel is on its way' });
  s.field('orders', 'confirmed');
  write(s, j, notes, 'all done');
  j.answer('app', NET, { label: 'Order confirmed', say: 'tells the user' });
  j.work(SHORT, 'is done: all three steps have worked');
}

/** The last step first: the money goes back, and then the book. */
function undo(s: Story, j: Journey, down: boolean, notes: boolean) {
  j.work(WORK / 2, 'is at Orders. Two steps are done, so two steps must be undone, the last one first');
  if (down) {
    s.health('pay', 'down');
    j.ask('pay', HOP, { label: 'Give 40 € back', say: 'is the undo of step 2, but Payments is down' });
    j.fail('orders', HOP, { label: 'No answer', say: 'finds nobody at Payments' });
    j.work(LATER, 'waits at Orders. An undo step may be late, but Orders must not give up');
    s.health('pay', 'ok');
  }
  j.ask('pay', HOP, { label: 'Give 40 € back', say: down ? 'is the same undo step again, and Payments is back' : 'is the undo of step 2: the money goes back' });
  s.field('pay', '40 € given back');
  j.work(WORK, 'is saved in the database of Payments: the money is back');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that step 2 is undone' });
  write(s, j, notes, 'undo 1');
  bookBack(s, j, notes);
}

function bookBack(s: Story, j: Journey, notes = false) {
  j.ask('stock', HOP, { label: 'Put the book back', say: 'is the undo of step 1: Stock does not have to keep the book any more' });
  s.field('stock', 'books: 1');
  j.work(WORK, 'is saved in the database of Stock: the book is free again');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that step 1 is undone' });
  s.field('orders', 'cancelled');
  write(s, j, notes, 'all undone');
  j.fail('app', NET, { label: 'Order cancelled', say: 'tells the user' });
  j.work(SHORT, 'is over: the order is cancelled, and nothing is left half done');
}

/** The story goes on where Shipping has said no. */
function afterTheNo(s: Story) {
  fields(s, 'pending', 'one kept', '40 € taken', 'no van');
  s.pause(SHORT);
  return s.send('orders');
}

/** Payments gives the money back, but nobody hears about it. */
function askedTwice(s: Story) {
  const first = afterTheNo(s);
  first.work(WORK / 2, 'is at Orders, which has to undo two steps');
  first.ask('pay', HOP, { label: 'Give 40 € back', say: 'is the undo of step 2: the money goes back' });
  s.field('pay', '40 € given back');
  first.work(WORK, 'is saved in the database of Payments: the money is back');
  s.health('pay', 'down');
  first.work(LATER, 'has worked, but Payments crashes before it can say so');
  s.health('pay', 'ok');
  const j = s.send('orders');
  j.work(LATER, 'is at Orders, which has heard nothing. Is the money back or not? It cannot know');
  j.ask('pay', HOP, { label: 'Give 40 € back for order 7', say: 'asks once more, with the same order number' });
  j.work(WORK * 1.5, 'is at Payments, which finds order 7 in its list. The money is back already, so it does nothing');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that step 2 is undone' });
  bookBack(s, j);
}

/** Ana takes the last book, Ben wants it too, and then the card of Ana does not work. */
function twoOrders(s: Story, mark: boolean) {
  begin(s);
  const ana = s.send('app');
  ana.ask('orders', NET, { label: 'Ana: one book', say: 'is the order of Ana' });
  s.field('orders', 'Ana: pending');
  ana.work(WORK / 2, 'is at Orders, which saves it as pending');
  ana.ask('stock', HOP, { label: 'One for Ana', say: 'asks Stock for a book' });
  s.field('stock', mark ? 'kept for Ana' : 'books: 0');
  ana.work(WORK, mark ? 'is saved as a mark: this book is kept for Ana, but not sold yet' : 'is saved: Ana has the last book');
  ana.answer('orders', HOP, { label: 'Done', say: 'tells Orders that Ana has a book' });

  s.meanwhile(() => {
    const pays = s.send('orders', { aside: true });
    pays.ask('pay', HOP, { say: '' });
    pays.work(mark ? 128 : 116, '');
    pays.fail('orders', HOP, { say: '' }, 'error');
  });
  const ben = s.send('app');
  ben.ask('orders', NET, { label: 'Ben: one book', say: 'is the order of Ben. At the same time Payments checks the card of Ana' });
  ben.work(WORK / 2, 'is at Orders. The order of Ana is not finished yet');
  ben.ask('stock', HOP, { label: 'One for Ben', say: 'asks Stock for a book too' });
  if (mark) {
    s.field('stock', 'Ana, then Ben');
    ben.work(WORK, 'is at Stock, which sees the mark. The book may come back, so Ben is next');
    ben.answer('orders', HOP, { label: 'Maybe. Please wait', say: 'does not say no. It says: maybe' });
    ben.answer('app', NET, { label: 'We will tell you soon', say: 'tells Ben that his order is pending' });
    ben.work(SHORT, 'is waiting');
  } else {
    ben.work(WORK, 'is at Stock, which sees no book');
    ben.fail('orders', HOP, { label: 'No book left', say: 'brings a no from Stock' }, 'error');
    ben.fail('app', NET, { label: 'Sold out', say: 'tells Ben that the book is sold out' });
    ben.work(SHORT, 'is over, and Ben goes to another shop');
  }
  s.settle();

  s.field('pay', 'card is empty');
  s.field('orders', mark ? 'Ben: pending' : 'Ana: cancelled');
  const back = s.send('orders');
  back.work(WORK, 'is the order of Ana again. The card does not work, so step 1 must be undone');
  back.ask('stock', HOP, { label: 'Ana does not need it', say: 'is the undo step: the book of Ana goes back' });
  if (!mark) {
    s.field('stock', 'books: 1');
    return back.work(LATER, 'is over: the book is on the shelf, and Ben was sent away for nothing');
  }
  s.field('stock', 'kept for Ben');
  back.work(WORK, 'is at Stock, which now keeps the book for Ben');
  back.answer('orders', HOP, { label: 'Ben can have it', say: 'tells Orders that it is the turn of Ben' });
  back.ask('pay', HOP, { label: 'Take 40 € from Ben', say: 'is the order of Ben, which goes on' });
  s.field('pay', '40 € from Ben');
  back.work(WORK, 'is saved: Ben has paid');
  back.answer('orders', HOP, { label: 'Done', say: 'tells Orders that the money is there' });
  s.field('orders', 'Ben: confirmed');
  back.answer('app', NET, { label: 'Ben: confirmed', say: 'tells Ben' });
  back.work(SHORT, 'is done: nobody was sent away for nothing');
}

/** First what can say no, then the money, and after that only steps that will work in the end. */
function onlyForward(s: Story) {
  begin(s);
  s.field('orders', 'pending');
  const j = s.send('orders');
  j.work(WORK / 2, 'is at Orders, which has planned the steps in a better order');
  j.ask('stock', HOP, { label: 'Keep one book', say: 'is step 1. Stock may say no, and it is easy to undo' });
  s.field('stock', 'one kept');
  j.work(WORK, 'is kept');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that a book is kept' });
  j.ask('ship', HOP, { label: 'Keep a place in the van', say: 'is step 2. Shipping may say no, and it is easy to undo' });
  s.field('ship', 'place kept');
  j.work(WORK, 'has a place in the van');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that a van goes there' });
  j.ask('pay', HOP, { label: 'Take 40 €', say: 'is step 3, the point of no return' });
  s.field('pay', '40 € taken');
  j.work(WORK, 'is paid. From now on there is no way back, only forward');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that the money is there' });
  s.health('stock', 'down');
  j.ask('stock', HOP, { label: 'Pack the book', say: 'is step 4. Stock has promised a book, so it cannot say no' });
  j.fail('orders', HOP, { label: 'No answer', say: 'finds nobody, because Stock is down' });
  j.work(LATER, 'waits at Orders. Nothing is undone: Orders just tries again later');
  s.health('stock', 'ok');
  j.ask('stock', HOP, { label: 'Pack the book', say: 'is step 4 again, and Stock is back' });
  s.field('stock', 'book packed');
  j.work(WORK, 'is packed');
  j.answer('orders', HOP, { label: 'Done', say: 'tells Orders that the book is packed' });
  s.field('orders', 'confirmed');
  j.answer('app', NET, { label: 'Order confirmed', say: 'tells the user' });
  j.work(SHORT, 'is done, a little late');
}

function story() {
  const s = new Story();
  s.hidden(...NOTES);
  s.initially('orders', 'field', 'no order');
  s.initially('stock', 'field', 'books: 1');
  s.initially('pay', 'field', 'nothing paid');
  s.initially('ship', 'field', 'no parcel');

  s.step('Last one first', 'Undo the last step first', 'This saga has three steps, and the third one says no. Two steps are done by now, so both must be undone. Orders goes backwards: first the money, then the book. A later step often builds on an earlier one, like floors of a house.', () => order(s, { wrong: 'ship', crash: false, notes: false }));

  s.step('The undo fails', 'An undo must not give up', 'Shipping has said no, and the money has to go back. But just now Payments is down. For a normal step, “it did not work” is a fine answer. For an undo step it is not. So Orders tries again, after minutes or hours if it must, until it works.', () => {
    undo(s, afterTheNo(s), true, false);
  });

  s.step('Ask twice', 'Every step must be safe to repeat', 'Payments gives the money back, but crashes before it can say so. Orders hears nothing and asks again. Now the customer could get the money twice. So each step carries the order number, and Payments keeps a list of what it has done.', () => askedTwice(s));

  s.step('Orders crashes', 'What if the leader crashes?', 'Orders leads the saga, and now Orders itself crashes in the middle. After the restart it finds a pending order, but its plan was only in memory. A book is kept, the money is taken, and nobody goes on. The customer waits forever.', () => order(s, { wrong: 'nothing', crash: true, notes: false }));

  s.step('Take notes', 'Write down every step', 'Now Orders saves each finished step in its database before it goes on. After the same crash it reads its notes and continues. It does not know if step 2 has worked, so it asks again. That is safe, because Payments knows order 7.', () => {
    s.show(...NOTES);
    order(s, { wrong: 'nothing', crash: true, notes: true });
  });

  s.step('Two orders', 'Others see a half-finished order', 'Ana takes the last book. Ben is told: sold out. Then the card of Ana does not work, and the book goes back. Ben was sent away for nothing. In one database, nobody would see the order of Ana before it is finished. A saga cannot hide it.', () => {
    s.hide(...NOTES);
    twoOrders(s, false);
  });

  s.step('Leave a mark', 'Say that it is not final', 'Now Stock does not say sold. It marks the book: kept for Ana. When Ben comes, Stock sees the mark and says: maybe, please wait. The price is that Ben has to wait. Such a mark is called a semantic lock.', () => twoOrders(s, true));

  s.step('Only forward', 'The point of no return', 'A good plan needs few undo steps. First come the steps that may say no and are easy to undo. Then the big one: take the money. After that no step may say no. It can only be late, and Orders tries until it works.', () => onlyForward(s));
  return s.told();
}

function oneSaga(setup: Setup) {
  const s = new Story();
  if (!setup.notes) s.hidden(...NOTES);
  order(s, setup);
  return s.run();
}

export const sagaTrouble: Lesson = {
  id: 'saga-trouble',
  title: 'When a saga goes wrong',
  idea: 'A saga must reach its end, forward or back, even if a service is down, the leader crashes, or somebody else wants the same book.',
  related: { text: 'What a saga is, and how it works without a leader, is in the lesson', id: 'saga' },
  reading: [pattern('Saga', 'data/saga'), pattern('Idempotent consumer', 'communication-style/idempotent-consumer')],
  map: {
    parts: [
      { id: 'app', kind: 'browser', name: 'Shop app', along: 0, across: 0.5 },
      { id: 'orders', kind: 'service', name: 'Orders', along: 0.42, across: 0.5 },
      { id: 'notes', kind: 'database', name: 'Notes', along: 0.42, across: 0.87, slots: 0 },
      { id: 'stock', kind: 'service', name: 'Stock', along: 1, across: 0.17 },
      { id: 'pay', kind: 'service', name: 'Payments', along: 1, across: 0.5 },
      { id: 'ship', kind: 'service', name: 'Shipping', along: 1, across: 0.83 },
    ],
    roads: [
      { a: 'app', b: 'orders' },
      { a: 'orders', b: 'notes' },
      { a: 'orders', b: 'stock' },
      { a: 'orders', b: 'pay' },
      { a: 'orders', b: 'ship' },
    ],
    height: { wide: 400, tall: 500 },
    wideFrom: 760,
  },
  mapLabel: 'Animated map. Orders leads an order through Stock, Payments and Shipping. When something goes wrong, Orders undoes the steps, or tries again until they work.',
  msPerSecond: 22,
  followed: 'Yellow order',
  say: sayCall,
  key: ['request', 'answer', ['failed', 'a no, or no answer']],
  lesson: {
    kind: 'script',
    ...story(),
    play: {
      action: 'Place an order',
      run: ({ wrong, crash, notes }) => alone(oneSaga({ wrong: wrong as Setup['wrong'], crash: crash === 'yes', notes: notes === 'yes' })),
    },
  },
  play: {
    title: 'Try it yourself',
    text: 'Let something go wrong, and look at the four boxes at the end. Do they fit together? Which two settings together leave an order pending forever?',
    controls: [
      { kind: 'choice', id: 'wrong', name: 'What goes wrong', options: [{ value: 'nothing', name: 'Nothing' }, { value: 'ship', name: 'No van' }, { value: 'undo', name: 'No van, and the undo fails' }], start: 'ship' },
      { kind: 'choice', id: 'crash', name: 'Orders crashes', options: [{ value: 'no', name: 'No' }, { value: 'yes', name: 'Yes' }], start: 'no' },
      { kind: 'choice', id: 'notes', name: 'Orders takes notes', options: [{ value: 'no', name: 'No' }, { value: 'yes', name: 'Yes' }], start: 'no' },
    ],
  },
  points: [
    { title: 'Never stop in the middle', text: 'Save every step, so that a restart can go on. Try undo steps again until they work, and make every step safe to repeat.' },
    { title: 'Others can look in', text: 'A saga is not hidden while it runs. Mark what is not final, so that others can wait or choose something else.' },
    { title: 'Plan the point of no return', text: 'First the steps that may say no, then the one you cannot take back, and then only steps that work in the end.' },
  ],
  challenge: {
    question: 'Orders restarts after a crash. Its notes say: step 1 done. It does not know if the money was taken. What should it do?',
    options: [
      { text: 'Go on with step 3, because the money was probably taken', reply: 'Probably is not enough. If the crash came a moment earlier, the parcel goes out and nobody has paid.' },
      { text: 'Ask for the money again, with the same order number', right: true, reply: 'Yes. If Payments has seen this number, it does nothing and says done. If not, it takes the money now. Both ways end well.' },
      { text: 'Start again with a new order number', reply: 'Payments does not know the new number, so it takes the money a second time. And the first book stays kept forever.' },
    ],
    watch: { wrong: 'nothing', crash: 'yes', notes: 'yes' },
  },
  note: 'All times are examples, and the animation runs about 45 times slower than real life. Waiting before a new try takes seconds or minutes in real life, and after many tries a person should have a look. Orders and its notes are drawn apart, but the notes are a table in its own database. The messages really go through a broker and an outbox.',
};
