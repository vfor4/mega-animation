import { World, type Proc, type Req } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, trouble, troubleBand, userRow, users } from './parts';

const DOWN = { down: 'down' };
const EVERY = 40;

function build(start: Record<string, string>): World {
  const w = new World({ hop: 14, stations: Object.fromEntries(['s1', 's2', 's3'].map((s) => [s, { slots: 4, line: 6 }])), start: { ...start, pick: 's1', view: 'none' } });
  let turn = 0;
  let good = 0;
  const dead = (s: string) => s === 's2' && w.get('two') === 'down';
  const NAME: Record<string, string> = { s1: 'server 1', s2: 'server 2', s3: 'server 3' };

  /** The next server on the list. Those that do not answer are not on it. */
  function choose() {
    const all = w.get('servers') === 'one' ? ['s1'] : ['s1', 's2', 's3'].filter((s) => s !== 's2' || w.get('view') !== 'out');
    return all[turn++ % all.length];
  }
  const setView = () => w.put('view', w.get('servers') === 'one' ? 'none' : 'in');
  w.on('servers', setView);
  w.on('checks', (v) => { if (v === 'off') setView(); });

  function* check(c: Req): Proc {
    const s = c.kind;
    yield* c.go(s, undefined, 10);
    if (dead(s)) c.fail(); else c.answer();
    yield* c.go('lb', undefined, 10);
    if (s !== 's2' || w.get('checks') === 'off') return;
    const view = w.get('view');
    const ok = c.look !== 'fail';
    if (view === 'in') { w.move(ok ? 2 : 3); if (!ok) w.put('view', 'doubt'); }
    else if (view === 'doubt') { w.move(ok ? 4 : 5); w.put('view', ok ? 'in' : 'out'); good = 0; }
    else if (view === 'out') { good = ok ? good + 1 : 0; if (good === 2) { w.move(7); w.put('view', 'in'); } }
  }
  w.run((function* (): Proc {
    for (;;) {
      yield* w.wait(EVERY);
      if (w.get('checks') === 'on') for (const s of w.get('servers') === 'one' ? ['s1'] : ['s1', 's2', 's3']) w.spawn(s, 'lb', check, { shape: 'check' });
    }
  })());

  w.traffic(() => (w.get('traffic') === 'high' ? 0.15 : 0.05), function* (r) {
    yield* r.go('lb', 'is going to the load balancer');
    const s = choose();
    w.put('pick', s);
    if (s === 's2') w.move(1); else if (w.get('view') === 'out') w.move(6);
    yield* r.go(s, `was sent to ${NAME[s]}`);
    const refused = `came back with an error from ${NAME[s]}`;
    if (dead(s)) r.fail(refused);
    else {
      const served = yield* r.in(s, () => r.work(38 + 14 * w.rnd(), `is being handled by ${NAME[s]}`), { say: `is waiting in line at ${NAME[s]}` });
      if (!served || dead(s)) r.fail(refused); else r.answer();
      if (!served) { yield* r.go('lb', `was refused, because the line at ${NAME[s]} is full`); yield* r.go('u', 'is on its way back with an error'); return; }
    }
    yield* r.go('lb', r.look === 'fail' ? `failed, because ${NAME[s]} is down` : 'has its answer and is on its way back');
    yield* r.go('u', r.look === 'fail' ? 'is on its way back with an error' : 'has its answer and is on its way back');
  }, { from: 'u' });
  return w;
}

const busy = (id: string) => (s: import('../engine/snap').Snap) => s.held(id) === 4 && s.waiting(id) > 0 && '=All busy';

