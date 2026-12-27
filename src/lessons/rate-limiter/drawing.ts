import { cell, ease, LABEL_ROOM, LABEL_Y, line, marker, MARKER_ROOM, mix, path, rect, stepMarks, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { tokens, whole } from './bucket';
import { ASK, counted, CUSTOMERS, HOP, inLastMinute, LIMIT, MINUTE, type LimiterStory, type Request } from './story';

/** Where everything stands: the customer, the limiter, and the API behind it. */
function places(W: number) {
  const narrow = W < 560, customerW = narrow ? 74 : Math.round(W * .24), limiterW = narrow ? 106 : Math.round(W * .27), apiW = narrow ? 66 : Math.round(W * .2), limiterX = customerW + (W - customerW - limiterW - apiW) / 2;
  return { narrow, customerW, limiterW, apiW, limiterX, apiX: W - apiW, h: 240, smallH: 72, rowY: (i: number) => i * 84, limiterMid: limiterX + limiterW / 2, apiMid: W - apiW + apiW / 2, title: narrow ? 15 : 17, pad: narrow ? 8 : 14 };
}
type Places = ReturnType<typeof places>;

const box = (x: number, y: number, w: number, h: number) => rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8 });
const FULL = 'var(--ink)', EMPTY = 'var(--rule)';
const token = (cx: number, cy: number, r: number, full: boolean) =>
  tag('circle', full ? { cx, cy, r, fill: FULL } : { cx, cy, r: r - .7, fill: 'none', stroke: EMPTY, 'stroke-width': 1.4, 'stroke-dasharray': '3 3' });

/** A pile of counted requests, from the bottom up. */
const pile = (mid: number, bottom: number, w: number, step: number, n: number) => Array.from({ length: LIMIT }, (_, i) => (i < n
  ? rect(mid - w / 2, bottom - i * step, w, step - 5, { fill: FULL, radius: 3 })
  : rect(mid - w / 2 + .7, bottom + .7 - i * step, w - 1.4, step - 6.4, { stroke: EMPTY, width: 1.4, dash: '4 4', radius: 3 }))).join('');

/** What happened to the requests of a customer. When there is no more room, new ones take the place of old ones. */
function cells(list: Request[], s: number, x: number, y: number, w: number, rows: number) {
  const step = 23, perRow = Math.floor((w + 3) / step), room = perRow * rows, shown: Record<number, Request> = {};
  list.filter((r) => r.t0 <= s).sort((a, b) => a.t0 - b.t0).forEach((r) => { shown[r.cell % room] = r; });
  return Object.entries(shown).map(([i, r]) => cell(x + (+i % perRow) * step, y + Math.floor(+i / perRow) * step, s < r.t2 ? 'wait' : r.ok ? 'safe' : 'failed', 20, 20)).join('');
}

function drawCustomers(p: LimiterStory, s: number, G: Places) {
  const { narrow, customerW, h, smallH, rowY, title } = G;
  if (p.bad === 'greedy') {
    return CUSTOMERS.map((who, i) => box(0, rowY(i), customerW, smallH) + text(narrow ? 8 : 12, rowY(i) + 22, narrow ? who : `Customer ${who}`, { size: title, weight: 650 })
      + cells(p.requests.filter((r) => r.who === who), s, narrow ? 7 : 12, rowY(i) + 38, customerW - (narrow ? 14 : 24), 1)).join('');
  }
  const list = p.bad === 'many' && s >= p.fix ? p.requests.filter((r) => r.asks) : p.requests;
  return box(0, 0, customerW, h) + text(narrow ? 7 : 12, 22, 'Customer', { size: narrow ? 14 : 17, weight: 650 }) + cells(list, s, narrow ? 5 : 12, 36, customerW - (narrow ? 8 : 24), 8);
}

/** Tokens in a bucket, from the bottom up. The next one is on its way down. */
function drawBucket(mid: number, y: number, left: number, size: number, narrow: boolean) {
  const r = narrow ? 9 : 10, step = 2 * r + 3, w = 2 * r + 16, top = y + 34, bottom = top + size * step + 5, full = whole(left), tokenY = (i: number) => bottom - 5 - r - i * step;
  let q = path(`M${mid - w / 2} ${top - 6}V${bottom}H${mid + w / 2}V${top - 6}`, 'var(--ink)', 2.4);
  for (let i = 0; i < size; i++) q += token(mid, tokenY(i), r, i < full);
  if (left < size) q += token(mid, mix(y + r, tokenY(full), ease(left - full)), r, true);
  return q;
}

