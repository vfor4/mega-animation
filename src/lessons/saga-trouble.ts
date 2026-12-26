import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

const EVERY = 330; // The leader crashes this often,
const REST = 75; // and needs this long to start again.

function build(start: Record<string, string>): World {
  const w = new World({ hop: 13, stations: { orders: { slots: 6, line: 6 }, pay: { slots: 3 }, stock: { slots: 3 } }, start: { ...start, up: true, clean: 0, stuck: 0, double: 0 } });
  let n = 0;
  w.run((function* (): Proc {
    for (;;) {
      yield* w.until('crash', (v) => v === 'yes');
      yield* w.wait(40);
      if (w.get('crash') !== 'yes') continue;
      w.put('up', false);
      yield* w.wait(REST);
      w.put('up', true);
      yield* w.wait(EVERY - REST);
    }
  })());
  /** The leader has to be there for each step. False if it has forgotten this order. */
  function* leader(m: Req): Proc<boolean> {
    yield* m.work(3, 'is with the leader, which decides what comes next');
    if (w.get('up')) return true;
    if (w.get('log') === 'memory') { m.fail(); yield* m.work(8, 'is forgotten: the leader crashed and only had it in memory'); m.move(8, 'stuck'); w.add('stuck'); return false; }
    yield* m.idle(w.until('up', Boolean), 'waits: the leader has crashed, but the order is in its log');
    yield* m.work(4, 'goes on: the leader has read its log');
    m.move(7);
    return true;
  }
  const saga = (noBook: boolean, id: number) => function* (m: Req): Proc {
    if (!(yield* leader(m))) return;
    yield* m.go('pay', 'is sent to Payment: please take the money');
    yield* m.in('pay', () => m.work(12, 'is being handled: Payment takes the money'));
    m.answer();
    yield* m.go('orders', 'reports that the money is taken');
    if (!(yield* leader(m))) return;
    m.move(1);
    m.again();
    yield* m.go('stock', 'is sent to Stock: please keep one book');
    yield* m.in('stock', () => m.work(12, noBook ? 'is refused: there is no book left' : 'is being handled: Stock keeps one book'));
    if (!noBook) { m.answer(); yield* m.go('orders', 'reports that a book is kept'); if (!(yield* leader(m))) return; m.move(2, 'done'); w.add('clean'); return; }
    m.fail();
    yield* m.go('orders', 'comes back with a no from Stock');
    if (!(yield* leader(m))) return;
    m.move(3, 'undo');
    for (let tries = 1; ; tries++) {
      m.again();
      yield* m.go('pay', tries === 1 ? 'goes back to Payment: please return the money' : `asks Payment again to return the money, try ${tries}`);
      const how = w.get('refund');
      // Sometimes the money is back, but the answer gets lost. The next try must not return it twice.
      const lostAnswer = how === 'shaky' && tries === 1 && id % 4 === 2;
      const fails = how === 'shaky' && tries < 3 && !lostAnswer;
      yield* m.in('pay', () => m.work(10, m.data.back ? (w.get('same') === 'key' ? 'is known already: this money is back, so nothing happens' : 'is a problem: the money is returned a second time') : fails ? 'fails: Payment cannot return the money right now' : 'is being undone: Payment returns the money'));
      if (!fails) { if (m.data.back) { if (w.get('same') === 'key') m.move(9); else w.add('double'); } m.data.back = true; }
      if (fails || lostAnswer) m.fail(); else m.quick();
      yield* m.go('orders', fails ? 'comes back: the undo step has failed' : lostAnswer ? 'has returned the money, but the answer gets lost' : 'reports that the money is back');
      if (!(yield* leader(m))) return;
      if (!fails && !lostAnswer) { m.move(4, 'cancelled'); w.add('clean'); return; }
      if (w.get('again') === 'no') { m.move(6, 'stuck'); w.add('stuck'); return; }
      m.move(5);
      yield* m.pause(14 * tries, 'waits a little before the next try');
    }
  };
  w.traffic(() => 0.019, function* (r) {
    const id = n++;
    yield* r.go('orders', 'brings a new order');
    yield* r.in('orders', function* () {
      yield* r.work(5, 'is saved by Orders as “pending”');
      r.state('run');
      r.send('saga', saga(id % 3 !== 0, id), { shape: 'page' });
      r.answer();
    });
    yield* r.go('u', 'tells the user: we have your order');
  }, { from: 'u' });
  return w;
}

