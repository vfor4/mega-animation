import type { Journey } from '../script/script';
import { sayCall } from '../views/say';
import type { Lesson } from './lesson';
import { alone, pattern, Story } from './story';

/* All times are examples, in ms. */
const NET = 18;
const DATA = 14; // One way to a database.
const HOP = 14;
const WORK = 8;
const RESTART = 34;

interface Setup {
  /** Write the message into the database together with the order. */
  outbox: boolean;
  crash: 'no' | 'before' | 'after';
  /** Shipping remembers which messages it has seen. */
  checks: boolean;
}

/** One order and its parcel. Orders may crash before or after it sends the message. */
function placeOrder(s: Story, { outbox, crash, checks }: Setup) {
  let parcels = 0;
  const count = (orders: number, sent: number) => {
    s.change('data', 'stored', `${orders}`);
    s.change('shipdata', 'stored', `${sent}`);
  };
  count(0, 0);
  s.change('data', 'role', outbox ? 'outbox: empty' : '');
  s.change('shipdata', 'role', checks ? 'seen: nothing' : '');
  s.change('app', 'page', 'empty');
  s.pause(4);

  /** Everything in Orders stops, and starts again with an empty memory. */
  const crashes = (j: Journey | null) => {
    s.health('orders', 'down');
    if (j) j.work(RESTART * 0.6, 'is gone from the memory of Orders, which has crashed');
    else s.pause(RESTART * 0.6);
    s.pause(RESTART * 0.4);
    s.health('orders', 'ok');
  };

  /** Shipping takes the message from the queue. */
  const deliver = (m: Journey, again: boolean) => {
    m.work(5, 'is safe in the queue');
    m.ask('shipping', HOP, { label: 'New order 7', say: 'is taken by Shipping' });
    if (checks) {
      m.ask('shipdata', DATA, { label: 'Seen order 7?', say: 'makes Shipping look for order 7 in its own list' });
      m.work(4, 'is being looked up');
      if (again) {
        m.answer('shipping', DATA, { label: 'Yes, already seen', say: 'was seen before' });
        return m.work(WORK, 'is thrown away: Shipping has seen order 7 already. Still only one parcel');
      }
      m.answer('shipping', DATA, { label: 'No, it is new', say: 'is new' });
    }
    m.work(WORK, 'is at Shipping, which packs a parcel');
    m.ask('shipdata', DATA, { label: 'Parcel sent', say: 'is written down: a parcel was sent' });
    s.change('shipdata', 'stored', `${++parcels}`);
    if (checks) s.change('shipdata', 'role', 'seen: order 7');
    m.work(4, again ? 'has sent a second parcel for the same order' : 'is done: the parcel is on its way');
  };

  const j = s.send('app');
  j.ask('orders', NET, { label: 'Buy a book', say: 'is order 7, on its way to Orders' });
  j.work(5, 'is at Orders');
  j.ask('data', DATA, { label: outbox ? 'Order 7 + its message' : 'Order 7', say: outbox ? 'is saved together with its message, both or nothing' : 'is being saved' });
  s.change('data', 'stored', '1');
  if (outbox) s.change('data', 'role', 'outbox: 1');
  j.work(5, outbox ? 'is saved, and the message waits in the outbox' : 'is saved');
  j.answer('orders', DATA, { label: 'Saved', say: 'is saved. Orders still has to tell Shipping' });

  const tellUser = () => {
    const a = s.send('orders', { aside: true });
    a.answer('app', NET, { say: '' });
    s.change('app', 'page', 'full');
  };

  if (!outbox) {
    if (crash === 'before') {
      crashes(j);
      return j.work(10, 'is saved, but the message was only in the memory of Orders. Shipping will never hear about it');
    }
    j.work(4, 'is at Orders, which now writes a message for Shipping');
    s.meanwhile(tellUser);
    const m = s.send('orders', { message: true });
    m.ask('queue', HOP, { label: 'New order 7', say: 'is a message now, on its way to the queue' });
    if (crash === 'after') s.meanwhile(() => crashes(null));
    return deliver(m, false);
  }

  if (crash === 'before') crashes(j);
  else s.meanwhile(tellUser);
  /** A small program in Orders that looks into the outbox again and again. */
  const relay = (again: boolean, tick: boolean) => {
    const r = s.send('orders');
    r.work(5, crash === 'no' ? 'is the sender now, a small program in Orders that keeps looking into the outbox' : 'is the sender. After the restart it looks into the outbox first');
    r.ask('data', DATA, { label: 'Anything to send?', say: 'looks into the outbox' });
    r.work(4, 'finds the message about order 7');
    r.answer('orders', DATA, { label: 'Order 7', say: again ? 'finds order 7 again, because nobody has crossed it out' : 'brings the message about order 7' });
    const m = s.send('orders', { message: true });
    m.ask('queue', HOP, { label: 'New order 7', say: again ? 'is sent a second time. Better twice than never' : 'is a message now, on its way to the queue' });
    if (tick)
      s.meanwhile(() => {
        const t = s.send('orders', { aside: true });
        t.ask('data', DATA, { say: '' });
        s.change('data', 'role', 'outbox: empty');
      });
    else s.meanwhile(() => crashes(null));
    deliver(m, again);
  };
  relay(false, crash !== 'after');
  if (crash === 'after') {
    s.settle();
    s.pause(6);
    relay(true, true);
  }
}

