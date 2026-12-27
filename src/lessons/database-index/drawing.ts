import { timeline, type Point } from '../../draw/parts';
import { clamp, ease, line, mix, rect, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying, progress } from '../script';
import { TABLE, type IndexStory, type Move } from './story';
import { between, drawTree, exitX, leafHeight, levelsOf, placeTree, type Inner, type Page, type PageLook, type Sizes } from './tree';

const NAMES = ['Mia', 'Tom', 'Eva', 'Ben', 'Lia', 'Max', 'Ida', 'Joe', 'Ana', 'Sam', 'Zoe', 'Leo', 'Amy', 'Rob', 'Pia', 'Finn', 'Kai', 'Ella', 'Nora', 'Paul', 'Rosa', 'Hugo', 'Ines', 'Jan', 'Lena', 'Otto', 'Vera'], NEW_NAMES = ['Theo', 'Gina', 'Owen', 'Iris'];
/** What is new keeps its colour for this long. */
const NEW_FOR = 2.6;
const LINE_H = 19;

/** The index on top, and the pages of the table below it. */
function placesOf(p: IndexStory, W: number) {
  // Insert needs space for two more pages.
  const narrow = W < 560, pages = p.bad === 'insert' ? 11 : 9, pitch = W / pages, sizes: Sizes = { narrow, W, pitch, leafW: narrow ? 40 : 72, lineH: LINE_H, signW: narrow ? 21 : 30, y: 34, levelH: 71 };
  const tableY = sizes.y + 2 * sizes.levelH + leafHeight(LINE_H) + 52, tableH = 3 * LINE_H + 8;
  return { narrow, W, pages, sizes, tableY, tableH, tableX: (page: number) => (page + .5) * pitch, tableW: Math.min(pitch - (narrow ? 4 : 7), narrow ? 40 : 88), H: tableY + tableH + 26 };
}
type Layout = ReturnType<typeof placesOf>;

/** What happens at one moment. */
function momentOf(p: IndexStory, s: number, { sizes }: Layout) {
  const i = p.states.findLastIndex((x) => x.t <= s), state = p.states[i], after = placeTree(state.tree, sizes), u = i > 0 ? ease(clamp((s - state.t) / .9)) : 1;
  // In the second run, the index isn't used, and counting starts again.
  const again = p.secondRun !== undefined && s >= p.secondRun, reads = p.reads.filter((r) => r.t0 <= s && (!again || r.t0 >= p.secondRun!));
  return { s, state, places: u < 1 ? between(placeTree(p.states[i - 1].tree, sizes), after, state.splits, u) : after, again, reads, now: reads.findLast((r) => s < r.t1) };
}
type Moment = ReturnType<typeof momentOf>;

function drawQuery(p: IndexStory, { s, reads }: Moment, { narrow, W }: Layout) {
  const style = { size: narrow ? 14.5 : 17, weight: 650 };
  if (p.bad === 'insert') return text(0, 16, `INSERT: ${(p.rows.findLast((r) => r.t <= s + 2) ?? p.rows[0]).points} points`, style);
  const done = reads.filter((r) => r.t1 <= s).length;
  return text(0, 16, narrow && p.bad === 'only' ? 'count(*) … BETWEEN 40 AND 55' : p.query, style)
    + text(W, 16, `${done} page${done === 1 ? '' : 's'}${narrow ? '' : ' read'}`, { ...style, anchor: 'end', color: done > 9 ? 'var(--fail)' : 'var(--ink)' });
}

