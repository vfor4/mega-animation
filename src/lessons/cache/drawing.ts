import { cell, clamp, cross, LABEL_ROOM, LABEL_Y, line, marker, MARKER_ROOM, mix, rect, stepMarks, text, tick } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { latest } from '../time';
import { HOP, inside, ROWS, type Request } from './simulation';
import type { CacheStory } from './story';

/** Where everything stands: the Shop on the left, and the cache above the database on the right. */
function places(W: number) {
  const narrow = W < 560, boxH = 140, gap = 14, rightW = narrow ? 142 : Math.round(W * .4), rightX = W - rightW, pad = narrow ? 8 : 12;
  return {
    narrow, boxH, gap, rightW, rightX, shopW: narrow ? 108 : Math.round(W * .37), h: 2 * boxH + gap + 2, dbY: boxH + gap,
    x: rightX + pad, w: rightW - 2 * pad, right: rightX + rightW - (narrow ? 10 : 14), size: narrow ? 14 : 16, title: narrow ? 15 : 17,
  };
}
type Places = ReturnType<typeof places>;

const priceOf = (p: CacheStory, item: string, s: number) => latest(p.prices, s)!.v[item];
const emptyPlace = (x: number, y: number, w: number, h: number) => rect(x + .7, y + .7, w - 1.4, h, { stroke: 'var(--rule)', width: 1.4, dash: '4 4', radius: 4 });
const failed = (r: Request) => r.res === 'fail' || r.res === 'sorry' || !!r.old;

/** What a customer does right now, or how it ended. */
function status(r: Request, done: boolean, doing: string) {
  if (r.set) return done ? 'changed' : doing === 'del' ? 'deletes the copy' : 'changes the price';
  if (!done) return doing === 'share' ? 'waits for the first' : doing === 'db' ? 'asks the database' : 'asks the cache';
  if (r.old) return 'old price';
  if (r.res === 'fail') return 'error';
  if (r.res === 'sorry') return '“sorry”';
  return r.from === 'cache' ? 'from the cache' : r.from === 'shared' ? 'shared answer' : 'from the database';
}

/** The Shop, with one row per customer. */
function drawShop(p: CacheStory, s: number, G: Places) {
  const { narrow, shopW, h, size, title } = G;
  let q = rect(1, 1, shopW - 2, h - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 }) + text(narrow ? 10 : 14, 22, 'Shop', { size: title, weight: 650 });
  for (let row = 0; row < ROWS; row++) {
    const r = p.requests.findLast((r) => r.row === row && r.t0 <= s);
    if (!r || (r.end && s >= r.end + 1.6)) continue;
    const y = 34 + row * 36, x = narrow ? 7 : 12, done = !!r.end && s >= r.end, mark = !done ? 'wait' : failed(r) ? 'failed' : 'safe';
    const label = r.set ? `owner${narrow && done ? '' : ` $${r.set}`}` : `${r.item}${done && r.v ? ` $${r.v}` : ''}`;
    q += cell(x, y, mark, 20, 20) + text(x + 27, y + 15.5, label, { size, weight: 650 });
    if (!narrow) q += text(shopW - 12, y + 15, status(r, done, latest(r.log, s)!.s), { size: 14, anchor: 'end', color: mark === 'failed' ? 'var(--fail)' : 'var(--sub)' });
  }
  return q;
}

/** The cache, with 3 places. */
function drawCache(p: CacheStory, s: number, G: Places) {
  const { narrow, boxH, rightX, rightW, x, w, right, size, title } = G, off = inside(p.down, s);
  let q = rect(rightX + 1, 1, rightW - 2, boxH - 2, { fill: 'var(--bg)', stroke: off ? 'var(--fail)' : 'var(--ink)', width: off ? 3 : 2, radius: 8 }) + text(x + 2, 22, 'Cache', { size: title, weight: 650 });
  if (off) q += text(right, 22, 'down', { size, weight: 650, anchor: 'end', color: 'var(--fail)' });
  latest(p.copies, s)!.v.forEach((c, i) => {
    const y = 32 + i * 34;
    if (!c || off) {
      q += emptyPlace(x, y, w, 28.6);
      return;
    }
    const old = c.v !== priceOf(p, c.k, s), ago = `${Math.floor(s - c.used)} s ago`;
    q += rect(x + 1, y + 1, w - 2, 28, { fill: 'var(--bg)', stroke: old ? 'var(--fail)' : 'var(--safe)', width: 2, radius: 4 }) + text(x + 9, y + (p.ttl ? 17.5 : 20), `${c.k} $${c.v}`, { size: narrow ? 14 : 15.5, weight: 650 });
    if (p.bad === 'full') q += text(x + w - 8, y + 20, narrow ? ago : `last asked ${ago}`, { size: narrow ? 13 : 14, anchor: 'end', color: 'var(--sub)' });
    if (old && !narrow) q += text(x + w - 8, y + 17.5, 'old', { size: 14, weight: 650, anchor: 'end', color: 'var(--fail)' });
    // The time it has left.
    if (c.exp < 1e8) q += rect(x + 8, y + 22, w - 16, 3.5, { fill: 'var(--soft)' }) + rect(x + 8, y + 22, (w - 16) * clamp((c.exp - s) / p.ttl!), 3.5, { fill: 'var(--ink)' });
  });
  return q;
}

