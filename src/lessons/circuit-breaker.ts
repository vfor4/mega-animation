import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { trouble, troubleBand, userRow, users } from './parts';

const TIMEOUT = 140;
const COOL = 200;
const WINDOW = 6;
const TRIALS = 2;
const WORD: Record<string, string> = { off: 'None', closed: 'Closed', open: 'Open', half: 'Half-open' };
const DOWN = { slow: 'slow', down: 'down' };

function build(start: Record<string, string>): World {
  const w = new World({ stations: { shop: { slots: 6, line: 6 }, cat: { slots: 6 }, pay: { slots: 6 } }, start: { ...start, cb: 'off', outs: [], before: [] } });
  /** Counts the states, so that a late result of an earlier one no longer counts. */
  let gen = 0;
  let trials = 0;

  function turn(to: string) {
    const n = ({ 'off>closed': 1, 'closed>open': 4, 'open>half': 6, 'half>open': 7, 'half>closed': 8 } as Record<string, number>)[`${w.get('cb')}>${to}`];
    if (n) w.move(n);
    w.put('before', w.get('outs'));
    w.put('outs', []);
    w.put('cb', to);
    trials = 0;
    const mine = ++gen;
    if (to === 'open') w.at(w.now + COOL, () => { if (gen === mine) turn('half'); });
  }
  function note(ok: boolean, of: number) {
    const s = w.get('cb');
    if (s === 'off' || s === 'open' || of !== gen) return;
    const outs = [...w.get<boolean[]>('outs'), ok].slice(-(s === 'half' ? TRIALS : WINDOW));
    w.put('outs', outs);
    if (s === 'half') { if (outs.length === TRIALS) turn(outs.every(Boolean) ? 'closed' : 'open'); return; }
    w.move(ok ? 2 : 3);
    if (outs.length === WINDOW && outs.filter((o) => !o).length >= WINDOW / 2) turn('open');
  }
  w.on('breaker', (v) => { if (v === 'on' && w.get('cb') === 'off') turn('closed'); if (v === 'none') turn('off'); });

  function* call(r: Req, test: boolean): Proc {
    yield* r.go('pay', test ? 'is a test call: the breaker lets it try the payment service' : 'is going to the payment service');
    if (w.get('payment') === 'down') { r.fail('came back with an error'); yield* r.go('cb', 'failed, because the payment service is down'); return; }
    yield* r.in('pay', () => r.work(w.get('payment') === 'slow' ? 700 : 11 + 6 * w.rnd(), ['is being handled by the payment service', 30, 'is stuck: the payment service does not answer, and its shop thread must wait']));
    r.answer();
    yield* r.go('cb', 'has its answer and is on its way back');
  }
  function* gate(r: Req): Proc {
    yield* r.go('cb', 'needs a payment', 8);
    const s = w.get('cb');
    if (s === 'open' || (s === 'half' && trials >= TRIALS)) {
      if (s === 'open') w.move(5);
      r.quick('was answered at once with “pay later”');
      yield* r.go('shop', s === 'open' ? 'was stopped by the open breaker and gets a quick “pay later” answer' : 'gets “pay later”, because both test calls are already taken', 8);
      yield* r.work(4, 'gets a quick “pay later” answer');
      return;
    }
    if (s === 'half') trials++;
    const of = gen;
    /** A call from before the breaker was installed counts for its first state. */
    const mine = () => (s === 'off' && gen === of + 1 ? gen : of);
    r.place = 'shop'; // The shop thread waits, wherever the call is.
    const ok = yield* r.within(TIMEOUT, (function* () { r.place = 'cb'; yield* call(r, s === 'half'); note(r.look !== 'fail', mine()); yield* r.go('shop', r.look === 'fail' ? 'failed, because the payment service is down' : 'has its answer and is on its way back', 8); })());
    if (!ok) { r.fail('came back with an error'); note(false, mine()); yield* r.work(5, 'failed: the shop waited too long and gave up'); } else yield* r.work(8, r.look === 'fail' ? 'failed, because the payment service is down' : 'has its answer and is on its way back');
  }
  w.traffic(() => 0.072, function* (r) {
    yield* r.go('shop', 'is going to the shop service');
    const served = yield* r.in('shop', function* () {
      yield* r.work(8, 'is being handled by the shop service');
      if (r.kind === 'pay') { yield* gate(r); return; }
      yield* r.go('cat', 'is going to the catalog');
      yield* r.in('cat', () => r.work(11 + 6 * w.rnd(), 'is being handled by the catalog'));
      r.answer();
      yield* r.go('shop', 'has its answer and is on its way back');
      yield* r.work(8, 'has its answer and is on its way back');
    }, { say: 'is waiting in line for a free thread' });
    if (!served) r.fail('came back with an error');
    yield* r.go('u', !served ? 'was refused, because every thread in the shop service is busy' : r.look === 'fail' ? 'failed, and the user gets an error' : r.look === 'quick' ? 'is on its way back with “pay later”' : 'has its answer and is on its way back');
  }, { from: 'u', kind: (n) => (n % 3 < 2 ? 'pay' : 'cat'), follow: (k) => k === 'pay' });
  return w;
}

