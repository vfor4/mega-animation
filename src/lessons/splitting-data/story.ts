import { makeScript } from '../script';
import { pace, type PacedStory, type Said } from '../time';
import { FOUR_ON_RING, MANY_PLACES_EACH, ONE_PLACE_EACH, serverOf, SERVERS, THREE_ON_RING, USERS, type RingPlace, type Rule, type Server } from './servers';

/** Where the data of a user is. `must`: it has to move. `new`: it has just moved. */
export interface Home { at: Server; to?: Server; state: 'ok' | 'must' | 'new' }
type Facts = Record<`user${number}`, Home> & {
  /** `old`: the places on the ring before the last change. */
  rule: Rule & { old?: RingPlace[] };
  on: Server[]; dead: Server[];
  /** This user is the example. */
  show: number | null;
};
/** One server works on a request: on its way from `sent`, there at `arrives`, and in work from a to b. */
export interface Job { server: Server; sent: number; arrives: number; a: number; b: number }
export interface Request { t: number; to: Server[]; end: number }

/** The users move between the servers. */
export interface Moving {
  get<K extends keyof Facts>(key: K, s: number): Facts[K] | undefined;
  /** When each user moves. */
  moves: number[];
  /** When servers die. */
  deaths: number[];
  usersOf(server: Server, s: number): number[];
}
/** The app asks the servers. */
export interface Asking {
  requests: Request[];
  jobs: Job[];
  waiting(server: Server, s: number): number;
  working(server: Server, s: number): Job | undefined;
}
export interface SplitStory extends PacedStory { problem: string; way: string; moving?: Moving; asking?: Asking }
type Step = (from: number, s: string) => void;

/** More users than this are too many for one server. */
export const TOO_MANY = 11;
export const TRAVEL = .5;

const FIRST_SLOTS = [...'AAAAAABBBBBCCCCC'] as Server[], SLOTS_WITH_D = FIRST_SLOTS.map((owner, i) => ([4, 5, 8, 12].includes(i) ? 'D' : owner));

function makeWorld() {
  const { history, set, get } = makeScript<never, Facts>(), moves: number[] = [], now = {} as Record<number, Server>;
  return {
    history, set, get, moves,
    start(rule: Rule) {
      set(-1, 'rule', rule);
      for (const user of USERS) {
        now[user] = serverOf(user, rule);
        set(-1, `user${user}`, { at: now[user], state: 'ok' });
      }
    },
    /** A new rule: some users belong to another server now, and move there one after the other. Returns when the last one has moved. */
    change(t: number, rule: Rule, every: number, wait = 1.8) {
      const before = get('rule', t - .01)!;
      set(t, 'rule', { ...rule, old: before.kind === 'ring' ? before.places : undefined });
      const wrong = USERS.filter((user) => serverOf(user, rule) !== now[user]);
      let at = t + wait;
      for (const user of wrong) {
        const to = serverOf(user, rule);
        set(t + .4, `user${user}`, { at: now[user], to, state: 'must' });
        set(at, `user${user}`, { at: to, state: 'new' });
        set(at + .7, `user${user}`, { at: to, state: 'ok' });
        moves.push(at);
        now[user] = to;
        at += every;
      }
      return at;
    },
  };
}
type World = ReturnType<typeof makeWorld>;

/** Each run returns when it ends. */
function addWithRemainder({ start, change, set }: World, step: Step) {
  start({ kind: 'remainder', count: 3 });
  set(-1, 'show', 14);
  step(0, 'One database is full, so the users are split over three servers. The rule: divide the ID by 3, and look at the remainder.');
  step(4.2, 'User 14: 14 divided by 3 is 4, and the remainder is 2. So this user is on server C. Every part of the app can work that out.');
  set(8, 'show', null);
  step(8.2, 'Then these three are full too, and a fourth server comes. So now the app has to divide by 4.');
  set(8.6, 'on', SERVERS);
  const t = change(10.4, { kind: 'remainder', count: 4 }, .36, 3.2);
  step(10.6, 'But with the new rule, most users belong to another server. 18 of 24 have to move, although 6 would be enough.');
  step(t + 1, 'So the servers are busy with moving, and until it’s done, the app has to look in two places. It’s even worse with every new server.');
  return t + 8;
}

