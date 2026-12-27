import { clamp, ease, line, mix, path, rect, tag, text, cross, tick, undoArrow } from '../draw/svg';
import type { MoveId, RuleId, Shape } from './board';
import { MOVES } from './moves';
import { atStart, cut, drawShape, wayOf, type Point } from './shapes';

/** The tiny parts of all lessons, without duplicates. `first` is the lesson that needs a part first. */
interface Tile { name: string; set: string; first: string }
/** Draws a tile that is 110 wide and 64 high. `p` goes from 0 to 1 again and again, and `n` counts the rounds. */
type Film = (p: number, n: number) => string;
export interface ShapeTile extends Tile { id: string; make: Omit<Shape, 'id' | 'x' | 'y'>; tile?: Partial<Shape> }
export interface MoveTile extends Tile { id: MoveId; picture: Film }
export interface RuleTile extends Tile { ids: RuleId[]; picture: Film; secs?: number }

const shape = (id: string, name: string, set: string, first: string, make: ShapeTile['make'], tile?: Partial<Shape>): ShapeTile => ({ id, name, set, first, make, tile });
const straight = { from: { x: 0, y: 0 }, to: { x: 110, y: 0 } }, bent = { from: { x: 0, y: 0 }, to: { x: 90, y: 60 } };
const onTile = { from: { x: 14, y: 32 }, to: { x: 96, y: 32 } };
const signTile = (s: NonNullable<Shape['sign']>, name: string, first: string) => shape(s, name, 'color, size', first, { kind: 'sign', w: 22, h: 22, color: 'ink', sign: s }, { w: 40, h: 40 });

export const SHAPE_TILES: ShapeTile[] = [
  shape('box', 'Box', 'words, size, color', 'saga', { kind: 'box', w: 130, h: 76, color: 'ink', words: 'Service', round: true }, { w: 70, h: 40, words: '' }),
  shape('strip', 'Strip', 'words, size, color', 'saga', { kind: 'strip', w: 180, h: 26, color: 'soft', words: '' }, { w: 90, h: 24 }),
  shape('tag', 'Tag', 'words, sign, color', 'saga', { kind: 'tag', w: 40, h: 26, color: 'move', words: 'hello' }),
  shape('words', 'Words', 'text, size, color', 'saga', { kind: 'words', w: 40, h: 20, color: 'ink', words: '5 in stock' }, { align: 'middle' }),
  shape('line', 'Line', 'from, to, arrow tip', 'saga', { kind: 'line', w: 10, h: 10, color: 'move', ...straight }, onTile),
  shape('dashed', 'Dashed line', 'from, to, arrow tip', 'saga', { kind: 'line', w: 10, h: 10, color: 'move', look: 'dashed', ...straight }, onTile),
  shape('tip', 'Arrow tip', 'direction, color', 'saga', { kind: 'tip', w: 14, h: 14, color: 'ink' }, { w: 18, h: 18 }),
  shape('square', 'Square', 'color, sign, hollow', 'saga', { kind: 'square', w: 22, h: 22, color: 'safe' }, { w: 30, h: 30 }),
  signTile('tick', 'Tick', 'saga'), signTile('cross', 'Cross', 'saga'), signTile('undo', 'Undo arrow', 'saga'), signTile('dots', 'Three dots', 'saga'), signTile('database', 'Database', 'saga'),
  shape('bar', 'Thin bar', 'how full, size, color', 'saga', { kind: 'bar', w: 130, h: 6, color: 'ink', fill: 0 }, { w: 80, fill: .6 }),
  shape('marker', 'Time marker', 'place, height', 'saga', { kind: 'marker', w: 16, h: 60, color: 'ink' }, { h: 50 }),
  signTile('envelope', 'Envelope', 'outbox'), signTile('key', 'Key', 'idempotency'),
  shape('dot', 'Dot', 'color, hollow, size', 'circuit-breaker', { kind: 'dot', w: 14, h: 14, color: 'move' }, { w: 20, h: 20 }),
  shape('corner', 'Corner line', 'from, to, arrow tip', 'circuit-breaker', { kind: 'line', w: 10, h: 10, color: 'move', bend: 'across', ...bent }, { from: { x: 18, y: 16 }, to: { x: 92, y: 52 } }),
  shape('lines', 'Row of lines', 'size, color', 'event-sourcing', { kind: 'lines', w: 160, h: 34, color: 'sub' }, { w: 88, h: 30 }),
  shape('curve', 'Curved line', 'from, to, arrow tip', 'tracing', { kind: 'line', w: 10, h: 10, color: 'move', bend: 'curve', ...straight }, { from: { x: 14, y: 46 }, to: { x: 96, y: 46 } }),
  shape('flag', 'Flag', 'color, size', 'kafka-partitions', { kind: 'flag', w: 14, h: 22, color: 'ink' }, { w: 24, h: 38 }),
  shape('bucket', 'Bucket', 'how many dots', 'rate-limiter', { kind: 'bucket', w: 38, h: 110, color: 'ink', words: '3' }, { w: 24, h: 50, words: '2' }),
  shape('ring', 'Ring', 'size, color', 'splitting-data', { kind: 'ring', w: 150, h: 150, color: 'sub', thick: 3 }, { w: 48, h: 48 }),
];
export function shapePicture(s: ShapeTile) {
  const x = s.id === 'words' ? 55 : 55, state = atStart({ id: 'tile', x, y: 32, ...s.make, ...s.tile });
  return drawShape(state, () => undefined);
}

