import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

const MAX = 3;

function build(start: Record<string, string>): World {
  const w = new World({ hop: 12, stations: { shop: { slots: 6, line: 6 }, mail: { slots: 1 }, stats: { slots: 2 } }, start: { ...start, aside: 0, handled: 0 } });
  let n = 0;
  const count = () => ({ one: 1, three: 3 })[w.get('workers') as 'one'];
  w.on('workers', () => w.resize('mail', count()));
  w.resize('mail', count());

  const email = function* (m: Req): Proc {
    const id = ++n;
    yield* m.go('q', 'is a message on its way to the queue');
    m.move(1, 'waiting');
    for (let tries = 1; ; tries++) {
      let ok = true;
      m.look = 'ring';
      yield* m.in('mail', function* () {
        yield* m.go('mail', 'is taken by an email worker');
        m.move(2, 'work');
        const trouble = w.get('trouble');
        ok = !((trouble === 'crash' && tries === 1 && id % 3 === 0) || (trouble === 'bad' && id % 5 === 0));
        yield* m.work(ok ? 34 + 10 * w.rnd() : 20, 'is being handled: the worker sends the email');
        if (ok) { m.look = 'full'; yield* m.work(4, 'is done, so the worker confirms it and the queue deletes it'); }
      }, { queue: 'q', say: tries === 1 ? 'waits in the queue' : `waits in the queue again, after ${tries - 1} failed ${tries === 2 ? 'try' : 'tries'}` });
      if (ok) { m.move(3, 'done'); w.add('handled'); return; }
      m.look = 'fail';
      if (tries === MAX) {
        yield* m.go('q', 'has failed three times');
        yield* m.go('dlq', 'is set aside, so that it does not block the others');
        m.move(5, 'aside');
        w.add('aside');
        return;
      }
      yield* m.go('q', 'was not confirmed, so it goes back to the queue');
      m.move(4, 'waiting');
    }
  };
  const count2 = function* (m: Req): Proc {
    yield* m.go('q2', 'is also a message for the statistics');
    yield* m.in('stats', function* () { yield* m.go('stats', 'is taken by the statistics service'); yield* m.work(14, 'is being counted'); }, { queue: 'q2', say: 'waits in the queue of the statistics service' });
  };
  w.traffic(() => (w.get('orders') === 'rush' ? 0.05 : 0.016), function* (r) {
    r.data.rush = true;
    yield* r.go('shop', 'brings a new order');
    yield* r.in('shop', function* () {
      yield* r.work(5, 'is being saved by the shop');
      if (w.get('readers') === 'two') r.send('stats', count2, { shape: 'page' });
      r.send('email', email, { shape: 'page' });
      r.answer();
      yield* r.work(3, 'has its answer');
    });
    yield* r.go('u', 'has its answer already, although no email was sent yet');
  }, { from: 'u' });
  return w;
}