function drawIndex(p: IndexStory, { s, state, places, again, reads, now }: Moment, { narrow, W, sizes, tableY }: Layout) {
  const { y } = sizes, { splits } = state;
  if (p.bad === 'none') {
    const h = tableY - y - 38;
    return rect(1, y + 1, W - 2, h, { stroke: 'var(--rule)', width: 1.4, dash: '5 5', radius: 8 }) + text(W / 2, y + h / 2 + 6, 'no index', { size: 16, anchor: 'middle', color: 'var(--sub)' });
  }
  const page = (id: number): PageLook => {
    if (p.fullPages.some((f) => f.id === id && isFlying(f, s))) return { stroke: 'var(--wait)', width: 3.2 };
    if (again) return {};
    if (s < state.t + 2.2 && splits.some((x) => x.to === id || x.from === id)) return { stroke: 'var(--move)', width: 3 };
    if (now?.index === id) return { stroke: 'var(--move)', width: 3.2 };
    return reads.some((r) => r.index === id && (p.bad !== 'insert' || r.t0 > s - 2.2)) ? { fill: 'var(--soft)' } : {};
  };
  const value = (v: number) => {
    if (again) return '';
    if (p.hits.some((h) => h.value === v && h.where === 'index' && h.t <= s)) return 'var(--safe)';
    if (p.tooBig?.value === v && p.tooBig.t <= s) return 'var(--fail)';
    return p.states.some((x) => x.added === v && x.t <= s && s < x.t + NEW_FOR) ? 'var(--move)' : '';
  };
  return text(0, y + 17, narrow ? 'Index' : 'Index on points', { size: narrow ? 14 : 15.5, color: 'var(--sub)' })
    + drawTree(state.tree, places, sizes, { page, value, isNewSign: (sign) => s < state.t + NEW_FOR && splits.some((x) => x.sign === sign) });
}

function drawTablePage(p: IndexStory, page: number, { s, again, reads, now }: Moment, { narrow, tableX, tableY, tableW: w, tableH }: Layout) {
  const old = TABLE[page] ?? [], added = p.rows.filter((r) => r.page === page && r.t <= s), rows = [...old.map((points, i) => ({ points, name: NAMES[page * 3 + i], isNew: false })), ...added.map((r) => ({ points: r.points, name: NEW_NAMES[p.rows.indexOf(r)], isNew: s < r.t + NEW_FOR }))];
  if (!rows.length) return '';
  const x = tableX(page), left = x - w / 2, isNow = now?.table === page, isRead = reads.some((r) => r.table === page), done = reads.some((r) => r.table === page && r.t1 <= s);
  let q = rect(left + 1, tableY + 1, w - 2, tableH - 2, { fill: isRead && !isNow ? 'var(--soft)' : 'var(--bg)', stroke: isNow ? 'var(--move)' : 'var(--ink)', width: isNow ? 3.2 : 1.8, radius: 4 });
  rows.forEach(({ points, name, isNew }, i) => {
    const y = tableY + 4 + i * LINE_H, base = y + LINE_H - 5, isHit = again ? points > 20 && done : p.hits.some((h) => h.value === points && h.where === 'table' && h.t <= s), color = isHit || isNew ? 'var(--on)' : 'var(--ink)';
    if (isHit || isNew) q += rect(left + 3, y + 1, w - 6, LINE_H - 2, { fill: isHit ? 'var(--safe)' : 'var(--move)', radius: 2 });
    // In a narrow page, there's no room for the names.
    q += narrow || w < 58
      ? text(x, base, `${points}`, { size: 13.5, weight: isHit || isNew ? 650 : 400, anchor: 'middle', color })
      : text(left + 8, base, `${points}`, { size: 14.5, weight: 650, color }) + text(left + 30, base, name, { size: 13.5, color });
  });
  return q;
}

/** On the way from page to page, always in the free space between the rows of pages. */
function drawMove(m: Move, { s, state, places }: Moment, { sizes, tableX, tableY }: Layout) {
  if (!isFlying(m, s)) return '';
  const from = places[m.from], bottom = from.y + from.h;
  if (m.side) {
    const to = places[m.index!];
    return line(from.x + from.w / 2, bottom - 10, to.x - to.w / 2, to.y + to.h - 10, 'var(--move)', 5);
  }
  let a: Point, b: Point;
  if (m.table !== undefined) {
    a = [from.x, bottom + 7];
    b = [tableX(m.table), tableY - 7];
  } else {
    const parent = levelsOf(state.tree).flat().find((x): x is Inner => x.id === m.from)!, to = places[m.index!];
    a = [exitX(from, parent.children.findIndex((c) => c.id === m.index), sizes), bottom + 7];
    b = [to.x, to.y - 7];
  }
  const u = progress(m, s);
  return line(a[0], a[1] - 7, b[0], b[1] + 7, 'var(--move)', 2.4) + tag('circle', { cx: mix(a[0], b[0], u), cy: mix(a[1], b[1], u), r: 6, fill: 'var(--move)', stroke: 'var(--bg)', 'stroke-width': 1.5 });
}

