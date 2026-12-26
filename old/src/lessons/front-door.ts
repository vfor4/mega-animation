import { roadName } from '../log/types';
import { sayCall } from '../views/say';
import type { Lesson } from './lesson';
import { pattern, roadsFrom, Story } from './story';

/* All times are examples, in ms. */
const MOBILE = 40; // One way over the mobile network.
const HOP = 10; // One way inside the data centre.
const WORK = 8;

type Part = 'orders' | 'orders2' | 'customers' | 'stock';
const ASKS: Record<Part, [name: string, question: string, answer: string]> = {
  orders: ['Orders', 'What did Ana order?', 'A book'],
  orders2: ['Orders', 'What did Ana order?', 'A book'],
  customers: ['Customers', 'Where does Ana live?', 'Her address'],
  stock: ['Stock', 'Is the book here?', 'Yes'],
};
const DIRECT = roadsFrom('app', 'orders', 'customers', 'stock');
const DOOR = ['gateway', roadName('app', 'gateway'), ...roadsFrom('gateway', 'orders', 'customers', 'stock')];
const MOVED = ['orders2', roadName('gateway', 'orders2')];
const REGISTRY = ['registry', roadName('registry', 'gateway'), roadName('registry', 'orders2')];

/** The app calls every service itself, one after the other. */
function threeTrips(s: Story, mobile: number, token: boolean) {
  s.change('app', 'page', 'empty');
  const j = s.send('app');
  j.work(4, 'is in the app, which wants to show one order');
  for (const part of ['orders', 'customers', 'stock'] as const) {
    const [name, label, answer] = ASKS[part];
    j.ask(part, mobile, { label, say: `asks ${name}, over the slow mobile network` });
    if (!token) {
      j.work(4, `is at ${name}, which has to check itself who is asking`);
      j.fail('app', mobile, { label: 'Who are you?', say: 'is turned away' }, 'error');
      return j.work(4, 'was turned away. Every service needs its own check, and none may forget it');
    }
    j.work(WORK, `is at ${name}`);
    j.answer('app', mobile, { label: answer, say: `brings the answer of ${name} back` });
    j.work(5, part === 'stock' ? 'has everything for the page' : 'is back, but the page needs more');
  }
  s.change('app', 'page', 'full');
  j.work(4, `is done, after three trips over the mobile network: ${Math.round(j.request.end - j.request.start)} ms`);
}

interface Door {
  mobile: number;
  token: boolean;
  /** The service that has the orders. */
  orders: 'orders' | 'orders2';
  /** Ask the registry first where Orders is. */
  lookUp?: boolean;
  /** Nobody is there any more. */
  gone?: boolean;
}

/** The app calls the gateway, and the gateway calls all services at the same time. */
function oneTrip(s: Story, { mobile, token, orders, lookUp, gone }: Door) {
  s.change('app', 'page', 'empty');
  const j = s.send('app');
  j.work(4, 'is in the app, which wants to show one order');
  j.ask('gateway', mobile, { label: token ? 'Show order 7, I am Ana' : 'Show order 7', say: 'goes to the gateway, over the slow mobile network' });
  if (!token) {
    j.work(5, 'is at the gateway, which finds no token');
    j.fail('app', mobile, { label: 'Who are you?', say: 'is turned away at the door' }, 'error');
    return j.work(4, 'was turned away at the door. No service had to do anything');
  }
  j.work(5, 'is at the gateway, which checks who is asking, once for all services');
  if (lookUp) {
    j.ask('registry', HOP, { label: 'Where is Orders?', say: 'asks the registry for the address of Orders' });
    j.work(4, 'is at the registry, which has a list of all services that are running');
    j.answer('gateway', HOP, { label: '10.0.0.9', say: 'brings the address back' });
    j.work(3, 'is at the gateway, which now knows the way');
  }
  const [, label, answer] = ASKS.orders;
  const others = (['customers', 'stock'] as const).map((part) => () => {
    const a = s.send('gateway', { aside: true });
    a.ask(part, HOP, { say: '' });
    a.work(part === 'customers' ? WORK + 5 : WORK, '');
    a.answer('gateway', HOP, { say: '' });
  });
  s.together(...others, () => {
    j.ask(orders, HOP, { label, say: 'goes to Orders. At the same time the gateway asks the two others' });
    if (gone) return j.fail('gateway', HOP, { label: 'Nobody here', say: 'finds nobody at the old address' });
    j.work(WORK, 'is at Orders, which also gets the token and sees that it is for Ana');
    j.answer('gateway', HOP, { label: answer, say: 'comes back to the gateway' });
  });
  if (gone) {
    j.fail('app', mobile, { label: 'Error', say: 'goes back without the order' });
    return j.work(4, 'has failed. Orders is running, but the gateway does not know where');
  }
  j.waited('waits at the gateway until all three answers are there');
  j.work(3, 'is at the gateway, which puts the three answers together');
  j.answer('app', mobile, { label: 'The whole page', say: 'brings everything back in one answer' });
  s.change('app', 'page', 'full');
  j.work(4, `is done, after one trip over the mobile network: ${Math.round(j.request.end - j.request.start)} ms`);
}

