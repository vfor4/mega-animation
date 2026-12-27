import { box, dot, legend, smallDot, timeline, TROUBLE, type Meaning } from '../../draw/parts';
import { clamp, ease, LABEL_Y, line, mix, rect, tag, text } from '../../draw/svg';
import type { Drawing } from '../lesson';
import { isFlying, progress } from '../script';
import { CAPACITY, TRAVEL, type Moment, type Request, type Run } from './simulation';
import type { Layers, RetryStory } from './story';

const sizes = (narrow: boolean) => ({ pad: narrow ? 6 : 12, title: narrow ? 14 : 16, small: narrow ? 13.5 : 14.5 });
const isIn = (span: [number, number] | undefined, s: number) => !!span && s >= span[0] && s < span[1];

// One click that goes through several layers

const LAYERS = ['App', 'Service A', 'Service B', 'Database'], LAYER_H = 58, LAYER_GAP = 46;
const layerY = (i: number) => i * (LAYER_H + LAYER_GAP);

function drawLayer({ tries, count }: Layers, i: number, s: number, W: number, narrow: boolean) {
  const { pad, title, small } = sizes(narrow), y = layerY(i), isDatabase = i === 3, n = i ? count(i - 1, s) : 1, left = pad + 2, right = W - pad - 2, w = narrow ? 5 : 13;
  let q = box(0, y, W, LAYER_H, isDatabase ? { stroke: 'var(--fail)' } : {}) + text(left, y + 23, LAYERS[i], { size: title, weight: 650 })
    + text(left, y + 44, isDatabase ? 'has a problem' : tries[i] > 1 ? `tries ${tries[i]} times` : 'tries once', { size: small, color: isDatabase ? 'var(--fail)' : 'var(--sub)' })
    + text(right, y + 23, i ? `${n} request${n === 1 ? '' : 's'}` : '1 click', { size: title, weight: 650, anchor: 'end' });
  // One bar for each request, starting from the right.
  if (i) for (let j = 0; j < n; j++) q += rect(right - (n - j) * (w + 2) + 2, y + 34, w, 13, { fill: isDatabase ? 'var(--fail)' : 'var(--move)', radius: 2 });
  return q;
}

function drawLayers(layers: Layers, s: number, W: number): Drawing {
  const narrow = W < 560, H = layerY(3) + LAYER_H, key = legend(H, W, narrow, [smallDot('a request', 'move'), smallDot('an error', 'fail')]);
  const moving = layers.calls.map((c) => {
    const top = layerY(c.depth) + LAYER_H + 9, low = layerY(c.depth + 1) - 9, back = { t0: c.b0, t1: c.b1 };
    if (isFlying(c, s)) return dot(W * .45, mix(top, low, ease(progress(c, s))), 'move');
    return isFlying(back, s) ? dot(W * .55, mix(low, top, ease(progress(back, s))), 'fail') : '';
  });
  return { h: key.h, s: LAYERS.map((_, i) => drawLayer(layers, i, s, W, narrow)).join('') + moving.join('') + key.s };
}

// A server and its users

const H = 216;
function places(W: number) {
  const narrow = W < 560, usersW = narrow ? 92 : Math.round(W * .24), serverX = usersW + (narrow ? 84 : Math.round(W * .24));
  return { narrow, usersW, serverX, serverW: W - serverX };
}
type Places = ReturnType<typeof places>;

function drawUsers(now: Moment, { narrow, usersW }: Places) {
  const { pad, title, small } = sizes(narrow);
  return box(0, 0, usersW, H) + text(pad, 23, 'Users', { size: title, weight: 650 }) + [[now.waiting, 'waiting'], [now.done, 'got it'], [now.gone, 'gave up']].map(([n, label], i) =>
    text(pad, 58 + i * 56, `${n}`, { size: narrow ? 20 : 24, weight: 650, color: label === 'gave up' && n ? 'var(--fail)' : 'var(--ink)' }) + text(pad, 76 + i * 56, `${label}`, { size: small, color: 'var(--sub)' })).join('');
}