export function drawStage(p: IndexStory, t: number, W: number): Drawing {
  const G = placesOf(p, W), now = momentOf(p, p.sim(t), G), { narrow } = G;
  return {
    h: G.H,
    s: drawQuery(p, now, G) + drawIndex(p, now, G) + Array.from({ length: G.pages }, (_, page) => drawTablePage(p, page, now, G)).join('')
      + text(0, G.tableY + G.tableH + 18, narrow ? 'Table “customers”, not sorted' : 'Table “customers”, in no particular order', { size: narrow ? 14 : 15.5, color: 'var(--sub)' }) + p.moves.map((m) => drawMove(m, now, G)).join(''),
  };
}

export const axis = (W: number) => ({ x0: W < 560 ? 60 : 76, x1: W - 8 });

/** Which pages are read, and how many that is in total. For inserts: which are written, and how many the index has. */
export function drawTrace(p: IndexStory, t: number, W: number): Drawing {
  const { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W));
  const row = (y: number, label: string) => text(0, y - 1, label, { size: 14, weight: 650 }) + line(x0, y, x1, y, 'var(--rule)', 1.2);
  const readBars = (reads: IndexStory['reads'], y: number) => reads.filter((r) => r.t0 <= s).map((r) => rect(at(r.t0), y - 14, Math.max(1.5, at(Math.min(s, r.t1)) - at(r.t0) - 1), 14, { fill: r.t1 <= s ? 'var(--sub)' : 'var(--move)', radius: 1 })).join('');

  if (p.bad === 'insert') {
    // Pages that are written together stand side by side.
    const written = p.writes.map((e, i) => {
      const x = at(e) + p.writes.slice(0, i).filter((o) => Math.abs(o - e) < .005).length * 8;
      return e <= s && x + 7 <= now ? rect(x, 62, 7, 14, { fill: 'var(--sub)', radius: 1 }) : '';
    });
    const count = (tree: Page) => levelsOf(tree).flat().length, sizes = p.states.map((x) => ({ t: Math.max(0, x.t), n: count(x.tree) })).filter((x, i, all) => !i || x.n !== all[i - 1].n), y = 112;
    const bars = sizes.map(({ t: from, n }, i) => {
      const to = Math.min(s, sizes[i + 1]?.t ?? p.length), a = at(from), w = at(to) - a;
      if (to <= from) return '';
      return rect(a, y - 17, w, 19, { fill: 'var(--safe)', stroke: 'var(--bg)', width: 1 }) + (w > 20 ? text(a + 6, y - 3, i || w < 110 ? `${n}` : `${n} in the index`, { size: 14, weight: 650, color: 'var(--on)' }) : '');
    });
    return finish(marks + row(46, 'Read') + readBars(p.reads, 46) + row(76, 'Written') + written.join('') + text(0, y - 3, 'Pages', { size: 14, weight: 650 }) + bars.join(''), y + 6);
  }

  // The total goes up by one with each page, and starts again with the second run.
  const { secondRun = Infinity } = p, first = p.reads.filter((r) => r.t0 < secondRun), second = p.reads.filter((r) => r.t0 >= secondRun);
  const totals = [...first.map((r, i) => ({ t: r.t1, n: i + 1 })), { t: secondRun, n: 0 }, ...second.map((r, i) => ({ t: r.t1, n: i + 1 }))], base = 136, unit = 50 / Math.max(10, first.length), whole = base - unit * 9;
  const steps = totals.map(({ t: from, n }, i) => {
    const to = Math.min(s, totals[i + 1]?.t ?? p.length, p.length);
    if (!n || to <= from) return '';
    const a = at(from), w = at(to) - a + .4, normal = Math.min(n, 9);
    return tag('g', { 'shape-rendering': 'crispEdges' }, rect(a, base - unit * normal, w, unit * normal, { fill: 'var(--sub)' }) + (n > 9 ? rect(a, base - unit * n, w, unit * (n - 9), { fill: 'var(--fail)' }) : ''));
  });
  return finish(marks + row(46, 'Index') + row(72, 'Table') + readBars(p.reads.filter((r) => r.index !== undefined), 46) + readBars(p.reads.filter((r) => r.table !== undefined), 72) + row(base, 'Total') + steps.join('')
    + line(x0, whole, x1, whole, 'var(--ink)', 1.2, '2 4') + text(x1, whole - 5, 'whole table: 9', { size: 13, anchor: 'end', color: 'var(--sub)', halo: true }), base + 4);
}
