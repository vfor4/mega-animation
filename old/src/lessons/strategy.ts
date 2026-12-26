import type { Log } from '../log/types';
import { Script } from '../script/script';
import { Trace } from '../trace/trace';
import { sayCall } from '../views/say';
import type { Lesson, Step, Values } from './lesson';
import { LeastBusy, LISTINGS, LoadBalancer, PLACES, RandomPick, RoundRobin, Server, type Strategy } from './strategy-code';

const SERVERS = ['s1', 's2', 's3'] as const;
const STRATEGIES = [
  { id: 'turns', name: 'RoundRobin' },
  { id: 'busy', name: 'LeastBusy' },
  { id: 'random', name: 'RandomPick' },
] as const;
const APPEAR = 16; // Time for new objects to appear, in ms.
const LOOK = 6; // Time to see the result of a step.

/** A program with its objects. It writes all it does into a script. */
function program(work: readonly number[], start = 0) {
  const s = new Script(start);
  const trace = new Trace(s);
  const servers = SERVERS.map((id, i) => new Server(id, `Server ${i + 1}`, work[i], trace));
  servers.forEach((server) => s.initially(server.id, 'busy', `${server.work}`));
  /** Says which strategy is in the slot, and which code is on screen. */
  const plugged = (id: Strategy['id'] | null, tell: 'initially' | 'change') => {
    for (const other of STRATEGIES) s[tell](other.id, 'shown', other.id === id ? 'yes' : 'no');
    s[tell]('slot', 'shown', id ? 'yes' : 'no');
    s[tell]('code', 'files', id ? `balancer strategy ${id}` : 'long');
    s[tell]('code', 'line', id ? 'balancer#' : 'long#');
  };
  return { s, trace, servers, plugged };
}

/** One call of handle() on its own, for free play and for the tests. */
export function oneCall(id: Strategy['id'], work: readonly number[], next = 0, seed = 1) {
  const { s, trace, servers, plugged } = program(work);
  plugged(id, 'initially');
  const turns = new RoundRobin(trace, next);
  const strategy = id === 'turns' ? turns : id === 'busy' ? new LeastBusy(trace) : new RandomPick(trace, seed);
  s.initially('turns', 'field', `next = ${next}`);
  new LoadBalancer(trace, servers, strategy).handle();
  s.pause(LOOK);
  return { log: s.log(), work: servers.map((server) => server.work), next: turns.next };
}

function story(): { log: Log; steps: Step[] } {
  const { s, trace, servers, plugged } = program([1, 3, 0]);
  const ends: number[] = [];
  const end = () => {
    s.pause(LOOK);
    ends.push(s.now);
    s.pause(1); // The next step starts after this one, so that the last picture is still its own.
  };
  plugged(null, 'initially');
  s.initially('lb', 'field', 'next = 0');

  const turns = new RoundRobin(trace);
  const balancer = new LoadBalancer(trace, servers, turns);
  turns.next = balancer.handleWithRules(0);
  end();

  // The rule moves out of the load balancer, and takes its counter along.
  trace.field('lb', '');
  trace.field('turns', `next = ${turns.next}`);
  plugged('turns', 'change');
  s.pause(APPEAR);
  balancer.handle();
  end();

  balancer.setStrategy(new LeastBusy(trace), 'LeastBusy', () => plugged('busy', 'change'));
  balancer.handle();
  end();

  balancer.setStrategy(new RandomPick(trace, 7), 'RandomPick', () => plugged('random', 'change'));
  balancer.handle();
  end();

  const texts: Omit<Step, 'from' | 'to'>[] = [
    {
      tab: 'Rules inside',
      title: 'All rules in one class',
      text: 'This is the load balancer as Java code. Its rules for choosing a server are written inside. Every new rule makes the class longer, and a change to one rule can break the others.',
    },
    {
      tab: 'Its own object',
      title: 'Give the rule its own object',
      text: 'Strategy is an interface: a promise to have a pick method. RoundRobin keeps it. The load balancer only asks for a pick and no longer knows the rule. But taking turns just chose the busiest server.',
    },
    {
      tab: 'Swap it',
      title: 'Plug in another strategy',
      text: 'LeastBusy keeps the same promise in another way: it asks every server how busy it is. The load balancer runs the same two lines as before. Nothing in it has changed.',
    },
    {
      tab: 'Add a rule',
      title: 'A new rule is a new class',
      text: 'RandomPick did not exist when LoadBalancer was written, and it still fits. You add one class, and leave the code that already works alone.',
    },
  ];
  const log = s.log();
  ends[ends.length - 1] = log.end;
  return { log, steps: texts.map((text, i) => ({ ...text, from: i ? ends[i - 1] : log.start, to: ends[i] })) };
}

