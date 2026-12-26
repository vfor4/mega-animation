import { FAILING, FailingTraffic, type FailingSettings } from '../sim/failing';
import { sayOnTheWay } from '../views/say';
import type { Lesson, TrafficLesson } from './lesson';
import { pattern } from './story';

const NAMES = { users: 'Users', orders: 'Orders', pay: 'Payments' };
const LINE = FAILING.line * 12 + 10; // The road needs room for everybody in line.

const traffic: TrafficLesson<FailingSettings> = {
  simulate: (settings) => new FailingTraffic(settings),
  before: { rate: 45, payments: 'ok', timeout: false, retry: false, breaker: false, bulkhead: false },
  steps: [
    {
      tab: 'It works',
      title: 'Orders calls Payments',
      text: 'Circles only look at an order, and Orders answers them alone. Small pages want to pay, so Orders calls Payments. During that call the request keeps its place at Orders. There are only four places.',
      set: {},
    },
    {
      tab: 'Slow',
      title: 'Slow is worse than broken',
      text: 'Payments is not down, only very slow. Soon all four places at Orders are taken by requests that wait. Now even the circles wait in line or are turned away, although they do not need Payments at all.',
      set: { payments: 'slow' },
    },
    {
      tab: 'Timeout',
      title: 'Do not wait forever: a timeout',
      text: `Orders now waits at most ${FAILING.timeout} ms, and then gives up. Paying still fails, but the places at Orders are free again much sooner, and the circles get through.`,
      set: { timeout: true },
    },
    {
      tab: 'Retry',
      title: 'Try again: a retry',
      text: 'Payments is fast again, but some calls fail by bad luck, for example because of a lost message. Orders waits a moment and tries again, at most twice. Most requests work in the end, and the user does not notice.',
      set: { payments: 'shaky', retry: true },
    },
    {
      tab: 'Too many',
      title: 'Retries can make it worse',
      text: 'Payments is slow again. Now every request waits up to three times, and Payments gets three times as many calls, just when it has too much to do. Orders fills up again, and the circles suffer too.',
      set: { payments: 'slow' },
    },
    {
      tab: 'Separate places',
      title: 'Keep a place free: a bulkhead',
      text: 'A wall now divides the places at Orders. Requests that need Payments may use only three of them. The last place is always there for the circles, so they get through. Ships have such walls too: water in one room does not sink the ship.',
      set: { bulkhead: true },
    },
    {
      tab: 'Circuit breaker',
      title: 'Stop calling: a circuit breaker',
      text: `After ${FAILING.breaksAfter} failures in a row the breaker opens, like the fuse in a house. Orders does not call Payments any more, and answers at once: please pay later. Nobody waits for nothing any more, and Payments gets the rest it needs to recover.`,
      set: { breaker: true },
    },
    {
      tab: 'Repaired',
      title: 'It finds out by itself',
      text: 'Payments is repaired, but nobody tells the breaker. From time to time it lets one call through as a test. When that call works, the breaker closes, and everybody can pay again.',
      set: { payments: 'ok' },
    },
  ],
  settings: ({ rate, payments, timeout, retry, breaker, bulkhead }) => ({
    rate: Number(rate),
    payments: payments as FailingSettings['payments'],
    timeout: timeout === 'on',
    retry: retry === 'on',
    breaker: breaker === 'on',
    bulkhead: bulkhead === 'on',
  }),
};

const ON_OFF = [
  { value: 'off', name: 'Off' },
  { value: 'on', name: 'On' },
];