// ---- small pieces for the pictures of moves and rules
const V = (c: string) => `var(--${c})`;
const small = (x: number, y: number, c = 'move', w = 26) => rect(x - w / 2, y - 9, w, 18, { fill: V(c), radius: 4 });
const square = (x: number, y: number, c: string, sign?: typeof tick, r = 11) => rect(x - r, y - r, 2 * r, 2 * r, { fill: V(c) }) + (sign ? sign(x, y, V('on')) : '');
const YES = (x = 88, y = 32) => square(x, y, 'safe', tick), NO = (x = 88, y = 32) => square(x, y, 'fail', cross);
const bar = (x: number, y: number, w: number, u: number, c = 'ink') => rect(x, y, w, 5, { fill: V('soft') }) + rect(x, y, w * clamp(u), 5, { fill: V(c) });
const box = (x: number, y: number, w: number, h: number, width = 2, dash = '', c = 'ink') => rect(x, y, w, h, { stroke: V(c), width, dash, radius: 4 });
const dot = (x: number, y: number, c = 'move', r = 6) => tag('circle', { cx: x, cy: y, r, fill: V(c) });
const part = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const number = (n: number | string, x = 55) => text(x, 40, `${n}`, { size: 24, weight: 650, anchor: 'middle' });
const ARC: Point[] = Array.from({ length: 25 }, (_, i) => [mix(16, 94, i / 24), 50 - 4 * 30 * (i / 24) * (1 - i / 24)]);

