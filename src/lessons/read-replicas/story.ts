import { CHECKED_WIDTHS, makeScript, type History, type Remark } from '../script';
import { pace, type PacedStory, type Said } from '../time';
import { places, spot, type Database, type Flight } from './places';

/** Everything that can change over time. */
export interface Facts extends Record<Database, number> {
  /** How many comments the reader sees. After a read, `bad` says whether that's wrong. */
  sees: { v: number; bad?: boolean };
  note: Remark;
  /** The primary is dead, and replica 1 has taken over. */
  dead: boolean; replaced: boolean;
}
export interface ReplicaStory extends PacedStory {
  problem: string;
  flights: Flight[];
  history: History<Facts>;
  get<K extends keyof Facts>(key: K, s: number): Facts[K] | undefined;
}
type Replica = 'R1' | 'R2';
type Step = (from: number, s: string) => void;

const SPOTS = CHECKED_WIDTHS.map(places).map((G) => (f: Flight, s: number) => spot(G, f, s));

/** The app, the databases, and what they do for each other. `comments`: how many there are at the start. */
function makeWorld(comments: number) {
  const script = makeScript<Flight, Facts>(SPOTS), { fly, set, get } = script;
  /** How long a change waits before it goes to a replica, and when the last one is through. */
  const delay: Record<Replica, (comment: number) => number> = { R1: () => .3, R2: () => .45 }, last: Record<Replica, number> = { R1: 0, R2: 0 };
  const world = { ...script, delay, last, primary: 'P' as Database, comments, sees, note, write, read };
  for (const k of ['P', 'R1', 'R2'] as const) set(-1, k, comments);
  sees(-1, comments);

  function sees(t: number, v: number, bad?: boolean) { set(t, 'sees', { v, bad }); }
  function note(t: number, s: string, color?: string) { set(t, 'note', { s, color }); }
  const copy = (comment: number, t: number, to: Replica) => {
    const u = fly(Math.max(t + delay[to](comment), last[to]), { a: world.primary, b: to, s: `${comment}`, isNumber: true }, .8);
    last[to] = u - .35;
    set(u, to, comment);
    return u;
  };
  /** A new comment: to the primary, on to the replicas, and "saved" back to the app. Returns when the app knows. */
  function write(t: number, how: 'waits' | 'stuck' | 'normal' = 'normal') {
    const { primary } = world, there = fly(t, { a: 'app', b: primary, s: 'write' }, .8), comment = ++world.comments;
    set(there, primary, comment);
    let copied = there;
    if (how !== 'stuck') {
      copied = copy(comment, there, primary === 'P' ? 'R1' : 'R2');
      if (primary === 'P') copy(comment, there, 'R2');
    }
    const ok = how === 'waits' ? fly(copied + .1, { a: 'R1', b: 'P', s: 'ok', answer: true }, .7) : there;
    return fly(ok + .15, { a: primary, b: 'app', s: 'saved' }, .8);
  }
  /** Reads the page. `shown`: the reader sees this answer, and it's right or wrong. */
  function read(t: number, from: Database, shown?: 'right' | 'wrong') {
    const there = fly(t, { a: 'app', b: from, s: 'read' }, .7), v = get(from, there)!, back = fly(there + .15, { a: from, b: 'app', s: `${v}`, isNumber: true }, .7);
    if (shown) sees(back, v, shown === 'wrong');
    return back;
  }
  return world;
}
type World = ReturnType<typeof makeWorld>;

/** Each run returns when it ends. */
function normal(w: World, step: Step) {
  step(0, 'One database can’t handle all the reads any more. So there are two copies, the replicas. Writes always go to the primary.');
  w.write(3);
  step(3.6, 'The primary sends every change to the replicas. They make the same changes, in the same order.');
  w.write(6.2);
  step(9, 'All the reads go to the replicas, one after the other. So the primary has more time for the writes.');
  let t = 9.2;
  for (const from of ['R1', 'R2', 'R1', 'R2'] as const) {
    w.read(t, from, from === 'R1' || t > 12 ? 'right' : undefined);
    t += 1.05;
  }
  step(t + .6, 'But now there’s a lot to do, and replica 2 can’t keep up. The dashed numbers are still missing there.');
  w.delay.R2 = (comment) => ({ 7: 1.2, 8: 2.6, 9: 3.4 })[comment]!;
  const busy = t + 1.1;
  for (const later of [0, 1.1, 2.2]) w.write(busy + later);
  step(busy + 4, 'Usually, a replica is less than a second behind. But you can never be sure, so your app has to be ready for old data.');
  return w.last.R2 + 3.5;
}

