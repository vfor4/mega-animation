import { pace, type PacedStory, type Said } from '../time';

/** What a server does. `empty`: it isn't there (yet). `standby`: it runs, but gets no requests. */
export type State = 'running' | 'standby' | 'finishes' | 'starts' | 'check' | 'stopped' | 'empty';
/** `inUse`: the load balancer sends requests to it. */
export interface ServerState { t: number; state: State; version: number; inUse: boolean; from?: number; to?: number }
export type Column = 'name' | 'full_name';
/** The columns of the table, and how many of its rows have a full name. */
export interface Table { t: number; columns: Column[]; copied: number }
/** A user's request. It leaves at t0, reaches the load balancer at t1, and is answered at t2. Without a server, nobody answers. */
export interface Request { i: number; t0: number; t1: number; t2: number; ok: boolean; server?: number; version?: number }

export interface ReleaseStory extends PacedStory {
  problem: string; way: string;
  servers: ServerState[][];
  requests: Request[];
  table: Table[];
  /** How much of the traffic goes to version 2, from 0 to 1. */
  share: { t: number; v: number | null }[];
}

/** From the user to the load balancer, and from there to the server. */
export const TO_BALANCER = .6, TO_SERVER = .38;
const EVERY = .4, SERVERS: Record<string, number> = { stop: 3, roll: 4, blue: 6, canary: 4, one: 2, column: 3 };
export const current = <T extends { t: number }>(list: T[], t: number) => list.findLast((e) => e.t <= t + 1e-9)!;

type Step = (from: number, s: string, slow?: number) => void;
function makeWorld(count: number) {
  const servers = Array.from({ length: count }, (): ServerState[] => [{ t: -1, state: 'running', version: 1, inUse: true }]), share: ReleaseStory['share'] = [{ t: -1, v: null }], table: Table[] = [{ t: -1, columns: ['name'], copied: 0 }];
  const put = (i: number, t: number, change: Partial<ServerState>) => servers[i].push({ ...servers[i].at(-1)!, t, ...change });
  return {
    servers, share, table, put,
    /** There is only an empty place for this server at first. */
    empty: (i: number) => { servers[i] = [{ t: -1, state: 'empty', version: 2, inUse: false }]; },
    use: (i: number, t: number) => put(i, t, { state: 'running', inUse: true }),
    rest: (i: number, t: number, state: State = 'standby') => put(i, t, { state, inUse: false }),
    /** Takes a server out, changes its version, waits for the health check, and puts it back. */
    replace(i: number, t: number, version: number) {
      put(i, t, { state: 'finishes', inUse: false });
      put(i, t + .9, { state: 'starts', version, from: t + .9, to: t + 2.3 });
      put(i, t + 2.3, { state: 'check' });
      put(i, t + 3.1, { state: 'running', inUse: true });
      return t + 3.1;
    },
    start(i: number, from: number, to: number) {
      put(i, from, { state: 'starts', from, to });
      put(i, to, { state: 'check' });
    },
  };
}
type World = ReturnType<typeof makeWorld>;

/** Each run returns when it ends. */
function stopAll({ servers, put }: World, step: Step, bug: boolean) {
  const change = (t: number, version: number) => {
    servers.forEach((_, i) => {
      put(i, t, { state: 'stopped', inUse: false });
      put(i, t + .7, { state: 'starts', version, from: t + .7, to: t + 4 });
      put(i, t + 4, { state: 'running', inUse: true });
    });
    return t + 4;
  };
  step(0, 'Three servers run version 1. Users send requests all the time, and the load balancer spreads them out.');
  step(3.2, 'The simplest way to release: stop everything, put the new version on, and start again.');
  const t = change(3.6, 2);
  step(5.2, 'But now nobody answers. Every request fails until the new version has started.');
  if (!bug) {
    step(t + .4, 'Version 2 is running. For a small app at night, a short break like this can be fine. For a busy shop, it isn’t.');
    return t + 4.5;
  }
  step(t + .4, 'Version 2 is running. But it has a bug, and every request gets an error.');
  step(t + 3, 'Going back means the same again: stop, change, start. So the users wait a second time.');
  return change(t + 3.2, 1) + 3.5;
}

