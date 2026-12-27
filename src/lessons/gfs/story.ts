import { pace, type PacedStory, type Said } from '../time';
import { SERVERS, type Flight, type Machine, type Server } from './places';
import { CHUNKS, firstCopies, makeWorld, type Copy, type Outage, type World } from './world';

/** How long the master waits for a silent server. */
export const SILENT = 2.4;

export interface GfsStory extends PacedStory {
  flights: Flight[];
  history: World['history'];
  get: World['get'];
  outages: Outage[];
  isDown(k: Machine, s: number): boolean;
}

type Step = (from: number, s: string) => void;
/** What a run returns: when it ends, and which machines are down. */
interface Ending { length: number; outages?: Outage[] }

const copies = (v: number): Copy[] => [{ c: 'c1', v: 1 }, { c: 'c2', v }, { c: 'c3', v }];

function read(w: World, step: Step): Ending {
  const { set, message, data, client } = w;
  client(0, 'A', 'wait', 'wants 100 MB', 'at 100 MB');
  step(0, 'A big file is cut into chunks of 64 MB, and each chunk is on three servers. A client wants to read /books, starting at 100 MB.');
  step(2.6, 'That’s in the second chunk. So the client asks the master where chunk 2 of /books is. The master only answers with the places.');
  const knows = message(message(3, 'A', 'M', 'chunk 2?') + .3, 'M', 'A', '2, 3, 4');
  set(knows, 'cache', true);
  step(knows + .1, 'Now the client goes straight to a server close by and gets the data from there. The master never touches the data.');
  client(knows, 'A', 'wait', 'asks server 3', 'asks S3');
  const first = data(message(knows + .4, 'A', 3, 'read') + .1, [3, 'A'], 'c2').at(-1)!;
  client(first, 'A', 'safe', 'has the data', 'has it');
  step(first + .5, 'It also remembers the answer. For the next read in this chunk, it doesn’t have to ask the master again.');
  client(first + .8, 'A', 'wait', 'reads on', 'reads on');
  const second = data(message(first + .9, 'A', 3, 'read') + .1, [3, 'A'], 'c2').at(-1)!;
  client(second, 'A', 'safe', 'has the data', 'has it');
  step(second + .5, 'How does the master know the places? The servers tell it: once when they start, and then in regular short messages, the heartbeats.');
  let t = 0;
  for (let round = 0; round < 2; round++) for (const k of SERVERS) t = message(second + .8 + round * 2.6 + k * .3, k, 'M', 'I’m here', { beat: true });
  return { length: t + .8 };
}

