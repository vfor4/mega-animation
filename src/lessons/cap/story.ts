import { CHECKED_WIDTHS, makeScript, type History, type Remark } from '../script';
import { NEVER, pace, type PacedStory, type Said } from '../time';
import { places, spot, type Flight, type Server, type User } from './places';

/** What a server has saved: one value, or the things in a cart. */
export type Value = string | string[];
/** Everything that can change over time. */
export type Facts = Record<`value${Server}`, { v: Value; wrong?: boolean }> & Record<`says${Server | User}`, Remark> & {
  /** Two lines about how many servers must agree. */
  rule: [string, string];
  /** Server C is dead. */
  dead: boolean;
};
/** A broken connection, counted from the top. */
interface Cut { i: number; a: number; b: number }
/** A user asks for something, and gets an answer. */
interface Request { user: User; a: number; b?: number; ok?: boolean }

export interface CapStory extends PacedStory {
  problem: string;
  servers: Server[];
  flights: Flight[];
  history: History<Facts>;
  get<K extends keyof Facts>(key: K, s: number): Facts[K] | undefined;
  cuts: Cut[];
  requests: Request[];
  /** All servers have the same data. */
  same(s: number): boolean;
}
type Step = (from: number, s: string) => void;

function makeWorld(servers: Server[]) {
  const spots = CHECKED_WIDTHS.map((W) => places(W, servers.length)).map((G) => (f: Flight, s: number) => spot(G, f, s));
  const { flights, history, set, get, fly } = makeScript<Flight, Facts>(spots), cuts: Cut[] = [], requests: Request[] = [], home = { mia: 'A', tom: servers.at(-1)! } as Record<User, Server>;
  const says = (t: number, k: Server | User, s: string, color?: string) => set(t, `says${k}`, { s, color });
  return {
    servers, flights, history, set, get, cuts, requests, says,
    save: (t: number, k: Server, v: Value, wrong?: boolean) => set(t, `value${k}`, { v, wrong }),
    /** A user asks the server nearby. */
    ask(t: number, user: User, s: string) {
      const there = fly(t, { a: user, b: home[user], s }, .8);
      requests.push({ user, a: flights.at(-1)!.t0 });
      return there;
    },
    answer(t: number, user: User, s: string, ok: boolean, remark: string) {
      const there = fly(t, { a: home[user], b: user, s, refused: !ok }, .8);
      Object.assign(requests.findLast((r) => r.user === user)!, { b: there, ok });
      says(there, user, remark, ok ? undefined : 'fail');
      return there;
    },
    send: (t: number, a: Server, b: Server, s: string, time = .9) => fly(t, { a, b, s }, time),
    /** This message doesn't get through. */
    lose: (t: number, a: Server, b: Server, s: string, cut: number) => fly(t, { a, b, s, cut }, 1.5),
    cut: (t: number, i: number) => cuts.push({ i, a: t, b: NEVER }),
    /** Repairs one connection, or all of them. */
    heal: (t: number, i?: number) => cuts.filter((c) => i === undefined || c.i === i).forEach((c) => { c.b = Math.min(c.b, t); }),
  };
}
type World = ReturnType<typeof makeWorld>;

