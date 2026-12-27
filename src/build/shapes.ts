import { arrowHead, cross, mix, path, rect, tag, text, tick, undoArrow } from '../draw/svg';
import { theme } from '../page/theme';
import type { Color, Kind, Place, Shape, Sign } from './board';

export type Point = [number, number];
/** A shape at one moment of the film. */
export interface State extends Shape {
  /** From 0 (not there) to 1. */
  seen: number;
  /** How much of it is drawn already, from 0 to 1. */
  grown: number;
  /** It grows from the bottom up. */
  up?: boolean;
}
export type Find = (id: string) => State | undefined;

export const atStart = (s: Shape): State => ({ ...s, seen: s.hidden ? 0 : 1, grown: 1 });
const V = (c: Color) => `var(--${c})`;
/** Words come from the reader, so they may never act as code. */
export const safeText = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The first number in some words. */
export const numberIn = (s = '') => +(s.replace(/−/g, '-').match(/-?\d+(\.\d+)?/)?.[0] ?? 0);

const tagWidth = (s: Shape) => Math.max(24, (s.words ?? '').length * 7.6 + 18 + (s.sign ? (s.words ? 21 : 6) : 0));
export interface Bounds { x0: number; y0: number; x1: number; y1: number }
export function bounds(s: Shape): Bounds {
  if (s.kind === 'words') {
    const size = s.size ?? 16, w = Math.max(14, (s.words ?? '').length * size * (s.bold ? .54 : .5)), x0 = s.align === 'middle' ? s.x - w / 2 : s.x;
    return { x0, y0: s.y - size * .72, x1: x0 + w, y1: s.y + size * .72 };
  }
  const w = s.kind === 'tag' ? tagWidth(s) : s.w;
  return { x0: s.x - w / 2, y0: s.y - s.h / 2, x1: s.x + w / 2, y1: s.y + s.h / 2 };
}

const SIGN: Record<Sign, (x: number, y: number, c: string) => string> = {
  tick, cross, undo: undoArrow,
  dots: (x, y, c) => [-5, 0, 5].map((d) => tag('circle', { cx: x + d, cy: y, r: 1.7, fill: c })).join(''),
  envelope: (x, y, c) => path(`M${x - 7} ${y - 5}h14v10h-14zl7 6l7-6`, c, 1.5),
  key: (x, y, c) => tag('circle', { cx: x - 5, cy: y, r: 3.6, fill: 'none', stroke: c, 'stroke-width': 1.8 }) + path(`M${x - 1} ${y}h7M${x + 4} ${y}v3.5`, c, 1.8),
  database: (x, y, c) => path(`M${x - 7} ${y - 5.5}a7 3 0 0 1 14 0v11a7 3 0 0 1-14 0zM${x - 7} ${y - 5.5}a7 3 0 0 0 14 0`, c, 1.6),
};
/** A sign at its own size, or larger. */
const sign = (s: Sign, x: number, y: number, c: string, k = 1) => (k === 1 ? SIGN[s](x, y, c) : tag('g', { transform: `translate(${x} ${y}) scale(${k})` }, SIGN[s](0, 0, c)));

// ---- lines
/** Where the way from the middle of a shape to a point leaves the shape. */
function edge(b: Bounds, [px, py]: Point): Point {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, dx = px - cx, dy = py - cy, gap = 4;
  const k = Math.min(1, ((b.x1 - b.x0) / 2 + gap) / Math.max(.01, Math.abs(dx)), ((b.y1 - b.y0) / 2 + gap) / Math.max(.01, Math.abs(dy)));
  return [cx + dx * k, cy + dy * k];
}
const middle = (b: Bounds): Point => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];