function write(w: World, step: Step): Ending {
  const { set, message, data, client } = w;
  client(0, 'A', 'wait', 'wants to write', 'write');
  client(0, 'B', 'wait', 'wants to write', 'write');
  for (const k of [2, 3, 4] as const) {
    set(-1, `places${k}`, ['old', 'old', 'old']);
    set(-1, `memory${k}`, {});
  }
  step(0, 'Two clients, A and B, want to write to the same place in chunk 2, at the same time. In the end, all three copies must be the same.');
  step(2.4, 'They ask the master. It makes the copy on server 3 the primary and gives it a lease for 60 seconds. Now server 3 decides the order.');
  const askA = message(2.8, 'A', 'M', 'chunk 2?'), askB = message(3.1, 'B', 'M', 'chunk 2?'), lease = message(Math.max(askA, askB) + .2, 'M', 3, 'lease');
  set(lease, 'lease', 3);
  const tellA = message(lease + .1, 'M', 'A', 'S3 leads'), tellB = message(lease + .1, 'M', 'B', 'S3 leads');
  let t = Math.max(tellA, tellB);
  client(t, 'A', 'wait', 'sends its data', 'sends');
  client(t, 'B', 'wait', 'sends its data', 'sends');
  step(t + .1, 'Each client sends its data to the closest server. That one passes it on while more is still arriving. The data waits in memory.');

  const arrived: { k: Machine; who: string; pieces: number; t: number }[] = [];
  const keep = (who: string) => (k: Machine, pieces: number, t: number) => arrived.push({ k, who, pieces, t });
  const dataA = data(t + .3, ['A', 2, 3, 4], 'A', keep('A')), dataB = data(t + .6, ['B', 4, 3, 2], 'B', keep('B'));
  for (const k of [2, 3, 4] as const) {
    let memory: Record<string, number> = {};
    for (const x of arrived.filter((x) => x.k === k).sort((a, b) => a.t - b.t)) set(x.t, `memory${k}`, memory = { ...memory, [x.who]: x.pieces });
  }

  t = Math.max(dataA.at(-1)!, dataB.at(-1)!);
  step(t + .1, 'All three have everything. Now both clients ask the primary to write. It gives them numbers: A is 1, B is 2.');
  client(t + .2, 'A', 'wait', 'asks the primary', 'asks S3');
  client(t + .2, 'B', 'wait', 'asks the primary', 'asks S3');
  const writeA = message(t + .3, 'A', 3, 'write A'), writeB = message(writeA - .3, 'B', 3, 'write B');
  w.write(writeA + .5, 3, 1, 'A1');
  w.write(Math.max(writeB, writeA + .5) + 1.1, 3, 1, 'B2');
  t = Math.max(writeB, writeA + .5) + 1.3;
  step(t, 'It tells the others the same order. Server 4 got B first, but it still writes A first. So every copy ends up with B.');
  const order2 = message(t + .3, 3, 2, 'A 1, B 2'), order4 = message(t + .3, 3, 4, 'A 1, B 2');
  w.write(order2 + .4, 2, 1, 'A1');
  w.write(order4 + .4, 4, 1, 'A1');
  w.write(order2 + 1.6, 2, 1, 'B2');
  w.write(order4 + 1.6, 4, 1, 'B2');
  t = Math.max(order2, order4) + 1.8;
  step(t + .1, 'Both say “done” to the primary, and it tells the clients. If one copy had failed, the clients would try again.');
  const done2 = message(t + .3, 2, 3, 'done'), done4 = message(t + .3, 4, 3, 'done');
  const doneA = message(Math.max(done2, done4) + .1, 3, 'A', 'done'), doneB = message(Math.max(done2, done4) + .2, 3, 'B', 'done');
  client(doneA, 'A', 'safe', 'done', 'done');
  client(doneB, 'B', 'safe', 'done', 'done');
  return { length: Math.max(doneA, doneB) + 1.4 };
}

function append(w: World, step: Step): Ending {
  const { set, get, message, data, client } = w;
  set(-1, 'lease', 3);
  for (const k of [2, 3, 4] as const) {
    set(-1, `places${k}`, ['X', '', '', '']);
    set(-1, `memory${k}`, {});
  }
  client(0, 'A', 'wait', 'adds a record', 'adds A');

  /** A client adds a record, and the primary tells everyone the place. Server 4 may fail to write it. */
  const add = (t: number, who: 'A' | 'B', place: number, fail = false) => {
    const ends = data(t, [who, 2, 3, 4], who);
    ([2, 3, 4] as const).forEach((k, i) => set(ends[i + 1], `memory${k}`, { [who]: 3 }));
    const asked = message(ends.at(-1)! + .1, who, 3, `add ${who}`);
    w.write(asked + .3, 3, place, who);
    const order2 = message(asked + .4, 3, 2, `place ${place + 1}`), order4 = message(asked + .4, 3, 4, `place ${place + 1}`);
    w.write(order2 + .3, 2, place, who);
    if (fail) {
      set(order4 + .3, 'failed', true);
      set(order4 + .3, 'memory4', {});
      set(order4 + .3, 'places4', get('places4', order4)!.map((x, i) => (i === place ? '!' : x)));
    } else w.write(order4 + .3, 4, place, who);
    const result = fail ? 'error' : 'done', bad = fail ? { bad: true } : {};
    const done2 = message(order2 + .5, 2, 3, 'done'), done4 = message(order4 + .5, 4, 3, result, bad);
    return { asked, end: message(Math.max(done2, done4) + .1, 3, who, result, bad) };
  };

  step(0, 'Many clients add records to the same file, like a log. They don’t choose the place. The primary does, so nobody overwrites anybody.');
  const a = add(1.6, 'A', 1);
  client(a.end, 'A', 'safe', 'done', 'done');
  step(a.asked - .6, 'A’s record goes to place 2, in all three copies. The primary, server 3, tells the others exactly where.');
  const start = a.end + .4;
  client(start, 'B', 'wait', 'adds a record', 'adds B');
  const failed = add(start + .3, 'B', 2, true);
  step(start, 'Now B adds a record, and it gets place 3. But server 4 fails to write it. So B hears about an error.');
  client(failed.end, 'B', 'failed', 'error, again', 'again');
  const { end } = add(failed.end + .7, 'B', 3);
  client(end, 'B', 'safe', 'done', 'done');
  set(failed.end + .5, 'failed', false);
  step(failed.end + .2, 'B simply tries again. The primary takes the next free place, number 4, and this time all three copies have it.');
  set(end + .3, 'marks', true);
  step(end + .2, 'Compare the copies: place 3 is different on server 4, but place 4 is the same everywhere. The promise is: at least once, not exactly once.');
  step(end + 7, 'So readers must be ready for repeats and gaps. Each record can carry an ID, and a reader skips what it has already seen.');
  return { length: end + 13 };
}