function rolling({ replace }: World, step: Step, bug: boolean) {
  step(0, bug ? 'The same update, but version 2 has a bug. The health check doesn’t notice it, because it only asks if the server answers.' : 'A rolling update replaces one server at a time. The other three keep working.');
  let t = replace(0, 3, 2);
  if (!bug) {
    step(2.8, 'Server 1 gets no new requests now. It finishes the open ones first, and only then it stops.');
    step(4.4, 'It starts again with version 2. The load balancer asks: are you healthy? Only after a yes, it gets requests again.');
    step(t + .2, 'Then comes server 2, and so on. For a while, both versions answer side by side. So both must work with the same database.', .8);
    for (let i = 1; i < 4; i++) t = replace(i, t + .3, 2);
    step(t + .2, 'Done, without a single error. This is what Kubernetes does by default.');
    return t + 3.5;
  }
  step(t, 'Server 1 is done. Now one in four requests gets an error.');
  t = replace(1, t + 2.4, 2);
  step(t, 'Then server 2, and it’s already half of them. Now the team notices it and stops the update.');
  t = replace(0, t + 2.6, 1);
  step(t - 3.2, 'Going back is a rolling update too, one server after the other. Until it’s finished, some users still get errors.');
  return replace(1, t + .2, 1) + 3;
}

function blueGreen({ empty, start, rest, use }: World, step: Step, bug: boolean) {
  const blue = [0, 1, 2], green = [3, 4, 5], change = 9;
  step(0, 'Blue-green: next to the three blue servers with version 1, you start three green ones with version 2.');
  for (const i of green) {
    empty(i);
    start(i, 2.6, 5);
    rest(i, 5.8);
  }
  step(5.8, 'The users don’t notice anything. And the team can test version 2 in peace, on the real servers.');
  for (const i of blue) rest(i, change);
  for (const i of green) use(i, change);
  step(change - .2, 'Then the load balancer switches. From one moment to the next, all requests go to green.');
  if (!bug) {
    step(change + 3.2, 'Blue keeps running for a while, in case something goes wrong. The price: for that time, you pay for twice as many servers.');
    for (const i of blue) rest(i, change + 7, 'empty');
    return change + 9;
  }
  step(change + 1.3, 'But there’s a bug, and now everybody gets errors at once.');
  const back = change + 4;
  for (const i of blue) use(i, back);
  for (const i of green) rest(i, back);
  step(back - .2, 'The way back is just as fast: switch to blue again. No server has to start.');
  return back + 4.5;
}

function canary({ replace, rest, share }: World, step: Step, bug: boolean) {
  step(0, 'A canary release starts very small. One server gets version 2, and only 1 in 10 requests goes there.');
  const first = replace(3, 1, 2);
  share.push({ t: first, v: .1 });
  if (!bug) {
    step(first + .3, 'The team watches: are there more errors? Is it slower? Everything looks fine.');
    const more = first + 6.5, half = replace(2, more, 2), most = half + 2.6;
    share.push({ t: half, v: .5 });
    step(more - .2, 'So the share goes up, first to half of the requests.');
    replace(1, most, 2);
    const all = replace(0, most + .4, 2);
    share.push({ t: most, v: .8 }, { t: all, v: 1 });
    step(most - .2, 'And then to all of them. If there had been a problem, only a few users would have seen it.');
    return all + 3;
  }
  step(first + .3, 'Version 2 has a bug. But only 1 in 10 requests gets an error, and all the others don’t notice anything.');
  const stop = first + 8.5;
  share.push({ t: stop, v: 0 }, { t: stop + 6.6, v: null });
  rest(3, stop);
  step(stop - .2, 'The numbers are clear: the errors only come from the new version. So its share goes back to 0.');
  replace(3, stop + 3.5, 1);
  step(stop + 3.4, 'A few errors instead of hundreds. The price: you need good monitoring, and the release takes longer.');
  return stop + 9;
}

function oneServer({ empty, start, rest, use }: World, step: Step, bug: boolean) {
  const change = 7.6;
  empty(1);
  step(0, 'Many small apps have just one server. If you restart it, nobody answers. But you can run two versions for a moment.');
  start(1, 3.4, 5.8);
  rest(1, 6.8);
  step(3.2, 'Version 2 starts next to the old one, on another port. The users still get version 1.');
  rest(0, change, 'finishes');
  use(1, change);
  step(change - .2, 'After the health check, the proxy in front sends all new requests to version 2. Nginx can do that, for example.');
  if (!bug) {
    rest(0, change + 3.6, 'empty');
    step(change + 3.2, 'Version 1 has finished its open requests and stops. Nobody noticed, and you only needed more memory for a minute.');
    return change + 7;
  }
  rest(0, change + .9);
  step(change + 1.4, 'But version 2 has a bug. Luckily, version 1 is still running, so the proxy can just switch back.');
  const back = change + 4;
  use(0, back);
  rest(1, back);
  step(back + .6, 'So don’t stop the old version right away. Wait a few minutes first, until you’re sure.');
  return back + 5;
}