export const failingService: Lesson = {
  id: 'failing-service',
  title: 'When a service fails',
  idea: 'Protect a service from the ones it calls: wait only for a short time, try again a few times, keep some places free, and stop calling when it does not help.',
  reading: [pattern('Circuit breaker', 'reliability/circuit-breaker'), pattern('Remote procedure invocation', 'communication-style/rpi')],
  map: {
    parts: [
      { id: 'users', kind: 'users', name: NAMES.users, along: 0, across: 0.5 },
      { id: 'orders', kind: 'server', name: NAMES.orders, along: 0.43, across: 0.5 },
      { id: 'pay', kind: 'server', name: NAMES.pay, along: 1, across: 0.5 },
    ],
    roads: [
      { a: 'users', b: 'orders', stub: LINE },
      { a: 'orders', b: 'pay', stub: LINE },
    ],
    height: { wide: 220, tall: 610 },
    wideFrom: 760,
    clock: true,
  },
  mapLabel: 'Animated map. Requests travel from users to Orders. Some of them go on to Payments and come back, while they keep a place at Orders.',
  rows: [
    { id: 'users', name: NAMES.users, h: 10, gap: 28 },
    { id: 'orders', name: NAMES.orders, slots: FAILING.slots, line: FAILING.line, gap: 26 },
    { id: 'pay', name: NAMES.pay, slots: FAILING.slots, line: FAILING.line },
  ],
  trailLabel: 'Timeline of the same requests. Each service has a row with four places. Pale bars are places that are taken while a request waits for Payments.',
  msPerSecond: 28,
  followed: 'Yellow request',
  say: sayOnTheWay(NAMES, {
    full: 'was turned away, because too many were waiting at Orders',
    late: `has failed: Payments did not answer within ${FAILING.timeout} ms`,
    error: 'has failed, because Payments did not work',
    open: 'has failed at once, because the breaker is open. Nobody had to wait',
  }),
  longest: 'is stopped by the breaker: Orders does not even call Payments. Nobody waits',
  key: [['read', 'looks at an order'], ['write', 'wants to pay'], 'answer', 'failed', ['busy', 'place that is taken']],
  lesson: { kind: 'traffic', traffic },
  play: {
    title: 'Try it yourself',
    text: 'Make Payments slow and watch the places at Orders. Then switch on one protection after the other. Tap any dot to follow that request.',
    controls: [
      { kind: 'range', id: 'rate', name: 'Traffic', min: 20, max: 100, step: 5, start: '45', show: (rate) => `${rate} requests a second` },
      { kind: 'choice', id: 'payments', name: 'Payments', options: [{ value: 'ok', name: 'Works' }, { value: 'shaky', name: 'Shaky' }, { value: 'slow', name: 'Slow' }, { value: 'down', name: 'Down' }], start: 'ok' },
      { kind: 'choice', id: 'timeout', name: 'Timeout', options: ON_OFF, start: 'off' },
      { kind: 'choice', id: 'retry', name: 'Retry', options: ON_OFF, start: 'off' },
      { kind: 'choice', id: 'breaker', name: 'Circuit breaker', options: ON_OFF, start: 'off' },
      { kind: 'choice', id: 'bulkhead', name: 'Separate places', options: ON_OFF, start: 'off' },
    ],
  },
  points: [
    { title: 'Always set a timeout', text: 'A slow service that nobody gives up on also blocks the services that call it. Separate places keep the damage small.' },
    { title: 'Retry a little, not a lot', text: 'It helps against bad luck. Wait longer each time, and stop after a few tries.' },
    { title: 'Break the circuit', text: 'After many failures, stop calling. Fail fast, test now and then, and go on when it works again.' },
  ],
  challenge: {
    question: 'Payments is slow. People who only want to look at their orders have to wait too. There is no timeout yet. What is the first thing to add?',
    options: [
      { text: 'Retries', reply: 'No. Without a timeout, nothing fails, so nothing is tried again. And with one, Payments would only get more calls.' },
      { text: 'A timeout', right: true, reply: 'Yes. Then the places at Orders become free again. A breaker is the next step, and it also needs the timeout to notice that something is wrong.' },
      { text: 'More places at Orders', reply: 'That only helps for a moment. The new places fill up with waiting requests too.' },
    ],
    watch: { rate: '45', payments: 'slow', timeout: 'on', retry: 'off', breaker: 'off', bulkhead: 'off' },
  },
  note: `All times and limits are examples, and the animation runs about 35 times slower than real life. Real services have many more than ${FAILING.slots} places, and real breakers often look at the share of failures and rest for several seconds. Be careful with retries for payments: a call that timed out may still have worked. The lesson No lost messages shows what helps.`,
};