const move = (id: MoveId, first: string, picture: Film): MoveTile => ({ id, name: MOVES[id].name, set: MOVES[id].set, first, picture });
export const MOVE_TILES: MoveTile[] = [
  move('go', 'saga', (p) => small(mix(20, 90, ease(p)), 32)),
  move('grow', 'saga', (p) => line(12, 32, mix(12, 98, ease(p)), 32, V('move'), 2.4)),
  move('fill', 'saga', (p) => bar(15, 30, 80, p)),
  move('appear', 'saga', (p) => (p > .4 ? square(55, 32, 'safe', undefined, 14) : '')),
  move('disappear', 'saga', (p) => (p < .6 ? small(55, 32) : '')),
  move('fadeout', 'saga', (p) => tag('g', { opacity: 1 - p }, box(20, 12, 70, 40, 3, '', 'safe'))),
  move('words', 'saga', (p) => text(55, 37, p < .5 ? '5 in stock' : '4 left, 1 held', { size: 15, anchor: 'middle' })),
  move('color', 'saga', (p) => small(55, 32, p < .5 ? 'move' : 'wait')),
  move('sign', 'saga', (p) => square(55, 32, 'safe', p < .5 ? tick : undoArrow, 14)),
  move('thick', 'saga', (p) => box(20, 12, 70, 40, p < .5 ? 2 : 4)),
  move('look', 'saga', (p) => (p < .4 ? small(55, 32, 'safe', 44) : rect(34, 24, 42, 16, { stroke: V('safe'), width: 2, radius: 4, dash: p < .7 ? '' : '4 3' }))),
  move('fadein', 'outbox', (p) => tag('g', { opacity: p }, small(55, 32, 'move', 44))),
  move('turn', 'circuit-breaker', (p) => {
    const a = -.7 * ease(p < .5 ? p * 2 : 2 - p * 2);
    return dot(32, 42, 'ink', 4) + tag('circle', { cx: 78, cy: 42, r: 4, fill: 'none', stroke: V('ink'), 'stroke-width': 2 }) + line(32, 42, 32 + 44 * Math.cos(a), 42 + 44 * Math.sin(a), V('ink'), 4);
  }),
  move('empty', 'circuit-breaker', (p) => bar(15, 30, 80, 1 - p, 'wait')),
  move('count', 'circuit-breaker', (p) => number(Math.min(5, Math.floor(p * 6)))),
  move('follow', 'tracing', (p) => { const [x, y] = cut(ARC, ease(p)).at(-1)!; return path(wayOf(ARC), V('sub'), 1.6) + small(x, y, 'move', 22); }),
  move('shift', 'message-queue', (p) => { const u = ease(part(p, .3, .7)); return [0, 1, 2].map((i) => (i || p < .3 ? small(26 + (i - (i ? u : 0)) * 30, 32, 'wait', 22) : '')).join(''); }),
  move('blink', 'kafka-partitions', (p) => tag('g', { opacity: .55 + .45 * Math.cos(p * 4 * Math.PI) }, dot(55, 32, 'safe', 10))),
  move('size', 'kafka-partitions', (p) => { const u = ease(part(p, .2, .8)), h = mix(22, 48, u); return box(30, 32 - h / 2, 50, h); }),
  move('round', 'splitting-data', (p) => {
    const on = (u: number): Point => [55 + 23 * Math.sin(u * 2 * Math.PI), 32 - 23 * Math.cos(u * 2 * Math.PI)], [x, y] = on(mix(-.12, .38, ease(p))), [sx, sy] = on(.38), [ox, oy] = on(.7);
    return tag('circle', { cx: 55, cy: 32, r: 23, fill: 'none', stroke: V('sub'), 'stroke-width': 2.4 }) + square(sx, sy, 'ink', undefined, 7) + square(ox, oy, 'ink', undefined, 7) + dot(x, y, 'move', 5.5);
  }),
];

