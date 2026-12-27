import type { Timed } from '../script';
import { pace, type PacedStory, type Said } from '../time';
import { simulate, type Rules, type Run } from './simulation';

/** One layer calls the next one, and gets an error back from b0 to b1. Depth 0 goes from the app to service A. */
export interface Call extends Timed { depth: number; b0: number; b1: number }
/** Several layers that all try again. `tries`: how often each of them does. */
export interface Layers { calls: Call[]; tries: number[]; count(depth: number, s: number): number }

export interface RetryStory extends PacedStory {
  problem: string; way: string;
  /** Either a server with many users, or one click that goes through several layers. */
  run?: Run;
  layers?: Layers;
}

/** The database always fails, and every layer tries again. */
function callLayers(tries: number[]) {
  const calls: Call[] = [], last = [-9, -9, -9];
  let t = 2.6;
  const call = (depth: number) => {
    for (let i = 0; i < tries[depth]; i++) {
      t = last[depth] = Math.max(t, last[depth] + .2);
      const c: Call = { depth, t0: t, t1: t + .3, b0: 0, b1: 0 };
      calls.push(c);
      t += .3;
      if (depth < 2) call(depth + 1);
      else t += .08;
      c.b0 = t;
      c.b1 = t + .26;
      t += .28;
    }
  };
  call(0);
  return { layers: { calls, tries, count: (depth: number, s: number) => calls.filter((c) => c.depth === depth && c.t1 <= s).length }, length: t + 4 };
}

/** Users who come one after the other, not perfectly evenly. */
function steady(from: number, to: number, perSecond: number) {
  const list: number[] = [];
  for (let t = from; t < to; t += (1 / perSecond) * [.7, 1.3, 1, .8, 1.2][(list.length - 1) % 5]) list.push(t);
  return list;
}

const RETRY: Record<string, Rules['retry']> = {
  'storm:yes': (n) => (n < 8 ? 0 : undefined),
  'storm:no': () => undefined,
  'help:back': (n, random) => (n < 4 ? [1, 2, 4][n - 1] * (.6 + .8 * random()) : undefined),
  'help:budget': (n, _, pay) => (n < 4 && pay() ? .1 : undefined),
  'help:shed': (n) => (n < 3 ? .1 : undefined),
  'wave:no': (n) => (n < 5 ? 2 ** n : undefined),
  'wave:yes': (n, random) => (n < 5 ? 2 ** n * (random() * 1.6 + .2) : undefined),
};
const LENGTH: Record<string, number> = { 'storm:yes': 22, 'storm:no': 18, 'help:back': 22, 'help:budget': 22, 'help:shed': 18, 'wave:no': 17, 'wave:yes': 13 };

function rulesOf(id: string): Rules {
  const length = LENGTH[id], retry = RETRY[id];
  // 20 users at the same moment, while the server restarts.
  if (id.startsWith('wave')) return { length, retry, users: Array.from({ length: 20 }, (_, i) => 1.2 + i * .03), down: [0, 3], longestLine: 6 };
  return { length, retry, users: steady(.4, length, 3.5), slow: [4, 7.5], budget: id === 'help:budget' ? .1 : undefined, longestLine: id === 'help:shed' ? 5 : undefined };
}

