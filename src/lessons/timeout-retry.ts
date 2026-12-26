import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, trouble, troubleBand, userRow, users } from './parts';

const TIMEOUT = 70;
const TRIES = 3;
const WORDS = { shaky: 'shaky', slow: 'slow', down: 'down' };

function build(start: Record<string, string>): World {
  const w = new World({ hop: 13, stations: { orders: { slots: 9, line: 6 }, pay: { slots: 4, line: 8 } }, start: { ...start  } });

  function* attempt(r: Req, n: number): Proc {
    r.data.calls = [...(r.data.calls ?? []), w.now];
    r.again();
    yield* r.go('pay', n === 1 ? 'asks Payment' : `asks Payment again, try ${n} of ${TRIES}`);
    const how = w.get('payment');
    if (how === 'down') r.fail();
    else {
      const stuck = how === 'slow' || (how === 'shaky' && w.rnd() < 0.18);
      const wrong = how === 'shaky' && !stuck && w.rnd() < 0.32;
      const ok = yield* r.in('pay', () => r.work(stuck ? 330 : 16 + 8 * w.rnd(), ['is being handled by Payment', 34, 'is stuck: Payment does not answer']), { say: 'is waiting in line at Payment' });
      if (!ok || wrong) r.fail(); else r.answer();
    }
    yield* r.go('orders', r.look === 'fail' ? 'comes back with an error from Payment' : 'is paid and on its way back');
  }
  function* pay(r: Req): Proc {
    for (let n = 1; ; n++) {
      if (n === 1) r.move(1, 'try');
      if (w.get('timeout') === 'none') w.at(w.now + 95, () => { if (r.states.at(-1)?.v === 'try' && r.data.n === n) r.move(6); });
      r.data.n = n;
      const ok = yield* r.within(w.get('timeout') === 'on' ? TIMEOUT : null, attempt(r, n));
      if (!ok) r.fail();
      if (r.look !== 'fail') { r.move(2, 'done'); return; }
      const retry = w.get('retry');
      if (retry === 'none' || n === TRIES) {
        r.fail(n === 1 ? 'came back with an error' : `came back with an error after ${n} tries`);
        r.move(5, 'fail');
        return yield* r.work(4, ok ? 'has failed' : 'failed: Orders waited too long and gave up');
      }
      r.move(3, 'pause');
      yield* r.pause(retry === 'now' ? 3 : 22 * 2 ** (n - 1) * (0.6 + 0.8 * w.rnd()), retry === 'now' ? 'has failed and tries again at once' : 'has failed and waits a little before the next try');
      r.move(4, 'try');
    }
  }
  w.traffic(() => 0.07, function* (r) {
    yield* r.go('orders', r.kind === 'pay' ? 'wants to pay' : 'wants to see an order');
    const own = w.get('places') === 'own';
    const served = yield* r.in('orders', function* () {
      yield* r.work(6, 'is being handled by Orders');
      if (r.kind === 'pay') yield* pay(r); else r.answer();
      yield* r.work(4, r.look === 'fail' ? 'has failed' : 'has its answer');
    }, { say: 'is waiting for a free place at Orders', ...(own && { pool: r.kind === 'pay' ? [0, 6] : [6, 9], line: r.kind === 'pay' ? 2 : 4 }) });
    if (!served) { r.fail('came back with an error'); if (r.kind === 'pay') r.move(5, 'fail'); }
    yield* r.go('u', served ? (r.look === 'fail' ? 'is on its way back with an error' : 'has its answer and is on its way back') : 'was refused, because there is no free place at Orders');
  }, { from: 'u', kind: (n) => (n % 5 < 3 ? 'pay' : 'look'), shape: (k) => (k === 'pay' ? 'page' : 'dot'), follow: (k) => k === 'pay' });
  return w;
}

const calls = (s: Snap) => s.w.reqs.flatMap((r) => (r.data.calls as number[]) ?? []).filter((t) => t <= s.t && t > s.t - 300).length;