function ownChange(w: World, step: Step, way: string) {
  step(0, 'Mia writes a comment. Like every write, it goes to the primary, and it’s saved there as number 6.');
  w.delay.R1 = () => 1.6;
  w.delay.R2 = () => (way === 'any' ? 6.5 : 4);
  w.note(2.2, 'saving …', 'wait');
  const saved = w.write(2.2);
  w.note(saved, 'saved');
  if (way === 'any') {
    step(saved + .3, 'Her page loads again right away. This time, replica 2 answers. But it doesn’t have number 6 yet.');
    const t = w.read(saved + .9, 'R2', 'wrong');
    w.note(t, 'where’s 6?', 'fail');
    step(t + .3, 'So Mia’s own comment is gone. She thinks that it didn’t work, and maybe she writes it a second time.');
    step(w.last.R2 + .6, 'A moment later, the replica has it too. So nothing was lost, it only looked like that.');
    const again = w.read(w.last.R2 + 1.2, 'R2', 'right');
    w.note(again, 'there it is');
    return again + 3.5;
  }
  step(saved + .3, 'The app remembers that Mia has just written something. So for a few seconds, it reads her page from the primary.');
  const t = w.read(saved + .9, 'P', 'right');
  w.note(t, 'there it is');
  step(t + .6, 'Everybody else still reads from the replicas. So it’s not much more work for the primary.');
  w.read(t + 1, 'R1');
  w.read(t + 1.9, 'R2');
  w.read(t + 2.8, 'R1');
  const safe = Math.max(w.last.R2, t + 4) + .8;
  step(safe - .2, 'When the replicas have the change for sure, Mia reads from them again. This is called “read your own writes”.');
  return w.read(safe + .6, 'R2', 'right') + 3.5;
}

function backInTime(w: World, step: Step, way: string) {
  w.delay.R2 = (comment) => (comment === 6 ? 9.5 : 10);
  step(0, 'Two people write a comment. Replica 1 gets them quickly, but replica 2 is very busy and falls behind.');
  w.write(2);
  const saved = w.write(3.2);
  if (way === 'any') {
    step(saved + .6, 'Mia opens the page. Replica 1 answers, and she sees 7 comments.');
    const first = w.read(saved + 1, 'R1', 'right');
    step(first + .5, 'She reloads the page. Now replica 2 answers, and there are only 5. Two comments are gone, as if time went backwards.');
    const second = w.read(first + .9, 'R2', 'wrong');
    w.note(second, '2 are gone', 'fail');
    const later = Math.max(second + 2.5, w.last.R2 - 1.5);
    step(later, 'She reloads once more, and they’re back. Nothing is broken, but nobody trusts such a page.');
    const third = w.read(later + .5, 'R1', 'right');
    w.note(third, 'back again');
    return third + 3.5;
  }
  step(saved + .6, 'Now every user always gets the same replica, for example chosen by the user ID. Mia gets replica 2.');
  const first = w.read(saved + 1, 'R2', 'right');
  step(first + .5, 'She reloads the page, and it’s still 5. That’s a little old, but at least nothing disappears.');
  const second = w.read(first + .9, 'R2', 'right'), later = Math.max(second + 2.5, w.last.R2 + .6);
  step(later, 'And later she sees 7. The page only moves forward. But if her replica dies, she needs another one, and it could jump back.');
  return w.read(later + .5, 'R2', 'right') + 4.5;
}

function primaryDies(w: World, step: Step, way: string) {
  const waits = way === 'wait';
  w.note(2.4, 'saving …', 'wait');
  step(0, waits
    ? 'Now the primary waits. It only says “saved” when replica 1 has the comment too. So Mia waits a little longer.'
    : 'Mia writes a comment. The primary saves it and says “saved” right away. The replicas will get it a moment later.');
  if (waits) w.delay.R2 = () => 1.2;
  const saved = w.write(2.4, waits ? 'waits' : 'stuck');
  w.sees(saved, 6);
  w.note(saved, 'saved');
  const dead = waits ? Math.max(saved, w.last.R2) + 1.2 : saved + .25, replaced = dead + 3.4;
  w.set(dead, 'dead', true);
  step(dead - .15, waits ? 'Then the primary dies. But number 6 is already safe on replica 1.' : 'But then the primary dies, just after that. Number 6 hasn’t reached any replica yet.');
  w.set(replaced, 'replaced', true);
  w.primary = 'R1';
  if (!waits) w.comments = 5;
  w.last.R2 = replaced;
  w.delay.R2 = () => .4;
  step(replaced - .2, waits ? 'Replica 1 becomes the new primary, and nothing is lost.' : 'Replica 1 becomes the new primary. It only has 5 comments. Mia’s is lost, although the app told her that it was saved.');
  const t = w.read(replaced + .7, 'R1', waits ? 'right' : 'wrong');
  if (waits) w.note(t, 'all there');
  else w.note(t, '6 is lost', 'fail');
  const next = t + 2.2;
  step(next, waits
    ? 'The price: every write takes longer. And if replica 1 is down, no write can finish. So let one of several say ok.'
    : 'The next comment gets number 6 now, but it’s a different one. If the old primary comes back, it has to start as a replica.');
  w.write(next + .6);
  return next + 6;
}

const RUNS: Record<string, (w: World, step: Step, way: string) => number> = { normal, own: ownChange, back: backInTime, dead: primaryDies };

export function plan(id: string): ReplicaStory {
  const [problem, way = ''] = id.split(':'), w = makeWorld(problem === 'normal' ? 4 : 5), said: Said[] = [], length = RUNS[problem](w, (from, s) => said.push({ from, s }), way);
  return { ...pace(id, said, length, 1.15), problem, flights: w.flights, history: w.history, get: w.get };
}