function tell(id: string, run: Run): Said[] {
  /** When the first request of this round leaves. */
  const round = (n: number) => Math.min(...run.requests.filter((r) => r.number === n).map((r) => r.t0));
  switch (id) {
    case 'storm:yes': return [
      { from: 0, s: 'The server can handle 5 requests per second, and gets 3 or 4. If there’s no answer after 2 seconds, the app tries again.' },
      { from: 4, s: 'Now the server has a short problem, and it’s very slow. So after 2 seconds, everybody sends a second request, and then a third.' },
      { from: 7.5, s: 'The problem is over, and the server is as fast as before. But look at the line: it still gets longer.' },
      { from: 11.5, s: 'The red ones are the reason. Nobody waits for these answers any more. But the server doesn’t know that, and works on them.' },
      { from: 16.5, s: 'So it’s busy all the time, and nearly nobody gets an answer. This only ends when somebody stops the traffic.' },
    ];
    case 'storm:no': return [
      { from: 0, s: 'The same server, and the same number of users. But if there’s no answer after 2 seconds, they just get an error.' },
      { from: 4, s: 'The same short problem. The server is very slow, a line builds up, and some users give up.' },
      { from: 7.6, s: 'The problem is over. The server works through the line, and a few seconds later, everything is as before.' },
      { from: 12.5, s: 'Some users got an error, and that’s all. A short problem stayed a short problem.' },
    ];
    case 'help:back': return [
      { from: 0, s: 'The same problem will come again. But now the app waits before it tries again: about 1 second, then 2, then 4.' },
      { from: 4, s: 'The server is slow, and a line builds up. But it grows more slowly now, because the retries come later, and not all at once.' },
      { from: 8.5, s: 'After a very short problem, that would be enough. But here, it isn’t. Every user still sends up to 4 requests, only later.' },
      { from: 15, s: 'So waiting spreads the work, but it doesn’t make it less. For that, you also need one of the other two.' },
    ];
    case 'help:budget': return [
      { from: 0, s: 'Now the app has a budget: for 10 normal requests, it may try again only once.' },
      { from: 4, s: 'The server is slow, and many requests fail. The budget is empty very quickly, so most users get an error.' },
      { from: 7.8, s: 'That’s bad for them, but there’s nearly no extra traffic. So the line gets shorter again, and the server recovers.' },
      { from: 16.5, s: 'One small error is repaired, and in a big problem, the retries stop by themselves. Google and Amazon do it like this.' },
    ];
    case 'help:shed': return [
      { from: 0, s: 'Now the server protects itself. If 5 requests are already waiting, it says no to the next one, right away.' },
      { from: 4, s: 'The server is slow, and says no to many requests. A no costs almost nothing. And the line stays short.' },
      { from: 7.8, s: 'So it only works on requests that somebody still waits for. When the problem is over, everything is fine at once.' },
      { from: 12.5, s: 'It’s called load shedding. It’s the only one of the three that also works if you can’t change the app.' },
    ];
    case 'wave:no': return [
      { from: 0, s: 'The server is restarting, and 20 users get an error at the same moment. The app will try again in 2 seconds.' },
      { from: round(2) - .2, s: 'So all 20 come back together. The server can only take a few of them, and says no to the rest.' },
      { from: round(3) - .2, s: 'The rest waits 4 seconds, and comes back together again. Between the waves, the server has nothing to do.' },
    ];
    default: return [
      { from: 0, s: 'The same restart, and the same 20 users. But now each of them waits for a random time.' },
      { from: round(2) - .1, s: 'So they don’t come all at once, but one after the other. The server can take most of them.' },
      { from: round(2) + 4.5, s: 'This random part is called jitter. It’s one line of code, and it’s good for everything that starts at the same time.' },
    ];
  }
}

function tellLayers(way: string, { calls }: Layers, length: number): Said[] {
  if (way === 'one') {
    return [
      { from: 0, s: 'Now only service B tries again. It’s the one right before the database, so it knows best what went wrong.' },
      { from: 2.4, s: 'After three tries, it gives up. Service A and the app don’t try again, they just pass the error on.' },
      { from: length - 4, s: 'So the database gets 3 requests instead of 27.' },
    ];
  }
  const second = (depth: number) => calls.filter((c) => c.depth === depth)[1].t1;
  return [
    { from: 0, s: 'One click goes from the app to service A, then to service B, and then to the database. If there’s an error, each one tries 3 times.' },
    { from: 3.2, s: 'The database has a problem. So service B asks it three times. Then it tells service A that it didn’t work.' },
    { from: second(1) - .2, s: 'But service A tries again too. And each time, service B asks the database three more times.' },
    { from: second(0) - .2, s: 'And so does the app. In the end, one click has become 27 requests, for a database that already has a problem.' },
  ];
}

export function plan(id: string): RetryStory {
  const [problem, way] = id.split(':');
  if (problem === 'layer') {
    const { layers, length } = callLayers(way === 'all' ? [3, 3, 3] : [1, 1, 3]);
    return { ...pace(id, tellLayers(way, layers, length), length, 1.15), problem, way, layers };
  }
  const rules = rulesOf(id), run = simulate(rules);
  return { ...pace(id, tell(id, run), rules.length, 1.15), problem, way, run };
}