export const timeoutRetry: Lesson = {
  id: 'timeout-retry',
  title: 'Timeout and retry',
  heading: 'How timeouts and retries work',
  idea: 'A call to another service can take forever or fail by chance. A timeout limits the waiting, and a retry gives it another chance. Used carelessly, retries make a small problem big.',
  follow: 'Yellow payment',
  start: { payment: 'ok', timeout: 'none', retry: 'none', places: 'shared' },
  build,
  map: {
    label: 'Animated map. Users call Orders, which has nine places. Payments need a call to the Payment service.',
    height: [300, 500],
    nodes: [
      users([0.04, 135], [0.5, 30]),
      { id: 'orders', kind: 'panel', name: 'Orders', slots: 9, wide: [0.45, 135], tall: [0.5, 215], label: ['below', 'right'], bad: (s) => s.waiting('orders') > 1 && '=Orders is full', note: (s) => (s.v('places') === 'own' ? '6 places for payments' : undefined) },
      { id: 'pay', kind: 'panel', name: 'Payment', slots: 4, wide: [1, 135], tall: [0.5, 420], bad: trouble('payment', WORDS) },
    ],
    roads: [{ a: 'u', b: 'orders', stub: 90 }, { a: 'orders', b: 'pay', stub: 110 }],
  },
  trail: {
    label: 'Time trail of the same requests. One row for users, Orders and Payment.',
    rows: [userRow(), { id: 'orders', name: 'Orders', slots: 9, line: true }, { id: 'pay', name: 'Payment', slots: 4, line: true, band: troubleBand('payment', WORDS) }],
  },
  figures: [
    { name: 'Payments done', value: (s) => s.good('pay', 300) },
    { name: 'Orders shown', value: (s) => s.good('look', 300) },
    { name: 'Calls for each payment', value: (s) => { const n = s.ended('pay', 300).length; return n ? (calls(s) / n).toFixed(1) : '–'; } },
  ],
  steps: [
    { tab: 'All is well', title: 'All is well', text: 'Circles only look at an order, and Orders answers them alone. Small pages want to pay, so Orders calls Payment and keeps a place for them until the answer is there.', set: { payment: 'ok', timeout: 'none', retry: 'none', places: 'shared' } },
    { tab: 'No answer', title: 'Payment gets slow, and Orders waits', text: 'Nobody told Orders how long to wait. Soon all nine places are taken by payments that are stuck. Then even people who only want to look at an order are refused.', set: { payment: 'slow' } },
    { tab: 'Timeout', title: 'Give up after 70 ms', text: 'The circle in each place shows how much of the waiting time is used up. The payments still fail, but their places are free again much sooner.', set: { timeout: 'on' } },
    { tab: 'Try again', title: 'Some errors are only bad luck', text: 'Payment is shaky now: about half of the calls fail, but the next one often works. With up to three tries, most payments go through.', set: { payment: 'shaky', retry: 'now' } },
    { tab: 'Too much', title: 'Retries can hit a weak service even harder', text: 'Payment is slow for everybody again. Each payment now calls it three times, so a service that needs a rest gets three times the work. Wait a little longer before each try.', set: { payment: 'slow', retry: 'pause' } },
    { tab: 'Own places', title: 'Keep some places for the others', text: 'Payments may use only six of the nine places. When they are stuck, the other three still work, and everybody can look at their orders.', set: { places: 'own' } },
  ],
  controls: [
    { key: 'payment', name: 'Payment', options: [['ok', 'Healthy'], ['shaky', 'Shaky'], ['slow', 'Slow'], ['down', 'Down']] },
    { key: 'timeout', name: 'Timeout', options: [['none', 'None'], ['on', '70 ms']] },
    { key: 'retry', name: 'Retry', options: [['none', 'Never'], ['now', 'At once'], ['pause', 'With pauses']] },
    { key: 'places', name: 'Places at Orders', options: [['shared', 'Shared'], ['own', 'Separate']] },
  ],
  key: [['ring', 'looks at an order'], ['page', 'wants to pay'], ['full', 'answer'], ['fail', 'failed'], ['arc', 'how much of the timeout is used up']],
  states: {
    title: 'Three simple protections',
    text: 'They belong together. <strong>A retry without a timeout does nothing</strong>, because the first try never ends.',
    cards: [
      { title: 'Timeout', drawing: ink.path('M75 6a26 26 0 1 1-26 26', 'stroke="var(--line)"') + ink.path('M75 6a26 26 0 0 1 0 52') + ink.path('M75 18v14l10 7'), text: 'Decide how long an answer is worth waiting for. After that, the place is needed for somebody else.' },
      { title: 'Retry with pauses', drawing: ink.node(10) + ink.node(32) + ink.node(72) + ink.node(140) + ink.path('M10 50h22M32 50h40M72 50h68', 'stroke-width="2"'), text: 'Try again a few times, and wait longer each time. Add some chance to the pause, so that not all come back together.' },
      { title: 'Separate places', drawing: ink.box(4, 10, 92, 44) + ink.box(108, 10, 38, 44) + ink.node(24) + ink.node(50) + ink.node(76), text: 'One kind of work may not take all the places. On ships, walls like this keep a leak small. It is called a bulkhead.' },
    ],
  },
  flow: {
    title: 'What happens to one payment',
    text: 'The yellow box shows the state of the <strong>yellow payment</strong>. When a try fails, it can go round several times. Open a move to read about it, then watch it.',
    label: 'Live state diagram of one call with the states trying, waiting, paid and given up, and six numbered moves.',
    height: 440,
    hero: true,
    boxes: {
      try: { name: 'Trying', at: [0, 160], sub: (s, on) => ({ marks: Array.from({ length: TRIES }, (_, i) => (on && i < (s.hero()?.data.n ?? 1) - 1 ? false : null)), text: 'up to three tries' }) },
      pause: { name: 'Pause', at: [1, 160], sub: () => ({ text: 'before the next try' }) },
      done: { name: 'Paid', at: [0, 370] },
      fail: { name: 'Given up', at: [1, 370], sub: () => ({ text: 'user gets an error' }) },
    },
    arrows: [
      { to: ['try', 't', -0.65], label: 'start', words: [17, 0] },
      { from: ['try', 'b', -0.3], to: ['done', 't', -0.3], label: 'answer', words: [18, 0] },
      { from: ['try', 'r', -0.45], to: ['pause', 'l', -0.45], label: 'error or timeout' },
      { from: ['pause', 'l', 0.5], to: ['try', 'r', 0.5], label: 'try again', words: [0, 24, 'center'] },
      { from: ['try', 'b', 0.5], to: ['fail', 'l'], label: 'no tries left', words: [18, -8] },
      { from: ['try', 't', 0.05], to: ['try', 't', 0.55], label: 'still waiting' },
    ],
    state: (s) => s.heroState(),
    live: (s) => ({ try: `This is try ${s.hero()?.data.n ?? 1}. ${s.v('timeout') === 'on' ? 'It may take 70 ms.' : 'There is no limit for it.'}`, pause: 'The last try failed. Orders waits a moment before it asks again.', done: 'The payment went through.', fail: 'Orders has given up. The user gets an error and can decide what to do.' })[s.heroState() ?? ''] ?? 'The next payment is on its way to Orders.',
    controls: ['payment', 'retry'],
    needs: { timeout: 'on' },
    moves: [
      { title: 'The first try', text: 'Most calls need only this one. Orders sends a number with the payment that stays the same for all tries, so that Payment can recognise it.', set: 'Often a header: <code>Idempotency-Key</code>', watch: [{ timeout: 'on' }] },
      { title: 'An answer', text: '“Card declined” is an answer too. Trying it again would not change anything.', watch: [{ timeout: 'on' }] },
      { title: 'An error or a timeout', text: 'Only some errors are worth another try: no connection, “too busy”, or no answer in time. A wrong request stays wrong.', set: 'HTTP: try again for <code>503</code> and <code>429</code>, but not for <code>400</code>', watch: [{ timeout: 'on', retry: 'pause', payment: 'shaky' }] },
      { title: 'Try again', text: 'The pause doubles each time, and a bit of chance is added. Without this, all callers would come back at the same moment.', set: 'Resilience4j: <code>ofExponentialRandomBackoff</code>', watch: [{ timeout: 'on', retry: 'pause', payment: 'shaky' }] },
      { title: 'No tries left', text: 'Three tries are usually enough. A user who has waited that long wants an honest answer.', set: 'Resilience4j: <code>maxAttempts</code>', watch: [{ timeout: 'on', retry: 'pause', payment: 'down' }] },
      { title: 'Still waiting', text: 'Without a timeout, there is no arrow out of here until Payment answers. Many clients have no timeout, or a very long one, unless you set it.', watch: [{ payment: 'slow' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['A timeout does not mean “not done”', 'Payment may have taken the money, and only the answer was late. The second try must then find the first one by its number, and not take the money again.'],
      ['How long is right?', 'Look at how long good answers take. If 99 of 100 come within 200 ms, a timeout of 300 to 500 ms is a sensible start.'],
      ['Retries multiply', 'If A tries three times, B behind it three times and C too, the last service gets 27 calls for one click. Retry in one place only.'],
      ['Stop when it is hopeless', 'When a service is really down, even good retries only cost time. A <a href="#/circuit-breaker">circuit breaker</a> notices this and stops the calls.'],
      ['Set a budget', 'Some teams allow retries only for 10% of all calls. In good times that is plenty, and in bad times it keeps the extra load small.'],
      ['The caller has a timeout too', 'If the user’s browser gives up after two seconds, three tries of one second each are too many. Pass the remaining time along.'],
    ],
  },
  code: {
    title: 'The same protections in Java',
    java: `
var http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(300)).build();

var retry = Retry.of("payment", RetryConfig.custom()
    .maxAttempts(3)
    .intervalFunction(IntervalFunction.ofExponentialRandomBackoff(200, 2))  // 200, 400 ms and some chance
    .retryExceptions(IOException.class, BusyException.class)                // only what may pass
    .build());

var places = Bulkhead.of("payment", BulkheadConfig.custom()
    .maxConcurrentCalls(6)                       // never more than six at once
    .maxWaitDuration(Duration.ofMillis(50))
    .build());

Receipt pay(Order order) throws Exception {
    var request = HttpRequest.newBuilder(URI.create("http://payment/charges"))
        .header("Idempotency-Key", order.id().toString())   // the same for every try
        .timeout(Duration.ofMillis(800))
        .POST(HttpRequest.BodyPublishers.ofString(order.toJson()))
        .build();

    Callable<Receipt> once = () -> {
        var answer = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (answer.statusCode() == 503) throw new BusyException();
        return Receipt.parse(answer.body());
    };
    return Bulkhead.decorateCallable(places, Retry.decorateCallable(retry, once)).call();
}`,
    notes: [
      { text: 'The timeouts belong to Java’s own HTTP client. The rest is <a href="https://resilience4j.readme.io/docs/retry">Resilience4j</a>.' },
      { title: 'Two timeouts', text: 'One for the connection, and one for the whole answer. If you forget the second, a call can still hang.' },
      { title: 'The key makes it safe', text: 'Payment stores the key with the result. When the same key comes again, it returns the stored result.' },
      { title: 'Which one is outside?', text: 'Here a payment keeps its place during the pauses, like in the demo. If you swap the two, it gives the place back and has to get a new one.' },
    ],
  },
  points: [
    ['Always set a timeout', 'A slow service that nobody gives up on also blocks the services that call it.'],
    ['Retry a little, not a lot', 'It helps against bad luck. Wait longer each time, stop after a few tries, and only repeat what is safe to repeat.'],
    ['Keep the damage small', 'Separate places make sure that one problem does not take everything with it.'],
  ],
  challenge: {
    question: 'Set Payment to Slow, use the timeout, and switch the retry between “Never” and “At once”. Look at “Calls for each payment” and at “Orders shown”. Who pays for the retries?',
    answer: 'The people who only want to look at their orders. Each payment now keeps its place three times as long, without being more successful. The places fill up again, as if there were no timeout. And Payment gets three times the calls, just when it needs a rest.',
  },
  sources: [
    ['Timeouts, retries, and backoff with jitter', 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/', 'Amazon Builders’ Library'],
    ['Bulkhead pattern', 'https://learn.microsoft.com/azure/architecture/patterns/bulkhead', 'Microsoft Azure Architecture Center'],
    ['Addressing cascading failures', 'https://sre.google/sre-book/addressing-cascading-failures/', 'Google SRE Book'],
  ],
};