function serverDies(w: World, step: Step): Ending {
  const { set, message, data, client, list } = w, dies = 5.2, gone = dies + SILENT, others = [1, 2, 4] as const;
  step(0, 'Every server sends heartbeats to the master, and every chunk has three copies. Watch chunk 2 and chunk 3.');
  // What server 3 would send after its death is left out when it is drawn.
  for (let round = 0; round < 2; round++) for (const k of SERVERS) message(.6 + round * 2.3 + k * .34, k, 'M', 'I’m here', { beat: true });
  step(dies - .3, 'Server 3 dies, and its heartbeats stop. After a while, the master takes it off the list. Now both chunks have only two copies.');
  for (const k of others) message(dies + .5 + k * .3, k, 'M', 'I’m here', { beat: true });
  list(gone, 'c2', [2, 4]);
  list(gone, 'c3', [1, 4]);
  step(gone + .9, 'So the master has new copies made. Server 1 copies chunk 2 from server 2, and server 2 copies chunk 3 from server 4.');
  const order1 = message(gone + 1.1, 'M', 1, 'copy c2'), order2 = message(gone + 1.4, 'M', 2, 'copy c3');
  const copy2 = data(order1 + .1, [2, 1], 'c2').at(-1)!, copy3 = data(Math.max(order2, copy2) + .1, [4, 2], 'c3').at(-1)!;
  set(copy2, 'server1', copies(1));
  set(copy3, 'server2', copies(1));
  const have2 = message(copy2 + .1, 1, 'M', 'have c2'), have3 = message(copy3 + .1, 2, 'M', 'have c3');
  list(have2, 'c2', [1, 2, 4]);
  list(have3, 'c3', [1, 2, 4]);
  const t = Math.max(have2, have3);
  step(t + .3, 'Meanwhile, clients keep writing. With every new lease, the master raises the version number of the chunk, here from v1 to v2.');
  client(t + .4, 'A', 'wait', 'writes to both', 'writes');
  let written = 0;
  for (const k of others) {
    const e = message(t + .6 + k * .12, 'M', k, 'v2');
    written = Math.max(written, e);
    set(e, `server${k}`, copies(2));
  }
  list(t + .6, 'c2', [1, 2, 4], 2);
  list(t + .6, 'c3', [1, 2, 4], 2);
  client(written + 1, 'A', 'safe', 'done', 'done');
  const back = written + 2.2;
  step(back - .3, 'Server 3 comes back and reports what it has. But that’s still v1. The master sees it’s out of date and sends no client there.');
  const report = message(back + .4, 3, 'M', 'c2, c3: v1');
  set(report, 'stale', true);
  step(report + 5 - .4, 'A bit later, it tells server 3 to delete the old copies. Now there’s space for new chunks.');
  const deleted = message(report + 5, 'M', 3, 'delete');
  set(deleted + .2, 'server3', []);
  return { length: deleted + 3, outages: [{ k: 3, a: dies, b: back }] };
}

