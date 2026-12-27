import type { Timed } from '../script';
import { pace, type PacedStory, type Said } from '../time';
import { buildTree, insert, leavesOf, route, type Page, type Split } from './tree';

/** The points of the shop's customers, in no particular order, 3 rows on a page. */
export const TABLE = [[67, 23, 90], [45, 14, 59], [31, 78, 50], [11, 64, 38], [83, 28, 56], [17, 42, 71], [36, 53, 20], [74, 25, 47], [62, 40, 33]];
const tablePageOf = (points: number) => TABLE.findIndex((page) => page.includes(points));

/** A page is read: either a page of the index (its id), or a page of the table (its number). */
export interface Read extends Timed { index?: number; table?: number }
/** The way from an index page to another one, or to the table. `side`: to the next leaf. */
export interface Move extends Timed { from: number; index?: number; table?: number; side?: boolean }
/** From t on, the index looks like this. */
export interface IndexState { t: number; tree: Page; splits: Split[]; added?: number }

export interface IndexStory extends PacedStory {
  query: string;
  reads: Read[];
  moves: Move[];
  /** Values that belong to the answer. */
  hits: { value: number; t: number; where: 'index' | 'table' }[];
  /** The first value that is too big. */
  tooBig?: { value: number; t: number };
  /** A page without space, for a moment. */
  fullPages: (Timed & { id: number })[];
  states: IndexState[];
  /** When a page is written. */
  writes: number[];
  /** New rows, and the table page where they go. */
  rows: { points: number; page: number; t: number }[];
  /** From here on, the same question is answered again without the index. */
  secondRun?: number;
}
type Step = (from: number, s: string) => void;
/** How long it takes to read a page, and to get to it. */
const READ = .85, GO = .55;

function makeWorld() {
  const tree = buildTree(TABLE.flat().sort((a, b) => a - b));
  return {
    /** Everything happens one after the other. This is the time now. */
    t: 0, tree, reads: [] as Read[], moves: [] as Move[], hits: [] as IndexStory['hits'], states: [{ t: -1, tree, splits: [] }] as IndexState[], writes: [] as number[], rows: [] as IndexStory['rows'],
    tooBig: undefined as IndexStory['tooBig'], fullPages: [] as IndexStory['fullPages'], secondRun: undefined as number | undefined,
    readIndex(page: Page, from?: Page, time = READ) {
      if (from) {
        this.moves.push({ from: from.id, index: page.id, t0: this.t, t1: this.t + GO });
        this.t += GO;
      }
      this.reads.push({ index: page.id, t0: this.t, t1: this.t + time });
      this.t += time;
    },
    /** From the top down to the leaf where this value belongs. */
    goDown(value: number) {
      const way = route(this.states.at(-1)!.tree, value);
      way.forEach((page, i) => this.readIndex(page, way[i - 1]));
      return way.at(-1)!;
    },
    /** Along the link from one leaf to the next. */
    goAside(from: Page, to: Page, wait: number, time = READ, go = .7) {
      this.moves.push({ from: from.id, index: to.id, side: true, t0: this.t + wait, t1: this.t + wait + go });
      this.t += wait + go;
      this.readIndex(to, undefined, time);
    },
    readTable(page: number, from?: Page, time = READ, go = GO) {
      if (from) {
        this.moves.push({ from: from.id, table: page, t0: this.t, t1: this.t + go });
        this.t += go;
      }
      this.reads.push({ table: page, t0: this.t, t1: this.t + time });
      this.t += time;
    },
    hit(value: number, where: 'index' | 'table') { this.hits.push({ value, t: this.t, where }); },
  };
}
type World = ReturnType<typeof makeWorld>;