export const moreServers: Lesson = {
  id: 'more-servers',
  title: 'More servers',
  heading: 'How a load balancer works',
  idea: 'One server can only do so much at the same time. A load balancer shares the requests between several servers, and stops using a server that no longer answers.',
  follow: 'Yellow request',
  start: { traffic: 'normal', servers: 'one', two: 'ok', checks: 'off' },
  build,
  map: {
    label: 'Animated map. Users reach a load balancer, which sends each request to one of up to three servers.',
    height: [370, 560],
    nodes: [
      users([0.04, 180], [0.5, 30]),
      { id: 'lb', kind: 'dial', name: 'Load balancer', wide: [0.42, 180], tall: [0.5, 215], label: ['below', 'right'], state: (s) => ({ v: s.v('pick'), was: s.was('pick'), since: s.since('pick') }) },
      { id: 's2', kind: 'panel', name: 'Server 2', slots: 4, wide: [1, 50], tall: [0.13, 480], when: ['servers', 'three'], bad: trouble('two', DOWN) },
      { id: 's1', kind: 'panel', name: 'Server 1', slots: 4, wide: [1, 180], tall: [0.5, 480], bad: busy('s1') },
      { id: 's3', kind: 'panel', name: 'Server 3', slots: 4, wide: [1, 310], tall: [0.87, 480], when: ['servers', 'three'], bad: busy('s3') },
    ],
    roads: [{ a: 'u', b: 'lb' }, { a: 'lb', b: 's2', stub: 90, out: [-14, -14], cut: (s) => s.v('view') === 'out' }, { a: 'lb', b: 's1', stub: 90 }, { a: 'lb', b: 's3', stub: 90, out: [14, 14] }],
  },
  trail: {
    label: 'Time trail of the same requests. One row for users, the load balancer and each server.',
    rows: [
      userRow(),
      { id: 'lb', name: 'Load balancer', short: 'Balancer', h: 12 },
      { id: 's1', name: 'Server 1', slots: 4, line: true },
      { id: 's2', name: 'Server 2', slots: 4, line: true, band: troubleBand('two', DOWN) },
      { id: 's3', name: 'Server 3', slots: 4, line: true },
    ],
  },
  figures: [
    { name: 'Places in use', value: (s) => (s.v('servers') === 'one' ? `${s.held('s1')} of 4` : `${s.held('s1') + s.held('s2') + s.held('s3')} of 12`) },
    { name: 'Requests answered', value: (s) => s.good('request') },
    { name: 'Time for one request', value: (s) => s.time('request') },
  ],
  steps: [
    { tab: 'One server', title: 'One server is enough', text: 'All requests come in through the load balancer, but it has only one server to choose. The server works on four requests at a time, and that is enough for now.', set: { traffic: 'normal', servers: 'one', two: 'ok', checks: 'off' } },
    { tab: 'More users', title: 'More users than one server can handle', text: 'Three times as many requests arrive. The four places are always taken, so a line grows in front of the server. When the line is full, new requests are refused.', set: { traffic: 'high' } },
    { tab: 'Three servers', title: 'Add two servers', text: 'The load balancer gives each request to the next server in turn. The same traffic now fits, and hardly anybody waits.', set: { servers: 'three' } },
    { tab: 'One breaks', title: 'Server 2 breaks, and nobody notices', text: 'The load balancer does not know it. It still sends every third request to a server that is down, so one user in three gets an error.', set: { two: 'down' } },
    { tab: 'Health checks', title: 'Ask every server: are you OK?', text: 'The small squares are health checks. After two bad answers in a row, server 2 gets no more requests. The other two share its work.', set: { checks: 'on' } },
    { tab: 'It is back', title: 'Server 2 comes back', text: 'The checks never stop, also for a server that is out. After two good answers in a row, it gets requests again. Nobody has to do anything.', set: { two: 'ok' } },
  ],
  controls: [
    { key: 'traffic', name: 'Traffic', options: [['normal', 'Normal'], ['high', 'High']] },
    { key: 'servers', name: 'Servers', options: [['one', 'One'], ['three', 'Three']] },
    { key: 'two', name: 'Server 2', options: [['ok', 'Healthy'], ['down', 'Down']] },
    { key: 'checks', name: 'Health checks', options: [['off', 'Off'], ['on', 'On']] },
  ],
  key: [['ring', 'request going out'], ['full', 'answer coming back'], ['fail', 'failed'], ['check', 'health check']],
  states: {
    title: 'Three ways to get more done',
    text: 'You can make one server bigger, or use more servers. <strong>More servers also help when one of them breaks</strong>, and that is usually the better reason.',
    cards: [
      { title: 'A bigger server', drawing: ink.box(36, 4, 78, 56) + ink.path('M50 20h50M50 32h50M50 44h50'), text: 'Simple, and nothing in the program changes. But there is a biggest one, and when it breaks, everything stops.' },
      { title: 'More servers', drawing: ink.box(4, 16, 38, 32) + ink.box(56, 16, 38, 32) + ink.box(108, 16, 38, 32), text: 'Add as many as you need, and take one out for repairs. For this, no server may keep something that the others don’t have.' },
      { title: 'A line in front', drawing: ink.node(12) + ink.node(32) + ink.node(52) + ink.node(72) + ink.box(100, 14, 46, 36), text: 'A short line smooths out small peaks. A long one only makes everybody late, so refuse requests when it is full.' },
    ],
  },
  flow: {
    title: 'What the load balancer thinks of server 2',
    text: 'The load balancer cannot see inside a server. It only knows how the last checks ended. The yellow box is its opinion right now.',
    label: 'Live state diagram for server 2, with the states in use, in doubt and out, and seven numbered moves.',
    height: 450,
    boxes: {
      in: { name: 'In use', at: [0, 155], sub: () => ({ text: 'gets requests' }) },
      doubt: { name: 'In doubt', at: [1, 155], sub: () => ({ text: 'one bad check' }) },
      out: { name: 'Out', at: [0.5, 390], sub: () => ({ text: 'gets only checks' }) },
    },
    arrows: [
      { from: ['in', 't', -0.68], to: ['in', 't', -0.36], label: 'request' },
      { from: ['in', 't', 0.36], to: ['in', 't', 0.68], label: 'good check' },
      { from: ['in', 'r', -0.45], to: ['doubt', 'l', -0.45], label: 'bad check' },
      { from: ['doubt', 'l', 0.5], to: ['in', 'r', 0.5], label: 'good check', words: [0, 24, 'center'] },
      { from: ['doubt', 'b', 0.2], to: ['out', 'r', 0.2], label: 'second bad check', words: [-18, -8] },
      { from: ['out', 'l', 0.6], to: ['out', 'l', -0.1], label: 'others work', words: [-17, 0], reach: 58 },
      { from: ['out', 't', -0.4], to: ['in', 'b', 0.3], label: 'two good checks', words: [19, 11] },
    ],
    state: (s) => (s.v('view') === 'none' ? null : s.v('view')),
    live: (s) => ({ none: 'There is only one server. Watch a move, or change server 2 here to add the others.', in: s.v('two') === 'down' ? 'In use, although server 2 is down. The load balancer has not noticed it yet.' : 'In use. Server 2 gets every third request.', doubt: 'In doubt. One check failed, which can be bad luck. The next check decides.', out: s.v('two') === 'down' ? 'Out. Servers 1 and 3 share the work, and the checks go on.' : 'Out, but server 2 works again. It needs two good checks in a row.' })[s.v<string>('view')]!,
    controls: ['two'],
    needs: { servers: 'three', checks: 'on' },
    moves: [
      { title: 'It gets a request', text: 'The load balancer goes round: server 1, server 2, server 3, and again. This is called round robin. It works well when all requests are about the same size.', set: 'nginx: <code>upstream</code> uses round robin by default', watch: [{ servers: 'three', checks: 'on' }] },
      { title: 'A check is good', text: 'The load balancer calls a small page of each server every few seconds. A good answer changes nothing.', set: 'HAProxy: <code>option httpchk</code>, <code>inter</code>', watch: [{ servers: 'three', checks: 'on' }] },
      { title: 'A check is bad', text: 'One bad answer can be a short pause of the server or a lost packet. The server still gets requests.', set: 'HAProxy: <code>fall</code> is how many bad checks it takes', watch: [{ servers: 'three', checks: 'on' }, 2, { two: 'down' }] },
      { title: 'It was only bad luck', text: 'The next check is good again, so the server is fully trusted. Without this step, servers would go in and out all the time.', watch: [{ servers: 'three', checks: 'on' }, 2, { two: 'down' }, 3, { two: 'ok' }] },
      { title: 'It is taken out', text: 'The second bad check in a row. From now on nobody is sent there. Until this moment, some users got an error.', set: 'Kubernetes: <code>readinessProbe</code> with <code>failureThreshold</code>', watch: [{ servers: 'three', checks: 'on' }, 2, { two: 'down' }] },
      { title: 'The others do its work', text: 'Two servers now get the traffic of three. Always keep enough room for this, or the next one breaks too.', watch: [{ servers: 'three', checks: 'on', traffic: 'high' }, 2, { two: 'down' }, 5] },
      { title: 'It is back', text: 'Two good checks in a row are enough here. A server that has just started is often slow at first, so some load balancers give it only a little work in the beginning.', set: 'HAProxy: <code>rise</code> and <code>slowstart</code>', watch: [{ servers: 'three', checks: 'on' }, 2, { two: 'down' }, 5, { two: 'ok' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['The load balancer can break too', 'It is one machine in front of everything. In real systems there are two, and the second one takes over its address. Cloud providers do this for you.'],
      ['Where is the shopping cart?', 'If server 1 keeps your cart in its memory, server 3 does not know it. Put such data into a database or a shared cache, so that every server can answer.'],
      ['What should a check ask?', 'A check that only says “I am here” misses a server that lost its database. A check that asks the database takes <strong>all</strong> servers out when the database is slow. Choose with care.'],
      ['Other ways to choose', 'Round robin ignores that some requests take longer. “Least connections” picks the server with the fewest open requests. The lesson <a href="#/strategy">Strategy</a> compares them.'],
      ['Leaving without errors', 'Before you stop a server for an update, take it out first and let it finish what it has started. This is called draining.'],
      ['Try another server', 'Many load balancers send a failed request to the next server. That is fine for reading a page, but dangerous for a payment, which could then happen twice.'],
    ],
  },
  code: {
    title: 'A small load balancer in Java',
    java: `
class LoadBalancer {
    private final List<Server> servers;
    private final AtomicInteger turn = new AtomicInteger();

    LoadBalancer(List<Server> servers) {
        this.servers = servers;
        Executors.newSingleThreadScheduledExecutor()
            .scheduleWithFixedDelay(this::checkAll, 0, 5, TimeUnit.SECONDS);
    }

    Server next() {
        var inUse = servers.stream().filter(Server::inUse).toList();
        if (inUse.isEmpty()) throw new IllegalStateException("no server left");
        return inUse.get(Math.floorMod(turn.getAndIncrement(), inUse.size()));
    }

    private void checkAll() {
        for (var server : servers) server.record(server.isHealthy());
    }
}

class Server {
    private volatile boolean inUse = true;
    private int streak;                       // equal results that disagree with inUse

    boolean inUse() { return inUse; }

    void record(boolean healthy) {
        streak = healthy == inUse ? 0 : streak + 1;
        if (streak < 2) return;               // one result can be bad luck
        inUse = healthy;
        streak = 0;
    }

    boolean isHealthy() { /* GET /health with a short timeout */ return true; }
}`,
    notes: [
      { text: 'You will rarely write this yourself. nginx, HAProxy, Envoy and every cloud provider have a tested one. It is short enough to show the idea, though.' },
      { title: 'Why floorMod?', text: 'The counter becomes negative after two billion requests. With <code>%</code> the index would be negative too, and the program would crash.' },
      { title: 'A check needs a timeout', text: 'Here one thread checks all servers. If one check hangs, the others are not checked any more.' },
    ],
  },
  points: [
    ['Two servers are the minimum', 'One for the work and one for the day when the first breaks. Keep enough room that the rest can carry the load.'],
    ['Check, and check again', 'Take a server out after a few bad checks, and let it back in after a few good ones. One result says little.'],
    ['Servers must be equal', 'It only works if any server can answer any request. Keep the data somewhere else.'],
  ],
  challenge: {
    question: 'Use three servers with health checks and high traffic. Set server 2 to Down and look at “Requests answered”. Why does it fall for a moment, although the checks are on?',
    answer: 'The load balancer needs two bad checks before it reacts. Until then, every third request still goes to the broken server. Faster checks make this time shorter, but they also react to every small hiccup.',
  },
  sources: [
    ['HTTP load balancing', 'https://docs.nginx.com/nginx/admin-guide/load-balancer/http-load-balancer/', 'nginx'],
    ['Implementing health checks', 'https://aws.amazon.com/builders-library/implementing-health-checks/', 'Amazon Builders’ Library'],
    ['Load balancing at the frontend', 'https://sre.google/sre-book/load-balancing-frontend/', 'Google SRE Book'],
  ],
};