function masterCrashes(w: World, step: Step): Ending {
  const { set, get, message, data, client, list } = w;
  set(-1, 'log', ['c3']);
  set(-1, 'masterMemory', true);
  client(0, 'A', 'wait', 'adds a chunk', 'adds');
  step(0, 'The master has its lists in memory. But before it answers, every change goes into a log, on its own disk and on other machines.');
  const asked = message(.9, 'A', 'M', 'new chunk');
  set(asked + .2, 'log', ['c3', 'c4']);
  list(asked + 1, 'c4', [1, 2, 3]);
  const knows = message(asked + 1.2, 'M', 'A', '1, 2, 3'), crash = knows + 2;
  client(knows, 'A', 'safe', 'knows where', 'knows');
  for (const k of [1, 2, 3] as const) set(knows + .5 + k * .2, `server${k}`, [...firstCopies(k), { c: 'c4', v: 1 }]);
  set(crash, 'masterMemory', false);
  step(crash - .3, 'The master crashes, and its memory is gone. A client that already knows where its chunk is can still read.');
  client(crash + .9, 'A', 'wait', 'reads chunk 4', 'reads c4');
  const got = data(message(crash + 1, 'A', 2, 'read') + .1, [2, 'A'], 'c4').at(-1)!;
  client(got, 'A', 'safe', 'has the data', 'has it');
  step(crash + 6.7, 'The master starts again. It loads its last checkpoint, a saved picture of its memory, and then repeats the log from there on.');
  set(crash + 8.4, 'replay', 1);
  set(crash + 10, 'replay', 2);
  set(crash + 11.4, 'masterMemory', true);
  set(crash + 11.4, 'replay', 0);
  step(crash + 11.6, 'Files and chunks are back, but not the places. They were never in the log: a server itself knows best what’s on its disk.');
  const asks = crash + 15.6;
  step(asks - .4, 'So the master asks every server what it has. When all have answered, the list is complete again.');
  for (const c of CHUNKS) list(crash, c, []);
  for (const k of SERVERS) message(asks + k * .15, 'M', k, 'what?');
  const has = (k: Server) => get(`server${k}`, asks)!.map((x) => x.c);
  const answers = SERVERS.map((k) => ({ k, t: message(asks + 1.6 + k * .3, k, 'M', has(k).join(' ')) })), last = answers.at(-1)!.t;
  answers.sort((a, b) => a.t - b.t).forEach(({ t }, i) => {
    const known = answers.slice(0, i + 1).map((x) => x.k);
    for (const c of CHUNKS) list(t, c, SERVERS.filter((k) => known.includes(k) && has(k).includes(c)));
  });
  return { length: last + 2.4, outages: [{ k: 'M', a: crash, b: crash + 7 }] };
}

function badDisk(w: World, step: Step): Ending {
  const { set, message, data, client, list } = w;
  step(0, 'Sometimes a disk gives back wrong data and doesn’t notice. That’s why a server keeps a checksum, a control number, for every 64 KB.');
  set(1.6, 'rot', 1);
  client(4.6, 'A', 'wait', 'reads chunk 2', 'reads c2');
  step(4.4, 'A client reads chunk 2 from server 3. Before the server sends anything, it checks the number, and it doesn’t match.');
  const asked = message(4.9, 'A', 3, 'read'), error = asked + 2.2;
  set(asked + .8, 'rot', 2);
  step(error, 'So server 3 sends an error instead of wrong data, and tells the master. The client reads from another copy.');
  const hears = message(error + .3, 3, 'A', 'error', { bad: true }), report = message(error + .3, 3, 'M', 'c2 is bad', { bad: true });
  list(report, 'c2', [2, 4]);
  client(hears, 'A', 'wait', 'asks server 2', 'asks S2');
  const got = data(message(hears + .2, 'A', 2, 'read') + .1, [2, 'A'], 'c2').at(-1)!;
  client(got, 'A', 'safe', 'has the data', 'has it');
  const repair = got + .7;
  step(repair, 'The master has a new copy made from a good one: server 1 copies chunk 2 from server 2.');
  const copied = data(message(repair + .3, 'M', 1, 'copy c2') + .1, [2, 1], 'c2').at(-1)!;
  set(copied, 'server1', copies(1));
  const have = message(copied + .1, 1, 'M', 'have c2'), clean = have + 1;
  list(have, 'c2', [1, 2, 4]);
  step(clean, 'Only then does server 3 delete the bad one. There are three good copies again, and no client ever saw the wrong data.');
  const deleted = message(clean + .4, 'M', 3, 'delete c2');
  set(deleted + .3, 'server3', [{ c: 'c3', v: 1 }]);
  set(deleted + .3, 'rot', 0);
  return { length: deleted + 3.2 };
}

const RUNS: Record<string, (w: World, step: Step) => Ending> = { read, write, append, die: serverDies, crash: masterCrashes, disk: badDisk };

export function plan(bad: string): GfsStory {
  const world = makeWorld(), said: Said[] = [], { length, outages = [] } = RUNS[bad](world, (from, s) => said.push({ from, s }));
  said.sort((a, b) => a.from - b.from);
  return { ...pace(bad, said, length, 1.1), flights: world.flights, history: world.history, get: world.get, outages, isDown: (k, s) => outages.some((o) => o.k === k && s >= o.a && s < o.b) };
}