/** Each run returns when it ends. */
function noIndex(w: World, step: Step) {
  step(0, 'A shop has a table with its customers and their points. Who has exactly 42 points? There’s no index yet.');
  step(2.8, 'The rows are in no particular order. So the database reads the table page by page, and looks at every row.');
  w.t = 3;
  for (let page = 0; page < 9; page++) {
    w.readTable(page, undefined, .75);
    if (page !== tablePageOf(42)) continue;
    w.hit(42, 'table');
    step(w.t + .1, 'Here’s one. But it can’t stop yet, because there could be another customer with 42 points.');
  }
  step(w.t + .1, 'It had to read all 9 pages for one row. With a million rows, it’s the same, only with thousands of pages.');
  return w.t + 4;
}

function oneRow(w: World, step: Step) {
  const [root, middle, leaf] = route(w.tree, 42);
  step(0, 'Now there’s an index on points. It’s a second, smaller structure next to the table: all the points in order, as a tree.');
  w.t = 3;
  step(2.8, 'The search starts at the top page, the root. 42 is between 36 and 59, so it takes the middle way. Everything else is out.');
  w.readIndex(root);
  step(w.t + .1, 'The next page says: from 42 up to 50, take the second way. Again, most of the tree is out.');
  w.t += .2;
  w.readIndex(middle, root);
  step(w.t + .1, 'This is a leaf. The leaves have all the values in order, and each value knows where its row is in the table.');
  w.t += .2;
  w.readIndex(leaf, middle);
  w.hit(42, 'index');
  step(w.t + .1, 'So the database reads just this one page of the table. That’s 4 pages instead of 9. With a million rows, it’s still only about 4.');
  w.t += .2;
  w.readTable(tablePageOf(42), leaf);
  w.hit(42, 'table');
  return w.t + 3.4;
}

function range(w: World, step: Step) {
  step(0, 'Who has between 40 and 45 points? In the leaves, all the answers are right next to each other.');
  w.t = 2.6;
  step(2.4, 'The search goes down only once, to the first value: 40.');
  const first = w.goDown(40), leaves = leavesOf(w.tree), next = leaves[leaves.findIndex((l) => l === first) + 1];
  w.hit(40, 'index');
  step(w.t + .1, 'It gets this row from the table. At the end of a leaf, there’s a link to the next one, so it doesn’t have to start again at the top.');
  w.t += .2;
  w.readTable(tablePageOf(40), first);
  w.hit(40, 'table');
  w.goAside(first, next, .2);
  for (const value of [42, 45]) {
    w.hit(value, 'index');
    w.readTable(tablePageOf(value), next);
    w.hit(value, 'table');
  }
  w.tooBig = { value: 47, t: w.t + .3 };
  step(w.t + .1, '47 is too big, so it stops. The result is even sorted already. So ORDER BY points costs nothing extra.');
  return w.t + 4;
}

function indexOnly(w: World, step: Step) {
  step(0, 'How many customers have between 40 and 55 points? This only needs the points, and they’re all in the index.');
  w.t = 2.6;
  step(2.4, 'Again, the search goes down to the first value, and then along the leaves.');
  const first = w.goDown(40), leaves = leavesOf(w.tree), i = leaves.findIndex((l) => l === first);
  w.hit(40, 'index');
  [[42, 45, 47], [50, 53]].forEach((values, k) => {
    w.goAside(leaves[i + k], leaves[i + k + 1], .1);
    for (const value of values) w.hit(value, 'index');
  });
  w.tooBig = { value: 56, t: w.t + .3 };
  step(w.t + .1, 'There are 6. Nobody asked for the names, so the database never opened the table. That’s called an index-only scan.');
  step(w.t + 5.2, 'One condition: the table page must not have changed lately. Otherwise, the database still has to check there if the row is valid.');
  return w.t + 10;
}