function breaker(s: Snap) {
  const v = s.v<string>('cb');
  const outs = v === 'off' ? [] : s.v<boolean[]>('outs');
  const left = Math.max(0, COOL - s.since('cb'));
  const sub = { closed: `${outs.filter((o) => !o).length} of the last ${WINDOW} failed`, open: `tests in ${Math.round(left)} ms`, half: 'two test calls', off: '' }[v]!;
  return { v, was: s.was<string>('cb'), since: s.since('cb'), outs, size: v === 'half' ? TRIALS : WINDOW, left, total: COOL, sub, word: WORD[v] };
}
const marks = (outs: boolean[], n: number) => Array.from({ length: n }, (_, i) => outs[i] ?? null);

export const circuitBreaker: Lesson = {
  id: 'circuit-breaker',
  title: 'Circuit breaker',
  heading: 'How a circuit breaker works',
  idea: 'When one service stops answering, the services that call it can get stuck too. A circuit breaker stops the calls for a while, so the rest of the system keeps working.',
  follow: 'Yellow request',
  start: { payment: 'ok', breaker: 'none' },
  build,
  map: {
    label: 'Animated map. Users call a shop service. It calls a catalog service directly, and a payment service through a circuit breaker.',
    height: [390, 622],
    nodes: [
      users([0.04, 180], [0.5, 30]),
      { id: 'shop', kind: 'panel', name: 'Threads', slots: 6, wide: [0.37, 180], tall: [0.5, 194], label: ['below', 'right'], bad: (s) => s.held('shop') === 6 && s.waiting('shop') > 0 && '=All busy' },
      { id: 'cb', kind: 'switch', name: 'Circuit breaker', wide: [0.595, 262], tall: [0.72, 330], when: ['cb', 'closed', 'open', 'half'], state: breaker },
      { id: 'cat', kind: 'panel', name: 'Catalog', slots: 6, wide: [1, 80], tall: [0.2, 550] },
      { id: 'pay', kind: 'panel', name: 'Payment', slots: 6, wide: [1, 262], tall: [0.72, 550], bad: trouble('payment', DOWN) },
    ],
    roads: [{ a: 'u', b: 'shop', stub: 84 }, { a: 'shop', b: 'cat', out: [-16, -20] }, { a: 'shop', b: 'cb', out: [16, 20], stub: 8 }, { a: 'cb', b: 'pay', cut: (s) => s.v('cb') === 'open' }],
    house: [{ name: 'Shop service', around: ['shop', 'cb'], pad: [[120, 18, 62, 18], [20, 400, 52, 400]] }],
  },
  trail: {
    label: 'Time trail of the same requests. One row for users, catalog, shop threads, circuit breaker and payment, with time running left to right.',
    rows: [
      userRow(),
      { id: 'cat', name: 'Catalog', slots: 5 },
      { id: 'shop', name: 'Shop threads', short: 'Threads', slots: 6, line: true },
      { id: 'cb', name: 'Circuit breaker', short: 'Breaker', h: 26, band: { key: 'cb', show: (v) => (v === 'off' ? null : { word: WORD[v].toLowerCase(), tone: v === 'open' ? 'bad' : v === 'half' ? 'soft' : 'pale' }) } },
      { id: 'pay', name: 'Payment', slots: 6, band: troubleBand('payment', DOWN) },
    ],
    done: (r) => (r.result === 'fail' ? 'failed' : r.result === 'quick' ? 'pay later' : `${Math.round(r.end! - r.t0)} ms`),
  },
  figures: [
    { name: 'Shop threads in use', value: (s) => `${s.held('shop')} of 6` },
    { name: 'Catalog requests answered', value: (s) => s.good('cat') },
    { name: 'Payments done', value: (s) => s.good('pay') },
  ],
  steps: [
    { tab: 'All is well', title: 'All is well', text: 'Some requests only need the catalog. Others need a payment. Each one uses a thread in the shop service until its answer is ready.', set: { payment: 'ok', breaker: 'none' } },
    { tab: 'Payment gets slow', title: 'The payment service gets slow', text: 'Each payment request now holds a thread until the timeout. Soon all threads are busy, so even catalog requests are refused. The catalog itself is healthy.', set: { payment: 'slow' } },
    { tab: 'Add the breaker', title: 'Add a circuit breaker', text: 'It counts the last six payment calls. When half of them fail, it opens and stops the calls. The threads become free, and the catalog works again. Now and then it tests the payment service.', set: { breaker: 'on' } },
    { tab: 'Payment recovers', title: 'The payment service recovers', text: 'Wait for the next test. When both test calls work, the breaker closes by itself and payments go through again.', set: { payment: 'ok' } },
  ],
  controls: [
    { key: 'payment', name: 'Payment service', options: [['ok', 'Healthy'], ['slow', 'Slow'], ['down', 'Down']] },
    { key: 'breaker', name: 'Circuit breaker', options: [['none', 'None'], ['on', 'Installed']] },
  ],
  key: [['ring', 'request going out'], ['full', 'answer coming back'], ['quick', 'quick fallback, such as “pay later”'], ['fail', 'failed'], ['arc', 'how much of the timeout is used up']],
  states: {
    title: 'The three states',
    text: 'The names come from electricity, so they can feel backwards: <strong>closed is the good state</strong>, because a closed switch lets current through.',
    cards: [
      { title: 'Closed', drawing: '<path d="M4 44h38M42 44h64M108 44h38"/><circle cx="42" cy="44" r="5" fill="currentColor"/><circle cx="108" cy="44" r="5" fill="currentColor"/>', text: 'All calls pass. The breaker remembers the last six results. When half of them or more failed, it opens.' },
      { title: 'Open', drawing: '<path d="M4 44h38M108 44h38"/><path d="M42 44L94 8" stroke="var(--stop)"/><circle cx="42" cy="44" r="5" fill="currentColor"/><circle cx="108" cy="44" r="5" fill="currentColor"/>', text: 'No call passes. Every payment request gets a quick fallback at once, and its thread is free again. The payment service gets time to recover.' },
      { title: 'Half-open', drawing: '<path d="M4 44h38M108 44h38"/><path d="M42 44L102 28" stroke-dasharray="7 9"/><circle cx="42" cy="44" r="5" fill="currentColor"/><circle cx="108" cy="44" r="5" fill="currentColor"/>', text: 'After a waiting time, two test calls may pass. If both work, the breaker closes. If not, it opens again and waits once more.' },
    ],
  },
  flow: {
    title: 'Every move, step by step',
    text: 'This diagram runs on the same requests as the demo above. The yellow box is the current state, and each arrow lights up when it happens. Open a move to read about it, then watch it.',
    label: 'Live state diagram with the states closed, open and half-open, and eight numbered moves between them. The numbered list explains each move.',
    height: 460,
    boxes: {
      closed: { name: 'Closed', at: [0, 158], sub: (s, on) => ({ marks: marks(on ? s.v('outs') : s.v('cb') === 'open' && s.since('cb') < 45 ? s.v('before') : [], WINDOW), text: 'last six results' }) },
      open: { name: 'Open', at: [1, 158], sub: (s, on) => ({ bar: on ? s.since('cb') / COOL : 0, text: on ? `${Math.round(Math.max(0, COOL - s.since('cb')))} ms left` : 'waits' }) },
      half: { name: 'Half-open', at: [0.5, 400], sub: (s, on) => ({ marks: marks(on ? s.v('outs') : [], TRIALS), text: 'test calls' }) },
    },
    arrows: [
      { to: ['closed', 'b', -0.5], label: 'start', words: [18, 0] },
      { from: ['closed', 't', -0.68], to: ['closed', 't', -0.36], label: 'success' },
      { from: ['closed', 't', 0.36], to: ['closed', 't', 0.68], label: 'failure' },
      { from: ['closed', 'r'], to: ['open', 'l'], label: 'too many failures' },
      { from: ['open', 't', -0.15], to: ['open', 't', 0.15], label: 'refused at once' },
      { from: ['open', 'b', 0.5], to: ['half', 'r', 0.3], label: 'wait is over', words: [4, 24, 'center'], at: 0.7 },
      { from: ['half', 't', 0.7], to: ['open', 'b', -0.5], label: 'test failed', words: [-18, -4], reach: 70 },
      { from: ['half', 'l', 0.3], to: ['closed', 'b', 0.5], label: 'test worked', words: [-18, 0], at: [0.3, 0.6] },
    ],
    state: (s) => (s.v('cb') === 'off' ? null : s.v('cb')),
    live: (s) => {
      const outs = s.v<boolean[]>('outs');
      return {
        off: 'No breaker is installed yet. Watch move 1, or change the payment service here to install one.',
        closed: outs.length < WINDOW ? `Closed. It has seen ${outs.length} of the 6 calls that it needs before it can open.` : `Closed. ${outs.filter((o) => !o).length} of the last 6 calls failed. It opens at 3.`,
        open: `Open. No payment call passes. The test starts in ${Math.round(Math.max(0, COOL - s.since('cb')))} ms.`,
        half: `Half-open. ${outs.length} of 2 test calls finished. All other calls are refused.`,
      }[s.v<string>('cb')]!;
    },
    controls: ['payment'],
    needs: { breaker: 'on' },
    moves: [
      { title: 'Start', text: 'The breaker is created closed, with an empty memory. It can’t open until it has seen enough calls. Here that is six, so one early failure doesn’t stop everything.', set: 'Resilience4j: <code>minimumNumberOfCalls</code>', watch: [{ breaker: 'on' }] },
      { title: 'A call succeeds', text: 'The answer goes back to the user, and the breaker stores one good result. It keeps only the last six, so the oldest result drops out.', set: 'Resilience4j: <code>slidingWindowSize</code>, <code>slidingWindowType</code>', watch: [{ breaker: 'on' }] },
      { title: 'A call fails', text: 'An error or a timeout is stored as a failure. The breaker stays closed, because a single failure can be bad luck.', set: 'Resilience4j: <code>recordExceptions</code>, <code>ignoreExceptions</code>', watch: [{ breaker: 'on' }, 2, { payment: 'slow' }] },
      { title: 'Too many failures', text: 'At least half of the last six calls failed, so the breaker opens and the waiting time starts. Calls that are already running are not cancelled. They still end by themselves, usually with a timeout.', set: 'Resilience4j: <code>failureRateThreshold</code>, <code>slowCallRateThreshold</code>', watch: [{ breaker: 'on' }, 2, { payment: 'slow' }] },
      { title: 'Refused at once', text: 'The payment service is not called at all. The breaker throws an exception immediately, your code returns “pay later”, and the thread is free again.', set: 'Resilience4j: <code>CallNotPermittedException</code>', watch: [{ breaker: 'on' }, 2, { payment: 'slow' }, 4] },
      { title: 'The waiting time is over', text: 'The breaker becomes half-open and is ready to test. It lets only a few calls pass, so a service that is just recovering is not flooded.', set: 'Resilience4j: <code>waitDurationInOpenState</code>', watch: [{ breaker: 'on' }, 2, { payment: 'slow' }, 4] },
      { title: 'The test fails', text: 'Both test calls have finished and at least one failed. The breaker opens again and waits the full time once more.', set: 'Resilience4j: <code>permittedNumberOfCallsInHalfOpenState</code>', watch: [{ breaker: 'on' }, 2, { payment: 'slow' }, 4] },
      { title: 'The test works', text: 'Both test calls worked. The breaker closes, forgets the old results and lets all calls pass again.', set: 'Resilience4j: <code>permittedNumberOfCallsInHalfOpenState</code>', watch: [{ breaker: 'on' }, 2, { payment: 'slow' }, 4, { payment: 'ok' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['Extra calls during the test', 'While the two test calls are running, all other calls are still refused. The breaker decides only after both have finished.'],
      ['Not every error is a failure', '“Card declined” is a correct answer from a healthy service. List such errors in <code>ignoreExceptions</code>, or unlucky customers can open your breaker.'],
      ['Slow calls can count too', 'A call can succeed and still be too slow. Set <code>slowCallDurationThreshold</code> and <code>slowCallRateThreshold</code> to open the breaker before threads run out. The default limit is 60 seconds, which is too long for most user requests.'],
      ['Count or time', 'The memory can hold the last N calls or the last N seconds. A count is simple. A time window suits traffic that changes a lot during the day.'],
      ['One breaker for each service you call', 'If payment and catalog shared a breaker, a payment problem would stop the catalog as well. The state also lives in memory, so each running copy of the shop decides for itself.'],
      ['Together with retry', 'In Resilience4j’s Spring Boot setup, <a href="https://resilience4j.readme.io/docs/getting-started-3">retry wraps the breaker by default</a>, so every attempt is counted. Don’t retry when the breaker is open, because that call was refused on purpose.'],
    ],
  },
  code: {
    title: 'The same breaker in Java',
    java: `
var config = CircuitBreakerConfig.custom()
    .slidingWindowSize(6)            // look at the last 6 calls
    .minimumNumberOfCalls(6)
    .failureRateThreshold(50)        // open at 50% failed
    .waitDurationInOpenState(Duration.ofSeconds(10))
    .permittedNumberOfCallsInHalfOpenState(2)
    .slowCallDurationThreshold(Duration.ofSeconds(2))
    .slowCallRateThreshold(50)       // slow calls count too
    .ignoreExceptions(CardDeclinedException.class)
    .build();

var breaker = CircuitBreaker.of("payment", config);

Receipt pay(Order order) {
    try {
        return breaker.executeSupplier(() -> payment.charge(order));
    } catch (CallNotPermittedException e) {
        return Receipt.payLater(order);   // quick fallback
    }
}`,
    notes: [
      { text: 'This uses <a href="https://resilience4j.readme.io/docs/circuitbreaker">Resilience4j</a>. The first five settings match the demo, except for the time: the demo uses invented, short times. The last three are good additions for a real project.' },
      { title: 'Set a timeout too', text: 'The breaker does not stop a running call. Your HTTP client needs a timeout, or a stuck call keeps its thread and never reports a result.' },
      { title: 'The defaults are bigger', text: 'Resilience4j looks at the last 100 calls and stays open for 60 seconds.' },
      { title: 'Half-open waits for a call', text: 'By default it only becomes half-open when a new call arrives after the waiting time. The demo does it by itself.' },
    ],
  },
  points: [
    ['Slow is worse than down', 'A dead service fails fast. A slow one holds a thread for the whole timeout, and that is what blocks the shop.'],
    ['It protects the caller first', 'The breaker lives inside the shop service, not inside the payment service. It keeps the shop’s threads free.'],
    ['It does not repair anything', 'Payments still don’t work while it is open. You must decide what a good fallback is.'],
  ],
  challenge: {
    question: 'Remove the breaker and set the payment service to Slow. Wait until all threads are busy, then set it to Down. Why does the catalog work again, although the payment service is now in a worse state?',
    answer: 'A service that is down refuses the call at once, so the shop thread is free again quickly. Payments still fail, but they no longer block the catalog.',
  },
  sources: [
    ['CircuitBreaker', 'https://www.martinfowler.com/bliki/CircuitBreaker.html', 'Martin Fowler'],
    ['Circuit Breaker pattern', 'https://learn.microsoft.com/azure/architecture/patterns/circuit-breaker', 'Microsoft Azure Architecture Center'],
    ['CircuitBreaker documentation', 'https://resilience4j.readme.io/docs/circuitbreaker', 'Resilience4j'],
  ],
};