/* Free play remembers the work of the servers between two calls, next to the values of the controls. */

const START_WORK = [1, 3, 0];
const seen = (v: Values) => ({
  id: v.strategy as Strategy['id'],
  work: v.work ? v.work.split(' ').map(Number) : START_WORK,
  next: Number(v.next ?? 0),
  calls: Number(v.calls ?? 1),
});

/** Before the next call every server finishes one request, but a slow one does not. */
function afterCall(v: Values): Values {
  const { id, work, next, calls } = seen(v);
  const run = oneCall(id, work, next, calls);
  const rest = run.work.map((n, i) => (i === 1 && v.server2 === 'slow' ? n : Math.max(0, n - 1)));
  return { ...v, work: rest.join(' '), next: `${run.next}`, calls: `${calls + 1}` };
}

export const strategy: Lesson = {
  id: 'strategy',
  title: 'Strategy',
  idea: 'Put each way of doing a job into its own object, so that you can swap it without changing the code that uses it.',
  related: { text: 'You have seen this load balancer at work in the lesson', id: 'more-servers' },
  map: {
    parts: [
      { id: 'program', kind: 'object', name: 'Program', along: 0, across: 0.24 },
      { id: 'lb', kind: 'object', name: 'LoadBalancer', along: 0.47, across: 0.24 },
      { id: 'slot', kind: 'slot', name: 'Strategy', along: 0.47, across: 0.76 },
      ...STRATEGIES.map(({ id, name }) => ({ id, kind: 'object' as const, name, along: 0.47, across: 0.76 })),
      ...SERVERS.map((id, i) => ({ id, kind: 'server' as const, name: `Server ${i + 1}`, along: 1, across: [0.17, 0.5, 0.83][i] })),
    ],
    roads: [
      { a: 'program', b: 'lb' },
      ...STRATEGIES.map(({ id }) => ({ a: 'lb', b: id })),
      ...SERVERS.map((id) => ({ a: 'lb', b: id })),
      // Only this strategy asks the servers something.
      ...SERVERS.map((id) => ({ a: 'busy', b: id })),
    ],
    height: { wide: 380, tall: 380 },
    wideFrom: Infinity,
    arrows: true,
  },
  mapLabel: 'Animated map of the objects in the program. A call travels from the program to the load balancer, to its strategy and to a server.',
  code: LISTINGS,
  msPerSecond: 10,
  followed: 'Yellow call',
  say: sayCall,
  key: ['call', 'value', 'uses', 'busy'],
  lesson: {
    kind: 'script',
    ...story(),
    play: {
      action: 'Handle a request',
      run: (values) => {
        const { id, work, next, calls } = seen(values);
        const { log } = oneCall(id, work, next, calls);
        return { log, axisEnd: log.end };
      },
      after: afterCall,
      keeps: true,
    },
  },
  play: {
    title: 'Try it yourself',
    text: 'Send requests one by one, and swap the strategy whenever you like. Between two requests every server finishes one piece of work, but a slow server finishes nothing. Which strategy copes best with that?',
    controls: [
      { kind: 'choice', id: 'strategy', name: 'Strategy', options: STRATEGIES.map(({ id, name }) => ({ value: id, name })), start: 'turns' },
      {
        kind: 'choice',
        id: 'server2',
        name: 'Server 2',
        options: [
          { value: 'ok', name: 'Normal' },
          { value: 'slow', name: 'Slow' },
        ],
        start: 'slow',
      },
    ],
  },
  points: [
    { title: 'One object for each way', text: 'Every rule has its own small class, which you can read, test and change alone.' },
    { title: 'The same promise', text: 'All strategies have the same method. The code that uses them does not know which one it has.' },
    { title: 'Swap it while it runs', text: 'The program can plug in another strategy at any time. For a job that is only ever done one way, a plain method is enough.' },
  ],
  challenge: {
    question: 'Your team wants a new rule: always choose the server that is nearest to the user. What do you change?',
    options: [
      { text: 'handle() in LoadBalancer', reply: 'Not here. That was the way of step 1. The load balancer should not know any rule.' },
      { text: 'Every strategy class', reply: 'Not here. The other rules stay as they are. They do not know each other.' },
      { text: 'Nothing: I add a new class', right: true, reply: 'Yes. A class NearestServer with a pick method is enough, and the program plugs it in. RandomPick was added in the same way.' },
    ],
    watch: { strategy: 'random', server2: 'slow' },
  },
  note: `The animation really runs this program: a copy in TypeScript, which marks the matching Java line. The code is kept short. Real servers work on more than ${PLACES} requests, and a real load balancer must handle many calls at the same time.`,
};
