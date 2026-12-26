import type { Snap } from '../engine/snap';
import { World } from '../engine/world';
import type { Lesson } from './lesson';
import { ink, userRow, users } from './parts';

const SPEED: Record<string, number> = { s1: 26, s2: 26, s3: 95 };
const SLOTS = 4;
const NAMES: Record<string, string> = { round: 'round robin', random: 'random', least: 'least busy' };
const ORDER = ['round', 'random', 'least'];

function build(start: Record<string, string>): World {
  const w = new World({ hop: 13, stations: Object.fromEntries(Object.keys(SPEED).map((s) => [s, { slots: SLOTS, line: 6 }])), start: { ...start, pick: 's1', open1: 0, picked: 0 } });
  const all = Object.keys(SPEED);
  const open: Record<string, number> = { s1: 0, s2: 0, s3: 0 };
  let turn = 0;

  /** The strategies. They all answer the same question: which server is next? */
  const strategies: Record<string, () => string> = {
    round: () => all[turn++ % all.length],
    random: () => all[Math.floor(w.rnd() * all.length)],
    least: () => all.reduce((best, s) => (open[s] < open[best] ? s : best)),
  };
  w.on('strategy', (v) => w.move(4 + ORDER.indexOf(v)));

  w.traffic(() => (w.get('traffic') === 'high' ? 0.15 : 0.06), function* (r) {
    yield* r.go('lb', 'is going to the load balancer');
    const name = w.get<string>('strategy');
    yield* r.work(3, `makes the load balancer ask its strategy, ${NAMES[name]}`);
    const s = strategies[name]();
    open[s]++;
    w.put('pick', s);
    w.add('picked');
    w.move(1 + ORDER.indexOf(name));
    const no = s.slice(1);
    yield* r.go(s, `goes to server ${no}, as ${NAMES[name]} said`);
    const served = yield* r.in(s, () => r.work(SPEED[s] * (0.8 + 0.4 * w.rnd()), `is being handled by server ${no}${s === 's3' ? ', the slow one' : ''}`), { say: `is waiting in line at server ${no}` });
    if (served) r.answer(); else r.fail('came back with an error');
    yield* r.go('lb', served ? 'has its answer and is on its way back' : `was refused, because the line at server ${no} is full`);
    open[s]--;
    yield* r.go('u', served ? 'has its answer and is on its way back' : 'is on its way back with an error');
  }, { from: 'u' });
  return w;
}

const server = (id: string, wide: [number, number], tall: [number, number]) => ({ id, kind: 'panel' as const, name: `Server ${id.slice(1)}`, slots: SLOTS, wide, tall, note: () => (id === 's3' ? 'slow' : 'fast'), bad: (s: Snap) => s.waiting(id) > 1 && '=All busy' });