/** Where a place is right now. */
export function spot(p: Place, find: Find): Point {
  const s = p.on ? find(p.on) : undefined;
  if (!s) return [p.x, p.y];
  const [x, y] = middle(bounds(s));
  return [x + p.x, y + p.y];
}
function ends(l: Shape, find: Find): [Point, Point] {
  const from = l.from!, to = l.to!, a = spot(from, find), b = spot(to, find);
  // A line that is joined to a shape itself, and not to a point on it, stops at the edge.
  const joined = (p: Place) => (p.on && !p.x && !p.y ? find(p.on) : undefined);
  const A = joined(from), B = joined(to), ba = A && bounds(A), bb = B && bounds(B), side = (n: number, low: number, high: number) => (n > (low + high) / 2 ? high + 4 : low - 4);
  if (l.bend === 'across') return [ba ? [side(b[0], ba.x0, ba.x1), a[1]] : a, bb ? [b[0], side(a[1], bb.y0, bb.y1)] : b];
  if (l.bend === 'down') return [ba ? [a[0], side(b[1], ba.y0, ba.y1)] : a, bb ? [side(a[0], bb.x0, bb.x1), b[1]] : b];
  if (l.bend === 'curve' && Math.abs(a[1] - b[1]) < 30) return [ba ? [a[0], ba.y0 - 4] : a, bb ? [b[0], bb.y0 - 4] : b];
  return [ba ? edge(ba, b) : a, bb ? edge(bb, a) : b];
}
/** All the points of a line, from its start to its end. */
export function route(l: Shape, find: Find): Point[] {
  const [a, b] = ends(l, find);
  if (l.bend === 'across' || l.bend === 'down') {
    const corner: Point = l.bend === 'across' ? [b[0], a[1]] : [a[0], b[1]], r = Math.min(8, Math.hypot(corner[0] - a[0], corner[1] - a[1]) / 2, Math.hypot(b[0] - corner[0], b[1] - corner[1]) / 2);
    const before = towards(corner, a, r), after = towards(corner, b, r);
    return [a, ...Array.from({ length: 7 }, (_, i) => curve(before, corner, after, i / 6)), b];
  }
  if (l.bend === 'curve') {
    const high = Math.min(70, Math.hypot(b[0] - a[0], b[1] - a[1]) * .55), top: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - high];
    return Array.from({ length: 25 }, (_, i) => curve(a, top, b, i / 24));
  }
  return [a, b];
}
function towards(from: Point, to: Point, far: number): Point {
  const d = Math.max(.01, Math.hypot(to[0] - from[0], to[1] - from[1]));
  return [mix(from[0], to[0], far / d), mix(from[1], to[1], far / d)];
}
const curve = (a: Point, c: Point, b: Point, u: number): Point => [mix(mix(a[0], c[0], u), mix(c[0], b[0], u), u), mix(mix(a[1], c[1], u), mix(c[1], b[1], u), u)];