/** Each run returns when it ends. */
function networkBreaks(w: World, step: Step, way: string) {
  const { save, says, ask, answer, send, lose } = w;
  for (const k of w.servers) save(-1, k, '$100');
  step(0, 'Mia and Tom share an account with $100. It’s saved in two cities, so everybody has a server nearby.');
  w.cut(3.4, 0);
  step(3.2, 'Then the connection between the cities breaks. Both servers still run, but they can’t talk to each other.');
  step(6.2, 'Mia wants to take all $100 from a cash machine. Server A can’t ask server B now. So what should it answer?');
  says(6.4, 'mia', 'wants $100');
  let t = ask(6.5, 'mia', '$100?');
  says(t, 'A', 'can’t ask B');
  t = lose(t + .2, 'A', 'B', '$100?', 0) + .6;

  if (way === 'yes') {
    step(t, 'It says yes, because its own copy still shows $100. So Mia gets the money.');
    save(t + .3, 'A', '$0');
    says(t + .3, 'A', 'says yes');
    t = answer(t + .4, 'mia', 'yes', true, 'got $100');
    step(t + .8, 'Tom does the same in the other city. His server doesn’t know about Mia, so he gets $100 too.');
    says(t + .9, 'tom', 'wants $100');
    t = ask(t + 1, 'tom', '$100?');
    says(t, 'B', 'can’t ask A');
    t += .6;
    save(t, 'B', '$0');
    says(t, 'B', 'says yes');
    t = answer(t + .1, 'tom', 'yes', true, 'got $100');
    step(t + 1.2, 'The connection is back, and the servers compare. They’ve paid $200 from an account with $100.');
    w.heal(t + 1.4);
    const atB = send(t + 1.8, 'A', 'B', '−$100'), atA = send(t + 1.8, 'B', 'A', '−$100');
    for (const [k, there] of [['B', atB], ['A', atA]] as const) {
      save(there, k, '−$100', true);
      says(t + 1.4, k, 'compares');
      says(there, k, 'too much paid', 'fail');
    }
    const end = Math.max(atA, atB);
    step(end + 1.6, 'This system always answered, but not always right. That’s called AP. While the network is broken, you can’t have both.');
    return end + 7;
  }

  step(t, 'It says no, to be safe. Mia gets nothing, although the $100 are really there.');
  says(t + .2, 'A', 'says no');
  t = answer(t + .4, 'mia', 'no', false, 'try later');
  step(t + .8, 'Tom gets a no too. Both servers run, and still nobody can take money.');
  says(t + .9, 'tom', 'wants $100');
  t = ask(t + 1, 'tom', '$100?');
  says(t, 'B', 'can’t ask A');
  t = lose(t + .2, 'B', 'A', '$100?', 0);
  says(t, 'B', 'says no');
  t = answer(t + .1, 'tom', 'no', false, 'try later');
  step(t + 1.2, 'The connection is back. Mia tries again, both servers agree, and now she gets her $100.');
  w.heal(t + 1.4);
  says(t + 1.4, 'A', '');
  says(t + 1.4, 'B', '');
  t = ask(t + 1.9, 'mia', '$100?');
  says(t, 'A', 'asks B');
  t = send(t + .1, 'A', 'B', '$0?');
  save(t, 'B', '$0');
  says(t, 'B', 'agrees');
  t = send(t + .1, 'B', 'A', 'ok');
  save(t, 'A', '$0');
  says(t, 'A', 'says yes');
  t = answer(t + .1, 'mia', 'yes', true, 'got $100');
  step(t + 1, 'This system was always right, but it didn’t always answer. That’s called CP. While the network is broken, you can’t have both.');
  return t + 6.4;
}

function threeServers(w: World, step: Step, way: string) {
  const { save, says, ask, answer, send, lose } = w;
  for (const k of w.servers) save(-1, k, '$100');
  w.set(-1, 'rule', ['A yes needs', '2 of 3 servers']);
  step(0, 'A third server helps, together with a new rule: a yes only counts if more than half of them agree, so 2 of 3.');

  /** Server A asks B, and together they are enough. */
  const agree = (t: number) => {
    const there = send(t, 'A', 'B', '$0?');
    says(there, 'B', 'agrees');
    return there;
  };
  /** Tom asks server C, which is alone. */
  const tomTries = (t: number) => {
    says(t, 'tom', 'wants $100');
    let u = ask(t + .1, 'tom', '$100?');
    says(u, 'C', '1 of 3');
    u = lose(u + .2, 'C', 'B', '$0?', 1);
    says(u, 'C', 'says no');
    return answer(u + .1, 'tom', 'no', false, 'try later');
  };

  if (way === '21') {
    w.cut(3.6, 1);
    step(3.4, 'The connection to server C breaks. Mia wants her $100, and server A asks the others.');
    says(4.8, 'mia', 'wants $100');
    let t = ask(4.9, 'mia', '$100?');
    says(t, 'A', '1 of 3');
    lose(t + .2, 'A', 'C', '$0?', 1);
    t = send(agree(t + .2) + .2, 'B', 'A', 'ok');
    says(t, 'A', '2 of 3');
    step(t + .2, 'Server B agrees. That’s 2 of 3, so Mia gets a yes, although one server is missing.');
    save(t + .6, 'A', '$0');
    save(t + .6, 'B', '$0');
    t = answer(t + .8, 'mia', 'yes', true, 'got $100');
    step(t + .9, 'Tom’s server C is alone. It can’t get a second vote, so it says no.');
    t = tomTries(t + 1);
    step(t + .9, 'Only one side can have more than half. So the money can’t be paid twice, and most users don’t notice anything.');
    t += 5;
    step(t, 'Later, the connection is back, and server C gets the change. etcd, ZooKeeper and Raft work like this.');
    w.heal(t + .3);
    says(t + .3, 'C', '');
    t = send(t + .9, 'A', 'C', '$0');
    save(t, 'C', '$0');
    says(t, 'C', 'up to date');
    return t + 5;
  }

  w.cut(3.6, 0);
  w.cut(3.6, 1);
  step(3.4, 'Now all the connections break, and every server is alone. Mia wants her $100.');
  says(4.8, 'mia', 'wants $100');
  let t = ask(4.9, 'mia', '$100?');
  says(t, 'A', '1 of 3');
  const lostC = lose(t + .2, 'A', 'C', '$0?', 0);
  t = Math.max(lostC, lose(t + .2, 'A', 'B', '$0?', 0));
  step(t, 'Server A only has its own vote. That’s 1 of 3, so it says no.');
  says(t + .2, 'A', 'says no');
  t = answer(t + .4, 'mia', 'no', false, 'try later');
  step(t + .9, 'Server C has the same problem. Nobody has more than half, so everybody gets a no.');
  t = tomTries(t + 1);
  step(t + 1.2, 'As soon as two servers can talk again, that’s enough. So A and B go on, and Mia gets her $100.');
  w.heal(t + 1.4, 0);
  says(t + 1.4, 'A', '');
  t = ask(t + 1.9, 'mia', '$100?');
  says(t, 'A', '1 of 3');
  t = send(agree(t + .1) + .1, 'B', 'A', 'ok');
  says(t, 'A', '2 of 3');
  save(t + .3, 'A', '$0');
  save(t + .3, 'B', '$0');
  t = answer(t + .4, 'mia', 'yes', true, 'got $100');
  step(t + 1, 'With 5 servers, it’s safer still. Two can be missing, and the other three go on.');
  return t + 5;
}

