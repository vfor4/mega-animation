import type { Request } from '../log/types';
import { MESSAGES, MessageTraffic, type MessageSettings } from '../sim/messages';
import { sayOnTheWay } from '../views/say';
import type { Lesson, TrafficLesson } from './lesson';
import { pattern } from './story';

const NAMES = { users: 'Users', orders: 'Orders', broker: 'Broker', q1: 'Queue', q2: 'Queue', q3: 'Queue', dead: 'Dead letters', ship1: 'Shipping', ship2: 'Shipping', email: 'Email', reports: 'Reports' };

const traffic: TrafficLesson<MessageSettings> = {
  simulate: (settings) => new MessageTraffic(settings),
  before: { rate: 32, shipping: 'ok', workers: 1, everyone: false, odd: 'no', together: true },
  steps: [
    {
      tab: 'A message',
      title: 'Leave a message and go on',
      text: 'Orders does not call Shipping any more. It gives a message to the broker, a program that keeps messages, and answers the user at once. Shipping takes the messages from its queue when it has time.',
      set: {},
    },
    {
      tab: 'Shipping is down',
      title: 'The queue waits for Shipping',
      text: 'Shipping is down. The users do not notice: Orders still says yes, and the messages wait in the queue. With a direct call, all these orders would have failed.',
      set: { shipping: 'down' },
    },
    {
      tab: 'Back again',
      title: 'It catches up',
      text: 'Shipping is back and works through the queue, first in, first out. Nothing was lost. The parcels are only a little late.',
      set: { shipping: 'ok' },
    },
    {
      tab: 'A rush',
      title: 'A rush makes the queue longer',
      text: 'It is the day before a holiday, and orders come in faster than Shipping can pack. Nobody is turned away, but the queue grows and grows. A queue helps with a short rush. If it never ends, waiting gets longer and longer.',
      set: { rate: 92 },
    },
    {
      tab: 'Two take turns',
      title: 'Two workers, one queue',
      text: 'A second Shipping takes messages from the same queue. Each message is given to only one of the two, so they share the work, and the queue gets shorter. Orders did not have to change.',
      set: { workers: 2 },
    },
    {
      tab: 'One crashes',
      title: 'Not done until it says “done”',
      text: 'One Shipping crashes in the middle of its work. The broker has never heard “done” for that message, so the other one gets it. Nothing is lost. But if the parcel had just left, it is now sent twice. The next lesson shows what helps.',
      set: { rate: 40, shipping: 'one' },
    },
    {
      tab: 'A bad message',
      title: 'Put aside what never works',
      text: 'Now and then comes a message without an address. Shipping gives it back, gets it again, and gives it back again. That could go on forever and hold up the others. So after three tries the broker puts it aside, into a queue for dead letters. A person can look at it there.',
      set: { shipping: 'ok', odd: 'broken' },
    },
    {
      tab: 'In order',
      title: 'Same order, same worker',
      text: 'Some people order and cancel at once. That makes two messages, and with two workers the second one could be done first. Then the parcel goes out anyway. So messages about the same order go to the same worker. Switch that off below, and see what happens.',
      set: { odd: 'cancel' },
    },
    {
      tab: 'Tell everyone',
      title: 'Publish and subscribe',
      text: 'Email and Reports also want to know about new orders. Each gets its own queue, and the broker puts a copy into every one. Orders only says what has happened, an event, and does not know who listens.',
      set: { odd: 'no', everyone: true },
    },
  ],
  settings: ({ rate, shipping, workers, everyone, odd, together }) => ({
    rate: Number(rate),
    shipping: shipping as MessageSettings['shipping'],
    workers: workers === '2' ? 2 : 1,
    everyone: everyone === 'on',
    odd: odd as MessageSettings['odd'],
    together: together === 'on',
  }),
};

/** Some messages end in a special way, and their last words say how. */
function theEnd({ stretches }: Request) {
  const last = stretches.at(-1);
  return last?.kind === 'work' && last.carries !== 'request' ? last.say : undefined;
}