function story() {
  const s = new Story();
  s.hidden(...DOOR, ...MOVED, ...REGISTRY);
  s.initially('orders', 'field', '10.0.0.5');

  s.step('Three trips', 'The app calls every service', 'The shop is now split into services. To show one order, the app on the phone needs three of them. Each question travels over the slow mobile network, one after the other. The app also has to know every service.', () => threeTrips(s, MOBILE, true));

  s.step('One door', 'One door for all: the API gateway', 'The app now sends one request to the gateway. The gateway asks the three services at the same time, over the fast network inside, and sends back one answer. If a service is split again, only the gateway has to know.', () => {
    s.hide(...DIRECT);
    s.show(...DOOR);
    oneTrip(s, { mobile: MOBILE, token: true, orders: 'orders' });
  });

  s.step('Who are you?', 'Check people at the door', 'After login the app has a token: a signed note that says who you are. The first request here has none and is turned away. The second one has it. The gateway passes the token on, so every service knows who is asking.', () => {
    oneTrip(s, { mobile: MOBILE, token: false, orders: 'orders' });
    s.pause(6);
    oneTrip(s, { mobile: MOBILE, token: true, orders: 'orders' });
  });

  s.step('A new address', 'Services move all the time', 'Orders gets a new version and starts on another machine, with another address. That is normal: it can happen many times a day. But the gateway still has the old address, and finds nobody there.', () => {
    s.change('orders2', 'field', '10.0.0.9');
    s.show('orders2');
    s.health('orders', 'down');
    s.pause(6);
    oneTrip(s, { mobile: MOBILE, token: true, orders: 'orders', gone: true });
  });

  s.step('Ask the registry', 'Ask who is where: service discovery', 'Every service tells the registry its address when it starts, and keeps saying that it is still there. The gateway asks the registry first, and then goes to the right machine. Now services may move whenever they like.', () => {
    s.hide('orders', roadName('gateway', 'orders'));
    s.show(...REGISTRY, ...MOVED);
    const hello = s.send('orders2', { message: true });
    hello.work(4, 'is at Orders, which has just started');
    hello.ask('registry', HOP * 2, { label: 'Orders is at 10.0.0.9', say: 'tells the registry the new address' });
    hello.work(6, 'is at the registry, which writes the address down');
    oneTrip(s, { mobile: MOBILE, token: true, orders: 'orders2', lookUp: true });
  });
  return s.told();
}

/** One page on its own, for free play. */
function onePage(door: string, token: string, mobile: number) {
  const s = new Story();
  s.initially('app', 'page', 'empty');
  if (door === 'none') {
    s.hidden(...DOOR, ...MOVED, ...REGISTRY);
    threeTrips(s, mobile, token === 'yes');
  } else {
    s.hidden(...DIRECT, 'orders', roadName('gateway', 'orders'));
    s.initially('orders2', 'field', '10.0.0.9');
    oneTrip(s, { mobile, token: token === 'yes', orders: 'orders2', lookUp: true });
  }
  return s.run();
}