export const strategy: Lesson = {
  id: 'strategy',
  title: 'Strategy',
  heading: 'How the Strategy pattern works',
  idea: 'There are many ways to do the same job. Put each one into its own small object with the same method. Then you can swap it while the program runs, and the code that uses it stays the same.',
  follow: 'Yellow request',
  start: { strategy: 'round', traffic: 'high' },
  build,
  map: {
    label: 'Animated map. A load balancer sends each request to one of three servers. Server 3 is slow. A strategy object decides which server is next.',
    height: [395, 590],
    nodes: [
      users([0.04, 180], [0.5, 30]),
      { id: 'lb', kind: 'panel', name: 'Load balancer', slots: 1, rows: 2, hw: 74, wide: [0.42, 180], tall: [0.5, 215], label: ['below', 'below'], text: (s) => ['uses the strategy', NAMES[s.v<string>('strategy')]] },
      server('s1', [1, 50], [0.13, 470]),
      server('s2', [1, 180], [0.5, 470]),
      server('s3', [1, 305], [0.87, 470]),
    ],
    roads: [{ a: 'u', b: 'lb' }, { a: 'lb', b: 's1', stub: 60, out: [-14, -20] }, { a: 'lb', b: 's2', stub: 60 }, { a: 'lb', b: 's3', stub: 60, out: [14, 20] }],
  },
  trail: {
    label: 'Time trail of the same requests. One row for users, the load balancer and each server.',
    rows: [
      userRow(),
      { id: 'lb', name: 'Load balancer', short: 'Balancer', h: 24, band: { key: 'strategy', show: (v) => ({ word: NAMES[v], tone: v === 'round' ? 'pale' : 'soft' }) } },
      { id: 's1', name: 'Server 1', slots: SLOTS, line: true }, { id: 's2', name: 'Server 2', slots: SLOTS, line: true }, { id: 's3', name: 'Server 3 (slow)', short: 'Server 3', slots: SLOTS, line: true },
    ],
  },
  figures: [
    { name: 'Time for one request', value: (s) => s.time('request') },
    { name: 'Waiting at server 3', value: (s) => `${s.waiting('s3')}` },
    { name: 'Requests answered', value: (s) => s.good('request') },
  ],
  steps: [
    { tab: 'Round robin', title: 'One after the other', text: 'The load balancer asks its strategy which server is next. Round robin simply goes around. Server 3 is slow but gets as much work as the others, so a line grows there.', set: { strategy: 'round', traffic: 'high' } },
    { tab: 'Random', title: 'Swap in another strategy', text: 'Now a different object answers the same question, by chance. The load balancer has not changed at all, and it does not know which strategy it has. Server 3 still gets too much.', set: { strategy: 'random' } },
    { tab: 'Least busy', title: 'A strategy that looks first', text: 'This one picks the server with the fewest open requests. The slow server finishes less, so it gets less. The line disappears, with one new class and no change anywhere else.', set: { strategy: 'least' } },
    { tab: 'Quiet hour', title: 'When is the simple one enough?', text: 'With little traffic there is hardly a line, and the strategy matters much less. Because it can be swapped, you can start simple and change your mind later.', set: { strategy: 'round', traffic: 'normal' } },
  ],
  controls: [
    { key: 'strategy', name: 'Strategy', options: [['round', 'Round robin'], ['random', 'Random'], ['least', 'Least busy']] },
    { key: 'traffic', name: 'Traffic', options: [['normal', 'Normal'], ['high', 'High']] },
  ],
  key: [['ring', 'request going out'], ['full', 'answer coming back'], ['fail', 'refused']],
  states: {
    title: 'Three parts',
    text: 'The pattern has only three kinds of parts. <strong>The arrows all point to the promise in the middle</strong>, so neither side knows the other.',
    cards: [
      { title: 'The user of a strategy', drawing: ink.box(8, 12, 62, 40) + ink.path('M70 32h68M130 24l8 8-8 8'), text: 'The load balancer. It has work to do and needs one decision for it. It holds a strategy and calls it.' },
      { title: 'The promise', drawing: `<rect x="34" y="10" width="82" height="44" rx="5" ${ink.dash}/>` + ink.path('M56 32h38'), text: 'An interface with one method: here are the servers, tell me the next one. It says what, and not how.' },
      { title: 'The strategies', drawing: ink.box(4, 16, 40, 32) + ink.box(55, 16, 40, 32) + ink.box(106, 16, 40, 32) + ink.node(24) + ink.node(68, 32, 3) + ink.node(82, 32, 3) + ink.path('M118 32h16'), text: 'One small class for each way. You can read, test and change each of them alone.' },
    ],
  },
  flow: {
    title: 'Which object answers right now',
    text: 'The yellow box is the strategy that the load balancer holds. It is asked for each request, and it can be swapped at any time. In the code below, the line that has just run is yellow too.',
    label: 'Live diagram of the three strategies, with a loop for each pick and an arrow for each swap.',
    height: 490,
    boxes: {
      round: { name: 'Round robin', at: [0, 155], sub: (s, on) => ({ text: on ? `picked server ${s.v<string>('pick').slice(1)}` : 'takes turns' }) },
      random: { name: 'Random', at: [1, 155], sub: (s, on) => ({ text: on ? `picked server ${s.v<string>('pick').slice(1)}` : 'rolls the dice' }) },
      least: { name: 'Least busy', at: [0.5, 380], sub: (s, on) => ({ text: on ? `picked server ${s.v<string>('pick').slice(1)}` : 'looks first' }) },
    },
    arrows: [
      { from: ['round', 't', -0.2], to: ['round', 't', 0.2], label: 'pick' },
      { from: ['random', 't', -0.2], to: ['random', 't', 0.2], label: 'pick' },
      { from: ['least', 'b', 0.2], to: ['least', 'b', -0.2], label: 'pick', words: [18, 0], reach: 45 },
      { from: ['least', 'l'], to: ['round', 'b'], label: 'swap', words: [-18, 0] },
      { from: ['round', 'r'], to: ['random', 'l'], label: 'swap' },
      { from: ['random', 'b'], to: ['least', 'r'], label: 'swap', words: [18, 0] },
    ],
    state: (s) => s.v('strategy'),
    live: (s) => `The load balancer holds the strategy “${NAMES[s.v<string>('strategy')]}”. It has been asked ${s.v('picked')} times, and its last answer was server ${s.v<string>('pick').slice(1)}.`,
    controls: ['strategy'],
    moves: [
      { title: 'Round robin picks', text: 'It remembers a number and adds one each time. It is fair to the servers, but it does not see that one of them is slow.', watch: [{ strategy: 'round' }] },
      { title: 'Random picks', text: 'It needs no memory at all. That is useful when there are several load balancers that cannot talk to each other.', watch: [{ strategy: 'random' }] },
      { title: 'Least busy picks', text: 'It compares the open requests of all servers. It needs more information than the others, so this information must be part of the promise.', watch: [{ strategy: 'least' }] },
      { title: 'Swap to round robin', text: 'Only one field of the load balancer changes. Requests that are already on their way are not touched.', watch: [{ strategy: 'least' }, 3, { strategy: 'round' }] },
      { title: 'Swap to random', text: 'The next request is the first one that asks the new object. Nothing has to be restarted.', watch: [{ strategy: 'round' }, 1, { strategy: 'random' }] },
      { title: 'Swap to least busy', text: 'In a real system, the choice often comes from a configuration file. A test can pass in a strategy that always answers “server 1”.', watch: [{ strategy: 'random' }, 2, { strategy: 'least' }] },
    ],
  },
  more: {
    title: 'What the diagram doesn’t show',
    items: [
      ['You have used it before', 'When you sort a list in Java, you pass in a <code>Comparator</code>. The sorting is always the same, and the comparator is the strategy.'],
      ['A function is often enough', 'If a strategy has one method and no memory, a lambda does the job. Round robin has to remember its turn, so it is a class here.'],
      ['Strategy or State?', 'They look the same in code. A strategy is chosen from outside and stays. A state changes itself, like <a href="#/circuit-breaker">the circuit breaker</a> that goes from closed to open.'],
      ['Who chooses?', 'Somebody still has to pick a strategy. Do it in one place, when the program starts, and not with an <code>if</code> in every class.'],
      ['Threads', 'Many requests ask the strategy at the same time. If it remembers something, it must be safe for that. The counter below is an <code>AtomicInteger</code> for this reason.'],
      ['When not to use it', 'If there is only one way and no second one in sight, a normal method is easier to read. You can still pull it out later.'],
    ],
  },
  code: {
    title: 'The same thing in Java',
    java: `
interface Strategy {
    Server next(List<Server> servers);
}

class RoundRobin implements Strategy {
    private final AtomicInteger turn = new AtomicInteger();

    public Server next(List<Server> servers) {
        return servers.get(Math.floorMod(turn.getAndIncrement(), servers.size()));  //@round
    }
}

class RandomChoice implements Strategy {
    public Server next(List<Server> servers) {
        return servers.get(ThreadLocalRandom.current().nextInt(servers.size()));    //@random
    }
}

class LeastBusy implements Strategy {
    public Server next(List<Server> servers) {
        return Collections.min(servers, Comparator.comparingInt(Server::openRequests));  //@least
    }
}

class LoadBalancer {
    private final List<Server> servers;
    private volatile Strategy strategy;

    LoadBalancer(List<Server> servers, Strategy strategy) {
        this.servers = servers;
        this.strategy = strategy;
    }

    void use(Strategy other) { strategy = other; }                                  //@swap

    Response handle(Request request) {
        return strategy.next(servers).send(request);
    }
}`,
    runs: (s) => { const hot = s.w.moves.filter((m) => m.t <= s.t && s.t - m.t < 6).at(-1); return hot ? (hot.n > 3 ? 'swap' : ORDER[hot.n - 1]) : null; },
    notes: [
      { text: 'The yellow line is the one that has just run in the demo. Swap the strategy above and watch another class light up.' },
      { title: 'Look at handle', text: 'It is one line and names no strategy. That is the whole point: it never changes when you add a new one.' },
      { title: 'A new strategy is a new class', text: 'You don’t open the old files, so you cannot break them. This is what people mean with “open for extension, closed for modification”.' },
      { title: 'Why volatile?', text: 'One thread swaps the strategy and others use it. <code>volatile</code> makes sure that all of them see the new one.' },
    ],
  },
  points: [
    ['One object for each way', 'Every rule has its own small class, which you can read, test and change alone.'],
    ['The same promise', 'All strategies have the same method. The code that uses them does not know which one it has.'],
    ['Swap it while it runs', 'The program can plug in another strategy at any time. For a job that is only ever done one way, a plain method is enough.'],
  ],
  challenge: {
    question: 'Watch “Least busy” with high traffic. Does the slow server 3 still get requests, or is it left out completely? Think first, then look at the trail.',
    answer: 'It still gets some, but fewer. When all servers have the same number of open requests, server 3 has a chance too. It keeps each request longer, so its number stays high and the next ones go to the others. Nobody had to tell the strategy which server is slow.',
  },
  sources: [
    ['Strategy', 'https://refactoring.guru/design-patterns/strategy', 'Refactoring.Guru'],
    ['Comparator', 'https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Comparator.html', 'Java documentation'],
    ['HTTP load balancing', 'https://docs.nginx.com/nginx/admin-guide/load-balancer/http-load-balancer/', 'nginx'],
  ],
};