function addWithRing({ start, change, set }: World, step: Step) {
  start({ kind: 'ring', places: THREE_ON_RING });
  step(0, 'The ring does it in another way. Every user gets a place on a circle, and every server too.');
  set(3.6, 'show', 7);
  step(3.4, 'A user belongs to the next server, clockwise. So for user 7, that’s server B.');
  set(7.6, 'show', null);
  step(7.8, 'Now a fourth server comes, and gets a place on the ring too. It only takes the users right before it.');
  set(8.2, 'on', SERVERS);
  const t = change(8.6, { kind: 'ring', places: FOUR_ON_RING }, .6, 3);
  step(t + .4, 'Only 5 of 24 users had to move, and all the others stay where they are. This is called consistent hashing.');
  step(t + 5, 'But look at the servers: D only helped C. A and B are still as full as before. “A server dies” shows how to fix that.');
  return t + 10.5;
}

function addWithSlots({ start, change, set }: World, step: Step) {
  start({ kind: 'slots', owners: FIRST_SLOTS });
  step(0, 'Here, there are 16 slots, many more than servers. The slot of a user never changes. User 7, for example, is always in slot 8.');
  set(.8, 'show', 7);
  set(6.6, 'show', null);
  step(4.6, 'A small list says which slot is on which server. The app only needs this list to find everybody.');
  step(8.6, 'A fourth server comes. Now some slots move there, with all the users in them. You decide which ones, and how fast.');
  set(9, 'on', SERVERS);
  const t = change(9.6, { kind: 'slots', owners: SLOTS_WITH_D }, .55, 2.6);
  step(t + .4, 'Only 7 of 24 users had to move. Redis Cluster does it like this, with 16,384 slots.');
  return t + 6;
}

const without = (places: RingPlace[], ...dead: Server[]): Rule => ({ kind: 'ring', places: places.filter((p) => !dead.includes(p.server)) });

function onePlaceEach({ start, change, set }: World, step: Step) {
  start(without(ONE_PLACE_EACH));
  step(0, 'Four servers, and each one has one place on the ring. They all have the same number of users.');
  set(4, 'dead', ['B']);
  step(3.8, 'Server B dies. The next server on the ring has a copy of its data and takes over. That’s always C.');
  let t = change(4.2, without(ONE_PLACE_EACH, 'B'), .4, 1.6);
  step(t, 'So C has twice as many users as the others. That’s too much for it.');
  set(t + 3, 'dead', ['B', 'C']);
  step(t + 2.9, 'Now C dies too, and D gets all of them. Like this, one broken server can take down the next one, and the next.');
  t = change(t + 3.2, without(ONE_PLACE_EACH, 'B', 'C'), .3, 1.6);
  return t + 5;
}

function manyPlacesEach({ start, change, set }: World, step: Step) {
  start(without(MANY_PLACES_EACH));
  step(0, 'Now every server has several places on the ring, here 4. They’re called virtual nodes.');
  set(4.4, 'dead', ['B']);
  step(4.2, 'Server B dies again. But its places have different neighbors. So its users are spread over A, C and D.');
  const t = change(4.8, without(MANY_PLACES_EACH, 'B'), .7, 2);
  step(t + .4, 'Everybody gets a little more, and nobody gets too much.');
  step(t + 3.8, 'It works the other way too: a new server takes a few users from everybody. Dynamo and Cassandra do it like this.');
  return t + 9.5;
}

const MOVING: Record<string, (w: World, step: Step) => number> = {
  'add:mod': addWithRemainder, 'add:ring': addWithRing, 'add:slots': addWithSlots, 'dies:one': onePlaceEach, 'dies:many': manyPlacesEach,
};