/** The first part of a way, and the point where it ends. */
export function cut(points: Point[], u: number): Point[] {
  const parts = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1]));
  let left = parts.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, u));
  const way: Point[] = [points[0]];
  for (let i = 0; i < parts.length; i++) {
    if (left <= parts[i] || i === parts.length - 1) {
      const v = parts[i] ? Math.min(1, left / parts[i]) : 1;
      return [...way, [mix(points[i][0], points[i + 1][0], v), mix(points[i][1], points[i + 1][1], v)]];
    }
    left -= parts[i];
    way.push(points[i + 1]);
  }
  return way;
}
export const wayOf = (points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

// ---- rings
const TAU = 2 * Math.PI;
export const radius = (s: Shape) => Math.min(s.w, s.h) / 2;
/** Points on a ring, clockwise. The angles are parts of a whole turn, and 0 is at the top. */
const arc = (s: Shape, from: number, length: number): Point[] => {
  const n = Math.max(2, Math.ceil(length * 72));
  return Array.from({ length: n + 1 }, (_, i) => { const a = (from + length * i / n) * TAU; return [s.x + radius(s) * Math.sin(a), s.y - radius(s) * Math.cos(a)]; });
};
export const ringWay = (s: Shape) => arc(s, 0, 1);
const turnOf = (s: Shape, [x, y]: Point) => Math.atan2(x - s.x, s.y - y) / TAU;
/** How far it is from one point to another, clockwise. The way to the same place is a whole turn. */
const clockwise = (s: Shape, a: Point, b: Point) => {
  const d = (((turnOf(s, b) - turnOf(s, a)) % 1) + 1) % 1;
  return d < .004 || d > .996 ? 1 : d;
};
/** The way round a ring to a point, or to the next shape of another kind that stands on the ring. */
export function wayRound(ring: State, mover: State, others: State[], to?: Point): Point[] {
  const start: Point = [mover.x, mover.y], onRing = (s: State) => s.id !== mover.id && s.kind !== mover.kind && s.kind !== 'line' && s.kind !== 'ring' && s.seen > 0 && Math.abs(Math.hypot(s.x - ring.x, s.y - ring.y) - radius(ring)) < 14;
  const far = (p: Point) => clockwise(ring, start, p), next = others.filter(onRing).map((s): Point => [s.x, s.y]).sort((a, b) => far(a) - far(b))[0], end = to ?? next;
  return [start, ...arc(ring, turnOf(ring, start), end ? far(end) : 1), ...(end ? [end] : [])];
}

function drawLine(s: State, find: Find) {
  let points = route(s, find);
  if (s.turn) {
    // It turns around its start, like the arm of a switch.
    const [a] = points, r = s.turn * Math.PI / 180;
    points = points.map(([x, y]) => [a[0] + (x - a[0]) * Math.cos(r) - (y - a[1]) * Math.sin(r), a[1] + (x - a[0]) * Math.sin(r) + (y - a[1]) * Math.cos(r)]);
  }
  const way = cut(points, s.grown), end = way[way.length - 1], before = way.findLast((p) => Math.hypot(end[0] - p[0], end[1] - p[1]) > .5);
  const width = s.thick ?? 2, d = before ? Math.hypot(end[0] - before[0], end[1] - before[1]) : 1;
  return tag('path', { d: wayOf(way), fill: 'none', stroke: V(s.color), 'stroke-width': width, 'stroke-linejoin': 'round', ...(s.look === 'dashed' ? { 'stroke-dasharray': '6 5' } : {}) })
    + (s.tip && before ? arrowHead(end[0], end[1], (end[0] - before[0]) / d, (end[1] - before[1]) / d, V(s.color), true, 8 + width) : '');
}

// ---- everything else
const outline = (s: State, fill: string, radius: number, width = s.thick ?? 2) => {
  const { x0, y0, x1, y1 } = bounds(s), w = (x1 - x0) * (s.up ? 1 : s.grown), h = (y1 - y0) * (s.up ? s.grown : 1);
  return rect(x0 + width / 2, y1 - h + width / 2, w - width, Math.max(0, h - width), { fill, stroke: V(s.color), width, radius, dash: s.look === 'dashed' ? '6 5' : '' });
};
const DRAW: Record<Kind, (s: State, find: Find) => string> = {
  line: drawLine,
  box(s) {
    const { x0, y0 } = bounds(s), small = s.w < 120, size = s.size ?? (small ? 15 : 17), low = s.h < 58;
    return outline(s, s.look && s.look !== 'full' ? 'none' : 'var(--bg)', s.round ? 8 : 0)
      + (s.words ? text(x0 + (small ? 9 : 14), low ? s.y + size * .34 : y0 + 9 + size, safeText(s.words), { size, weight: 650 }) : '');
  },
  strip(s) {
    const { x0, y1, x1, y0 } = bounds(s), w = (x1 - x0) * (s.up ? 1 : s.grown), h = (y1 - y0) * (s.up ? s.grown : 1), dark = s.color === 'soft' || s.color === 'on';
    return (s.look && s.look !== 'full' ? outline(s, 'none', 0, 1.6) : rect(x0, y1 - h, w, h, { fill: V(s.color) }))
      + (s.words && s.grown > .9 ? text(s.x, s.y + 5, safeText(s.words), { size: s.size ?? 14, anchor: 'middle', weight: s.bold ? 650 : 400, color: s.look && s.look !== 'full' ? 'var(--ink)' : dark ? 'var(--sub)' : 'var(--on)' }) : '');
  },
  tag(s) {
    const { x0 } = bounds(s), full = !s.look || s.look === 'full', ink = full ? (s.color === 'soft' || s.color === 'on' ? 'var(--ink)' : 'var(--on)') : 'var(--ink)', radius = s.round ? 13 : 4;
    return (full ? rect(x0, s.y - 13, tagWidth(s), 26, { fill: V(s.color), radius }) : outline(s, 'var(--bg)', radius, s.thick ?? 1.8))
      + (s.sign ? sign(s.sign, x0 + (s.words ? 17 : tagWidth(s) / 2), s.y, ink) : '')
      + (s.words ? text(s.x + (s.sign ? 10.5 : 0), s.y + 5, safeText(s.words), { size: 14, weight: 650, color: ink, anchor: 'middle' }) : '');
  },
  words: (s) => text(s.x, s.y + (s.size ?? 16) * .34, safeText(s.words ?? ''), { size: s.size ?? 16, weight: s.bold ? 650 : 400, color: V(s.color), anchor: s.align ?? 'start' }),
  tip: (s) => tag('g', { transform: `translate(${s.x} ${s.y}) rotate(${s.turn ?? 0})` }, arrowHead(s.w / 2, 0, 1, 0, V(s.color), s.look === 'hollow', s.w)),
  square(s) {
    const { x0, y0 } = bounds(s), full = !s.look || s.look === 'full';
    return (full ? rect(x0, y0, s.w, s.h, { fill: V(s.color) }) : outline(s, 'none', 0)) + (s.sign ? sign(s.sign, s.x, s.y, full ? 'var(--on)' : V(s.color), s.w / 22) : '');
  },
  sign: (s) => sign(s.sign ?? 'tick', s.x, s.y, V(s.color), s.w / 22),
  dot(s) {
    const full = !s.look || s.look === 'full', r = s.w / 2;
    return tag('circle', { cx: s.x, cy: s.y, r: full ? r : r - 1, fill: full ? V(s.color) : 'var(--bg)', stroke: full ? 'var(--bg)' : V(s.color), 'stroke-width': full ? 1.2 : 2, ...(s.look === 'dashed' ? { 'stroke-dasharray': '3 3' } : {}) });
  },
  bar(s) {
    const { x0, y0 } = bounds(s);
    return rect(x0, y0, s.w * s.grown, s.h, { fill: 'var(--soft)' }) + rect(x0, y0, s.w * (s.fill ?? 0) * s.grown, s.h, { fill: V(s.color) });
  },
  marker(s) {
    const { y0, y1 } = bounds(s);
    return rect(s.x - 1.2, y0, 2.4, s.h - 12, { fill: V(s.color) }) + tag('polygon', { points: `${s.x - 8},${y1} ${s.x + 8},${y1} ${s.x},${y1 - 13}`, fill: V(s.color) });
  },
  bucket(s) {
    // Its number says how many dots are in it.
    const { x0, y0, x1, y1 } = bounds(s), n = Math.max(0, Math.round(numberIn(s.words))), r = s.w / 2 - 9, room = Math.floor((s.h - 6) / (2 * r + 3));
    return path(`M${x0 + 1.2} ${y0}V${y1 - 1.2}H${x1 - 1.2}V${y0}`, V(s.color), s.thick ?? 2.4)
      + Array.from({ length: room }, (_, i) => tag('circle', { cx: s.x, cy: y1 - 6 - r - i * (2 * r + 3), r: i < n ? r : r - .7, fill: i < n ? V(s.color) : 'none', ...(i < n ? {} : { stroke: 'var(--rule)', 'stroke-width': 1.4, 'stroke-dasharray': '3 3' }) })).join('');
  },
  flag(s) {
    const { x0, y0 } = bounds(s);
    return rect(x0, y0, 2.2, s.h, { fill: V(s.color) }) + tag('polygon', { points: `${x0 + 1},${y0} ${x0 + s.w},${y0 + s.h * .3} ${x0 + 1},${y0 + s.h * .6}`, fill: V(s.color) });
  },
  ring: (s) => tag('path', { d: wayOf(arc({ ...s, w: 2 * radius(s) - (s.thick ?? 3), h: 2 * radius(s) - (s.thick ?? 3) }, 0, s.grown)), fill: 'none', stroke: V(s.color), 'stroke-width': s.thick ?? 3, ...(s.look === 'dashed' ? { 'stroke-dasharray': '6 5' } : {}) }),
  lines(s) {
    const { x0, y0 } = bounds(s), n = Math.max(1, Math.floor(s.w / 3.4)), d = Array.from({ length: Math.round(n * s.grown) }, (_, i) => `M${(x0 + 1 + i * 3.4).toFixed(1)} ${y0}v${s.h}`).join('');
    return d && path(d, V(s.color), 1.6);
  },
};

export function drawShape(s: State, find: Find) {
  if (s.seen <= 0) return '';
  const picture = DRAW[s.kind](s, find), turned = s.turn && s.kind !== 'line' && s.kind !== 'tip';
  return s.seen < 1 || turned ? tag('g', { ...(s.seen < 1 ? { opacity: s.seen.toFixed(3) } : {}), ...(turned ? { transform: `rotate(${s.turn} ${s.x} ${s.y})` } : {}) }, picture) : picture;
}

// ---- names and what can be set
const COLOR_NAMES: Record<Color, string> = { ink: 'White', sub: 'Grey', soft: 'Dark grey', move: 'Blue', safe: 'Green', wait: 'Yellow', fail: 'Red', on: 'Black' };
const SIGN_NAMES: Record<Sign, string> = { tick: 'Tick', cross: 'Cross', undo: 'Undo arrow', dots: 'Three dots', envelope: 'Envelope', key: 'Key', database: 'Database' };
/** What turns around in the light theme. */
const IN_LIGHT: Partial<Record<Color, string>> = { ink: 'Black', soft: 'Light grey', on: 'White' };
export const colorName = (c: Color) => (theme() === 'light' && IN_LIGHT[c]) || COLOR_NAMES[c];
export const signName = (s: Sign) => SIGN_NAMES[s];
const quoted = (name: string, s: Shape) => (s.words ? `${name} “${s.words.length > 18 ? `${s.words.slice(0, 17)}…` : s.words}”` : name);

/** What a shape is called in the list of steps. */
export function nameOf(s: Shape | undefined): string {
  if (!s) return 'Nothing';
  switch (s.kind) {
    case 'box': return s.words ? quoted('Box', s) : `${s.color === 'ink' ? '' : `${colorName(s.color)} `}${s.color === 'ink' ? 'Box' : 'frame'}`;
    case 'strip': return quoted('Strip', s);
    case 'tag': return s.words ? quoted('Tag', s) : 'Tag';
    case 'words': return s.words ? quoted('Words', s) : 'Words';
    case 'line': return s.bend === 'curve' ? 'Curved line' : s.bend === 'across' || s.bend === 'down' ? 'Corner line' : s.look === 'dashed' ? 'Dashed line' : 'Line';
    case 'square': return `${colorName(s.color)} square`;
    case 'dot': return `${colorName(s.color)} dot`;
    case 'sign': return signName(s.sign ?? 'tick');
    case 'tip': return 'Arrow tip';
    case 'bar': return 'Thin bar';
    case 'marker': return 'Time marker';
    case 'bucket': return 'Bucket';
    case 'flag': return 'Flag';
    case 'lines': return 'Row of lines';
    case 'ring': return 'Ring';
  }
}

export type ShapeField = 'words' | 'color' | 'look' | 'sign' | 'bend' | 'tip' | 'round' | 'size' | 'bold' | 'align' | 'turn' | 'thick' | 'fill';
export const SHAPE_FIELDS: Record<Kind, ShapeField[]> = {
  box: ['words', 'color', 'look', 'round', 'thick'], strip: ['words', 'color', 'look'], tag: ['words', 'color', 'look', 'sign', 'round'], words: ['words', 'color', 'size', 'bold', 'align'],
  line: ['color', 'bend', 'look', 'tip', 'thick'], tip: ['color', 'look', 'turn'], square: ['color', 'look', 'sign'], sign: ['sign', 'color'], dot: ['color', 'look'], bar: ['color', 'fill'],
  marker: ['color'], bucket: ['words', 'color'], flag: ['color'], lines: ['color'], ring: ['color', 'look', 'thick'],
};
/** Which shapes the reader can make larger or smaller with the corner. */
export const canResize = (k: Kind) => k !== 'line' && k !== 'tag' && k !== 'words';
