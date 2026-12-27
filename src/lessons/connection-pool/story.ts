import { pace, type PacedStory, type Said } from '../time';
import { latestChange, simulate, type Arrival, type Part, type RequestKind, type State } from './simulation';

export interface PoolStory extends PacedStory, ReturnType<typeof simulate> { problem: string; way: string; size: number }

/** How long each run is. */
const LENGTH: Record<string, number> = { normal: 19, 'slow:no': 22, 'slow:limit': 17, 'leak:no': 25, 'leak:fix': 17, outside: 17, size: 20 };
const query = (work: number): Part => ({ kind: 'query', work });
/** Not every query takes the same time. */
const queryTime = (i: number) => [.75, .95, .65, .85, 1.05][i % 5];

/** Which requests come, and when. */
function traffic(problem: string, length: number) {
  const list: Arrival[] = [], come = (t: number, kind: RequestKind, ...parts: Part[]) => list.push({ t, kind, parts });
  const every = (from: number, gap: number, f: (t: number, i: number) => void) => {
    for (let t = from, i = 0; t < length - 1e-6; t += gap) f(t, i++);
  };
  switch (problem) {
    case 'normal':
      every(3.2, .42, (t, i) => come(t, 'quick', query(queryTime(i))));
      for (let i = 0; i < 9; i++) come(12.4 + i * .03, 'quick', query(queryTime(i)));
      break;
    case 'slow': every(.6, .4, (t, i) => (i % 4 === 2 ? come(t, 'slow', query(16)) : come(t, 'quick', query(queryTime(i) * .8)))); break;
    case 'leak': every(.6, .5, (t, i) => (i % 5 === 3 ? come(t, 'error', query(.6)) : come(t, 'quick', query(queryTime(i))))); break;
    case 'outside': every(.8, .42, (t) => come(t, 'payment', query(.35), { kind: 'outside', time: 2 }, query(.35))); break;
    case 'size':
      every(.6, .62, (t, i) => come(t, 'quick', query(queryTime(i) * 1.76)));
      for (let i = 0; i < 12; i++) come(4 + i * .02, 'quick', query(queryTime(i) * 1.76));
  }
  return list;
}

function tell(problem: string, way: string, { connections, log }: ReturnType<typeof simulate>): Said[] {
  /** When each connection got into this state for the first time. */
  const firsts = (is: (e: { state: State; kind?: RequestKind }) => boolean) => connections.flatMap((list) => list.find(is)?.t ?? []).sort((a, b) => a - b);
  switch (`${problem}:${way}`) {
    case 'slow:no': {
      const reports = firsts((e) => e.kind === 'slow'), full = log.find((l) => connections.every((list) => latestChange(list, l.t).kind === 'slow'))!.t;
      return [
        { from: 0, s: 'Most requests are quick. But some of them want a big report, and that query takes very long.' },
        { from: reports[1] + .2, s: 'Every report keeps its connection the whole time. One by one, they fill up the pool.' },
        { from: full + .5, s: 'Now all 5 have a slow query. The quick requests can’t do anything, although they would only need a moment.' },
        { from: Math.max(full + 5, 14), s: 'So one slow query can stop the whole app, even the pages that have nothing to do with it.' },
      ];
    }
    case 'slow:limit': return [
      { from: 0, s: 'The same traffic. But now the database stops every query that takes longer than 2 seconds.' },
      { from: firsts((e) => e.kind === 'slow')[0] + 1.9, s: 'The reports get an error. That’s bad for them, but their connections come back quickly.' },
      { from: 10, s: 'All the other requests work as usual. And the reports? They need a better query, or a small pool of their own.' },
    ];
    case 'leak:no': {
      const lost = firsts((e) => e.state === 'forgotten');
      return [
        { from: 0, s: 'Some requests run into an error. And in this case, the code forgets to give the connection back.' },
        { from: lost[0] - .1, s: 'The request is over, but its connection is still lent out. Nobody can use it any more.' },
        { from: lost[2] - .1, s: 'It happens again and again. In real life, this often takes hours or days, so nobody notices it at first.' },
        { from: lost[4] + .3, s: 'Now the pool is empty. New requests wait, and give up after 3 seconds. A restart helps, but only for a while.' },
      ];
    }
    case 'leak:fix': return [
      { from: 0, s: 'The same errors. But now the code always gives the connection back, even if something goes wrong.' },
      { from: 5, s: 'In Java, that’s try-with-resources. In other languages, look for “finally”, “with” or “defer”.' },
      { from: 10.5, s: 'So an error only hurts one request. Many pools can also warn you if a connection is out for too long.' },
    ];
    case 'outside:hold': return [
      { from: 0, s: 'This request saves an order, calls the payment service, and saves the result. The call takes 2 seconds.' },
      { from: 4.2, s: 'During the call, the connection does nothing. But nobody else can have it.' },
      { from: 9.5, s: 'So the pool is empty, while the database has almost nothing to do. A faster database wouldn’t help at all.' },
    ];
    case 'outside:give': return [
      { from: 0, s: 'Now the request gives its connection back before it calls the payment service. Later, it takes one again.' },
      { from: 5, s: 'It uses the database just as long as before. But a connection is only out for a short moment.' },
      { from: 10.5, s: 'So 5 connections are enough again. Never wait for something slow while you’re holding one.' },
    ];
    case 'size:2': return [
      { from: 0, s: 'The database has 4 cores, so it can really work on 4 queries at the same time. This pool only has 2 connections.' },
      { from: 3.8, s: 'Many users come at once, and most of them have to wait. The database could do more, but it doesn’t get the queries.' },
      { from: 9.5, s: 'So the line only gets longer. This pool is too small.' },
    ];
    case 'size:5': return [
      { from: 0, s: 'The database has 4 cores, so it can really work on 4 queries at the same time. This pool has 5 connections.' },
      { from: 3.8, s: 'Many users come at once. The database works at full speed, and the others wait in the app.' },
      { from: 8.5, s: 'Waiting looks bad, but it’s the fastest way here. The line gets shorter, and soon it’s gone.' },
    ];
    case 'size:20': return [
      { from: 0, s: 'The database has 4 cores, so it can really work on 4 queries at the same time. This pool has 20 connections.' },
      { from: 3.8, s: 'Many users come at once, and the database gets all their queries. But it still has 4 cores, so it keeps switching between them.' },
      { from: 8.5, s: 'Now every single query takes much longer, and the line gets longer too. A bigger pool made it worse.' },
      { from: 14, s: 'A good start is about twice the number of cores. Then test it with your own app.' },
    ];
    default: return [
      { from: 0, s: 'Opening a database connection takes time. So the app keeps 5 of them open and lends them out. That’s the pool.' },
      { from: 3, s: 'A request takes a free connection, runs its query, and gives it back. That only takes a moment.' },
      { from: 7.5, s: 'So a few connections are enough for many users. The next request just uses the same one again.' },
      { from: 12.2, s: 'If all 5 are in use, the next requests have to wait. That’s fine, as long as it’s short.' },
    ];
  }
}

export function plan(id: string): PoolStory {
  const [problem, way = ''] = id.split(':'), size = problem === 'size' ? Number(way) : 5, length = LENGTH[id] ?? LENGTH[problem];
  const run = simulate(traffic(problem, length), {
    size, length, stopAfter: way === 'limit' ? 2 : undefined, giveUpAfter: problem === 'leak' ? 3 : undefined, forgets: id === 'leak:no', givesBackFirst: way === 'give',
  });
  return { ...pace(id, tell(problem, way, run), length, 1.15), ...run, problem, way, size };
}