/** The database, which does 3 questions at a time. */
function drawDatabase(p: CacheStory, s: number, G: Places) {
  const { narrow, boxH, rightX, rightW, dbY, x, w, right, size, title } = G, load = latest(p.load, s)!, dead = inside(p.dbDown, s), mug = `mug $${priceOf(p, 'mug', s)}`;
  let q = rect(rightX + 1, dbY + 1, rightW - 2, boxH - 2, { fill: 'var(--bg)', stroke: dead ? 'var(--fail)' : 'var(--ink)', width: dead ? 3 : 2, radius: 8 }) + text(x + 2, dbY + 22, 'Database', { size: title, weight: 650 });
  if (dead) q += text(right, dbY + 22, 'down', { size, weight: 650, anchor: 'end', color: 'var(--fail)' });
  else if (p.bad === 'old' && !narrow) q += text(right, dbY + 22, mug, { size, weight: 650, anchor: 'end' });

  const gap = 6, slotW = (w - 2 * gap) / 3;
  for (let i = 0; i < 3; i++) {
    const sx = x + i * (slotW + gap), y = dbY + 34, item = load.list[i];
    q += item && !dead ? rect(sx, y, slotW, 34, { fill: 'var(--move)', radius: 4 }) + text(sx + slotW / 2, y + 22, item, { size: narrow ? 14 : 15, weight: 650, anchor: 'middle', color: 'var(--on)' }) : emptyPlace(sx, y, slotW, 32.6);
  }
  q += p.bad === 'old' && narrow
    ? text(x, dbY + 89, mug, { size, weight: 650 })
    : text(x, dbY + 88, dead ? 'no answers' : narrow ? 'does 3 at a time' : 'does 3 questions at a time', { size: 14, color: 'var(--sub)' });
  if (load.w && !dead) {
    const step = narrow ? 14 : 19, box = step - (narrow ? 3 : 5);
    for (let i = 0; i < load.w; i++) q += rect(x + i * step, dbY + (narrow ? 103 : 101), box, box, { fill: 'var(--wait)', radius: 2 });
    q += text(x + load.w * step + 4, dbY + 113, `${load.w} waiting`, { size: 14, weight: 650 });
  }
  return q;
}

/** What is on its way, each customer in a lane of its own. */
function drawChips(p: CacheStory, s: number, G: Places) {
  const w = 32, left = G.shopW + w / 2 + 3, right = G.rightX - w / 2 - 3;
  let q = '';
  for (const c of p.chips) {
    if (s < c.t0 || s >= c.t1 || c.r >= ROWS) continue;
    const u = (s - c.t0) / HOP, x = c.dir > 0 ? mix(left, right, u) : mix(right, left, u), y = (c.to === 'cache' ? 0 : G.dbY) + 11 + c.r * (G.boxH - 22) / (ROWS - 1), no = c.s === 'no';
    q += rect(x - w / 2 + 1, y - 8.5 + (no ? 1 : 0), w - 2, no ? 15 : 17, no ? { fill: 'var(--bg)', stroke: 'var(--move)', width: 2, radius: 4 } : { fill: 'var(--move)', radius: 4 });
    if (c.s === 'x') q += cross(x, y, 'var(--on)', 3.8);
    else if (c.s === 'ok') q += tick(x, y, 'var(--on)');
    else q += text(x, y + 4.7, c.s, { size: 13.5, weight: 650, anchor: 'middle', color: no ? 'var(--ink)' : 'var(--on)' });
  }
  return q;
}

export function drawStage(p: CacheStory, t: number, W: number): Drawing {
  const G = places(W), s = p.sim(t);
  return { h: G.h, s: drawShop(p, s, G) + drawCache(p, s, G) + drawDatabase(p, s, G) + drawChips(p, s, G) };
}

export const axis = (W: number) => ({ x0: W < 560 ? 106 : 126, x1: W - 8 });