function story() {
  const s = new Story();
  s.initially('app', 'page', 'empty');

  s.step('Save, then send', 'Two jobs for one order', 'Orders saves a new order in its database. Then it sends a message, so that Shipping packs a parcel. These are two separate jobs, one after the other. The numbers count the orders and the parcels.', () => placeOrder(s, { outbox: false, crash: 'no', checks: false }));

  s.step('A crash between', 'A crash at the worst moment', 'Orders saves order 7 and crashes before it sends the message. After the restart it does not remember. One order, no parcel. Sending first would not help: then a crash could leave a parcel without an order.', () => placeOrder(s, { outbox: false, crash: 'before', checks: false }));

  s.step('An outbox', 'Save the message too', 'Orders now writes the message into its own database, into a table called the outbox. The order and the message are saved in one go: both or nothing. A small sender keeps looking into the outbox, sends what it finds, and crosses it out.', () => placeOrder(s, { outbox: true, crash: 'no', checks: false }));

  s.step('Crash again', 'The same crash, and nothing is lost', 'Orders crashes again right after saving. But this time the message is in the database, not only in the memory. After the restart the sender finds it and sends it. The parcel is a little late, but it comes.', () => placeOrder(s, { outbox: true, crash: 'before', checks: false }));

  s.step('Sent twice', 'Now it can come twice', 'This time Orders crashes after it has sent the message, but before it has crossed it out. After the restart the sender finds it again and sends it again. Now there are two parcels for one order.', () => placeOrder(s, { outbox: true, crash: 'after', checks: false }));

  s.step('Count it once', 'Remember what you have seen', 'Every message has a number. Shipping writes down which ones it has done, and looks there first. The second copy does nothing. Such a receiver is called idempotent: the same message twice has the same effect as once.', () => placeOrder(s, { outbox: true, crash: 'after', checks: true }));
  return s.told();
}

function oneOrder(send: string, crash: string, checks: string) {
  const s = new Story();
  s.initially('app', 'page', 'empty');
  placeOrder(s, { outbox: send === 'outbox', crash: crash as Setup['crash'], checks: checks === 'yes' });
  return s.run();
}