function backTogether(w: World, step: Step, way: string) {
  const { save, says, ask, answer, send, servers } = w;
  for (const k of servers) save(-1, k, ['eggs']);
  w.cut(1.2, 0);
  step(0, 'A shopping cart should always work, even when the connection is broken. So here, both servers always say yes.');
  step(3.6, 'Mia adds milk, and Tom adds bread. Now the two carts are different.');
  let t = ask(4, 'mia', '+ milk');
  save(t, 'A', ['eggs', 'milk']);
  t = answer(t + .1, 'mia', 'yes', true, 'added milk');
  t = ask(t + .2, 'tom', '+ bread');
  save(t, 'B', ['eggs', 'bread']);
  t = answer(t + .1, 'tom', 'yes', true, 'added bread') + 1.6;
  w.heal(t + .2);
  const atB = send(t + .7, 'A', 'B', 'cart'), both = Math.max(atB, send(t + .7, 'B', 'A', 'cart')) + .4;
  if (way === 'last') {
    step(t, 'The connection is back, and the servers need one cart again. The simplest rule: the last change wins.');
    step(both + 1.4, 'Tom was a little later, so his cart wins. Mia’s milk is gone, and nobody tells her.');
    for (const k of servers) {
      says(both, k, 'takes Tom’s cart');
      save(both + 1.6, k, ['eggs', 'bread']);
    }
    says(both + 2.6, 'mia', 'milk is gone', 'fail');
    step(both + 6.6, 'That’s fine for a profile picture, but bad for a cart. Cassandra does this too, so save every item on its own there.');
    return both + 13;
  }
  step(t, 'The connection is back, and the servers put the two carts together. Both changes are kept.');
  for (const k of servers) {
    says(both, k, 'keeps both');
    save(both + .3, k, ['eggs', 'milk', 'bread']);
  }
  says(both + 1.2, 'mia', 'sees all three');
  says(both + 1.2, 'tom', 'sees all three');
  step(both + 4, 'Nothing is lost. But every kind of data needs its own rule, and somebody has to write it.');
  step(both + 9, 'One problem stays: if Mia had deleted the eggs, they’d be back now. Amazon had this with the first Dynamo.');
  return both + 16;
}