/** Which requests come, and which servers they need. */
function questions(problem: string, way: string, length: number) {
  const list: { t: number; to: Server[] }[] = [];
  const every = (from: number, gap: number, to: (i: number) => Server[]) => { for (let t = from, i = 0; t < length; t += gap) list.push({ t, to: to(i++) }); };
  if (problem === 'star') {
    every(.5, .5, (i) => [SERVERS[i % 4]]);
    // And everybody wants to see the page of the star.
    every(5, .23, (i) => [way === 'copies' ? SERVERS[i % 4] : 'C']);
  } else every(.8, .5, (i) => (way === 'mail' ? SERVERS : [(['B', 'D', 'A', 'C'] as const)[i % 4]]));
  return list.sort((a, b) => a.t - b.t);
}

/** Every server works on one request after the other. */
function answer(problem: string, way: string, length: number): Asking {
  const free = { A: 0, B: 0, C: 0, D: 0 }, last = { A: -9, B: -9, C: -9, D: -9 }, jobs: Job[] = [];
  let seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const requests = questions(problem, way, length).map(({ t, to }): Request => {
    const parts = to.map((server): Job => {
      const sent = last[server] = Math.max(t, last[server] + .13), arrives = sent + TRAVEL, a = Math.max(arrives, free[server]), b = free[server] = a + (problem === 'star' ? .5 : .9 * (.75 + random() * .5));
      return { server, sent, arrives, a, b };
    });
    jobs.push(...parts);
    // The slowest server decides.
    return { t, to, end: Math.max(...parts.map((j) => j.b)) };
  });
  return {
    requests, jobs,
    waiting: (server, s) => jobs.filter((j) => j.server === server && j.arrives <= s && j.a > s).length,
    working: (server, s) => jobs.find((j) => j.server === server && j.a <= s && j.b > s),
  };
}

const ASKING: Record<string, Said[]> = {
  'star:one': [
    { from: 0, s: 'The users are split well, and every server has the same number. But one of them is a star, and she’s on server C.' },
    { from: 4.8, s: 'She posts something, and everybody wants to see her page. All these requests go to server C.' },
    { from: 9, s: 'C can’t keep up, and the other three have almost nothing to do. A fifth server wouldn’t help at all.' },
    { from: 13, s: 'And all the normal users on server C have to wait too. This is called a hot shard, or a hot key.' },
  ],
  'star:copies': [
    { from: 0, s: 'The app knows its few stars. So this one page is copied to all four servers.' },
    { from: 4.8, s: 'She posts something again. But now the requests can go to any server, and each one gets a quarter of them.' },
    { from: 9.6, s: 'The price: if she changes something, four copies have to change. So only do it for the few users who really need it.' },
    { from: 13.4, s: 'Often, a cache in front of the servers is already enough.' },
  ],
  'key:id': [
    { from: 0, s: 'The data is split by user ID, and most questions have one, like “show me user 7”.' },
    { from: 4.4, s: 'So the app only has to ask one server. The others have time for other questions.' },
    { from: 9, s: 'With four servers, you can answer four times as many questions. That’s what splitting is for.' },
  ],
  'key:mail': [
    { from: 0, s: 'But who has the address “mia@mail.com”? This question has no ID. So any of the four servers could know it.' },
    { from: 4.2, s: 'The app has to ask all four, and wait for the slowest one.' },
    { from: 8.6, s: 'And every server has to work on every question. So more servers don’t help, and soon they can’t keep up.' },
    { from: 13, s: 'So split by what you ask for most. For the rest, keep a second table, for example from the email to the ID.' },
  ],
};

export function plan(id: string): SplitStory {
  const [problem, way] = id.split(':');
  if (ASKING[id]) {
    const length = problem === 'star' ? 17 : 18;
    return { ...pace(id, ASKING[id], length, 1.15), problem, way, asking: answer(problem, way, length) };
  }
  const w = makeWorld(), said: Said[] = [];
  w.set(-1, 'on', problem === 'add' ? ['A', 'B', 'C'] : SERVERS);
  const length = MOVING[id](w, (from, s) => said.push({ from, s })), { get, moves, history } = w;
  return { ...pace(id, said, length, 1.15), problem, way, moving: { get, moves, deaths: (history.dead ?? []).map((e) => e.t), usersOf: (server, s) => USERS.filter((user) => get(`user${user}`, s)!.at === server) } };
}