export const outbox: Lesson = {
  id: 'no-lost-messages',
  title: 'No lost messages',
  idea: 'Save a message together with the data it is about, send it from there until it has arrived, and let the receiver ignore what it has seen before.',
  reading: [pattern('Transactional outbox', 'data/transactional-outbox'), pattern('Polling publisher', 'data/polling-publisher'), pattern('Transaction log tailing', 'data/transaction-log-tailing'), pattern('Idempotent consumer', 'communication-style/idempotent-consumer')],
  map: {
    parts: [
      { id: 'app', kind: 'browser', name: 'Shop app', along: 0, across: 0.3 },
      { id: 'orders', kind: 'service', name: 'Orders', along: 0.34, across: 0.3 },
      { id: 'data', kind: 'database', name: 'Orders data', along: 0.34, across: 0.8, slots: 0 },
      { id: 'queue', kind: 'queue', name: 'Queue', along: 0.68, across: 0.3 },
      { id: 'shipping', kind: 'service', name: 'Shipping', along: 0.96, across: 0.3 },
      { id: 'shipdata', kind: 'database', name: 'Shipping data', along: 0.96, across: 0.8, slots: 0 },
    ],
    roads: [
      { a: 'app', b: 'orders' },
      { a: 'orders', b: 'data' },
      { a: 'orders', b: 'queue' },
      { a: 'queue', b: 'shipping' },
      { a: 'shipping', b: 'shipdata' },
    ],
    height: { wide: 350, tall: 600 },
    wideFrom: 760,
  },
  mapLabel: 'Animated map. An order travels to Orders, which saves it in its database. A message about it travels through a queue to Shipping, which writes down each parcel.',
  msPerSecond: 22,
  followed: 'Yellow dot',
  say: sayCall,
  key: [['request', 'request'], 'answer', 'message'],
  lesson: {
    kind: 'script',
    ...story(),
    play: { action: 'Place an order', run: ({ send, crash, checks }) => alone(oneOrder(send, crash, checks)) },
  },
  play: {
    title: 'Try it yourself',
    text: 'Let Orders crash at different moments, and compare the two numbers at the end: how many orders, and how many parcels? Find the settings that always give one and one.',
    controls: [
      { kind: 'choice', id: 'send', name: 'The message', options: [{ value: 'direct', name: 'Send directly' }, { value: 'outbox', name: 'Use an outbox' }], start: 'direct' },
      { kind: 'choice', id: 'crash', name: 'Orders crashes', options: [{ value: 'no', name: 'Never' }, { value: 'before', name: 'Before' }, { value: 'after', name: 'After sending' }], start: 'before' },
      { kind: 'choice', id: 'checks', name: 'Shipping checks', options: [{ value: 'no', name: 'No' }, { value: 'yes', name: 'Yes' }], start: 'no' },
    ],
  },
  points: [
    { title: 'Both or nothing', text: 'A database can save two things in one go, but it cannot save and send in one go. So save the message too.' },
    { title: 'Better twice than never', text: 'After a crash the sender cannot know if a message has arrived. It sends it again, to be safe.' },
    { title: 'The receiver must be ready for it', text: 'Give each message a number, remember the ones that are done, and skip them the next time.' },
  ],
  challenge: {
    question: 'With an outbox, a customer was charged twice for the same order. What is missing?',
    options: [
      { text: 'A faster sender, so that there is no time for a crash', reply: 'The time gets shorter, but it never gets to zero. Sooner or later a crash hits it.' },
      { text: 'Delete the message before it is sent', reply: 'Then a crash after deleting loses the message, and the customer is never charged. That is the first problem again.' },
      { text: 'The receiver must check if it has done this order already', right: true, reply: 'Yes. Payments has to remember the numbers of the orders it has charged. Then a second copy does nothing.' },
    ],
    watch: { send: 'outbox', crash: 'after', checks: 'yes' },
  },
  note: 'All times are examples, and a real restart takes much longer. Looking into the outbox again and again is called polling. Some databases can also show their own list of changes, and then the sender reads that instead, which is called log tailing. Shipping has to save the parcel and the number of the message in one go too.',
};
