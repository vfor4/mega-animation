import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, trouble, troubleBand, userRow, users } from './parts';

const WORDS = { slow: 'slow', down: 'down' };

function build(start: Record<string, string>): World {
  const w = new World({ hop: 12, stations: { orders: { slots: 8, line: 6 }, bill: { slots: 4 }, mail: { slots: 4 } }, start: { ...start } });
  const NAME: Record<string, string> = { bill: 'Invoices', mail: 'Email' };
  const time = (at: string) => (at === 'mail' && w.get('mail') === 'slow' ? 130 : (at === 'mail' ? 36 : 20) + 6 * w.rnd());
  w.on('mail', (v) => w.resize('mail', v === 'down' ? 0 : 4));

  /** Asks a service and waits for the answer. */
  function* ask(r: Req, at: string): Proc {
    yield* r.go(at, `asks ${NAME[at]} and waits`);
    if (at === 'mail' && w.get('mail') === 'down') r.fail('came back with an error');
    else { yield* r.in(at, () => r.work(time(at), [`is being handled by ${NAME[at]}`, 40, `is stuck at ${NAME[at]}, and the user is waiting`])); r.answer(); }
    yield* r.go('orders', r.look === 'fail' ? `failed, because ${NAME[at]} is down` : `is done at ${NAME[at]}`);
  }
  /** Leaves a message, which is handled when there is time. */
  const task = (at: string, last: () => boolean) => function* (r: Req): Proc {
    yield* r.go('q', `goes into the queue as a task for ${NAME[at]}`);
    if (at === 'mail' && w.get('mail') === 'down') r.move(6);
    yield* r.in(at, function* () { yield* r.go(at, `is a task on its way to ${NAME[at]}`); yield* r.work(time(at), `is being handled by ${NAME[at]}, while the user does something else`); }, { queue: 'q', say: `waits in the queue until ${NAME[at]} has time` });
    if (last()) r.move(7, 'done'); else r.move(5);
  };
  w.traffic(() => 0.036, function* (r) {
    r.state('new');
    yield* r.go('orders', 'brings a new order');
    const served = yield* r.in('orders', function* () {
      yield* r.work(8, 'is being saved by Orders');
      const mode = w.get('mode');
      if (mode === 'later') {
        r.move(4, 'later');
        let open = 2;
        for (const at of ['bill', 'mail']) r.send(at, task(at, () => --open === 0), { shape: 'page' });
        r.answer();
        return;
      }
      r.move(1, 'wait');
      if (mode === 'one') { for (const at of ['bill', 'mail']) { r.again(); yield* ask(r, at); if (r.look === 'fail') break; } }
      else { const both = ['bill', 'mail'].map((at) => r.send(at, (c) => ask(c, at))); yield* r.idle(w.all(both), 'waits for both answers'); if (both.some((b) => b.look === 'fail')) r.fail('came back with an error'); else r.answer(); }
      if (r.look === 'fail') r.move(3, 'fail'); else r.move(2, 'done');
      yield* r.work(4, r.look === 'fail' ? 'has failed' : 'is complete');
    }, { say: 'is waiting in line at Orders' });
    if (!served) { r.fail('was refused, because all places at Orders are taken'); r.move(3, 'fail'); }
    r.data.answer = w.now + w.hop - r.t0;
    if (r.look !== 'fail') r.done = `was answered after ${Math.round(r.data.answer)} ms, and everything is done`;
    yield* r.go('u', r.look === 'fail' ? 'is on its way back with an error' : w.get('mode') === 'later' ? 'is accepted, and the user can go on' : 'has its answer and is on its way back');
  }, { from: 'u' });
  return w;
}