/** What the server works on now, and the line behind it. */
function drawServer(run: Run, now: Moment, s: number, { narrow, serverX, serverW }: Places) {
  const { pad, title, small } = sizes(narrow), x = serverX + pad, right = serverX + serverW - pad, w = serverW - 2 * pad, isSlow = isIn(run.slow, s), isDown = isIn(run.down, s), trouble = isSlow || isDown, useless = now.line.filter((v) => !v).length;
  const state = isDown ? 'restarts' : isSlow ? (narrow ? 'slow' : 'very slow') : now.work ? 'works' : 'idle';
  let q = box(serverX, 0, serverW, H, trouble ? TROUBLE : {}) + text(x, 23, 'Server', { size: title, weight: 650 }) + text(right, 23, state, { size: small, anchor: 'end', weight: trouble ? 650 : 400, color: trouble ? 'var(--fail)' : 'var(--sub)' })
    + rect(x, 34, w, 14, { fill: 'var(--soft)', radius: 2 });
  if (now.work) q += rect(x, 34, w * clamp((s - now.work.a) / (now.work.b - now.work.a)), 14, { fill: now.work.useful ? 'var(--safe)' : 'var(--fail)', radius: 2 });
  q += text(x, 72, `${now.line.length} in line`, { size: small, weight: 650 });
  if (useless) q += text(right, 72, narrow ? `${useless} useless` : `${useless} of them for nobody`, { size: narrow ? 13 : small, weight: 650, anchor: 'end', color: 'var(--fail)' });
  const perRow = Math.floor((w + 3) / 15), room = perRow * 7;
  q += now.line.slice(0, room).map((useful, i) => rect(x + (i % perRow) * 15, 82 + Math.floor(i / perRow) * 15, 12, 12, { fill: useful ? 'var(--wait)' : 'var(--fail)', radius: 2 })).join('');
  return now.line.length > room ? q + text(right, H - 6, `+ ${now.line.length - room} more`, { size: 13, anchor: 'end', color: 'var(--sub)' }) : q;
}

/** A request on its way, or its answer. */
function drawRequest(r: Request, s: number, { usersW, serverX }: Places) {
  const a = usersW + 9, b = serverX - 9;
  if (s >= r.t0 && s < r.arrives) return dot(mix(a, b, (s - r.t0) / TRAVEL), 22 + r.lane * 18, 'move');
  return r.b0 !== undefined && s >= r.b0 && s < r.b1! ? dot(mix(b, a, (s - r.b0) / TRAVEL), 148 + r.backLane * 18, r.useful ? 'safe' : 'fail') : '';
}

export function drawStage(p: RetryStory, t: number, W: number): Drawing {
  const s = p.sim(t);
  if (p.layers) return drawLayers(p.layers, s, W);
  const run = p.run!, G = places(W), { narrow } = G, now = run.at(s);
  const square = (label: string, color: string): Meaning => [12, label, (x, y) => rect(x, y + 2.5, 12, 12, { fill: `var(--${color})`, radius: 2 })];
  const red = p.problem === 'wave' ? (narrow ? 'a no' : 'the server says no') : narrow ? 'too late' : p.way === 'shed' ? 'too late, or a no' : 'nobody waits any more';
  const key = legend(H, W, narrow, [smallDot('request', 'move'), smallDot(narrow ? 'answer' : 'answer in time', 'safe'), square('in line', 'wait'), square(red, 'fail')]);
  return { h: key.h, s: drawUsers(now, G) + drawServer(run, now, s, G) + run.requests.map((r) => drawRequest(r, s, G)).join('') + key.s };
}

export const axis = (W: number) => ({ x0: W < 560 ? 74 : 96, x1: W - 8 });