export const messages: Lesson = {
  id: 'messages',
  title: 'Messages',
  heading: 'How a message queue works',
  idea: 'Instead of calling a service, leave a message for it. The queue keeps the message until somebody has time. If a worker breaks, the message is still there.',
  follow: 'Yellow order',
  start: { orders: 'normal', workers: 'one', readers: 'one', trouble: 'none' },
  build,
  map: {
    label: 'Animated map. A shop puts messages into a queue, and email workers take them out. A second queue feeds a statistics service.',
    height: [400, 630],
    nodes: [
      users([0.04, 185], [0.5, 30]),
      { id: 'shop', kind: 'panel', name: 'Shop', slots: 6, wide: [0.29, 185], tall: [0.5, 165], label: ['below', 'right'] },
      { id: 'q', kind: 'queue', name: 'Email queue', wide: [0.62, 185], tall: [0.22, 335], note: (s) => (s.waiting('q') > 7 ? `${s.waiting('q')} waiting` : undefined) },
      { id: 'mail', kind: 'panel', name: 'Email workers', slots: 3, count: (s) => (s.v('workers') === 'three' ? 3 : 1), wide: [1, 185], tall: [0.16, 500] },
      { id: 'q2', kind: 'queue', name: 'Statistics queue', wide: [0.62, 320], tall: [0.79, 335], when: ['readers', 'two'] },
      { id: 'stats', kind: 'panel', name: 'Statistics', slots: 2, wide: [1, 320], tall: [0.84, 500], when: ['readers', 'two'] },
      { id: 'dlq', kind: 'queue', name: 'Set aside', wide: [1, 45], tall: [0.62, 580], note: (s) => (s.v('aside') ? `${s.v('aside')} so far` : 'empty') },
    ],
    roads: [{ a: 'u', b: 'shop' }, { a: 'shop', b: 'q', stub: 30, out: [0, -20] }, { a: 'q', b: 'mail' }, { a: 'shop', b: 'q2', stub: 30, out: [16, 20] }, { a: 'q2', b: 'stats' }, { a: 'q', b: 'dlq', thin: true, out: [-4, 40], stub: 30 }],
  },
  trail: {
    label: 'Time trail of the same messages. One row for users, the shop, the queues and the workers.',
    rows: [userRow(), { id: 'shop', name: 'Shop', slots: 6 }, { id: 'dlq', name: 'Set aside', h: 14 }, { id: 'q', name: 'Email queue', short: 'Queue', line: true }, { id: 'mail', name: 'Email workers', short: 'Workers', slots: 3 }, { id: 'q2', name: 'Statistics queue', short: 'Queue 2', line: true }, { id: 'stats', name: 'Statistics', slots: 2 }],
  },
  figures: [
    { name: 'Messages waiting', value: (s) => `${s.waiting('q')}` },
    { name: 'Until the user has an answer', value: (s) => s.time('request') },
    { name: 'Until the email is sent', value: (s) => s.time('email', 400) },
  ],
  steps: [
    { tab: 'A queue', title: 'Leave a message instead of calling', text: 'The shop saves an order, puts a message into the queue and answers the user. An email worker takes the message when it has time. The shop does not even know the worker.', set: { orders: 'normal', workers: 'one', readers: 'one', trouble: 'none' } },
    { tab: 'A rush', title: 'Suddenly many orders', text: 'The one worker cannot keep up, so the queue grows. But nothing fails: the shop answers as fast as before, and the emails come a little later.', set: { orders: 'rush' } },
    { tab: 'More workers', title: 'Three workers share one queue', text: 'Each message goes to only one of them. The queue gets shorter, and nothing had to change in the shop. When it is quiet again, you can stop two of them.', set: { workers: 'three' } },
    { tab: 'Second reader', title: 'Another service wants to know too', text: 'The statistics service gets its own queue with its own copy of each message. The shop only says “there is a new order”. This is called publish and subscribe.', set: { orders: 'normal', readers: 'two' } },
    { tab: 'A crash', title: 'A worker crashes in the middle', text: 'The queue deletes a message only after the worker has confirmed it. No confirmation means that the message goes back, and another worker takes it.', set: { trouble: 'crash' } },
    { tab: 'A bad message', title: 'A message that nobody can handle', text: 'Every fifth message is broken, so each worker fails with it. After three tries it is set aside. Without this rule, it would go round forever.', set: { trouble: 'bad' } },
  ],
  controls: [
    { key: 'orders', name: 'Orders', options: [['normal', 'Normal'], ['rush', 'A rush']] },
    { key: 'workers', name: 'Email workers', options: [['one', 'One'], ['three', 'Three']] },
    { key: 'readers', name: 'Statistics', options: [['one', 'None'], ['two', 'Listens too']] },
    { key: 'trouble', name: 'Trouble', options: [['none', 'None'], ['crash', 'Crashes'], ['bad', 'Bad messages']] },
  ],
  key: [['ring', 'order'], ['full', 'answer'], ['page', 'message'], ['pagefull', 'handled message'], ['fail', 'not confirmed']],
  states: {
    title: 'Queue, topic, event',
    text: 'The words are often mixed up. <strong>What counts is how many get the same message</strong>: one worker, or everybody who is interested.',
    cards: [
      { title: 'Queue', drawing: ink.node(8) + ink.path('M8 32h34') + ink.box(44, 20, 50, 24) + ink.path('M94 32h22M116 32l20-20M116 32h26M116 32l20 20', ink.dash) + ink.node(142), text: 'Each message is work for one worker. More workers get it done faster. Good for tasks: send this email.' },
      { title: 'Topic', drawing: ink.node(8) + ink.path('M8 32h40M48 32l40-20h52M48 32h92M48 32l40 20h52') + ink.node(140, 12) + ink.node(140) + ink.node(140, 52), text: 'Each reader gets a copy of every message. The sender does not know who they are. Good for news: an order was placed.' },
      { title: 'Event', drawing: ink.box(40, 8, 70, 48) + ink.path('M54 24h42M54 36h42M54 48h24', 'stroke-width="3"'), text: 'A message that says what has happened, in the past tense: “order placed”. It is not an order to do something.' },
    ],
  },
  flow: {
    title: 'The life of a message',
    text: 'The yellow box shows where the message of the <strong>yellow order</strong> is. The queue never forgets a message until somebody has confirmed it.',
    label: 'Live state diagram of a message with the states waiting, in work, done and set aside, and five numbered moves.',
    height: 420,
    hero: true,
    boxes: {
      waiting: { name: 'Waiting', at: [0, 130], sub: () => ({ text: 'in the queue' }) },
      work: { name: 'In work', at: [1, 130], sub: () => ({ text: 'hidden from others' }) },
      done: { name: 'Done', at: [1, 350], sub: () => ({ text: 'deleted' }) },
      aside: { name: 'Set aside', at: [0, 350], sub: () => ({ text: 'needs a human' }) },
    },
    arrows: [
      { to: ['waiting', 't'], label: 'published', words: [18, 0] },
      { from: ['waiting', 'r', -0.45], to: ['work', 'l', -0.45], label: 'taken' },
      { from: ['work', 'b', 0.3], to: ['done', 't', 0.3], label: 'confirmed', words: [-18, 0] },
      { from: ['work', 'l', 0.5], to: ['waiting', 'r', 0.5], label: 'not confirmed', words: [0, 24, 'center'] },
      { from: ['work', 'b', -0.6], to: ['aside', 't', 0.3], label: 'failed three times', words: [-14, -22, 'right'] },
    ],
    state: (s) => s.heroState(),
    live: (s) => ({ waiting: `The message is safe in the queue. ${s.waiting('q')} ${s.waiting('q') === 1 ? 'message is' : 'messages are'} waiting there now.`, work: 'A worker has the message. The queue still keeps it, but does not show it to the others.', done: 'The worker has confirmed the message, and the queue has deleted it.', aside: 'The message was set aside. Somebody should look at it and find the mistake.' })[s.heroState() ?? ''] ?? 'The order is on its way to the shop. There is no message yet.',
    controls: ['orders', 'trouble'],
    moves: [
      { title: 'Published', text: 'The queue writes the message to disk, on several machines, and only then says “I have it”. From now on the shop can forget it.', set: 'RabbitMQ: a <code>quorum</code> queue with publisher confirms', watch: [{ orders: 'normal' }] },
      { title: 'Taken by a worker', text: 'The worker gets the message, but it is not deleted yet. It is only hidden from the other workers.', set: 'Amazon SQS: <code>VisibilityTimeout</code>', watch: [{ orders: 'normal' }] },
      { title: 'Confirmed', text: 'The email is sent, and the worker says so. Confirm after the work, never before it. Otherwise a crash loses the message.', set: 'RabbitMQ: <code>basicAck</code>, Kafka: commit the offset', watch: [{ orders: 'normal' }] },
      { title: 'Not confirmed', text: 'The worker crashed or took too long. The queue gives the message to somebody else. Maybe the email was already sent, so a message can be handled <strong>twice</strong>.', watch: [{ trouble: 'crash' }] },
      { title: 'Set aside', text: 'After three tries it goes to a separate queue, the dead letter queue. Set an alarm on it, or nobody will ever look there.', set: 'RabbitMQ: <code>x-dead-letter-exchange</code>, <code>x-delivery-limit</code>', watch: [{ trouble: 'bad' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Be ready for twice', 'Most queues promise “at least once”. Your worker must notice a message that it has seen before. The lesson <a href="#/outbox">No lost messages</a> shows how.'],
      ['The order can change', 'With three workers, message 2 can be done before message 1. If the order matters, send all messages of one customer to the same worker.'],
      ['A queue is not endless', 'If more comes in than goes out all day, the queue only hides the problem. Watch the <strong>age of the oldest message</strong>, not just the number.'],
      ['Kafka is a bit different', 'It does not delete messages after reading. It keeps them for days, and each reader remembers its place. So a new service can start from the beginning.'],
      ['Change messages with care', 'Old workers will still get new messages. Add fields, but don’t rename or remove them while somebody needs them.'],
      ['Harder to follow', 'A call has a caller, but a message is just there. Put a number into each message that stays the same through all services, so that you can find it in the logs.'],
    ],
  },
  code: {
    title: 'A worker in Java',
    java: `
void start(Connection connection) throws IOException {
    var channel = connection.createChannel();
    channel.queueDeclare("email", true, false, false, Map.of(
        "x-queue-type", "quorum",                        // kept on several machines
        "x-delivery-limit", 3,                           // then set it aside
        "x-dead-letter-exchange", "",
        "x-dead-letter-routing-key", "email-set-aside"));
    channel.basicQos(1);                                 // one message at a time

    channel.basicConsume("email", false, (tag, message) -> {   // false: we confirm ourselves
        long id = message.getEnvelope().getDeliveryTag();
        try {
            sendEmail(OrderPlaced.parse(message.getBody()));
            channel.basicAck(id, false);                 // after the work, not before
        } catch (Exception e) {
            channel.basicNack(id, false, true);          // back into the queue
        }
    }, tag -> { });
}

// Publish and subscribe: the shop sends to an exchange, not to a queue.
void publish(Channel channel, OrderPlaced event) throws IOException {
    channel.basicPublish("orders", "", MessageProperties.PERSISTENT_BASIC, event.toBytes());
}`,
    notes: [
      { text: 'This is the Java client of <a href="https://www.rabbitmq.com/client-libraries/java-api-guide">RabbitMQ</a>. An exchange of the type <code>fanout</code> copies each message into all queues that are bound to it.' },
      { title: 'If the worker crashes', text: 'It needs no code. The connection breaks, and RabbitMQ gives all messages without a confirmation to somebody else.' },
      { title: 'More workers', text: 'Start the same program three times. There is nothing to configure.' },
      { title: 'One at a time', text: 'Without <code>basicQos</code>, one worker could grab hundreds of messages while the others have nothing to do.' },
    ],
  },
  points: [
    ['The queue takes the shock', 'A rush makes the queue longer and the emails later. It does not make the shop slower.'],
    ['Confirm after the work', 'Then a crash loses nothing. The price is that a message can come twice, so be ready for it.'],
    ['The sender does not care', 'A new reader needs no change in the shop. That is what makes systems with events easy to extend.'],
  ],
  challenge: {
    question: 'Start a rush with one worker and wait until the queue is long. Then go back to the normal number of orders, still with one worker. Does the queue disappear quickly? What would help?',
    answer: 'It gets shorter only slowly, because the worker is busy with new messages most of the time. It needs spare time to catch up. More workers for a while are the answer, and with a queue you can add them at any moment.',
  },
  sources: [
    ['Messaging', 'https://microservices.io/patterns/communication-style/messaging.html', 'Chris Richardson'],
    ['Quorum queues', 'https://www.rabbitmq.com/docs/quorum-queues', 'RabbitMQ'],
    ['Avoiding insurmountable queue backlogs', 'https://aws.amazon.com/builders-library/avoiding-insurmountable-queue-backlogs/', 'Amazon Builders’ Library'],
  ],
};
