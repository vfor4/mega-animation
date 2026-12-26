import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

function build(start: Record<string, string>): World {
  const w = new World({ hop: 12, stations: { orders: { slots: 6, line: 6 }, relay: { slots: 1 }, mail: { slots: 3 } }, start: { ...start, saved: 0, box: 0, lost: 0, twice: 0 } });
  let n = 0;
  let sent = 0;
  const seen = new Set<number>();
  const relayUp = () => w.get('relay') !== 'crashed';
  w.put('relay', 'ok');

  /** The message arrives at the email service. */
  function* arrive(m: Req, id: number): Proc {
    yield* m.go('q', `brings message ${id} to the queue`);
    yield* m.in('mail', function* () {
      yield* m.go('mail', 'goes on to the email service');
      if (seen.has(id)) {
        if (w.get('seen') === 'yes') { m.quick(); if (m.root.states.length) m.move(6); yield* m.work(8, `is ignored: the email service has done number ${id} before`); return; }
        w.add('twice');
        m.fail();
        yield* m.work(16, `is a problem: the customer gets the same email twice`);
        return;
      }
      seen.add(id);
      yield* m.work(18, `is being handled: the email for order ${id} is sent`);
      m.answer();
      if (m.root.states.length) m.move(5);
      yield* m.work(4, 'is done, and its number is remembered');
    }, { queue: 'q' });
  }
  /** A row in the outbox. The relay takes one after the other, sends it, and ticks it off. */
  const row = (id: number) => function* (m: Req): Proc {
    for (let again = true; again; ) {
      again = false;
      m.look = 'ring';
      yield* m.in('relay', function* () {
        if (!relayUp()) yield* m.idle(w.until('relay', (v) => v === 'ok'), 'waits in the database, because the sender is down');
        yield* m.go('relay', 'is found by the sender');
        yield* m.work(5, 'is being sent');
        m.move(2, 'sent');
        m.send('message', function* (c) { yield* arrive(c, id); }, { shape: 'page' });
        if (w.get('breaks') === 'relay' && ++sent % 4 === 0) {
          // It crashes after sending and before ticking off, so nobody knows that it was sent.
          w.put('relay', 'crashed');
          w.at(w.now + 55, () => w.put('relay', 'ok'));
          m.fail();
          yield* m.pause(10, 'was sent, but the sender crashes before it can tick it off');
          again = true;
          return;
        }
        m.answer();
        yield* m.go('db', 'was sent, so the sender ticks it off');
      }, { queue: 'db', say: 'waits in the outbox until the sender finds it' });
      if (again) { yield* m.go('db', 'is still open in the outbox'); m.move(4, 'saved'); } else { m.move(3, 'ticked'); w.add('box', -1); }
    }
  };
  w.traffic(() => 0.022, function* (r) {
    const id = ++n;
    const crash = w.get('breaks') === 'orders' && id % 3 === 0;
    yield* r.go('orders', 'brings a new order');
    const outbox = w.get('way') === 'outbox';
    yield* r.in('orders', function* () {
      yield* r.work(5, 'is being handled by Orders');
      yield* r.go('db', outbox ? 'is saved together with its message, in one step' : 'is saved first');
      yield* r.work(6, 'is being saved in the database');
      w.add('saved');
      if (outbox) { w.add('box'); r.move(1, 'saved'); r.send('row', row(id), { shape: 'page' }); }
      r.answer();
      yield* r.go('orders', 'is saved');
      if (crash) { r.fail(outbox ? 'got an error, but the order and its message are safe' : 'got an error: the order is saved, but nobody will hear about it'); if (!outbox) w.add('lost'); yield* r.work(8, outbox ? 'is safe, although Orders crashes right now' : 'is in trouble: Orders crashes before it can send the message'); return; }
      if (!outbox) r.send('message', (m) => arrive(m, id), { shape: 'page' });
      yield* r.work(4, outbox ? 'is saved, and there is nothing else to do' : 'is saved, and its message is sent');
    });
    yield* r.go('u', r.look === 'fail' ? 'is on its way back with an error' : 'has its answer and is on its way back');
  }, { from: 'u' });
  return w;
}