/** How many requests come, and how many answers still help somebody. */
export function drawTrace(p: RetryStory, t: number, W: number): Drawing {
  const narrow = W < 560, { x0, x1, s, at, now, marks, finish } = timeline(p, t, axis(W)), title = { size: 14, weight: 650 }, sub = { size: 13.5, color: 'var(--sub)' };
  if (p.layers) {
    const { calls } = p.layers;
    return finish(marks + (narrow ? ['To A', 'To B', 'To DB'] : ['To service A', 'To service B', 'To the DB']).map((label, i) => {
      const y = 30 + i * 28;
      return text(0, y + 15, label, title) + line(x0, y + 21.5, x1, y + 21.5, 'var(--rule)', 1.2)
        + calls.filter((c) => c.depth === i && c.t1 <= s).map((c) => rect(at(c.t1) - (narrow ? 1.5 : 2.5), y + 2, narrow ? 3 : 5, 18, { fill: i === 2 ? 'var(--fail)' : 'var(--move)', radius: 1 })).join('');
    }).join(''), 114);
  }

  const { requests, answers, slow, down } = p.run!, [a, b] = (slow ?? down)!;
  const part = (from: number, to: number, label: string, trouble: boolean) => {
    const left = at(from), right = to >= s ? now : at(to), w = right - left;
    return rect(left, 30, Math.max(1.5, w - 1.5), 18, { fill: trouble ? 'var(--fail)' : 'var(--soft)', radius: 2 }) + (w > label.length * 7.4 + 6 ? text((left + right) / 2, 43.8, label, { size: 13.5, weight: 650, anchor: 'middle', color: trouble ? 'var(--on)' : 'var(--ink)' }) : '');
  };
  let q = marks + text(0, 44, 'Server', title);
  if (a > 0) q += part(0, Math.min(s, a), 'fine', false);
  if (s > a) q += part(a, Math.min(s, b), slow ? 'slow' : 'restart', true);
  if (s > b) q += part(b, s, 'fine', false);

  /** Counts per half second, drawn as a filled curve. `below`: it stands on this one. */
  const SPAN = .5, area = (count: (from: number) => number, base: number, unit: number, color: string, below = (_: number) => 0) => {
    let d = '';
    for (let from = 0; from < s; from += SPAN) {
      const n = count(from) / SPAN, low = below(from) / SPAN, left = at(from), right = Math.min(now, at(Math.min(from + SPAN, p.length))), y = (base - low * unit).toFixed(1);
      if (n && right > left) d += `M${left.toFixed(1)} ${y}V${(base - (low + n) * unit).toFixed(1)}H${right.toFixed(1)}V${y}z`;
    }
    return d ? tag('path', { d, fill: `var(--${color})`, 'shape-rendering': 'crispEdges' }) : '';
  };
  const arrived = (from: number, until = s) => requests.filter((r) => r.arrives >= from && r.arrives < from + SPAN && r.arrives <= until).length;
  const answered = (useful: boolean) => (from: number) => answers.filter((e) => e.useful === useful && e.t >= from && e.t < from + SPAN && e.t <= s).length;
  const most = Math.max(8, ...Array.from({ length: Math.ceil(p.length / SPAN) }, (_, i) => arrived(i * SPAN, Infinity) / SPAN)), first = 112, unit = 54 / most, second = 158;
  q += text(0, 86, 'Requests', title) + text(0, 103, narrow ? 'per sec.' : 'per second', sub) + area(arrived, first, unit, 'move') + line(x0, first + .8, x1, first + .8, 'var(--rule)', 1.4) + line(x0, first - CAPACITY * unit, x1, first - CAPACITY * unit, 'var(--ink)', 1.4, '4 4')
    + text(0, 140, 'Answers', title) + area(answered(true), second, 5, 'safe') + area(answered(false), second, 5, 'fail', answered(true)) + line(x0, second + .8, x1, second + .8, 'var(--rule)', 1.4);

  const bottom = second + 4, y = bottom + LABEL_Y, useful = x0 + (narrow ? 108 : 208), late = x0 + (narrow ? 170 : 276);
  q += line(x0, y - 5, x0 + 16, y - 5, 'var(--ink)', 1.4, '4 4') + text(x0 + 22, y, narrow ? 'all it can do' : 'more than this is too much', sub) + rect(useful, y - 11, 11, 11, { fill: 'var(--safe)' }) + text(useful + 15, y, 'useful', sub);
  if (p.problem !== 'wave') q += rect(late, y - 11, 11, 11, { fill: 'var(--fail)' }) + text(late + 15, y, 'too late', sub);
  return finish(q, bottom, true);
}