function newColumn({ servers, replace, table }: World, step: Step, inOneStep: boolean) {
  const replaceAll = (t: number, version: number) => servers.reduce((from, _, i) => replace(i, from, version) + .2, t), both: Column[] = ['name', 'full_name'];
  if (inOneStep) {
    step(0, 'The column “name” should be called “full_name”. Version 2 already uses the new name. First, the database is changed.');
    table.push({ t: 3.4, columns: ['full_name'], copied: 3 });
    step(3.2, 'ALTER TABLE only takes a moment. But all three servers still run version 1, and it asks for “name”. Every request fails.');
    step(6.2, 'The rolling update fixes them one by one. Until it’s finished, there are errors.');
    const t = replaceAll(6.4, 2);
    step(t, 'And there’s no way back now. Version 1 doesn’t fit the table any more.');
    return t + 4;
  }
  step(0, 'The safe way has more steps. First, a new column is added next to the old one. Version 1 just ignores it.');
  table.push({ t: 3, columns: both, copied: 0 });
  step(5.4, 'Version 2 writes to both columns, but still reads the old one. During the update, both versions work with this table.');
  let t = replaceAll(5.6, 2);
  step(t, 'Now the old rows are copied over, in small pieces.');
  for (let copied = 1; copied <= 3; copied++) table.push({ t: t + copied * .9, columns: both, copied });
  step(t + 3.8, 'Version 3 only uses the new column. Again, both versions work during the update.');
  t = replaceAll(t + 4, 3);
  table.push({ t: t + 1.4, columns: ['full_name'], copied: 3 });
  step(t + .8, 'Now nobody needs “name” any more, so it can go. Make it bigger first, clean up last. It’s called expand and contract.');
  return t + 5.5;
}

/** Which columns a version needs. */
function columnsOf(version: number, inOneStep: boolean): Column[] {
  if (version === 1) return ['name'];
  return version === 2 && !inOneStep ? ['name', 'full_name'] : ['full_name'];
}

/** The users' requests: who answers them, and is the answer right? */
function sendRequests({ servers, share, table }: World, length: number, problem: string, way: string) {
  const requests: Request[] = [], turns: Record<string, number> = {};
  let saved = 0;
  for (let t0 = .2; t0 < length - .2; t0 += EVERY) {
    const t1 = t0 + TO_BALANCER, ready = servers.map((list, i) => ({ i, version: current(list, t1).version, inUse: current(list, t1).inUse })).filter((x) => x.inUse), part = current(share, t1).v;
    let choice = ready;
    if (part !== null) {
      // With a share of 0.1, every tenth request goes to version 2.
      saved += part;
      const toNew = saved >= 1 - 1e-6;
      if (toNew) saved -= 1;
      choice = ready.filter((x) => (x.version === 2) === toNew);
      if (!choice.length) choice = ready;
    }
    if (!choice.length) {
      requests.push({ i: requests.length, t0, t1, t2: t1, ok: false });
      continue;
    }
    // They take turns.
    const group = choice.map((x) => x.i).join(), turn = turns[group] = (turns[group] ?? -1) + 1, { i: server, version } = choice[turn % choice.length], t2 = t1 + TO_SERVER;
    const answers = !['stopped', 'starts', 'empty'].includes(current(servers[server], t2).state), hasBug = way === 'bug' && version === 2;
    const fits = problem !== 'column' || columnsOf(version, way === 'one').every((k) => current(table, t2).columns.includes(k));
    requests.push({ i: requests.length, t0, t1, t2, server, version, ok: answers && !hasBug && fits });
  }
  return requests;
}

const RUNS: Record<string, (w: World, step: Step, flag: boolean) => number> = { stop: stopAll, roll: rolling, blue: blueGreen, canary, one: oneServer, column: newColumn };

export function plan(id: string): ReleaseStory {
  const [problem, way] = id.split(':'), w = makeWorld(SERVERS[problem]), said: Said[] = [], length = RUNS[problem](w, (from, s, slow) => said.push({ from, s, slow }), way === 'bug' || way === 'one');
  return { ...pace(id, said, length, 1.15), problem, way, servers: w.servers, table: w.table, share: w.share, requests: sendRequests(w, length, problem, way) };
}