const DASH = '4 4';
export const RULE_TILES: RuleTile[] = [
  { ids: ['then'], name: 'Then', set: 'one after the other', first: 'saga', picture: (p) => (p > .2 ? YES(38) : '') + (p > .6 ? YES(72) : '') },
  { ids: ['with'], name: 'At the same time', set: 'together', first: 'saga', picture: (p) => small(mix(20, 90, ease(p)), 20) + line(8, 46, mix(8, 102, ease(p)), 46, V('move'), 2.4) },
  { ids: ['arrive'], name: 'When it arrives', set: 'what arrives', first: 'saga', picture: (p) => box(72, 14, 30, 36) + (p < .55 ? small(mix(16, 56, ease(p / .55)), 32) : YES(87)) },
  { ids: ['full'], name: 'When it’s full', set: 'which bar', first: 'saga', picture: (p) => bar(12, 30, 56, p / .6) + (p > .6 ? YES() : '') },
  { ids: ['pause'], name: 'After a pause', set: 'how long', first: 'saga', picture: (p) => small(p < .3 ? mix(18, 55, ease(p / .3)) : p < .7 ? 55 : mix(55, 92, ease((p - .7) / .3)), 32, p < .3 || p >= .7 ? 'move' : 'wait') },
  { ids: ['fails', 'works'], name: 'If it fails, if it works', set: 'how often it fails', first: 'saga', picture: (p, n) => bar(12, 30, 56, p / .6) + (p > .6 ? (n % 2 ? YES() : NO()) : '') },
  { ids: ['again'], name: 'Again, until it works', set: 'how many tries', first: 'saga', secs: 5.4, picture: (p) => { const k = Math.min(2, Math.floor(p * 3)), q = p * 3 - k; return bar(12, 30, 56, q / .6) + (q > .6 ? (k < 2 ? NO() : YES()) : k ? NO() : ''); } },
  { ids: ['random'], name: 'After a random pause', set: 'how long at most', first: 'retry-storm', picture: (p) => [.34, .08, .56].map((from, i) => { const u = part(p, from, from + .4); return dot(mix(16, 94, ease(u)), 12 + i * 20, u > 0 ? 'move' : 'wait'); }).join('') },
  { ids: ['half'], name: 'Part of the way', set: 'how far', first: 'outbox', picture: (p) => line(12, 32, 98, 32, V('rule'), 1.6, '2 4') + (p < .5 ? small(mix(20, 55, p * 2), 32) : cross(55, 32, V('fail'), 6)) },
  { ids: ['new', 'seen'], name: 'If it’s new, if it was seen', set: 'which words', first: 'outbox', picture: (p, n) => { const again = n % 2, x = mix(20, 50, ease(clamp(p / .5))); return small(x, 32, 'move', 30) + text(x, 37, 'a7', { size: 14, weight: 650, anchor: 'middle', color: V('on') }) + (p < .55 ? '' : again ? rect(78, 22, 20, 20, { stroke: V('sub'), width: 1.8, dash: '3 3' }) : YES()); } },
  { ids: ['repeat'], name: 'Again and again', set: 'how often', first: 'outbox', secs: 3.6, picture: (p) => { const k = Math.min(2, Math.floor(p * 3)), q = p * 3 - k; return dot(mix(16, 94, ease(clamp(q * 1.15))), 26) + [0, 1, 2].map((i) => (i <= k ? dot(43 + i * 12, 50, 'ink', 3) : dot(43 + i * 12, 50, 'rule', 3))).join(''); } },
  { ids: ['timeup'], name: 'When time is up', set: 'which bar', first: 'idempotency', picture: (p) => bar(12, 30, 56, 1 - p / .6, 'wait') + (p > .6 ? NO() : '') },
  { ids: ['enough', 'room'], name: 'If it’s enough, if there’s room', set: 'what counts, how much', first: 'circuit-breaker', picture: (p) => { const n = Math.min(3, Math.floor(p * 5)); return [0, 1, 2].map((i) => (i < n ? rect(12 + i * 20, 24, 16, 16, { fill: V('wait'), radius: 2 }) : rect(12.8 + i * 20, 24.8, 14.4, 14.4, { stroke: V('rule'), width: 1.6, dash: '3 3', radius: 2 }))).join('') + (p > .7 ? NO() : ''); } },
  { ids: ['either'], name: 'Either way', set: 'ends an “if”', first: 'circuit-breaker', picture: (p, n) => (p > .15 ? (n % 2 ? YES(30) : NO(30)) : '') + (p > .55 ? line(48, 32, 66, 32, V('sub'), 1.8) + square(82, 32, 'move') : '') },
  { ids: ['first'], name: 'If it’s the first', set: 'what races', first: 'event-sourcing', picture: (p, n) => { const a = n % 2, u = part(p, 0, .5), v = part(p, .5, .85), slow = mix(.62, 0, ease(v)); return box(76, 14, 26, 36, 2, p < .5 ? DASH : '') + [0, 1].map((k) => { const wins = k === a, x = wins ? mix(18, 89, u) : mix(18, 89, p < .5 ? u * .62 : slow); return small(x, wins && p >= .5 ? 32 : k ? 46 : 18, p < .5 ? 'move' : wins ? 'safe' : 'fail', 20); }).join(''); } },
  { ids: ['turn'], name: 'Take turns', set: 'which steps', first: 'service-discovery', picture: (p, n) => { const k = n % 3, y = 12 + k * 20, u = ease(clamp(p / .6)); return [0, 1, 2].map((i) => rect(76, 4.5 + i * 20, 24, 15, { stroke: V(i === k && p > .6 ? 'safe' : 'ink'), width: i === k && p > .6 ? 3 : 1.6, radius: 3 })).join('') + (p < .62 ? dot(mix(16, 68, u), mix(32, y, u)) : ''); } },
  {
    ids: ['share', 'rest'], name: 'One in ten, all the others', set: 'how many', first: 'releases', secs: 4,
    picture: (p, n) => box(64, 4, 40, 20, n % 2 ? 1.6 : 2.6, '', n % 2 ? 'sub' : 'safe') + box(64, 38, 40, 20, n % 2 ? 2.6 : 1.6, '', n % 2 ? 'safe' : 'sub')
      + [0, 1, 2, 3].map((i) => { const few = i === 2, u = ease(part(p, i * .22, i * .22 + .3)); return u ? dot(mix(12, few ? 84 : 72 + (i > 2 ? 2 : i) * 12, u), mix(32, few ? 14 : 48, u), few === !(n % 2) ? 'safe' : 'move', 5) : ''; }).join(''),
  },
  { ids: ['tries'], name: 'After the last try', set: 'follows “Again”', first: 'message-queue', secs: 3.6, picture: (p) => [0, 1, 2].map((i) => (p > .12 + i * .16 ? cross(16 + i * 17, 32, V('fail'), 4.5) : '')).join('') + rect(72, 18, 30, 28, { stroke: V('ink'), width: 1.8, dash: DASH }) + (p > .6 ? small(87, mix(4, 32, ease(part(p, .6, .85))), 'fail', 20) : '') },
  { ids: ['key'], name: 'If it says …', set: 'which words', first: 'kafka-partitions', picture: (p, n) => { const b = n % 2, u = ease(clamp(p / .7)), x = mix(18, 86, u), y = mix(32, b ? 48 : 16, u); return line(44, 16, 104, 16, V('rule'), 1.6) + line(44, 48, 104, 48, V('rule'), 1.6) + small(x, y, 'move', 22) + text(x, y + 5, b ? 'B' : 'A', { size: 14, weight: 650, anchor: 'middle', color: V('on') }); } },
  { ids: ['oldest'], name: 'If it’s the oldest', set: 'which shapes', first: 'cache', secs: 3.4, picture: (p) => [0, 1, 2].map((i) => { const x = 25 + i * 30, asked = (i === 0 && p > .1 && p < .3) || (i === 2 && p > .3 && p < .5), gone = i === 1 ? part(p, .6, .85) : 0; return tag('g', { opacity: 1 - gone }, small(x, 32, gone ? 'fail' : 'safe', 22)) + (asked ? rect(x - 14, 20, 28, 24, { stroke: V('ink'), width: 2 }) : ''); }).join('') },
];
/** The picture of one rule. Some tiles stand for two rules, and `twin` is the second one. */
export const tileOf = (id: RuleId) => RULE_TILES.find((r) => r.ids.includes(id))!;
export const PART_COUNT = SHAPE_TILES.length + MOVE_TILES.length + RULE_TILES.length;
