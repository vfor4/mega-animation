import type { Snap } from '../engine/snap';
import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink } from './parts';

const FAR = 42;
const NEAR = 14;
const RANK = ['none', 'known', 'open', 'safe'];

function build(start: Record<string, string>): World {
  const w = new World({ stations: { dns: { slots: 1 }, srv: { slots: 3 } }, start: { ...start, conn: 'none' } });
  const far = () => (w.get('place') === 'far' ? FAR : NEAR);
  const down = (to: string) => { if (RANK.indexOf(w.get('conn')) <= RANK.indexOf(to)) return; w.move(to === 'none' ? 7 : 6); w.put('conn', to); };

  /** One question over the road and its answer: a round trip. */
  function* trip(r: Req, to: string, ask: string, work: [ms: number, say: string], answer: string, ms: number): Proc {
    if (r.root === r) r.data.trips = (r.data.trips ?? 0) + 1;
    r.again();
    yield* r.go(to, ask, ms);
    yield* r.in(to, () => r.work(...work));
    r.answer();
    yield* r.go('u', answer, ms);
  }
  const file = (name: string, again: boolean) => function* (r: Req): Proc {
    r.look = 'ring';
    yield* trip(r, 'srv', `asks the server for ${name}`, [20, `is being answered: the server prepares ${name}`], `brings ${name} back`, far());
    w.move(again ? 5 : 4);
  };
  function* visit(r: Req): Proc {
    const fresh = w.get('conn') !== 'safe';
    if (w.get('conn') === 'none') {
      yield* trip(r, 'dns', 'asks DNS: what is the address of shop.example?', [4, 'is being looked up'], 'brings the address back: 203.0.113.7', NEAR);
      w.move(1); w.put('conn', 'known');
    }
    if (w.get('conn') === 'known') {
      yield* trip(r, 'srv', 'says hello to the server (TCP)', [2, 'is accepted: the server says hello too'], 'brings back “hello”, so the connection is open', far());
      w.move(2); w.put('conn', 'open');
    }
    if (w.get('conn') === 'open') {
      yield* trip(r, 'srv', 'offers a secret key (TLS)', [3, 'is checked: the server proves who it is'], 'brings back the certificate, so nobody can read along', far());
      w.move(3); w.put('conn', 'safe');
    }
    r.data.setup = w.now - r.t0;
    yield* file('the page', !fresh)(r);
    if (w.get('files') === 'three') {
      const more = ['the style sheet', 'the picture', 'the script'].map((name) => r.send('file', file(name, true)));
      yield* r.idle(w.all(more), 'waits for three more files, which share one connection');
      r.data.trips++; // They travel side by side.
    }
    r.done = `is complete after ${Math.round(w.now - r.t0)} ms and ${r.data.trips} round trips`;
  }
  w.run((function* (): Proc {
    for (;;) {
      const r = w.spawn('visit', 'u', visit, { follow: true });
      yield* w.all([r]);
      yield* w.wait(22);
      if (w.get('has') !== 'open') { down('known'); yield* w.wait(12); }
      if (w.get('has') === 'nothing') { down('none'); yield* w.wait(12); }
    }
  })());
  return w;
}

const last = (s: Snap) => s.w.reqs.filter((r) => r.kind === 'visit' && r.end !== null && r.end <= s.t).at(-1);