export const waiting: Lesson = {
  id: 'waiting',
  title: 'Waiting for each other',
  heading: 'Why services should not wait for each other',
  idea: 'If a service must wait for others before it can answer, it is only as fast and as reliable as all of them together. Often it can answer first and let the others finish later.',
  follow: 'Yellow order',
  start: { mode: 'one', mail: 'ok' },
  build,
  map: {
    label: 'Animated map. Users send orders to the Orders service, which needs Invoices and Email, directly or through a queue.',
    height: [370, 590],
    nodes: [
      users([0.04, 185], [0.5, 30]),
      { id: 'orders', kind: 'panel', name: 'Orders', slots: 8, cols: 4, wide: [0.36, 185], tall: [0.5, 180], label: ['below', 'left'] },
      { id: 'q', kind: 'queue', name: 'Queue', wide: [0.68, 185], tall: [0.5, 340], when: ['mode', 'later'], label: ['below', 'right'] },
      { id: 'bill', kind: 'panel', name: 'Invoices', slots: 4, wide: [1, 65], tall: [0.16, 500] },
      { id: 'mail', kind: 'panel', name: 'Email', slots: 4, wide: [1, 290], tall: [0.84, 500], bad: trouble('mail', WORDS) },
    ],
    roads: [
      { a: 'u', b: 'orders', stub: 70 },
      { a: 'orders', b: 'bill', out: [-18, -26], stub: 40, when: ['mode', 'one', 'both'] }, { a: 'orders', b: 'mail', out: [18, 26], stub: 40, when: ['mode', 'one', 'both'] },
      { a: 'orders', b: 'q' }, { a: 'q', b: 'bill', out: [-3, -30], stub: 30 }, { a: 'q', b: 'mail', out: [3, 30], stub: 30 },
    ],
  },
  trail: {
    label: 'Time trail of the same orders. One row for users, Orders, the queue, Invoices and Email.',
    rows: [userRow(), { id: 'orders', name: 'Orders', slots: 8, line: true }, { id: 'q', name: 'Queue', line: true }, { id: 'bill', name: 'Invoices', slots: 4 }, { id: 'mail', name: 'Email', slots: 4, band: troubleBand('mail', WORDS) }],
  },
  figures: [
    { name: 'Until the user has an answer', value: (s) => s.time('request', 400) },
    { name: 'Orders accepted', value: (s) => s.good('request', 400) },
    { name: 'Tasks for later', value: (s) => `${s.waiting('q')}` },
  ],
  steps: [
    { tab: 'One by one', title: 'Ask one after the other', text: 'For each order, Orders asks Invoices, waits, asks Email, and waits again. The user sees nothing until everything is done. All the times add up.', set: { mode: 'one', mail: 'ok' } },
    { tab: 'Together', title: 'Ask both at the same time', text: 'Invoices and Email don’t need each other, so Orders asks them together. Now the user waits only for the slower one.', set: { mode: 'both' } },
    { tab: 'Email is slow', title: 'One slow service makes everybody slow', text: 'Only Email has a problem. But every order waits for it, so every user waits too, and the places at Orders fill up.', set: { mail: 'slow' } },
    { tab: 'Email is down', title: 'One broken service stops all orders', text: 'The order is saved and the invoice is ready, but the user gets an error, because of an email. That is a bad reason to lose a customer.', set: { mail: 'down' } },
    { tab: 'Answer first', title: 'Say “accepted”, and finish later', text: 'Orders saves the order, puts two tasks into a queue and answers at once. Email is still down, but the users don’t notice. Its tasks just wait.', set: { mode: 'later' } },
    { tab: 'Email is back', title: 'The tasks are done one by one', text: 'Email works again and takes its tasks from the queue. Nothing was lost, and nobody had to send an order twice.', set: { mail: 'ok' } },
  ],
  controls: [
    { key: 'mode', name: 'Orders', options: [['one', 'One by one'], ['both', 'Together'], ['later', 'Answers first']] },
    { key: 'mail', name: 'Email service', options: [['ok', 'Healthy'], ['slow', 'Slow'], ['down', 'Down']] },
  ],
  key: [['ring', 'request'], ['full', 'answer'], ['page', 'task for later'], ['fail', 'failed']],
  states: {
    title: 'Three ways to use another service',
    text: 'Ask one question for each call: <strong>does the user need this result now?</strong> The price is needed now. The email is not.',
    cards: [
      { title: 'One by one', drawing: ink.path('M4 14h44M52 32h44M100 50h46') + ink.path('M50 8v12M98 26v12', 'stroke-width="2"'), text: 'Needed when the second call uses the answer of the first. The user waits for the sum of all times.' },
      { title: 'At the same time', drawing: ink.path('M4 14h60M4 32h96M4 50h44') + ink.path('M104 6v52', 'stroke-width="2"'), text: 'For calls that don’t need each other. The user waits for the slowest one. All of them must still work.' },
      { title: 'Later', drawing: ink.path('M4 14h30') + ink.path('M38 6v16', 'stroke-width="2"') + ink.path('M50 32h50M76 50h66', ink.dash), text: 'The answer means “I have it, and I will do it”. The user waits only until the order is safely saved.' },
    ],
  },
  flow: {
    title: 'The life of one order',
    text: 'The yellow box shows the state of the <strong>yellow order</strong>. Compare the short way through “user waits” with the way through “accepted”.',
    label: 'Live state diagram of an order with the states new, user waits, accepted, finished and failed, and seven numbered moves.',
    height: 440,
    hero: true,
    boxes: {
      new: { name: 'New', at: [0, 225] },
      wait: { name: 'User waits', at: [0.5, 75], sub: () => ({ text: 'for all services' }) },
      later: { name: 'Accepted', at: [0.5, 335], sub: () => ({ text: 'user can go on' }) },
      done: { name: 'Finished', at: [1, 225] },
      fail: { name: 'Failed', at: [1, 75], sub: () => ({ text: 'user gets an error' }) },
    },
    arrows: [
      { from: ['new', 't'], to: ['wait', 'l'], label: 'ask the others', words: [-16, -8] },
      { from: ['wait', 'b', 0.3], to: ['done', 'l', -0.4], label: 'all have answered', words: [-18, 6], at: [0.45, 0.45] },
      { from: ['wait', 'r'], to: ['fail', 'l'], label: 'one fails' },
      { from: ['new', 'b'], to: ['later', 'l'], label: 'answer first', words: [-16, 8] },
      { from: ['later', 'b', -0.65], to: ['later', 'b', -0.25], label: 'one task done', words: [-18, 0], reach: 45 },
      { from: ['later', 'b', 0.25], to: ['later', 'b', 0.65], label: 'a task must wait', words: [18, 0], reach: 45 },
      { from: ['later', 'r'], to: ['done', 'b'], label: 'all tasks done', words: [18, 8] },
    ],
    state: (s) => s.heroState(),
    live: (s) => ({ new: 'The order is on its way to Orders.', wait: 'Orders is waiting for the others, and so is the user.', later: 'The user has an answer. The tasks are done when the services have time.', done: 'Invoice and email are done.', fail: 'The order failed, and the user has to try again.' })[s.heroState() ?? 'new']!,
    controls: ['mode', 'mail'],
    moves: [
      { title: 'Ask the others', text: 'The user’s request stays open while Orders waits. It also keeps a place in Orders for all that time.', watch: [{ mode: 'both' }] },
      { title: 'All have answered', text: 'Everything went well. The user gets one answer for everything, and it is complete.', watch: [{ mode: 'both' }] },
      { title: 'One fails', text: 'If three services each work 99% of the time and all must answer, only about 97% of the orders work.', watch: [{ mode: 'both', mail: 'down' }] },
      { title: 'Answer first', text: 'The order and its tasks are saved safely, and only then the user hears “accepted”. That is a promise, so nothing may get lost after it.', set: 'HTTP: <code>202 Accepted</code>', watch: [{ mode: 'later' }] },
      { title: 'One task is done', text: 'The services work at their own speed. A busy hour makes the queue longer, but nobody gets an error.', watch: [{ mode: 'later' }] },
      { title: 'A task must wait', text: 'Email is down, so its task stays in the queue. The invoice is made in the meantime.', watch: [{ mode: 'later', mail: 'down' }] },
      { title: 'All tasks are done', text: 'If the user wants to know, tell them: with a page that shows the state of the order, or with a message.', watch: [{ mode: 'later' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Some things must be now', '“Is this seat free?” or “is the password right?” need an answer before you go on. For them, use a call with a timeout and maybe a <a href="#/circuit-breaker">circuit breaker</a>.'],
      ['“Accepted” can still go wrong', 'What if the card is declined an hour later? You must tell the user and undo what was done. That is what a <a href="#/saga">saga</a> is for.'],
      ['How does the user find out?', 'The answer contains a link to the state of the order. The app asks again after a while, or the server sends a message when it is done.'],
      ['Don’t lose the task', 'Between “order saved” and “task sent” the program can crash. The lesson <a href="#/outbox">No lost messages</a> closes this gap.'],
      ['A thread in the background is not enough', 'If you only start a thread for the email, the task is gone when the program restarts. A queue keeps it on disk.'],
      ['Chains are the worst', 'If A waits for B, B for C and C for D, one slow service at the end stops all four. Keep chains short.'],
    ],
  },
  code: {
    title: 'Answer first in Java',
    java: `
// One by one, or together: the user waits for both.
Confirmation placeAndWait(Order order) {
    orders.save(order);
    var invoice = CompletableFuture.supplyAsync(() -> invoices.create(order));
    var email = CompletableFuture.supplyAsync(() -> mail.send(order));
    return new Confirmation(invoice.join(), email.join());   // fails if one of them fails
}

// Answer first: the user waits only until the order is saved.
@PostMapping("/orders")
ResponseEntity<Void> place(@RequestBody Order order) {
    service.saveWithTasks(order);                            // order and tasks in one step
    return ResponseEntity.accepted()                         // 202, not 200
        .location(URI.create("/orders/" + order.id()))       // ask here how it is going
        .build();
}

@RabbitListener(queues = "email-tasks")
void sendEmail(OrderPlaced event) {                          // runs when there is time
    mail.send(event.orderId());
}`,
    notes: [
      { text: 'The first method is fine if the user needs both results. For an invoice and an email, the second one is better.' },
      { title: 'Why 202?', text: '<code>200 OK</code> says that it is done. <code>202 Accepted</code> says that it will be done. Clients can tell the difference.' },
      { title: 'If a task fails', text: 'The listener throws an exception, and the message is delivered again. So the task must be safe to do twice.' },
    ],
  },
  points: [
    ['Every call can fail', 'The more services must answer before you can, the more often you have no answer. Count them.'],
    ['Ask at the same time', 'If two questions do not depend on each other, ask them together. You wait only for the slower one.'],
    ['Answer first if you can', 'Say “accepted”, and finish the work later. Then a break somewhere else does not reach the user.'],
  ],
  challenge: {
    question: 'Let Orders answer first and set Email to Down for a while. Then set it back to Healthy. What happens to the queue, and what would you see in the first two modes instead?',
    answer: 'The queue grows and then becomes empty again, and every order is accepted all the time. In the other modes, every order fails while Email is down. Those orders don’t come back by themselves, because the users would have to send them again.',
  },
  sources: [
    ['Remote procedure invocation', 'https://microservices.io/patterns/communication-style/rpi.html', 'Chris Richardson'],
    ['Asynchronous request-reply pattern', 'https://learn.microsoft.com/azure/architecture/patterns/async-request-reply', 'Microsoft Azure Architecture Center'],
    ['202 Accepted', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/202', 'MDN'],
  ],
};