function insertRows(w: World, step: Step) {
  const newRow = (points: number, page: number) => {
    w.rows.push({ points, page, t: w.t + .1 });
    w.writes.push(w.t + .1);
  };
  const newValue = (added: number) => {
    const { tree, splits } = insert(w.states.at(-1)!.tree, added);
    w.states.push({ t: w.t, tree, splits, added });
    // Each split also writes the new page and the one above.
    w.writes.push(w.t, ...splits.flatMap(() => [w.t, w.t]));
  };
  /** Marks the page where a value belongs, because it has no space. */
  const isFull = (value: number, secs: number) => w.fullPages.push({ id: route(w.states.at(-1)!.tree, value).at(-1)!.id, t0: w.t, t1: w.t + secs });
  step(0, 'A new customer with 44 points. The row itself goes to any page of the table that has space. But the index must stay in order.');
  w.t = 2.8;
  step(2.6, '44 belongs in this leaf, and there’s still space. So it’s simply put in the right place.');
  w.goDown(44);
  newRow(44, 9);
  w.t += .3;
  newValue(44);
  w.t += 2;
  step(w.t - .2, 'Next comes 46. It belongs in the same leaf. But that one is full now, because there’s only space for 4 values.');
  w.goDown(46);
  newRow(46, 9);
  isFull(46, 1.5);
  w.t += 1.5;
  step(w.t - .1, 'So the page splits. Half of the values move to a new page. And the page above gets a new signpost: from 45 on, go there.');
  newValue(46);
  w.t += 3.2;
  step(w.t - .2, 'Two more, 51 and 52. Now even the page above is full, and it splits too. This can go on up to the root. Then the tree gets one level higher.');
  w.t += .3;
  newRow(51, 9);
  newValue(51);
  w.t += 1.9;
  newRow(52, 10);
  isFull(52, 1);
  w.t += 1;
  newValue(52);
  w.t += 3.4;
  step(w.t - .2, 'That’s why all the leaves are always on the same level. But it’s extra work for every INSERT, and for every index you have.');
  return w.t + 4;
}

function tooMany(w: World, step: Step) {
  step(0, 'Who has more than 20 points? Almost everybody. Let’s see what happens if the database uses the index anyway.');
  w.t = 2.4;
  const first = w.goDown(20), leaves = leavesOf(w.tree), start = leaves.findIndex((l) => l === first);
  step(w.t + .05, 'It goes along the leaves, and for every hit it jumps to the table. Often, it comes back to a page that it has already read.');
  leaves.slice(start).forEach((leaf, i) => {
    if (i) w.goAside(leaves[start + i - 1], leaf, 0, .25, .2);
    for (const value of leaf.values) {
      if (value <= 20) continue;
      w.hit(value, 'index');
      w.readTable(tablePageOf(value), leaf, .2, .2);
      w.hit(value, 'table');
    }
  });
  step(w.t + .1, `That’s ${w.reads.length} pages. But the whole table only has 9.`);
  w.t += 3;
  w.secondRun = w.t;
  step(w.t, 'So the database estimates first. For a question like this, it ignores the index and reads the whole table from start to end.');
  w.t += .5;
  for (let page = 0; page < 9; page++) w.readTable(page, undefined, .45);
  return w.t + 3;
}

const RUNS: Record<string, { query: string; run: (w: World, step: Step) => number }> = {
  none: { query: 'WHERE points = 42', run: noIndex },
  one: { query: 'WHERE points = 42', run: oneRow },
  range: { query: 'WHERE points BETWEEN 40 AND 45', run: range },
  only: { query: 'count(*) WHERE points BETWEEN 40 AND 55', run: indexOnly },
  insert: { query: '', run: insertRows },
  many: { query: 'WHERE points > 20', run: tooMany },
};

export function plan(id: string): IndexStory {
  const { query, run } = RUNS[id], w = makeWorld(), said: Said[] = [], length = run(w, (from, s) => said.push({ from, s }));
  const { reads, moves, hits, tooBig, fullPages, states, writes, rows, secondRun } = w;
  return { ...pace(id, said, length, 1.15), query, reads, moves, hits, tooBig, fullPages, states, writes, rows, secondRun };
}