/** `way` is how many must answer: "31" is 3 to write, and 1 to read. */
function askHowMany(w: World, step: Step, way: string) {
  const { save, says, ask, answer, send } = w;
  for (const k of w.servers) save(-1, k, '$10');
  w.set(-1, 'rule', [`To write: ${way[0]} of 3`, `To read: ${way[1]} of 3`]);

  if (way === '11') {
    step(0, 'Even without a break, somebody has to wait. In some databases, you choose how many servers must answer. Here, it’s one.');
    step(3.6, 'The shop changes a price from $10 to $8. Server A saves it and says yes right away. The others get it later.');
    let t = ask(4, 'mia', '$8');
    save(t, 'A', '$8');
    const atB = send(t + .7, 'A', 'B', '$8'), atC = send(t + .7, 'A', 'C', '$8', 5.2);
    save(atB, 'B', '$8');
    save(atC, 'C', '$8');
    t = answer(t + .1, 'mia', 'yes', true, 'fast');
    step(t + 1, 'Tom asks server C. The change hasn’t arrived there yet, so he sees the old price. That’s fast, but not always right.');
    t = answer(ask(t + 1.3, 'tom', 'read') + .1, 'tom', '$10', true, 'old price');
    says(t, 'tom', 'old price', 'fail');
    step(atC + .4, 'A moment later, all three have the new price.');
    return atC + 4;
  }

  if (way === '22') {
    step(0, 'Now two of three servers must answer, for writing and for reading.');
    step(3.2, 'Server A saves the new price and waits for a second yes. Server B is faster, so that’s enough.');
    let t = ask(3.6, 'mia', '$8');
    save(t, 'A', '$8');
    says(t, 'A', '1 of 3');
    const atC = send(t + .2, 'A', 'C', '$8', 10.5);
    save(atC, 'C', '$8');
    t = send(t + .2, 'A', 'B', '$8');
    save(t, 'B', '$8');
    t = send(t + .1, 'B', 'A', 'ok');
    says(t, 'A', '2 of 3');
    t = answer(t + .2, 'mia', 'yes', true, 'saved');
    step(t + .9, 'Tom’s server C still has the old price. But it has to ask a second one, and server B has the new price.');
    t = ask(t + 1.2, 'tom', 'read');
    says(t, 'C', 'asks B too');
    t = send(send(t + .1, 'C', 'B', 'price?') + .1, 'B', 'C', '$8');
    says(t, 'C', '$8 is newer');
    t = answer(t + .2, 'tom', '$8', true, 'right price');
    step(t + 1, 'Two and two is more than three. So the two groups always share a server, and that one knows the new price.');
    return Math.max(t + 6.5, atC + 1);
  }

  step(0, 'Now all three must save a change, but one is enough for reading.');
  step(3.2, 'The write has to wait for the slowest server. Only then does the shop get its yes.');
  let t = ask(3.6, 'mia', '$8');
  save(t, 'A', '$8');
  says(t, 'A', '1 of 3');
  const atC = send(t + .2, 'A', 'C', '$8', 2.6), atB = send(t + .2, 'A', 'B', '$8');
  save(atB, 'B', '$8');
  says(send(atB + .1, 'B', 'A', 'ok'), 'A', '2 of 3');
  save(atC, 'C', '$8');
  t = send(atC + .1, 'C', 'A', 'ok', 1.4);
  says(t, 'A', '3 of 3');
  t = answer(t + .2, 'mia', 'yes', true, 'saved');
  step(t + .8, 'So Tom can ask any server. It’s fast, and the price is always right.');
  t = answer(ask(t + 1.1, 'tom', 'read') + .1, 'tom', '$8', true, 'right price') + 2.2;
  step(t, 'But if only one server is missing, nobody can change a price. So it’s good for things that rarely change.');
  w.set(t + .3, 'dead', true);
  says(t + .3, 'C', '');
  says(t + .3, 'A', '');
  t = ask(t + 1, 'mia', '$7');
  says(t, 'A', '1 of 3');
  t = send(send(t + .2, 'A', 'B', '$7?') + .1, 'B', 'A', 'ok');
  says(t, 'A', '2 of 3');
  return answer(t + 1.2, 'mia', 'no', false, 'try later') + 3.5;
}

const RUNS: Record<string, (w: World, step: Step, way: string) => number> = { cut: networkBreaks, three: threeServers, merge: backTogether, ask: askHowMany };

export function plan(id: string): CapStory {
  const [problem, way] = id.split(':'), servers: Server[] = problem === 'three' || problem === 'ask' ? ['A', 'B', 'C'] : ['A', 'B'], w = makeWorld(servers), said: Said[] = [];
  const length = RUNS[problem](w, (from, s) => said.push({ from, s }), way), { flights, history, get, cuts, requests } = w, saved = (k: Server, s: number) => String(get(`value${k}`, s)!.v);
  return { ...pace(id, said, length, 1.15), problem, servers, flights, history, get, cuts, requests, same: (s) => servers.every((k) => saved(k, s) === saved('A', s)) };
}