const clock = (s: number) => {
  const seconds = Math.floor(s / MINUTE * 60), two = (n: number) => String(n).padStart(2, '0');
  return `12:${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
};

/** A limiter that counts requests per minute. */
function drawCounter(p: LimiterStory, s: number, G: Places) {
  const { narrow, limiterMid: mid, limiterW } = G, fixed = s >= p.fix, n = counted(p, s), left = mid - limiterW / 2 + 16, w = limiterW - 32;
  return text(mid, 44, clock(s), { size: 14.5, weight: fixed ? 400 : 650, anchor: 'middle', color: fixed ? 'var(--sub)' : 'var(--ink)' })
    + (fixed ? text(mid, 64, narrow ? 'last 60 s' : 'last 60 seconds', { size: 14, weight: 650, anchor: 'middle' }) : rect(left, 54, w, 5, { fill: 'var(--soft)' }) + rect(left, 54, w * (s / MINUTE % 1), 5, { fill: 'var(--ink)' }))
    + pile(mid, 188, narrow ? 46 : 60, narrow ? 22 : 24, n) + text(mid, 229, `${n} of 5${narrow ? '' : ' used'}`, { size: 14.5, weight: 650, anchor: 'middle' });
}

/** Three servers. At first each one counts for itself. */
function drawServers(p: LimiterStory, s: number, G: Places) {
  const { narrow, limiterX, limiterW, smallH, rowY, title, pad } = G, x = limiterX + pad, step = Math.min(18, (limiterW - (narrow ? 14 : 26)) / 5);
  return [0, 1, 2].map((i) => {
    const y = rowY(i), mine = p.requests.filter((r) => r.server === i);
    let q = box(limiterX, y, limiterW, smallH) + text(x, y + 22, `Server ${i + 1}`, { size: title, weight: 650 });
    if (s >= p.fix) {
      const n = mine.filter((r) => r.asks && r.ok && r.t2 - HOP <= s).length;
      return q + text(x, y + 48, narrow ? `let in ${n}` : `let ${n} in`, { size: 14, color: 'var(--sub)' });
    }
    const n = mine.filter((r) => !r.asks && r.t1 <= s).length;
    for (let j = 0; j < LIMIT; j++) q += j < n ? rect(x + j * step, y + 32, step - 4, 12, { fill: FULL, radius: 2 }) : rect(x + j * step + .7, y + 32.7, step - 5.4, 10.6, { stroke: EMPTY, width: 1.4, radius: 2 });
    return q + text(x, y + 61, `counted ${n}`, { size: 14, color: 'var(--sub)' });
  }).join('');
}

/** A small bucket for each customer. */
function drawOwnBuckets(p: LimiterStory, s: number, G: Places) {
  const { narrow, limiterX, limiterW, smallH, rowY, title, pad } = G, step = narrow ? 26 : 32, x = limiterX + (narrow ? 20 : 26), w = 2 * step + 20;
  return CUSTOMERS.map((who, i) => {
    const y = rowY(i), left = tokens(p.own![who], s), full = whole(left);
    let q = box(limiterX, y, limiterW, smallH) + text(limiterX + pad, y + 22, `${who}’s bucket`, { size: title, weight: 650 });
    for (let j = 0; j < 3; j++) q += token(x + j * step, y + 42, 9.5, j < full);
    if (left < 3) q += rect(x - 10, y + 59, w, 4, { fill: 'var(--soft)' }) + rect(x - 10, y + 59, w * (left - full), 4, { fill: 'var(--ink)' });
    return q;
  }).join('');
}

function drawLimiter(p: LimiterStory, s: number, G: Places) {
  if (p.bad === 'many') return drawServers(p, s, G);
  if (p.bad === 'greedy' && s >= p.fix) return drawOwnBuckets(p, s, G);
  const { narrow, limiterX, limiterW, limiterMid: mid, h, title } = G, frame = box(limiterX, 0, limiterW, h) + text(mid, 22, 'Limiter', { size: title, weight: 650, anchor: 'middle' });
  if (p.bad === 'window') return frame + drawCounter(p, s, G);
  const left = tokens(p.bucket!, s), n = whole(left);
  return frame + drawBucket(mid, 34, left, 5, narrow) + text(mid, 229, `${n} token${n === 1 ? '' : 's'}`, { size: 14.5, weight: 650, anchor: 'middle' });
}

/** The API, or the counter that all servers share. */
function drawApi(p: LimiterStory, s: number, G: Places) {
  const { narrow, apiX, apiW, apiMid: mid, h, title } = G, small = (y: number, label: string, size = 14) => text(mid, y, label, { size, anchor: 'middle', color: 'var(--sub)' });
  if (p.bad !== 'many') {
    const n = p.requests.filter((r) => r.ok && r.t1 + HOP <= s).length;
    return box(apiX, 0, apiW, h) + text(mid, 22, 'API', { size: title, weight: 650, anchor: 'middle' }) + text(mid, h / 2 + 6, `${n}`, { size: narrow ? 26 : 32, weight: 650, anchor: 'middle' }) + small(h / 2 + 28, narrow ? 'through' : 'let through');
  }
  if (s < p.fix) {
    const n = p.requests.filter((r) => !r.asks && r.ok && r.t1 <= s).length, size = narrow ? 13 : 14;
    return text(mid, h / 2 - 4, `${n}`, { size: 34, weight: 650, anchor: 'middle', color: n > LIMIT ? 'var(--fail)' : 'var(--ink)' }) + small(h / 2 + 18, 'let through', size) + small(h / 2 + 36, '5 allowed', size);
  }
  const n = p.requests.filter((r) => r.asks && r.ok && r.t1 + ASK <= s).length;
  return box(apiX, 0, apiW, h) + text(mid, 22, narrow ? 'Shared' : 'Shared counter', { size: narrow ? 14 : 16, weight: 650, anchor: 'middle' }) + (narrow ? text(mid, 39, 'counter', { size: 14, weight: 650, anchor: 'middle' }) : '')
    + pile(mid, 180, narrow ? 40 : 58, 24, n) + text(mid, 225, `${n} of 5`, { size: 14.5, weight: 650, anchor: 'middle' });
}

/** Requests on their way, and the ones that come back. */
function drawTravel(p: LimiterStory, s: number, G: Places) {
  const { customerW, limiterX, limiterW, apiX, rowY } = G, greedy = p.bad === 'greedy', many = p.bad === 'many';
  const a = customerW + 9, b = limiterX - 9, c = limiterX + limiterW + 9, d = apiX - 9;
  const lane = (r: Request) => (greedy ? rowY(CUSTOMERS.indexOf(r.who)) + 30 : many ? rowY(r.server) + 30 : 52 + r.id % 8 * 22);
  const move = (from: number, to: number, start: number, time: number, y: number, color: string) => (s >= start && s < start + time ? tag('circle', { cx: mix(from, to, (s - start) / time), cy: y, r: 6, fill: `var(--${color})` }) : '');
  return p.requests.map((r) => {
    const y = lane(r), last = r.t2 - HOP;
    let q = move(a, b, r.t0, HOP, y, 'move');
    if (r.asks) q += move(c, d, r.t1, ASK, y, 'move') + move(d, c, r.t1 + ASK, ASK, y + 14, r.ok ? 'move' : 'fail');
    if (!r.ok) q += move(b, a, last, HOP, y + (greedy || many ? 14 : 11), 'fail');
    else q += many ? move(b, a, last, HOP, y + 14, 'move') : move(c, d, last, HOP, y, 'move');
    return q;
  }).join('');
}

export function drawStage(p: LimiterStory, t: number, W: number): Drawing {
  const G = places(W), s = p.sim(t);
  return { h: G.h + 2, s: drawCustomers(p, s, G) + drawLimiter(p, s, G) + drawApi(p, s, G) + drawTravel(p, s, G) };
}

export const axis = (W: number) => ({ x0: W < 560 ? 92 : 108, x1: W - 8 });

export function drawTrace(p: LimiterStory, t: number, W: number): Drawing {
  const { x0, x1 } = axis(W), narrow = W < 560, X = (u: number) => x0 + (x1 - x0) * u / p.end, at = (s: number) => X(p.when(s)), s = p.sim(t);
  const name = (y: number, label: string) => text(0, y, label, { size: 14, weight: 650 }), base = (y: number) => line(x0, y, x1, y, 'var(--rule)', 1.2);
  const allowed = p.requests.filter((r) => r.ok), refused = p.requests.filter((r) => !r.ok);

  /** One small square per request, above the line or below it. Squares at the same moment are stacked. */
  const marks = (y: number, list: Request[], color: string, below = false) => {
    let last = -99, high = 0;
    return list.filter((r) => r.t1 <= s).sort((a, b) => a.t1 - b.t1).map((r) => {
      let x = at(r.t1) - 3.5;
      if (x < last + 8) {
        high++;
        x = last;
      } else high = 0;
      last = x;
      return rect(x, below ? y + 1 + high * 3.4 : y - 8 - high * 3.4, 7, 7, { fill: `var(--${color})`, stroke: 'var(--bg)', width: .8 });
    }).join('');
  };
  /** A value over time, with a dotted line for the limit. What is over the limit is red. */
  const area = (y: number, value: (s: number) => number, unit: number, limit: number, label: string) => {
    const step = p.length / 260, top = y - unit * (limit || LIMIT);
    let q = `${base(y)}<g shape-rendering="crispEdges">`;
    for (let a = 0; a < s; a += step) {
      const v = value(Math.min(a + step / 2, s)), x = at(a), w = at(Math.min(s, a + step)) - x + .5, fine = limit ? Math.min(v, limit) : v;
      if (v > 0) q += rect(x, y - unit * fine, w, unit * fine, { fill: 'var(--sub)' });
      if (v > fine) q += rect(x, y - unit * v, w, unit * (v - fine), { fill: 'var(--fail)' });
    }
    return `${q}</g>${line(x0, top, x1, top, 'var(--ink)', 1.2, '2 4')}${text(x1, top - 5, label, { size: 13, anchor: 'end', color: 'var(--sub)', halo: true })}`;
  };
  const fixLine = (bottom: number) => (s >= p.fix ? line(at(p.fix), 28, at(p.fix), bottom, 'var(--ink)', 1.4, '3 3') : '');
  const finish = (q: string, bottom: number, room = LABEL_ROOM): Drawing => ({ h: bottom + room, s: stepMarks(p.steps, X) + q + marker(X(t), bottom) });

  if (p.bad === 'greedy') {
    const rows = CUSTOMERS.map((who, i) => {
      const y = 50 + i * 34;
      return name(y + 4, narrow ? who : `Customer ${who}`) + base(y) + marks(y, allowed.filter((r) => r.who === who), 'safe') + marks(y, refused.filter((r) => r.who === who), 'fail', true);
    }), bottom = 138, y = bottom + LABEL_Y;
    return finish(rows.join('') + fixLine(bottom) + rect(x0, y - 9, 9, 9, { fill: 'var(--safe)' }) + text(x0 + 14, y, 'let through', { size: 14 })
      + rect(x0 + 100, y - 9, 9, 9, { fill: 'var(--fail)' }) + text(x0 + 114, y, 'refused', { size: 14 }), bottom);
  }

  if (p.bad === 'window') {
    const bottom = 154;
    let q = name(44, 'Let through') + base(44) + marks(44, allowed, 'safe') + name(70, 'Refused') + base(70) + marks(70, refused, 'fail')
      + name(126, 'In the last') + name(143, '60 seconds') + area(148, (a) => inLastMinute(p, a), 5.6, LIMIT, '5 allowed');
    for (let k = 1; k * MINUTE < p.length; k++) q += line(at(k * MINUTE), 28, at(k * MINUTE), bottom, 'var(--ink)', 1, '2 4') + text(at(k * MINUTE), bottom + LABEL_Y, `12:0${k}`, { size: 14, anchor: 'middle', color: 'var(--sub)' });
    return finish(q, bottom);
  }

  if (p.bad === 'many') {
    const rows = [0, 1, 2].map((i) => {
      const y = 46 + i * 28;
      return name(y + 4, `Server ${i + 1}`) + base(y) + marks(y, allowed.filter((r) => r.server === i), 'safe') + marks(y, refused.filter((r) => r.server === i), 'fail', true);
    }), y = 204, bottom = y + 4, through = (a: number) => allowed.filter((r) => r.t1 <= a && r.asks === (a >= p.fix)).length;
    return finish(rows.join('') + name(y - 20, 'Let through') + name(y - 3, narrow ? 'together' : 'all together') + area(y, through, 5, LIMIT, '5 allowed')
      + fixLine(bottom) + (s >= p.fix ? text(at(p.fix), bottom + LABEL_Y, 'new minute', { size: 14, anchor: 'middle' }) : ''), bottom);
  }

  return finish(name(70, 'Tokens') + area(84, (a) => tokens(p.bucket!, a), 8, 0, 'bucket is full')
    + name(110, 'Let through') + base(110) + marks(110, allowed, 'safe') + name(138, 'Refused') + base(138) + marks(138, refused, 'fail'), 142, MARKER_ROOM);
}