const count = (key: string) => (s: Snap) => `${s.v(key)}`;
const open = (s: Snap) => s.w.reqs.filter((r) => r.kind === 'saga' && r.t0 <= s.t && (r.end === null || r.end > s.t)).length;

export const sagaTrouble: Lesson = {
  id: 'saga-trouble',
  title: 'When a saga goes wrong',
  heading: 'When a saga goes wrong',
  idea: 'An undo step can fail, an answer can get lost, and the leader can crash in the middle. A saga is only useful if every order still comes to a clean end.',
  follow: 'Yellow order',
  start: { refund: 'ok', again: 'no', same: 'no', crash: 'no', log: 'memory' },
  build,
  map: {
    label: 'Animated map. Orders leads each order through Payment and Stock. Most orders find no book, so the money has to go back.',
    height: [350, 560],
    nodes: [
      users([0.04, 165], [0.5, 30]),
      { id: 'orders', kind: 'panel', name: 'Orders, the leader', slots: 6, rows: 1, hw: 66, wide: [0.44, 165], tall: [0.5, 195], label: ['below', 'below'], text: (s) => [s.v('log') === 'saved' ? `${open(s)} in the log` : `${open(s)} in memory`], bad: (s) => !s.v('up') && '=The leader crashed' },
      { id: 'pay', kind: 'panel', name: 'Payment', slots: 3, wide: [1, 65], tall: [0.18, 450], note: (s) => (s.v('same') === 'key' ? 'knows the numbers' : undefined), bad: (s) => s.v('refund') === 'shaky' && 'shaky' },
      { id: 'stock', kind: 'panel', name: 'Stock', slots: 3, wide: [1, 260], tall: [0.82, 450], note: () => 'hardly any books' },
    ],
    roads: [{ a: 'u', b: 'orders' }, { a: 'orders', b: 'pay', out: [-18, -30], stub: 90 }, { a: 'orders', b: 'stock', out: [18, 30], stub: 90 }],
  },
  trail: {
    label: 'Time trail of the same orders. One row for users, Orders, Payment and Stock.',
    rows: [userRow(), { id: 'orders', name: 'Orders (leader)', short: 'Orders', slots: 6, band: { key: 'up', show: (v) => (v ? null : { word: 'crashed', tone: 'bad' }) } }, { id: 'pay', name: 'Payment', slots: 3 }, { id: 'stock', name: 'Stock', slots: 3 }],
    span: [600, 300],
  },
  figures: [{ name: 'Orders with a clean end', value: count('clean') }, { name: 'Stuck orders', value: count('stuck') }, { name: 'Money returned twice', value: count('double') }],
  steps: [
    { tab: 'It works', title: 'The undo step works', text: 'Two of three orders find no book, so the leader asks Payment to return the money. All of them end cleanly: either done or cancelled.', set: { refund: 'ok', again: 'no', same: 'no', crash: 'no', log: 'memory' } },
    { tab: 'Undo fails', title: 'The undo step fails', text: 'Payment is shaky and cannot return the money right now. The leader has no plan for this, so the order is stuck: no book, no money, and nobody who cares.', set: { refund: 'shaky' } },
    { tab: 'Try again', title: 'Try again until it works', text: 'An undo step must not be given up. The leader waits a little and asks again. But sometimes the money was already returned and only the answer got lost, so it is returned twice.', set: { again: 'yes' } },
    { tab: 'Same number', title: 'Make each step safe to repeat', text: 'The leader now sends the same number with each try. Payment remembers the numbers and does nothing when it sees one again. Trying again costs nothing now.', set: { same: 'key' } },
    { tab: 'Leader crashes', title: 'The leader crashes and forgets', text: 'It knew all open orders, but only in memory. After the restart it starts with an empty list. All orders that were on their way are stuck.', set: { crash: 'yes' } },
    { tab: 'Write it down', title: 'Write down every step', text: 'Now the leader saves each step in its database before it goes on. After a crash it reads the list, and continues every order from where it was.', set: { log: 'saved' } },
  ],
  controls: [
    { key: 'refund', name: 'Returning money', options: [['ok', 'Works'], ['shaky', 'Often fails']] },
    { key: 'again', name: 'Try again', options: [['no', 'No'], ['yes', 'Yes']] },
    { key: 'same', name: 'Same number', options: [['no', 'No'], ['key', 'Yes']] },
    { key: 'crash', name: 'Leader', options: [['no', 'Runs'], ['yes', 'Crashes']] },
    { key: 'log', name: 'It remembers', options: [['memory', 'In memory'], ['saved', 'In a log']] },
  ],
  key: [['ring', 'order'], ['page', 'step to do'], ['pagefull', 'step done'], ['quick', 'step undone'], ['fail', 'a no, or trouble']],
  states: {
    title: 'Three kinds of steps',
    text: 'Sort the steps before you write any code. <strong>There is one point after which the saga only goes forward</strong>.',
    cards: [
      { title: 'Can be undone', drawing: ink.box(8, 16, 46, 32) + ink.path('M54 26h76M122 18l8 8-8 8') + ink.path('M130 42H64M72 34l-8 8 8 8', ink.dash), text: 'Keep a book, take the money. These come first. If something fails later, their undo steps run.' },
      { title: 'The point of no return', drawing: ink.path('M4 32h142') + ink.path('M75 6v52', ink.red) + ink.node(75, 32, 7), text: 'The one step that decides, for example when the truck leaves. Before it you can go back, after it you can’t.' },
      { title: 'Can be repeated', drawing: ink.path('M75 8a24 24 0 1 1-24 24M51 32l-9-9M51 32l9-9'), text: 'Send the email, write the invoice. These come last. They are tried again until they work, so they never need an undo.' },
    ],
  },
  flow: {
    title: 'How each order comes to an end',
    text: 'The yellow box shows the state of the <strong>yellow order</strong>. A good saga has no way into the box “stuck”.',
    label: 'Live state diagram with the states running, undoing, done, cancelled and stuck, and nine numbered moves.',
    height: 480,
    hero: true,
    boxes: {
      run: { name: 'Running', at: [0, 160] },
      undo: { name: 'Undoing', at: [1, 160] },
      done: { name: 'Done', at: [0, 400], sub: () => ({ text: 'a clean end' }) },
      cancelled: { name: 'Cancelled', at: [1, 400], sub: () => ({ text: 'a clean end' }) },
      stuck: { name: 'Stuck', at: [0.5, 290], sub: () => ({ text: 'needs a human' }) },
    },
    arrows: [
      { from: ['run', 't', -0.7], to: ['run', 't', -0.35], label: 'step done' },
      { from: ['run', 'b', -0.4], to: ['done', 't', -0.4], label: 'all done', words: [18, 0], at: 0.8 },
      { from: ['run', 'r'], to: ['undo', 'l'], label: 'a step says no' },
      { from: ['undo', 'b', 0.4], to: ['cancelled', 't', 0.4], label: 'undone', words: [-18, 0], at: 0.8 },
      { from: ['undo', 't', -0.7], to: ['undo', 't', -0.35], label: 'try again' },
      { from: ['undo', 'b', -0.4], to: ['stuck', 'r'], label: 'given up', words: [12, 20, 'left'] },
      { from: ['run', 't', 0.35], to: ['run', 't', 0.7], label: 'read the log' },
      { from: ['run', 'b', 0.4], to: ['stuck', 'l'], label: 'forgotten', words: [-12, 20, 'right'] },
      { from: ['undo', 't', 0.35], to: ['undo', 't', 0.7], label: 'known' },
    ],
    state: (s) => s.heroState(),
    live: (s) => (!s.v('up') ? 'The leader has crashed. Nobody takes care of the orders right now.' : ({ run: 'Running. The steps are done one after the other.', undo: 'Undoing. The money has to go back, however long it takes.', done: 'Done. All steps have worked.', cancelled: 'Cancelled. Everything was undone, so this is a clean end too.', stuck: 'Stuck. The money is gone, and nobody works on this order any more.' })[s.heroState() ?? ''] ?? 'The next order is on its way.'),
    controls: ['refund', 'crash', 'log'],
    needs: { again: 'yes', same: 'key' },
    moves: [
      { title: 'A step is done', text: 'The leader writes “payment done” into its log and only then starts the next step.', watch: [{}] },
      { title: 'All steps are done', text: 'The order is closed. The leader can remove it from the list of open orders.', watch: [{}] },
      { title: 'A step says no', text: 'A clear no, such as “no book left”, turns the saga around. No answer at all is different: ask again first, because the step may have worked.', watch: [{}] },
      { title: 'It is undone', text: 'All steps that were done are now undone, the last one first. This is a clean end.', watch: [{}] },
      { title: 'Try the undo again', text: 'An undo step may fail, but it may not be given up. Wait longer after each try, and tell a human when it takes too long.', watch: [{ refund: 'shaky', again: 'yes' }] },
      { title: 'Given up', text: 'One try and then nothing. You find such orders only when a customer calls.', watch: [{ refund: 'shaky' }] },
      { title: 'The leader reads its log', text: 'After the restart, it looks for all open orders and goes on. It may repeat the last step, because it does not know if that one had worked.', watch: [{ crash: 'yes', log: 'saved' }] },
      { title: 'Forgotten', text: 'The plan was only in memory, and the memory is gone. No error message appears anywhere.', watch: [{ crash: 'yes', log: 'memory' }] },
      { title: 'Payment knows it already', text: 'The money was returned, but the answer got lost. The second try has the same number, so Payment only says “done” again.', set: 'Often a header: <code>Idempotency-Key</code>', watch: [{ refund: 'shaky', again: 'yes', same: 'key' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Two orders, one last book', 'Two sagas can run at the same time. If both only look and see one book, both go on. So the first step must <strong>keep</strong> the book, not just count.'],
      ['Seeing the half-finished', 'Somebody reads the account while the money is out and will come back in a second. Show “pending”, and don’t use such data for decisions.'],
      ['When it never works', 'After an hour of tries, something is really broken. Put the order on a list for humans and send an alarm. That is not a failure, it is part of the plan.'],
      ['Two leaders at once', 'If a second leader starts while the first is only slow, both continue the same order. Steps that are safe to repeat protect you here too.'],
      ['A clear no, or silence', '“Not enough money” is an answer, so go back. A timeout is not an answer. If you undo a payment that is still running, it can arrive after its own undo.'],
      ['Test the bad days', 'Stop the leader in the middle of a test, on purpose, after each step. If all orders still end cleanly, the saga works.'],
    ],
  },
  code: {
    title: 'A leader that never forgets, in Java',
    java: `
enum State { RUNNING, UNDOING, DONE, CANCELLED }

/** Runs again and again. A crash in any line is fine. */
void advance(UUID sagaId) {
    var saga = log.load(sagaId);                          // state and number of steps done
    try {
        while (saga.state() == State.RUNNING) {
            if (saga.stepsDone() == steps.size()) { saga = log.save(saga.with(State.DONE)); break; }
            var step = steps.get(saga.stepsDone());
            step.action(sagaId + "-" + step.name());      // the same key for every try
            saga = log.save(saga.oneStepForward());
        }
    } catch (StepRefused no) {                            // a clear no, not a timeout
        saga = log.save(saga.with(State.UNDOING));
    }
    while (saga.state() == State.UNDOING) {
        if (saga.stepsDone() == 0) { saga = log.save(saga.with(State.CANCELLED)); break; }
        var step = steps.get(saga.stepsDone() - 1);       // the last one first
        step.undo(sagaId + "-undo-" + step.name());
        saga = log.save(saga.oneStepBack());
    }
}

@Scheduled(fixedDelay = 5_000)                            // also right after a restart
void continueOpenSagas() {
    for (var id : log.findOpen()) {
        try { advance(id); }
        catch (RuntimeException e) { alarm.after(3, id, e); }   // stays open, comes again
    }
}`,
    notes: [
      { text: 'All that the leader knows is in <code>log</code>, a table in its database. The methods <code>with</code>, <code>oneStepForward</code> and <code>oneStepBack</code> only make a changed copy.' },
      { title: 'What if it crashes after a step?', text: 'Then the step is done, but not in the log. After the restart it runs once more, with the same key. The service sees the key and does nothing.' },
      { title: 'Why “after 3”?', text: 'A single failure is normal and will be tried again. A human should only hear about it when it doesn’t get better.' },
    ],
  },
  points: [
    ['Undo steps must succeed', 'Try them again until they work, and call a human when it takes too long. Never just stop.'],
    ['Safe to repeat', 'Give every step a number that stays the same for all tries. Then “ask again” is always a good answer to silence.'],
    ['Write first, then act', 'What the leader knows must be in a database. After a crash it reads its list and goes on.'],
  ],
  challenge: {
    question: 'Let the leader crash and keep its list in a log, but switch “Same number” off. Let returning money often fail, and try again. Which figure still grows, although nothing gets stuck?',
    answer: '“Money returned twice”. A log makes sure that every order comes to an end. But when an answer gets lost, the leader asks once more, and without a number Payment cannot tell that it is the same request. You need both.',
  },
  sources: [
    ['Saga', 'https://microservices.io/patterns/data/saga.html', 'Chris Richardson'],
    ['Making retries safe with idempotent APIs', 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/', 'Amazon Builders’ Library'],
    ['Compensating transaction pattern', 'https://learn.microsoft.com/azure/architecture/patterns/compensating-transaction', 'Microsoft Azure Architecture Center'],
  ],
};
