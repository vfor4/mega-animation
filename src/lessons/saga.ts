import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

function build(start: Record<string, string>): World {
  const w = new World({ hop: 13, stations: { orders: { slots: 6, line: 6 }, pay: { slots: 3 }, stock: { slots: 3 }, ship: { slots: 3 } }, start: { ...start, confirmed: 0, cancelled: 0, stuck: 0 } });
  let n = 0;

  const work = (m: Req, at: string, ms: number, say: string) => m.in(at, () => m.work(ms, say));
  /** With a leader, every step goes out from Orders and comes back. Without one, each service tells the next. */
  const saga = (trouble: string) => function* (m: Req): Proc {
    const leads = w.get('leader') === 'orders';
    const home = function* (say: string): Proc { if (leads) yield* m.go('orders', say); };
    const no = trouble !== 'none';

    m.again();
    yield* m.go('pay', leads ? 'is sent to Payment: please take the money' : '“order placed”: Payment hears it');
    if (trouble === 'money') {
      yield* work(m, 'pay', 12, 'is refused: there is not enough money on the card');
      m.fail();
      yield* m.go('orders', 'comes back with a no from Payment');
      m.move(7, 'cancelled');
      w.add('cancelled');
      return;
    }
    yield* work(m, 'pay', 14, 'is being handled: Payment takes the money');
    m.answer();
    yield* home('reports that the money is taken');
    m.move(2, 'paid');

    m.again();
    yield* m.go('stock', leads ? 'is sent to Stock: please keep one book' : '“money taken”: Stock hears it');
    yield* work(m, 'stock', 14, no ? 'is refused: there is no book left' : 'is being handled: Stock keeps one book');
    if (no) {
      m.fail();
      if (w.get('undo') === 'none') { yield* m.go('orders', 'comes back with a no from Stock, but the money is gone'); m.move(8); w.add('stuck'); return; }
      yield* home('comes back with a no from Stock');
      m.move(5, 'undoing');
      m.again();
      yield* m.go('pay', leads ? 'goes back to Payment: please undo your step' : '“no book”: Payment hears it and knows what to do');
      yield* work(m, 'pay', 14, 'is being undone: Payment gives the money back');
      m.quick();
      yield* m.go('orders', 'reports that the money is back');
      m.move(6, 'cancelled');
      w.add('cancelled');
      return;
    }
    m.answer();
    yield* home('reports that a book is kept');
    m.move(3, 'kept');

    m.again();
    yield* m.go('ship', leads ? 'is sent to Delivery: please send it' : '“book kept”: Delivery hears it');
    yield* work(m, 'ship', 14, 'is being handled: Delivery plans the transport');
    m.answer();
    yield* m.go('orders', 'reports that everything is done');
    m.move(4, 'confirmed');
    w.add('confirmed');
  };
  w.traffic(() => 0.02, function* (r) {
    const trouble = n++ % 2 ? 'none' : w.get('trouble');
    yield* r.go('orders', 'brings a new order');
    yield* r.in('orders', function* () {
      yield* r.work(6, 'is saved by Orders as “pending”');
      r.move(1, 'pending');
      r.send('saga', saga(trouble), { shape: 'page' });
      r.answer();
    });
    yield* r.go('u', 'tells the user: we have your order, and we are working on it');
  }, { from: 'u' });
  return w;
}

const count = (key: string) => (s: Snap) => `${s.v(key)}`;