export const messages: Lesson = {
  id: 'messages',
  title: 'Messages',
  idea: 'Leave a message in a queue instead of calling a service, so that it can do the work when it has time, even if it is down right now.',
  reading: [pattern('Messaging', 'communication-style/messaging'), pattern('Domain event', 'data/domain-event')],
  map: {
    parts: [
      { id: 'users', kind: 'users', name: NAMES.users, along: 0, across: 0.5 },
      { id: 'orders', kind: 'service', name: NAMES.orders, along: 0.23, across: 0.5 },
      { id: 'broker', kind: 'service', name: NAMES.broker, along: 0.45, across: 0.5 },
      { id: 'q1', kind: 'queue', name: NAMES.q1, along: 0.72, across: 0.33 },
      { id: 'dead', kind: 'queue', name: NAMES.dead, along: 0.72, across: 0.1, nameAbove: true },
      { id: 'q2', kind: 'queue', name: NAMES.q2, along: 0.72, across: 0.65 },
      { id: 'q3', kind: 'queue', name: NAMES.q3, along: 0.72, across: 0.89 },
      { id: 'ship1', kind: 'service', name: NAMES.ship1, along: 1, across: 0.17 },
      { id: 'ship2', kind: 'service', name: NAMES.ship2, along: 1, across: 0.41 },
      { id: 'email', kind: 'service', name: NAMES.email, along: 1, across: 0.65 },
      { id: 'reports', kind: 'service', name: NAMES.reports, along: 1, across: 0.89 },
    ],
    roads: [
      { a: 'users', b: 'orders' },
      { a: 'orders', b: 'broker' },
      { a: 'broker', b: 'q1' },
      { a: 'dead', b: 'q1' },
      { a: 'broker', b: 'q2' },
      { a: 'broker', b: 'q3' },
      { a: 'q1', b: 'ship1' },
      { a: 'q1', b: 'ship2' },
      { a: 'q2', b: 'email' },
      { a: 'q3', b: 'reports' },
    ],
    height: { wide: 430, tall: 680 },
    wideFrom: 900,
  },
  mapLabel: 'Animated map. Orders travel from users to the Orders service. Messages about them travel through a broker into queues, and other services take them from there.',
  msPerSecond: 28,
  followed: 'Yellow dot',
  say: sayOnTheWay(NAMES, {}, (r) => theEnd(r) ?? (r.write ? `is done, ${Math.round(r.end - r.start)} ms after Orders sent the message` : 'is done. The user has the answer')),
  longest: 'waits safely in the queue until Shipping is back, and has 10 messages ahead of it',
  key: [['request', 'order'], 'answer', 'message', ['failed', 'did not work']],
  lesson: { kind: 'traffic', traffic },
  play: {
    title: 'Try it yourself',
    text: 'Stop Shipping for a while and start it again. How long does it need to catch up? Then try it with two of them, and with messages that make trouble. Tap any dot to follow it.',
    controls: [
      { kind: 'range', id: 'rate', name: 'Traffic', min: 10, max: 110, step: 5, start: '35', show: (rate) => `${rate} orders a second` },
      { kind: 'choice', id: 'shipping', name: 'Shipping', options: [{ value: 'ok', name: 'Works' }, { value: 'one', name: 'One crashes' }, { value: 'down', name: 'Down' }], start: 'ok' },
      { kind: 'choice', id: 'workers', name: 'How many', options: [{ value: '1', name: 'One' }, { value: '2', name: 'Two' }], start: '1' },
      { kind: 'choice', id: 'everyone', name: 'Email and Reports', options: [{ value: 'off', name: 'Off' }, { value: 'on', name: 'On' }], start: 'off' },
      { kind: 'choice', id: 'odd', name: 'Trouble', options: [{ value: 'no', name: 'None' }, { value: 'broken', name: 'Bad message' }, { value: 'cancel', name: 'Quick cancel' }], start: 'no' },
      { kind: 'choice', id: 'together', name: 'Same order, same worker', options: [{ value: 'on', name: 'On' }, { value: 'off', name: 'Off' }], start: 'on' },
    ],
  },
  points: [
    { title: 'Not at the same time', text: 'The sender and the receiver do not have to be up at the same moment. The queue keeps the message until the receiver says that it is done.' },
    { title: 'Queues take a rush, not a flood', text: 'If more comes in than goes out all day long, the queue only gets longer. Add workers.' },
    { title: 'One queue for each listener', text: 'Workers with the same job share one queue. Services with different jobs each get their own, and their own copy of every event.' },
  ],
  challenge: {
    question: `One Shipping can pack about ${Math.round(1000 / MESSAGES.work / 10) * 10} orders a second. On a busy day 90 come in every second, for hours. What happens with only one Shipping?`,
    options: [
      { text: 'Orders starts to turn people away', reply: 'Not at first. Orders does not wait for Shipping, so the users see no problem. That is why you have to watch the length of the queue.' },
      { text: 'The queue grows until a second Shipping helps', right: true, reply: 'Yes. Every second about 30 more messages are left over. A second Shipping on the same queue makes it shorter again. Try it: switch to two and watch.' },
      { text: 'The broker sends the messages faster', reply: 'It does not help to get messages faster if packing takes the time. Shipping takes the next one when it is ready.' },
    ],
    watch: { rate: '90', shipping: 'ok', workers: '1', everyone: 'off', odd: 'no', together: 'on' },
  },
  note: 'All times are examples, and the animation runs about 35 times slower than real life. A real broker runs on several machines, so that it does not break itself, and real queues can hold millions of messages. The broker keeps a message until it is done. Here the message itself moves, because that is easier to see.',
};