export const frontDoor: Lesson = {
  id: 'front-door',
  title: 'The front door',
  idea: 'Put one gateway in front of all services, so that apps need only one address, one request and one check of who is asking.',
  reading: [pattern('API gateway', 'apigateway'), pattern('Access token', 'security/access-token'), pattern('Service registry', 'service-registry'), pattern('Client-side discovery', 'client-side-discovery')],
  map: {
    parts: [
      { id: 'app', kind: 'browser', name: 'Phone app', along: 0, across: 0.5 },
      { id: 'registry', kind: 'dns', name: 'Registry', along: 0.46, across: 0.13 },
      { id: 'gateway', kind: 'service', name: 'API gateway', along: 0.46, across: 0.5 },
      { id: 'orders', kind: 'service', name: 'Orders', along: 1, across: 0.13 },
      { id: 'orders2', kind: 'service', name: 'Orders', along: 1, across: 0.38 },
      { id: 'customers', kind: 'service', name: 'Customers', along: 1, across: 0.63 },
      { id: 'stock', kind: 'service', name: 'Stock', along: 1, across: 0.88 },
    ],
    roads: [
      { a: 'app', b: 'orders' },
      { a: 'app', b: 'customers' },
      { a: 'app', b: 'stock' },
      { a: 'app', b: 'gateway' },
      { a: 'registry', b: 'gateway' },
      { a: 'registry', b: 'orders2' },
      { a: 'gateway', b: 'orders' },
      { a: 'gateway', b: 'orders2' },
      { a: 'gateway', b: 'customers' },
      { a: 'gateway', b: 'stock' },
    ],
    height: { wide: 390, tall: 520 },
    wideFrom: 820,
  },
  mapLabel: 'Animated map. A phone app first asks three services itself. Then a gateway stands between them, and a registry tells it where each service is.',
  rows: [
    { id: 'app', name: 'Phone app' },
    { id: 'registry', name: 'Registry' },
    { id: 'gateway', name: 'API gateway' },
    { id: 'orders', name: 'Orders old', h: 14, gap: 16 },
    { id: 'orders2', name: 'Orders', h: 22, gap: 16 },
    { id: 'customers', name: 'Customers', h: 22, gap: 16 },
    { id: 'stock', name: 'Stock', h: 22 },
  ],
  trailLabel: 'Timeline of the same requests, with one row for each part. The long lines are trips over the mobile network.',
  trailInPlay: true,
  msPerSecond: 25,
  followed: 'Yellow request',
  say: sayCall,
  key: ['request', 'answer', 'failed', ['message', 'service says where it is']],
  lesson: {
    kind: 'script',
    ...story(),
    play: {
      action: 'Open the page',
      run: ({ door, token, mobile }) => ({ log: onePage(door, token, Number(mobile)), axisEnd: onePage('none', 'yes', Number(mobile)).end }),
    },
  },
  play: {
    title: 'Try it yourself',
    text: 'Make the mobile network slower, and open the page with and without a gateway. Compare the times. Then try it without a token.',
    controls: [
      { kind: 'choice', id: 'door', name: 'The app calls', options: [{ value: 'none', name: 'Every service' }, { value: 'gateway', name: 'The gateway' }], start: 'none' },
      { kind: 'choice', id: 'token', name: 'Token', options: [{ value: 'yes', name: 'Yes' }, { value: 'no', name: 'No' }], start: 'yes' },
      { kind: 'range', id: 'mobile', name: 'Mobile network, one way', min: 20, max: 120, step: 10, start: '40', show: (ms) => `${ms} ms` },
    ],
  },
  points: [
    { title: 'One request for one page', text: 'The gateway collects the answers on the fast network inside. The phone waits for only one trip.' },
    { title: 'Check once, pass it on', text: 'The gateway checks the token. It sends it along, so that each service still knows who is asking and what they may see.' },
    { title: 'Look up the address', text: 'Services come and go. A registry knows where each one runs right now.' },
  ],
  challenge: {
    question: 'The shop builds a second app, for a smart watch. It shows much less than the phone app. What is a good way?',
    options: [
      { text: 'Give the watch its own small gateway', right: true, reply: 'Yes. This is called a backend for frontend: one gateway for each kind of app, and each sends exactly what its app needs. The services stay as they are.' },
      { text: 'Let the watch call the services itself', reply: 'Then the watch has the problem from step 1: many trips over a slow network.' },
      { text: 'Send the watch the full page of the phone', reply: 'It would work, but the watch waits for a lot of data that it never shows.' },
    ],
    watch: { door: 'gateway', token: 'yes', mobile: '120' },
  },
  note: 'All times are examples, and the animation runs about 40 times slower than real life. A phone could also ask the three services at the same time, but it would still need three connections and three checks. Real gateways remember addresses for a while, and there is more than one gateway, so that the door itself cannot break.',
};