export const oneRequest: Lesson = {
  id: 'one-request',
  title: 'One request',
  heading: 'What happens in one request',
  idea: 'Before a page can travel, the browser needs an address, a connection and a secret key. Each of them costs a trip to the other side and back, so it pays to keep what you have.',
  follow: 'Yellow request',
  start: { has: 'nothing', place: 'near', files: 'one' },
  build,
  map: {
    label: 'Animated map. A browser asks a DNS server for an address and then talks to a web server.',
    height: [330, 520],
    nodes: [
      { id: 'u', kind: 'browser', name: 'Browser', wide: [0.04, 200], tall: [0.5, 48], label: ['below', 'right'] },
      { id: 'dns', kind: 'panel', name: 'DNS', slots: 1, wide: [0.42, 60], tall: [0.16, 260] },
      { id: 'srv', kind: 'panel', name: 'Web server', slots: 3, wide: [1, 200], tall: [0.64, 440], note: (s) => (s.v('place') === 'far' ? 'on another continent' : 'close by') },
    ],
    roads: [{ a: 'u', b: 'dns', out: [-14, -16] }, { a: 'u', b: 'srv', out: [8, 16], link: (s) => s.v('conn') }],
  },
  trail: {
    label: 'Time trail of the same visits. One row for the browser, DNS and the web server.',
    rows: [
      { id: 'dns', name: 'DNS', h: 20 },
      { id: 'u', name: 'Browser', h: 26, band: { key: 'conn', show: (v) => ({ none: null, known: { word: 'address', tone: 'pale' as const }, open: { word: 'open', tone: 'pale' as const }, safe: { word: 'safe', tone: 'soft' as const } })[v as 'none'] } },
      { id: 'srv', name: 'Web server', short: 'Server', slots: 3 },
    ],
  },
  figures: [
    { name: 'Round trips, one after the other', value: (s) => `${last(s)?.data.trips ?? '–'}` },
    { name: 'Until it was complete', value: (s) => { const r = last(s); return r ? `${Math.round(r.end! - r.t0)} ms` : '–'; } },
    { name: 'Time spent on set-up', value: (s) => { const r = last(s); return r ? `${Math.round((r.data.setup / (r.end! - r.t0)) * 100)}%` : '–'; } },
  ],
  steps: [
    { tab: 'A first visit', title: 'A first visit takes four round trips', text: 'The browser asks DNS for the address, opens a connection (TCP), agrees on a secret key (TLS), and only then asks for the page. Most of the time goes into the preparation.', set: { has: 'nothing', place: 'near', files: 'one' } },
    { tab: 'Far away', title: 'Distance counts for every trip', text: 'Now the server is on another continent. The server works just as fast, but each trip takes three times as long, and three of the four trips go there.', set: { place: 'far' } },
    { tab: 'Keep it open', title: 'Keep the connection open', text: 'The browser keeps the connection when the page is there. The next visit needs no address, no hello and no new key. One round trip is enough.', set: { has: 'open' } },
    { tab: 'Many files', title: 'Many files on one connection', text: 'A page needs more files. With HTTP/2 they all travel on the same connection at the same time, so three more files cost only one more round trip.', set: { files: 'three' } },
  ],
  controls: [
    { key: 'has', name: 'The browser still has', options: [['nothing', 'Nothing'], ['address', 'Address'], ['open', 'Connection']] },
    { key: 'place', name: 'Web server', options: [['near', 'Close by'], ['far', 'Far away']] },
    { key: 'files', name: 'Files', options: [['one', 'Only the page'], ['three', 'Three more']] },
  ],
  key: [['ring', 'question'], ['full', 'answer'], ['lock', 'safe connection']],
  states: {
    title: 'What each trip is good for',
    text: 'Each step needs the one before it, so <strong>they cannot run at the same time</strong>. That is why the number of trips matters more than the size of the page.',
    cards: [
      { title: 'DNS: the address', drawing: ink.box(4, 14, 142, 40) + ink.path('M16 27h34M16 41h26M70 27h62M70 41h48'), text: 'People use names, machines use numbers. DNS turns shop.example into an address. The answer may be kept for a while.' },
      { title: 'TCP: the connection', drawing: ink.path('M12 20h122l-9-8M138 44H16l9 8'), text: 'Both sides say hello and start to count what they send. From then on, lost pieces are noticed and sent again.' },
      { title: 'TLS: the secret', drawing: ink.path('M59 30v-9a16 16 0 0 1 32 0v9') + '<rect x="49" y="30" width="52" height="28" rx="5" fill="currentColor"/>', text: 'The server proves who it is, and both sides agree on a key. Nobody between them can read or change the messages.' },
    ],
  },
  flow: {
    title: 'The life of a connection',
    text: 'The yellow box is what the browser has right now. It is the same connection as in the demo above. Open a move to read about it, then watch it.',
    label: 'Live state diagram of a connection, from nothing to address known, connected and safe, with seven numbered moves.',
    height: 462,
    boxes: {
      none: { name: 'Nothing', at: [0, 70], sub: () => ({ text: 'only a name' }) },
      known: { name: 'Address', at: [1, 70], sub: () => ({ text: 'where it is' }) },
      open: { name: 'Connected', at: [1, 340], sub: () => ({ text: 'not safe yet' }) },
      safe: { name: 'Safe', at: [0, 340], sub: () => ({ text: 'ready to ask' }) },
    },
    arrows: [
      { from: ['none', 'r', -0.4], to: ['known', 'l', -0.4], label: 'ask DNS' },
      { from: ['known', 'b', 0.4], to: ['open', 't', 0.4], label: 'say hello', words: [-18, 0] },
      { from: ['open', 'l'], to: ['safe', 'r'], label: 'agree on a key' },
      { from: ['safe', 'b', -0.65], to: ['safe', 'b', -0.3], label: 'ask', words: [-4, 21, 'center'], reach: 40 },
      { from: ['safe', 'b', 0.3], to: ['safe', 'b', 0.65], label: 'ask again', words: [4, 21, 'center'], reach: 40 },
      { from: ['safe', 't', 0.4], to: ['known', 'b', -0.5], label: 'connection closed', words: [-18, -4], reach: 90 },
      { from: ['known', 'l', 0.5], to: ['none', 'r', 0.5], label: 'address too old', words: [0, 24, 'center'] },
    ],
    state: (s) => s.v('conn'),
    live: (s) => ({ none: 'The browser knows only the name of the shop. It has to ask DNS first.', known: 'The browser has the address, but there is no connection yet.', open: 'The connection is open, but everybody on the way could still read it.', safe: 'The connection is safe. A question and its answer now take one round trip.' })[s.v<string>('conn')]!,
    controls: ['has'],
    moves: [
      { title: 'Ask DNS', text: 'Your computer asks a DNS server, usually the one of your internet provider. It often knows the answer already, and if not, it asks around.', set: 'Look it up yourself: <code>dig example.com</code>', watch: [{ has: 'nothing' }] },
      { title: 'Say hello', text: 'TCP needs a message in each direction before the browser may send anything else. The third message of the handshake travels together with the next step.', set: 'In TCP these are called <code>SYN</code>, <code>SYN-ACK</code> and <code>ACK</code>', watch: [{ has: 'nothing' }] },
      { title: 'Agree on a key', text: 'TLS 1.3 does this in one round trip. The older TLS 1.2 needs two. The browser also checks the certificate here.', set: 'Look at it: <code>openssl s_client -connect example.com:443</code>', watch: [{ has: 'nothing' }] },
      { title: 'Ask for the page', text: 'Now the real question can go out. This is the only trip in which the server does something for the user.', set: 'HTTP: <code>GET / HTTP/2</code>', watch: [{ has: 'nothing' }] },
      { title: 'Ask again', text: 'The connection is still there, so there is nothing to prepare. This is the cheapest request that you can make.', set: 'HTTP/1.1 and HTTP/2 keep connections open unless one side closes them', watch: [{ has: 'open' }, 4] },
      { title: 'The connection is closed', text: 'After some quiet time, one side closes the connection, because each open connection takes memory. The next visit starts with a new hello.', set: 'nginx: <code>keepalive_timeout</code>', watch: [{ has: 'address' }] },
      { title: 'The address gets too old', text: 'DNS says how long an answer may be kept. After that time the browser has to ask again, because the shop could have moved.', set: 'DNS: the <code>TTL</code> of the record', watch: [{ has: 'nothing' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['HTTP/3 needs fewer trips', 'It uses QUIC instead of TCP. The hello and the key travel together, so a new connection needs one round trip less.'],
      ['Bring the server closer', 'Nobody can make light faster. A <strong>content delivery network</strong> puts copies in many cities, so most trips are short.'],
      ['Before HTTP/2', 'With HTTP/1.1 a connection answers one question after the other. Browsers therefore open up to six connections to the same server.'],
      ['The first bytes are slow', 'A new TCP connection starts with only a few packets and sends more when they arrive. A connection that is already warm is faster for big files too.'],
      ['Several caches for one address', 'The browser, the operating system and the DNS server all remember the answer. That is why a new address can take a while to reach everybody.'],
      ['Between services it is the same', 'When one service calls another, it pays for the same trips. That is why clients and databases use a <strong>connection pool</strong>.'],
    ],
  },
  code: {
    title: 'Keep the connection in Java',
    java: `
// One client for the whole program. It keeps connections open.
static final HttpClient CLIENT = HttpClient.newBuilder()
    .version(HttpClient.Version.HTTP_2)       // many files on one connection
    .connectTimeout(Duration.ofSeconds(2))    // DNS and TCP may not take longer
    .build();

String load(String path) throws IOException, InterruptedException {
    var request = HttpRequest.newBuilder(URI.create("https://shop.example" + path))
        .timeout(Duration.ofSeconds(5))       // for the whole answer
        .build();
    return CLIENT.send(request, HttpResponse.BodyHandlers.ofString()).body();
}

// All files at the same time, on the same connection.
List<String> loadAll(List<String> paths) {
    var answers = paths.stream()
        .map(p -> HttpRequest.newBuilder(URI.create("https://shop.example" + p)).build())
        .map(r -> CLIENT.sendAsync(r, HttpResponse.BodyHandlers.ofString()))
        .toList();
    return answers.stream().map(a -> a.join().body()).toList();
}`,
    notes: [
      { text: 'This is the HTTP client that comes with Java. You don’t need a library for it.' },
      { title: 'Do not make a client per request', text: 'It is the most common mistake here. Each new client starts without connections, so every request pays for all the trips again.' },
      { title: 'Read the whole answer', text: 'A connection can only be used again when its last answer has been read to the end.' },
      { title: 'It does not wait forever', text: 'Java closes a quiet connection after a while. You can change the time with <code>jdk.httpclient.keepalive.timeout</code>.' },
    ],
  },
  points: [
    ['Count the round trips', 'For small pages, the trips cost more than the data. Ask first how many there are, and then how long one takes.'],
    ['Keep what you have', 'An address, a connection and a key can all be used again. The second request is much cheaper than the first.'],
    ['Distance is a fact', 'A faster server does not help against a long way. Fewer trips or a closer server do.'],
  ],
  challenge: {
    question: 'Put the server far away and let the browser start with nothing. Then choose between a server that works twice as fast and a browser that keeps its connection. Which one helps more?',
    answer: 'The connection. The server works for 20 ms, so twice as fast saves 10 ms. An open connection saves the DNS trip and two long trips, which is about 200 ms here.',
  },
  sources: [
    ['How browsers work', 'https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work', 'MDN'],
    ['The Transport Layer Security Protocol 1.3', 'https://www.rfc-editor.org/rfc/rfc8446', 'RFC 8446'],
    ['High Performance Browser Networking', 'https://hpbn.co/', 'Ilya Grigorik'],
  ],
};