export const saga: Lesson = {
  id: 'saga',
  title: 'Saga',
  heading: 'How a saga works',
  idea: 'One order needs three services, and each has its own database. Nobody can save everything in one go. So each service does its own small step, and every step has an undo for the case that a later one fails.',
  follow: 'Yellow order',
  start: { trouble: 'none', undo: 'none', leader: 'orders' },
  build,
  map: {
    label: 'Animated map. Users send orders to Orders. Each order goes through Payment, Stock and Delivery, one after the other.',
    height: [420, 600],
    nodes: [
      users([0.04, 200], [0.5, 30]),
      { id: 'orders', kind: 'panel', name: 'Orders', slots: 6, wide: [0.42, 200], tall: [0.5, 175], label: ['below', 'left'] },
      { id: 'pay', kind: 'panel', name: 'Payment', slots: 3, wide: [1, 55], tall: [0.14, 480], note: () => 'takes the money' },
      { id: 'stock', kind: 'panel', name: 'Stock', slots: 3, wide: [1, 200], tall: [0.5, 480], note: () => 'keeps a book' },
      { id: 'ship', kind: 'panel', name: 'Delivery', slots: 3, wide: [1, 345], tall: [0.86, 480], note: () => 'sends it' },
    ],
    roads: [
      { a: 'u', b: 'orders' },
      { a: 'orders', b: 'pay', out: [-18, -22], stub: 90 }, { a: 'orders', b: 'stock', stub: 90, when: ['leader', 'orders'] }, { a: 'orders', b: 'ship', out: [18, 22], stub: 90 },
      { a: 'stock', b: 'orders', when: ['leader', 'none'] }, { a: 'pay', b: 'stock', when: ['leader', 'none'] }, { a: 'stock', b: 'ship', when: ['leader', 'none'] },
    ],
  },
  trail: {
    label: 'Time trail of the same orders. One row for users, Orders, Payment, Stock and Delivery.',
    rows: [userRow(), { id: 'orders', name: 'Orders', slots: 6 }, { id: 'pay', name: 'Payment', slots: 3 }, { id: 'stock', name: 'Stock', slots: 3 }, { id: 'ship', name: 'Delivery', slots: 3 }],
    span: [600, 300],
  },
  figures: [{ name: 'Orders confirmed', value: count('confirmed') }, { name: 'Cancelled, money back', value: count('cancelled') }, { name: 'Money taken, but no book', value: count('stuck') }],
  steps: [
    { tab: 'Step by step', title: 'One order, three small steps', text: 'Orders saves the order as “pending” and answers the user. Then it asks Payment, Stock and Delivery, one after the other. Each one saves its part in its own database.', set: { trouble: 'none', undo: 'none', leader: 'orders' } },
    { tab: 'It gets stuck', title: 'What if there is no book left?', text: 'For every second order, Stock says no. But Payment has already taken the money, and no database can take that step back by itself. The customer has paid for nothing.', set: { trouble: 'book' } },
    { tab: 'Undo', title: 'Every step gets an undo step', text: 'When Stock says no, Orders asks Payment to give the money back. Then the order is cancelled. It is not as if nothing had happened, but in the end everything is right.', set: { undo: 'on' } },
    { tab: 'No leader', title: 'It also works without a leader', text: 'Now nobody is in charge. Each service tells what it has done, and the next one listens. “No book” is also such a message, and Payment knows what to do when it hears it.', set: { leader: 'none' } },
  ],
  controls: [
    { key: 'trouble', name: 'Every second order', options: [['none', 'Works'], ['money', 'No money'], ['book', 'No book']] },
    { key: 'undo', name: 'Undo steps', options: [['none', 'None'], ['on', 'Ready']] },
    { key: 'leader', name: 'Who leads', options: [['orders', 'Orders'], ['none', 'Nobody']] },
  ],
  key: [['ring', 'order'], ['page', 'step to do'], ['pagefull', 'step done'], ['quick', 'step undone'], ['fail', 'a no']],
  states: {
    title: 'The words of a saga',
    text: 'In one database, you can undo everything until the end. In a saga, each step is saved for good. <strong>An undo step is a new step</strong>, not a delete.',
    cards: [
      { title: 'Step', drawing: ink.box(4, 18, 38, 28) + ink.path('M42 32h14') + ink.box(56, 18, 38, 28) + ink.path('M94 32h14') + ink.box(108, 18, 38, 28), text: 'One service does one thing and saves it in its own database. Others can see it from then on.' },
      { title: 'Undo step', drawing: ink.box(56, 18, 38, 28) + ink.path('M56 32H12M20 24l-8 8 8 8') + ink.bad(126), text: 'It turns the result around: give the money back, put the book back. The bank statement shows both lines.' },
      { title: 'Leader', drawing: ink.node(24, 32, 9) + ink.path('M33 32h30M63 32l50-22M63 32h50M63 32l50 22') + ink.ring(120, 10) + ink.ring(120, 32) + ink.ring(120, 54), text: 'One service can know the whole plan and ask the others (orchestration). Or each reacts to the news of the others (choreography).' },
    ],
  },
  flow: {
    title: 'The states of an order',
    text: 'The yellow box shows the state of the <strong>yellow order</strong>. The upper row is the good way, and the lower row brings it to a clean end.',
    label: 'Live state diagram of an order with the states pending, paid, reserved, confirmed, undoing and cancelled, and eight numbered moves.',
    height: 440,
    hero: true,
    boxes: {
      pending: { name: 'Pending', at: [0, 150] },
      paid: { name: 'Paid', at: [0.5, 150] },
      kept: { name: 'Reserved', at: [1, 150], sub: () => ({ text: 'a book is kept' }) },
      cancelled: { name: 'Cancelled', at: [0, 350], sub: () => ({ text: 'nothing is owed' }) },
      undoing: { name: 'Undoing', at: [0.5, 350] },
      confirmed: { name: 'Confirmed', at: [1, 350], sub: () => ({ text: 'all steps done' }) },
    },
    arrows: [
      { to: ['pending', 't'], label: 'new order', words: [18, 0] },
      { from: ['pending', 'r'], to: ['paid', 'l'], label: 'money' },
      { from: ['paid', 'r'], to: ['kept', 'l'], label: 'book' },
      { from: ['kept', 'b'], to: ['confirmed', 't'], label: 'delivery', words: [-18, 0] },
      { from: ['paid', 'b'], to: ['undoing', 't'], label: 'no book', words: [18, 0] },
      { from: ['undoing', 'l'], to: ['cancelled', 'r'], label: 'undone' },
      { from: ['pending', 'b'], to: ['cancelled', 't'], label: 'no money', words: [18, 0] },
      { from: ['paid', 't', -0.25], to: ['paid', 't', 0.25], label: 'stuck' },
    ],
    state: (s) => s.heroState(),
    live: (s) => ({ pending: 'Pending. The order is saved, and Payment is asked for the money.', paid: 'Paid. The money is taken, but nobody has a book for this order yet.', kept: 'Reserved. A book is kept, and Delivery is the last step.', confirmed: 'Confirmed. All three services have done their step.', undoing: 'Undoing. There is no book, so the money goes back.', cancelled: 'Cancelled. The customer owes nothing and gets nothing.' })[s.heroState() ?? ''] ?? 'The next order is on its way.',
    controls: ['trouble', 'leader'],
    needs: { undo: 'on' },
    moves: [
      { title: 'A new order', text: 'It is saved as “pending”, so that everybody can see that it is not finished. The user gets an answer at once.', watch: [{}] },
      { title: 'The money is taken', text: 'Payment saves this in its own database. It is done for good, even if everything else fails.', watch: [{}] },
      { title: 'A book is kept', text: 'Stock does not give it away, it only keeps it for this order. This is easy to undo, so it is a good early step.', watch: [{}] },
      { title: 'The order is confirmed', text: 'All steps are done. Now the shop can send the friendly email. An email cannot be undone, so it comes last.', watch: [{}] },
      { title: 'There is no book', text: 'A step fails, so the saga turns around. From now on, only undo steps run, for all steps that were done before.', watch: [{ undo: 'on', trouble: 'book' }] },
      { title: 'It is undone', text: 'The money is back. Undo steps must always work in the end. If one fails, it is tried again and again.', watch: [{ undo: 'on', trouble: 'book' }] },
      { title: 'There is no money', text: 'The very first step fails. Nothing was done before it, so there is nothing to undo.', watch: [{ undo: 'on', trouble: 'money' }] },
      { title: 'Stuck without an undo', text: 'The order stays “paid” forever. Somebody has to find it and repair it by hand. This is what you get when you forget the bad cases.', watch: [{ undo: 'none', trouble: 'book' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Others can see the middle', 'While the order is “paid”, the money is gone and the order is not confirmed. A database would hide this moment. In a saga, you give it a name and show it.'],
      ['Choose a clever order', 'First the steps that often fail and are easy to undo. Last the ones that cannot be undone. Asking Stock before Payment would be better here, but then the undo is harder to see.'],
      ['Leader or no leader?', 'Without a leader, two or three services are easy to connect. With five, nobody knows the whole plan any more, and a leader is easier to read and to change.'],
      ['The leader must not forget', 'If it crashes in the middle, it has to know where each order was. <a href="#/saga-trouble">When a saga goes wrong</a> shows how.'],
      ['Messages in between', 'In real systems, the steps travel as messages through queues, each with its own <a href="#/outbox">outbox</a>. This is left out here.'],
      ['The best saga is none', 'If two things must always change together, maybe they belong into the same service. Check this first.'],
    ],
  },
  code: {
    title: 'A small leader in Java',
    java: `
record Step(String name, Consumer<Order> action, Consumer<Order> undo) {}

class OrderSaga {
    private final List<Step> steps = List.of(
        new Step("payment",  order -> payment.charge(order),   order -> payment.refund(order)),
        new Step("stock",    order -> stock.reserve(order),    order -> stock.release(order)),
        new Step("delivery", order -> delivery.plan(order),    order -> delivery.cancel(order)));

    void run(Order order) {
        var done = new ArrayDeque<Step>();
        orders.setState(order, "PENDING");
        try {
            for (var step : steps) {
                step.action().accept(order);
                done.push(step);                    // remember it for the way back
            }
            orders.setState(order, "CONFIRMED");
        } catch (StepRefused e) {
            orders.setState(order, "UNDOING");
            while (!done.isEmpty()) {
                done.pop().undo().accept(order);    // the last one first
            }
            orders.setState(order, "CANCELLED");
        }
    }
}`,
    notes: [
      { text: 'This is the idea of a leader in plain Java, without any library. Each step brings its own undo.' },
      { title: 'It is not safe yet', text: 'The list <code>done</code> lives in memory. If the program stops in the middle, nobody finishes the order. The next lesson fixes this.' },
      { title: 'Finished tools', text: '<a href="https://docs.temporal.io/">Temporal</a>, Camunda and AWS Step Functions run such steps for you and remember how far each one is.' },
    ],
  },
  points: [
    ['Small steps, each one saved', 'There is no big “save all” across services. Every service saves its own part, and then the next one starts.'],
    ['Undo, not delete', 'An undo step is a new action, such as giving money back. For a while others can see the half-finished order, so call it pending.'],
    ['With or without a leader', 'With a leader the plan is in one place. Without one the services know less about each other. For long chains a leader is easier to follow.'],
  ],
  challenge: {
    question: 'A saga has four steps: take the money, keep a book, print a label, send an email to the customer. Which one should come last, and why? Which one would you do first?',
    answer: 'The email comes last, because nobody can undo it. Keeping the book is a good first step: it fails often, and putting it back is free. Taking money is more delicate, because a refund takes days and can cost a fee.',
  },
  sources: [
    ['Saga', 'https://microservices.io/patterns/data/saga.html', 'Chris Richardson'],
    ['Saga pattern', 'https://learn.microsoft.com/azure/architecture/patterns/saga', 'Microsoft Azure Architecture Center'],
    ['Compensating transaction pattern', 'https://learn.microsoft.com/azure/architecture/patterns/compensating-transaction', 'Microsoft Azure Architecture Center'],
  ],
};