const number = (key: string) => (s: Snap) => `${s.v(key)}`;

export const outbox: Lesson = {
  id: 'outbox',
  title: 'No lost messages',
  heading: 'How the outbox saves every message',
  idea: 'You cannot save an order and send a message in one step. If the program crashes in between, one of the two is missing. So save the message too, and let somebody else send it.',
  follow: 'Yellow order',
  start: { way: 'two', breaks: 'none', seen: 'no' },
  build,
  map: {
    label: 'Animated map. Orders saves into a database. A small sender takes messages out of it and brings them through a queue to the email service.',
    height: [390, 690],
    nodes: [
      users([0.04, 100], [0.5, 30]),
      { id: 'orders', kind: 'panel', name: 'Orders', slots: 6, wide: [0.33, 100], tall: [0.5, 165], label: ['below', 'right'] },
      { id: 'db', kind: 'database', name: 'Order database', slots: 3, rows: 2, hw: 62, wide: [0.33, 290], tall: [0.24, 340], text: (s) => [`${s.v('saved')} orders`, s.v('way') === 'outbox' ? `${s.v('box')} in the outbox` : 'no outbox'] },
      { id: 'relay', kind: 'panel', name: 'Sender', slots: 1, wide: [0.55, 290], tall: [0.24, 485], label: ['below', 'below'], when: ['way', 'outbox'], bad: (s) => s.v('relay') === 'crashed' && 'crashed' },
      { id: 'q', kind: 'queue', name: 'Queue', wide: [0.76, 100], tall: [0.76, 485] },
      { id: 'mail', kind: 'panel', name: 'Email', slots: 3, wide: [1, 100], tall: [0.76, 610], note: (s) => (s.v('seen') === 'yes' ? 'remembers numbers' : undefined) },
    ],
    roads: [{ a: 'u', b: 'orders' }, { a: 'orders', b: 'db', out: [0, -20], stub: 30 }, { a: 'orders', b: 'q', when: ['way', 'two'], out: [0, 20], stub: 40 }, { a: 'db', b: 'relay', when: ['way', 'outbox'] }, { a: 'relay', b: 'q', when: ['way', 'outbox'], stub: 20 }, { a: 'q', b: 'mail' }],
  },
  trail: {
    label: 'Time trail of the same orders. One row for users, Orders, the database, the sender, the queue and Email.',
    rows: [userRow(), { id: 'orders', name: 'Orders', slots: 6 }, { id: 'db', name: 'Order database', short: 'Database', line: true }, { id: 'relay', name: 'Sender', h: 24, band: { key: 'relay', show: (v) => (v === 'crashed' ? { word: 'crashed', tone: 'bad' } : null) } }, { id: 'q', name: 'Queue', line: true }, { id: 'mail', name: 'Email', slots: 3 }],
    done: (r) => (r.result === 'fail' ? 'error' : `${Math.round(r.end! - r.t0)} ms`),
  },
  figures: [{ name: 'Orders saved', value: number('saved') }, { name: 'Emails that never came', value: number('lost') }, { name: 'Emails sent twice', value: number('twice') }],
  steps: [
    { tab: 'Two steps', title: 'First save, then send', text: 'Orders saves each order and then sends a message, so that the customer gets an email. As long as nothing breaks, this looks perfectly fine.', set: { way: 'two', breaks: 'none', seen: 'no' } },
    { tab: 'A crash between', title: 'A crash between the two steps', text: 'Now Orders sometimes crashes after saving and before sending. The order is in the database, but nobody else will ever hear about it. Sending first would be just as bad.', set: { breaks: 'orders' } },
    { tab: 'The outbox', title: 'Save the message too', text: 'The order and its message go into the same database, in one step: both or nothing. A small sender looks for new messages and sends them. The same crash does no harm now.', set: { way: 'outbox' } },
    { tab: 'Sent twice', title: 'The sender can crash too', text: 'It sends a message and crashes before it can tick it off. After the restart it finds the message and sends it again. Better twice than never, but some customers get two emails.', set: { breaks: 'relay' } },
    { tab: 'Seen before', title: 'The receiver remembers the numbers', text: 'Each message has a number. The email service writes down which ones are done, and ignores them the next time. Small squares are messages that it has seen before.', set: { seen: 'yes' } },
  ],
  controls: [
    { key: 'way', name: 'Orders', options: [['two', 'Saves, then sends'], ['outbox', 'Uses an outbox']] },
    { key: 'breaks', name: 'What crashes', options: [['none', 'Nothing'], ['orders', 'Orders'], ['relay', 'The sender']] },
    { key: 'seen', name: 'Email remembers numbers', options: [['no', 'No'], ['yes', 'Yes']] },
  ],
  key: [['ring', 'order'], ['full', 'answer'], ['page', 'message'], ['pagefull', 'handled'], ['quick', 'seen before, ignored'], ['fail', 'trouble']],
  states: {
    title: 'Three promises',
    text: 'A message can get lost, or it can come twice. <strong>You have to choose one of the two</strong>, and then deal with it.',
    cards: [
      { title: 'At most once', drawing: ink.node(14) + ink.path('M14 32h50') + ink.bad(76) + ink.path('M92 32h42', ink.dash), text: 'Send it and forget it. It never comes twice, but sometimes it does not come at all. Fine for a counter of visitors.' },
      { title: 'At least once', drawing: ink.node(14, 20) + ink.path('M14 20h118M124 12l8 8-8 8') + ink.node(14, 46) + ink.path('M14 46h118M124 38l8 8-8 8'), text: 'Send it until it is confirmed. It always comes, sometimes twice. This is what the outbox does.' },
      { title: 'It counts only once', drawing: ink.node(14, 20) + ink.path('M14 20h74M14 46h74') + ink.node(14, 46) + ink.box(92, 8, 50, 48) + ink.path('M104 32l9 9 18-18'), text: 'At least once, plus a receiver that ignores what it has seen. For the customer it looks as if it came exactly once.' },
    ],
  },
  flow: {
    title: 'The life of a row in the outbox',
    text: 'The yellow box shows the message of the <strong>yellow order</strong>. The gap between “saved” and “ticked off” is where the sender can crash.',
    label: 'Live state diagram of an outbox row with the states saved, sent and ticked off, and six numbered moves.',
    height: 330,
    hero: true,
    boxes: {
      saved: { name: 'Saved', at: [0, 155], sub: () => ({ text: 'in the outbox' }) },
      sent: { name: 'Sent', at: [0.5, 155], sub: () => ({ text: 'not ticked off yet' }) },
      ticked: { name: 'Ticked off', at: [1, 155], sub: () => ({ text: 'finished' }) },
    },
    arrows: [
      { to: ['saved', 't'], label: 'saved with the order', words: [18, 0] },
      { from: ['saved', 'r', -0.45], to: ['sent', 'l', -0.45], label: 'sender' },
      { from: ['sent', 'r'], to: ['ticked', 'l'], label: 'tick off' },
      { from: ['sent', 'l', 0.5], to: ['saved', 'r', 0.5], label: 'crash', words: [0, 24, 'center'] },
      { from: ['ticked', 't', -0.25], to: ['ticked', 't', 0.25], label: 'email sent' },
      { from: ['ticked', 'b', 0.25], to: ['ticked', 'b', -0.25], label: 'seen before', words: [0, 24, 'center'] },
    ],
    state: (s) => s.heroState(),
    live: (s) => (s.v('way') === 'two' ? 'There is no outbox yet. Watch a move, or choose here what crashes.' : ({ saved: 'The message is safe, next to its order. The sender will find it.', sent: 'The message is on its way, but the outbox does not know it yet.', ticked: 'The sender is finished with this message. The email service does the rest.' })[s.heroState() ?? ''] ?? 'The next order is on its way.'),
    controls: ['breaks', 'seen'],
    needs: { way: 'outbox' },
    moves: [
      { title: 'Saved with the order', text: 'Two rows in two tables of the same database, in one transaction. The database makes sure that both are there, or none.', watch: [{ way: 'outbox' }] },
      { title: 'The sender sends it', text: 'It asks the database for open messages a few times a second. Another way is to read the log of the database, which is faster and asks nothing.', set: 'Debezium reads the log', watch: [{ way: 'outbox' }] },
      { title: 'It is ticked off', text: 'Only after the queue has said “I have it”. Then the row can be deleted, now or at night.', watch: [{ way: 'outbox' }] },
      { title: 'A crash before the tick', text: 'After the restart, the sender sees an open row. It cannot know that the message was already sent, so it sends it again.', watch: [{ way: 'outbox', breaks: 'relay' }] },
      { title: 'The email is sent', text: 'The email service does its work and writes down the number of the message.', watch: [{ way: 'outbox' }, 3] },
      { title: 'Seen before', text: 'The same number comes again, so there is nothing to do. The service confirms it anyway, or it would come a third time.', watch: [{ way: 'outbox', breaks: 'relay', seen: 'yes' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Remember and work in one step', 'The receiver has the same problem: if it crashes between the work and writing down the number, it does the work twice. If the work is a change in its own database, save both together.'],
      ['Emails can never be perfect', 'An email leaves your system. You cannot save “sent” and send it in one step. Choose: rather twice, or rather never.'],
      ['Some work is safe anyway', '“Set the address to X” can be done ten times with the same result. “Add 10 euros” cannot. Write messages of the first kind if you can.'],
      ['Several senders', 'If you run two senders, both would find the same row. <code>for update skip locked</code> lets each one take different rows.'],
      ['The order of messages', 'One sender that goes through the rows by number keeps the order. With several, message 8 can overtake message 7.'],
      ['Clean up', 'Rows that are ticked off, and the numbers at the receiver, grow forever. Delete them after some days, when no repeated message can come any more.'],
    ],
  },
  code: {
    title: 'The outbox in Java',
    java: `
@Transactional                                     // both rows, or none
public void place(Order order) {
    db.update("insert into orders (id, total) values (?, ?)", order.id(), order.total());
    db.update("insert into outbox (id, type, body) values (?, 'OrderPlaced', ?)",
        UUID.randomUUID(), order.toJson());
}

@Scheduled(fixedDelay = 200)                       // the sender
@Transactional
public void sendNew() {
    var rows = db.queryForList("""
        select id, type, body from outbox
        order by created_at limit 100
        for update skip locked""");                // two senders never take the same row
    for (var row : rows) {
        queue.sendAndWaitUntilStored(row);         // may happen twice, that is fine
        db.update("delete from outbox where id = ?", row.get("id"));
    }
}

@Transactional                                     // the receiver
public void receive(Message message) {
    int isNew = db.update(
        "insert into done (id) values (?) on conflict do nothing", message.id());
    if (isNew == 0) return;                        // seen before
    handle(message);
}`,
    notes: [
      { text: 'This is Spring with a <code>JdbcTemplate</code> and PostgreSQL. The table <code>outbox</code> is a normal table with a column <code>created_at</code>.' },
      { title: 'You can also use a finished one', text: 'Spring Modulith keeps such a table for you, and <a href="https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html">Debezium</a> can send the rows without any code.' },
      { title: 'Deleting is ticking off', text: 'If the sender crashes in the loop, the transaction is undone and all rows are open again. Some of them were already sent. That is the case that you see in the demo.' },
    ],
  },
  points: [
    ['Both or nothing', 'A database can save two things in one go, but it cannot save and send in one go. So save the message too.'],
    ['Better twice than never', 'After a crash the sender cannot know if a message has arrived. It sends it again, to be safe.'],
    ['The receiver must be ready for it', 'Give each message a number, remember the ones that are done, and skip them the next time.'],
  ],
  challenge: {
    question: 'A colleague says: “It is easier to send the message first and save the order afterwards. Then no message can get lost.” What goes wrong?',
    answer: 'If the program crashes after sending, the customer gets an email for an order that does not exist. Or the database refuses the order, and the message is already gone. Turning the two steps around only changes the mistake.',
  },
  sources: [
    ['Transactional outbox', 'https://microservices.io/patterns/data/transactional-outbox.html', 'Chris Richardson'],
    ['Idempotent consumer', 'https://microservices.io/patterns/communication-style/idempotent-consumer.html', 'Chris Richardson'],
    ['Outbox event router', 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html', 'Debezium'],
  ],
};