/** Where each answer came from, and how busy the database is. */
export function drawTrace(p: CacheStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t);
  const name = (y: number, label: string) => text(0, y, label, { size: 14, weight: 650 });
  const answers = p.requests.filter((r) => r.end && r.end <= s && !r.set).sort((a, b) => a.end! - b.end!);
  let q = stepMarks(p.steps, X);

  /** One small square per answer. Squares at the same moment are stacked. */
  const row = (y: number, label: string, which: (r: Request) => boolean, color: (r: Request) => string) => {
    q += name(y, label) + line(x0, y, x1, y, 'var(--rule)', 1.2);
    let last = -99, high = 0;
    for (const r of answers.filter(which)) {
      let x = at(r.end!) - 4;
      if (Math.abs(x - last) < 9.5) {
        high++;
        x = last;
      } else high = 0;
      last = x;
      q += rect(x, y - 9 - high * 3.2, 8, 8, { fill: `var(--${color(r)})`, stroke: 'var(--bg)', width: .8 });
    }
  };

  if (p.bad === 'old') {
    q += pricesOverTime(p, s, at, W, name);
    row(110, 'Customers saw', () => true, (r) => (r.old ? 'fail' : 'safe'));
    const bottom = 114;
    return { h: bottom + MARKER_ROOM, s: q + marker(X(t), bottom) };
  }

  const down = p.bad === 'down', safe = () => 'safe';
  row(44, 'From cache', (r) => r.from === 'cache', safe);
  row(74, 'From database', (r) => r.from === 'db' || r.from === 'shared', safe);
  if (down) row(104, 'No answer', (r) => r.res !== 'ok', () => 'fail');

  // The database: the questions it works on, and the ones that wait.
  const y = (down ? 104 : 74) + 62, unit = Math.min(9, 42 / Math.max(3, ...p.load.map((d) => d.n + d.w)));
  q += name(y - 12, 'Database') + name(y + 4, 'busy') + line(x0, y, x1, y, 'var(--rule)', 1.2);
  p.load.forEach((d, i) => {
    if (d.t > s || d.t < 0) return;
    const a = at(d.t), b = at(Math.min(s, p.load[i + 1]?.t ?? p.length));
    if (b <= a) return;
    q += rect(a, y - unit * d.n, b - a + .4, unit * d.n, { fill: 'var(--move)' });
    if (d.w) q += rect(a, y - unit * (d.n + d.w), b - a + .4, unit * d.w, { fill: 'var(--wait)' });
  });
  q += line(x0, y - unit * 3, x1, y - unit * 3, 'var(--ink)', 1.2, '2 4') + text(x1, y - unit * 3 - 5, '3 at a time', { size: 13, anchor: 'end', color: 'var(--sub)', halo: true });
  if (!down) return { h: y + 4 + MARKER_ROOM, s: q + marker(X(t), y + 4) };

  // The red bars are part of the timeline, and their labels stand below its arrow.
  const bottom = y + 14, bar = (a: number, b: number, top: number, h: number) => rect(at(a), top, at(Math.min(s, b)) - at(a), h, { fill: 'var(--fail)' });
  for (const [a, b] of p.down) if (s >= a) q += bar(a, b, y + 7, 5) + text(at(a), bottom + LABEL_Y, 'cache down', { size: 14 });
  for (const [a, b] of p.dbDown) if (s >= a) q += bar(a, b, y - 3, 3);
  return { h: bottom + LABEL_ROOM, s: q + marker(X(t), bottom) };
}

/** The price of the mug in the database, and the copy of it in the cache. */
function pricesOverTime(p: CacheStory, s: number, at: (s: number) => number, W: number, name: (y: number, label: string) => string) {
  interface Part { a: number; b: number; v: number; color: string }
  const row = (y: number, label: string, parts: Part[]) => name(y + 15, label) + parts.filter((x) => x.a <= s).map(({ a, b, v, color }) => {
    const w = at(Math.min(b, s)) - at(a);
    return rect(at(a), y, w, 21, { fill: `var(--${color})` }) + (w > 28 ? text(at(a) + 6, y + 15.5, `$${v}`, { size: 14, weight: 650, color: color === 'soft' ? 'var(--ink)' : 'var(--on)' }) : '');
  }).join('');

  const real = p.prices.map((x, i): Part => ({ a: Math.max(0, x.t), b: p.prices[i + 1]?.t ?? p.length, v: x.v.mug, color: 'soft' }));
  const cuts = [...new Set([0, ...p.copies.map((x) => x.t), ...p.prices.map((x) => x.t)])].filter((x) => x >= 0 && x <= p.length).sort((a, b) => a - b), copies: Part[] = [];
  cuts.forEach((a, i) => {
    const copy = latest(p.copies, a)!.v[0], b = cuts[i + 1] ?? p.length;
    if (!copy) return;
    const color = copy.v === priceOf(p, 'mug', a) ? 'safe' : 'fail', last = copies.at(-1);
    if (last && last.b === a && last.v === copy.v && last.color === color) last.b = b;
    else copies.push({ a, b, v: copy.v, color });
  });
  const narrow = W < 560;
  return row(34, narrow ? 'Database' : 'In the database', real) + row(61, narrow ? 'Cache' : 'In the cache', copies);
}
