import { roadName, type Log } from '../log/types';
import { Script } from '../script/script';
import { sayScript } from '../views/say';
import type { Lesson, Step } from './lesson';

/* All times are examples, in ms. */
const TO_DNS = 15; // One way.
const TO_WEB = 40; // One way.
const LOOKUP = 10;
const ACCEPT = 2;
const KEYS = 6;
const BUILD_PAGE = 20;
const START = 4; // The browser, before the first message and after the last.
const THINK = 6; // The browser, between two messages.
const STOP = 5.5; // Where a step ends in that time, when the change on the map is complete.
const FADE = 16; // Time for the DNS server to appear.
const READING = 14; // The reader looks at the page before the second request.

const LINK = roadName('browser', 'web');

/** What the browser already has when it sends a request. */
export type Has = 'nothing' | 'address' | 'connection';

/** One visit to a page. Returns the moments between two messages where a step can end. */
function visit(s: Script, has: Has, toWeb: number): number[] {
  const stops: number[] = [];
  const stop = (say: string) => {
    stops.push(s.now + STOP);
    j.work(THINK, say);
  };
  const j = s.send('browser');
  j.hold();

  if (has === 'nothing') {
    j.work(START, 'is in the browser, which does not know the address of example.com yet');
    j.ask('dns', TO_DNS, { topic: 'DNS', label: 'Where is example.com?', say: 'asks the DNS server for the address of example.com' });
    j.work(LOOKUP, 'is at the DNS server, which looks up the name');
    j.answer('browser', TO_DNS, { label: '203.0.113.10', say: 'brings the address back to the browser' });
    s.change(LINK, 'link', 'known');
    stop('is back. The browser now knows the address');
  } else {
    j.work(START, has === 'address' ? 'is in the browser, which still remembers the address' : 'is in the browser, which still has an open connection');
  }

  if (has !== 'connection') {
    j.ask('web', toWeb, { topic: 'TCP', label: 'Can we talk?', say: 'asks the web server to open a connection' });
    j.work(ACCEPT, 'is at the web server, which accepts');
    j.answer('browser', toWeb, { label: 'Yes, go ahead', say: 'brings back a yes' });
    s.change(LINK, 'link', 'open');
    stop('is back. The connection is open, but not safe yet');

    j.ask('web', toWeb, { topic: 'TLS', label: 'My half of the key', say: 'brings the browser’s half of a secret key' });
    j.work(KEYS, 'is at the web server, which adds its own half of the key');
    j.answer('browser', toWeb, { label: 'My half, and my ID', say: 'brings the server’s half, and a certificate that proves who it is' });
    s.change(LINK, 'link', 'safe');
    stop('is back. Both sides now share a secret key');
  }

  j.ask('web', toWeb, { topic: 'HTTP', label: 'GET /', say: 'asks the web server for the page' });
  j.work(BUILD_PAGE, 'is at the web server, which prepares the page');
  j.answer('browser', toWeb, { label: '200 OK, here it is', say: 'brings the page to the browser' });
  s.change('browser', 'page', 'full');
  j.work(START, 'is home, and the browser shows the page');
  return stops;
}

const LINK_BEFORE: Record<Has, string> = { nothing: 'none', address: 'known', connection: 'safe' };

/** One visit on its own, for free play and for the tests. */
export function oneVisit(has: Has, roundTrip: number): Log {
  const s = new Script();
  s.initially(LINK, 'link', LINK_BEFORE[has]);
  s.initially('browser', 'page', 'empty');
  visit(s, has, roundTrip / 2);
  return s.log();
}

function story(): { log: Log; steps: Step[] } {
  const s = new Script(-FADE);
  s.initially(LINK, 'link', 'none');
  s.initially('browser', 'page', 'empty');
  s.initially('dns', 'shown', 'no');
  s.change('dns', 'shown', 'yes');
  s.pause(FADE);
  const [address, open, safe] = visit(s, 'nothing', TO_WEB);
  s.pause(READING / 2);
  const page = s.now;
  s.pause(READING / 2);
  visit(s, 'connection', TO_WEB);
  const log = s.log();
  const ends = [address, open, safe, page, log.end];
  const texts: Omit<Step, 'from' | 'to'>[] = [
    {
      tab: 'Find the address',
      title: 'Find the address',
      text: 'You type example.com, but computers find each other by number. The browser asks a DNS server, which works like an address book. Now it knows where to go, but nobody there is listening yet.',
    },
    {
      tab: 'Connect',
      title: 'Open a connection: TCP',
      text: 'The browser asks to talk, and the web server says yes. That is one round trip: one message out and one back. The connection is open, but others on the way could still read it.',
    },
    {
      tab: 'Make it safe',
      title: 'Make it safe: TLS',
      text: 'Both sides agree on a secret key, and the server proves who it is. That is one more round trip. Now nobody else can read the messages, but there is still no page.',
    },
    {
      tab: 'Get the page',
      title: 'Ask and answer: HTTP',
      text: 'At last the browser asks for the page and gets it. That took four round trips: one to the DNS server and three to the web server. Must every request take this long?',
    },
    {
      tab: 'Ask again',
      title: 'Ask again on the same connection',
      text: 'No. The connection is still open and safe, so the second request skips DNS, TCP and TLS. It needs only one round trip.',
    },
  ];
  return { log, steps: texts.map((text, i) => ({ ...text, from: i ? ends[i - 1] : log.start, to: ends[i] })) };
}

