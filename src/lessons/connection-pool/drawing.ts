import { box, chip, dot, fullSquare, legend, timeline } from '../../draw/parts';
import { clamp, ease, line, mix, rect, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying, progress } from '../script';
import { CORES, FLIGHT, latestChange, type Change, type Moment, type State } from './simulation';
import type { PoolStory } from './story';

const H = 268, TOP = 26;
/** From left to right: the requests, the pool, the database. */
function places(W: number, size: number) {
  const narrow = W < 560, lineW = narrow ? 88 : Math.round(W * .25), poolX = lineW + (narrow ? 38 : Math.round(W * .1)), poolW = narrow ? 114 : Math.round(W * .32), dbX = poolX + poolW + (narrow ? 26 : Math.round(W * .1));
  // Many connections are just thin bars.
  const many = size > 8, gap = many ? 2 : 8, h = Math.min(42, (H - TOP - gap * (size - 1)) / size);
  return { narrow, lineW, poolX, poolW, dbX, dbW: W - dbX, many, h, row: (k: number) => TOP + k * (h + gap), pad: narrow ? 6 : 12, title: narrow ? 14 : 16, small: narrow ? 13.5 : 14.5 };
}
type Places = ReturnType<typeof places>;

const COLOR: Partial<Record<State, string>> = { query: 'move', outside: 'wait', forgotten: 'fail', failed: 'fail' };

function drawRequests(p: PoolStory, now: Moment, { narrow, lineW, pad, title, small }: Places) {
  const perRow = Math.floor((lineW - 2 * pad + 3) / (narrow ? 25 : 27)), w = narrow ? 22 : 24, room = perRow * 4, crowd = now.waiting > 5;
  let q = box(0, 0, lineW, H) + text(pad, 22, 'Requests', { size: title, weight: 650 }) + text(pad, 42, `${now.waiting} waiting`, { size: small, color: crowd ? 'var(--fail)' : 'var(--sub)', weight: crowd ? 650 : 400 });
  const shown = now.line.length > room ? now.line.slice(0, room - 1) : now.line, spot = (i: number) => [pad + (i % perRow) * (w + 3), 52 + Math.floor(i / perRow) * 24];
  shown.forEach((n, i) => {
    const [x, y] = spot(i);
    q += chip(x, y, w, 20, n, { fill: 'var(--wait)' });
  });
  if (shown.length < now.line.length) {
    const [x, y] = spot(shown.length);
    q += text(x + w / 2, y + 14.5, `+${now.line.length - shown.length}`, { size: 13, weight: 650, anchor: 'middle' });
  }
  if (p.way === 'give') {
    q += text(pad, 164, `${narrow ? 'paying' : 'at the payment service'}: ${now.away.length}`, { size: 13.5, color: 'var(--sub)' })
      + now.away.slice(0, narrow ? 3 : perRow).map((n, i) => chip(pad + i * (w + 3), 171, w, 20, n, { stroke: 'var(--sub)', width: 1.5 }, { color: 'var(--ink)' })).join('');
  }
  return q + text(pad, H - 46, `${now.done} done`, { size: small, weight: 650 })
    + (now.errors ? text(pad, H - 28, `${now.errors} error${now.errors === 1 ? '' : 's'}`, { size: small, weight: 650, color: 'var(--fail)' }) : '')
    + text(pad, H - 10, now.done ? `${now.average.toFixed(1)} s ${narrow ? 'each' : 'on average'}` : '', { size: small, color: 'var(--sub)' });
}

function drawConnection(p: PoolStory, k: number, s: number, { narrow, poolX: x, poolW: w, dbX, many, h, row, pad, small }: Places) {
  const list = p.connections[k], now: Change = latestChange(list, s), { state } = now, y = row(k), middle = y + h / 2, color = COLOR[state], fill = `var(--${color})`;
  let q = line(x + w, middle, dbX, middle, color ? fill : 'var(--rule)', color ? (many ? 3 : 4) : 2);
  if (many) return q + rect(x + .7, y + .7, w - 1.4, h - 1.4, { fill: color ? fill : 'none', stroke: color ? undefined : 'var(--sub)', width: 1.3, radius: 2 });

  const free = state === 'free', trouble = state === 'forgotten' || state === 'failed';
  const label = { free: 'free', taken: 'taken', query: now.kind === 'slow' ? 'slow report' : 'query', outside: narrow ? 'waits' : 'waits for payment', forgotten: 'forgotten', failed: now.label ?? '' }[state];
  q += box(x, y, w, h, state === 'forgotten' ? { stroke: 'var(--fail)' } : { stroke: free ? 'var(--sub)' : 'var(--ink)', width: free ? 1.5 : 2 });
  if (color) q += chip(x + pad, y + 7, 24, 20, now.n, { fill });
  q += text(x + pad + (color ? 31 : 0), y + (color ? 21.5 : h / 2 + 5), label, { size: small, color: trouble ? 'var(--fail)' : color ? 'var(--ink)' : 'var(--sub)', weight: trouble ? 650 : 400 });
  if (state === 'query' || state === 'outside') {
    const end = list[list.indexOf(now) + 1]?.t ?? p.length + 1, bar = w - 2 * pad;
    q += rect(x + pad, y + h - 10, bar, 4, { fill: 'var(--soft)' }) + rect(x + pad, y + h - 10, bar * clamp((s - now.t) / (end - now.t)), 4, { fill });
  }
  return q;
}