export const oneRequest: Lesson = {
  id: 'one-request',
  title: 'One request',
  idea: 'Before a browser can get its first page, it has to find the server, connect to it and make the connection safe.',
  map: {
    parts: [
      { id: 'browser', kind: 'browser', name: 'Browser', along: 0, across: 0.5 },
      { id: 'dns', kind: 'dns', name: 'DNS server', along: 1, across: 0.2 },
      { id: 'web', kind: 'server', name: 'Web server', along: 1, across: 0.78 },
    ],
    roads: [
      { a: 'browser', b: 'dns' },
      { a: 'browser', b: 'web' },
    ],
    height: { wide: 264, tall: 326 },
    wideFrom: 640,
  },
  mapLabel: 'Animated map. A message travels between a browser, a DNS server and a web server.',
  trailLabel: 'Timeline of the same messages. One row each for the DNS server, the browser and the web server, and one block for every round trip.',
  msPerSecond: 20,
  key: ['request', 'answer', 'open', 'safe', 'work', 'waiting'],
  rows: [
    { id: 'dns', name: 'DNS server' },
    { id: 'browser', name: 'Browser' },
    { id: 'web', name: 'Web server' },
  ],
  followed: 'Yellow dot',
  say: sayScript,
  lesson: {
    kind: 'script',
    ...story(),
    play: {
      action: 'Send a request',
      run: ({ has, trip }) => ({ log: oneVisit(has as Has, Number(trip)), axisEnd: oneVisit('nothing', Number(trip)).end }),
      after: (values) => ({ ...values, has: 'connection' }),
    },
  },
  play: {
    title: 'Try it yourself',
    text: 'Move the web server further away, or let the browser keep something from last time. Then send a request and count the round trips. Send it twice, and the second one uses the connection that is still open.',
    controls: [
      {
        kind: 'choice',
        id: 'has',
        name: 'The browser already has',
        options: [
          { value: 'nothing', name: 'Nothing' },
          { value: 'address', name: 'The address' },
          { value: 'connection', name: 'A connection' },
        ],
        start: 'nothing',
      },
      {
        kind: 'range',
        id: 'trip',
        name: 'Round trip to the web server',
        min: 20,
        max: 200,
        step: 10,
        start: '80',
        show: (ms) => `${ms} ms`,
      },
    ],
  },
  points: [
    { title: 'Distance costs time', text: 'Every round trip goes all the way to the server and back. A faster server does not make the road shorter.' },
    { title: 'A first visit takes four', text: 'One round trip for DNS, one for TCP, one for TLS and one for the page itself.' },
    { title: 'Keep the connection open', text: 'The next request on the same connection takes only one round trip.' },
  ],
  challenge: {
    question: 'A web server is far away: one round trip takes 200 ms. The DNS server is close: 40 ms. About how long does a first visit take?',
    options: [
      { text: 'About 240 ms', reply: 'Not quite. That counts DNS and one round trip to the web server. TCP and TLS each need one too.' },
      { text: 'About 440 ms', reply: 'Not quite. That counts two round trips to the web server. There are three: TCP, TLS and HTTP.' },
      { text: 'About 640 ms', right: true, reply: 'Yes. 40 ms for DNS, then three round trips of 200 ms for TCP, TLS and HTTP. The browser and the servers add a little work on top.' },
    ],
    watch: { has: 'nothing', trip: '200' },
  },
  note: 'All times are examples, and the animation runs about 50 times slower than real life. Real visits differ: the DNS server may have to ask others, and the newer HTTP/3 does the TCP and TLS steps in one round trip.',
};