function drawDatabase({ queries }: Moment, { narrow, dbX, dbW, pad, title, small }: Places) {
  const x = dbX + pad, tooMany = queries > 8, alarm = { size: small, weight: 650, color: 'var(--fail)' };
  let q = box(dbX, 0, dbW, H) + text(x, 22, narrow ? 'DB' : 'Database', { size: title, weight: 650 }) + text(x, 42, `${CORES} cores`, { size: small, color: 'var(--sub)' });
  for (let k = 0; k < CORES; k++) q += rect(x + .8 + (k % 2) * 24, 52.8 + Math.floor(k / 2) * 24, 18.4, 18.4, k < queries ? { fill: 'var(--move)', radius: 3 } : { stroke: 'var(--sub)', width: 1.5, radius: 3 });
  q += text(x, 126, `${queries}`, { size: narrow ? 20 : 24, weight: 650, color: tooMany ? 'var(--fail)' : 'var(--ink)' }) + text(x, 144, queries === 1 ? 'query' : 'queries', { size: small, color: 'var(--sub)' });
  if (tooMany) q += narrow ? text(x, 168, 'too', alarm) + text(x, 185, 'many', alarm) : text(x, 168, 'too many', alarm);
  return q;
}

export function drawStage(p: PoolStory, t: number, W: number): Drawing {
  const G = places(W, p.size), { narrow, lineW, poolX, many, h, row } = G, s = p.sim(t), now = p.at(s), meanings = [fullSquare('query runs', 'move'), fullSquare(p.problem === 'outside' ? 'waits, or does nothing' : 'waits', 'wait')];
  if (p.way === 'limit' || p.problem === 'leak') meanings.push(fullSquare(p.way === 'no' ? 'never given back' : 'error', 'fail'));
  const moving = p.flights.filter((f) => isFlying(f, s)).map((f) => {
    const half = many ? 5 : 12, x = mix(lineW + 3 + half, poolX - 3 - half, ease(progress({ t0: f.t0, t1: f.t0 + FLIGHT }, s))), y = row(f.to) + h / 2;
    return many ? dot(x, y, 'move', 5) : chip(x - 12, y - 10, 24, 20, f.n, { fill: 'var(--move)' });
  });
  const key = legend(H, W, narrow, meanings);
  return {
    h: key.h,
    s: drawRequests(p, now, G) + text(poolX, 16, `Pool: ${p.size}${narrow ? '' : ' connections'}`, { size: G.title, weight: 650 }) + p.connections.map((_, k) => drawConnection(p, k, s, G)).join('') + drawDatabase(now, G) + moving.join('') + key.s,
  };
}

export const axis = (W: number) => ({ x0: W < 560 ? 74 : 96, x1: W - 8 });

/** How many connections are in use, and how many requests wait. */
export function drawTrace(p: PoolStory, t: number, W: number): Drawing {
  const { x0, x1, s, at, marks, finish } = timeline(p, t, axis(W)), now = p.at(s);
  /** A filled curve of one number, up to now. */
  const area = (key: 'inUse' | 'waiting', base: number, unit: number, fill: string) => {
    let from = 0, value = p.log[0][key], d = '';
    const put = (to: number) => { if (value) d += `M${at(from).toFixed(1)} ${base}V${(base - value * unit).toFixed(1)}H${at(to).toFixed(1)}V${base}z`; };
    for (const l of p.log) {
      if (l.t > s) break;
      if (l[key] === value) continue;
      put(l.t);
      from = l.t;
      value = l[key];
    }
    put(s);
    return d ? tag('path', { d, fill, 'shape-rendering': 'crispEdges' }) : '';
  };
  const top = 32, first = 72, second = 134, most = Math.max(8, ...p.log.map((l) => l.waiting));
  return finish(marks
    + text(0, 46, 'In use', { size: 14, weight: 650 }) + text(0, 64, `${now.inUse} of ${p.size}`, { size: 14, color: 'var(--sub)' }) + area('inUse', first, (first - top) / p.size, 'var(--move)')
    + line(x0, top - 1, x1, top - 1, 'var(--ink)', 1.4, '4 4') + line(x0, first + .8, x1, first + .8, 'var(--rule)', 1.4)
    + text(0, second - 24, 'Waiting', { size: 14, weight: 650 }) + text(0, second - 6, `${now.waiting}`, { size: 14, color: 'var(--sub)' }) + area('waiting', second, 46 / most, 'var(--wait)')
    + line(x0, second + .8, x1, second + .8, 'var(--rule)', 1.4), second);
}
