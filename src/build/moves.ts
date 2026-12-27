import { clamp, ease, mix } from '../draw/svg';
import type { Kind, MoveId, Shape, Step } from './board';
import { bounds, canResize, colorName, cut, nameOf, numberIn, signName, type Point, type State } from './shapes';

/** What a move needs to know when it starts. */
export interface Goal {
  /** The shape the way it was placed on the board. */
  placed: State;
  /** Where it goes, or the way it follows. */
  way: Point[];
}
export type MoveField = 'to' | 'line' | 'ring' | 'until' | 'backwards' | 'up' | 'words' | 'color' | 'sign' | 'look' | 'level' | 'pale' | 'thickness' | 'angle' | 'change' | 'times' | 'newSize';

interface MoveInfo {
  name: string;
  /** What you can set, in a few words. */
  set: string;
  /** One sentence for the list of steps, without the name of the shape. */
  say(q: Step, s: Shape, shapeName: (id: string) => string): string;
  secs: number;
  fits(k: Kind): boolean;
  fields: MoveField[];
  /** The shape becomes visible, or stops being visible. */
  enters?: boolean;
  leaves?: boolean;
  /** The next step doesn't wait for this one. */
  free?: boolean;
  /** Settings to begin with. */
  begin?(s: Shape): Partial<Step>;
  /** Changes the shape. `p` goes from 0 to 1, and `from` is how the shape was when this move began. */
  apply(now: State, q: Step, from: State, p: number, goal: Goal): void;
}

const notLine = (k: Kind) => k !== 'line';
const any = () => true;
const withText = (k: Kind) => k === 'words' || k === 'tag' || k === 'box' || k === 'strip' || k === 'bucket';
const place = (now: State, { placed }: Goal) => { Object.assign(now, placed, { seen: 1, grown: 1 }); };
const short = (words = '') => (words.length > 22 ? `${words.slice(0, 21)}…` : words);
const withNumber = (words: string, n: number) => {
  const shown = `${n}`.replace('-', '−');
  return /\d/.test(words) ? words.replace(/[-−]?\d+(\.\d+)?/, shown) : `${words} ${shown}`.trim();
};

export const MOVES: Record<MoveId, MoveInfo> = {
  go: {
    name: 'Go', set: 'from, to, how long', secs: 1.2, fits: notLine, fields: ['to'],
    say: (q, _, name) => (q.to?.on ? `goes to ${name(q.to.on)}` : 'goes to its new place'),
    apply(now, _, from, p, { way: [to] }) { now.x = mix(from.x, to[0], ease(p)); now.y = mix(from.y, to[1], ease(p)); },
  },
  grow: {
    name: 'Grow', set: 'direction, how long', secs: 1.2, fits: (k) => ['line', 'box', 'strip', 'bar', 'lines', 'ring'].includes(k), fields: ['up'], enters: true, say: () => 'grows',
    apply(now, q, _, p, goal) { place(now, goal); now.up = !!q.up; now.grown = now.kind === 'line' ? ease(p) : p; },
  },
  fill: {
    name: 'Fill up', set: 'how long, how far', secs: 1.2, fits: (k) => k === 'bar', fields: ['level'], enters: true, say: (q) => ((q.amount ?? 1) < 1 ? `fills up to ${Math.round(q.amount! * 100)}%` : 'fills up'),
    apply(now, q, from, p) { const to = q.amount ?? 1, a = from.fill ?? 0; now.seen = 1; now.fill = mix(a >= to ? 0 : a, to, p); },
  },
  appear: { name: 'Appear', set: 'when', secs: .3, fits: any, fields: [], enters: true, say: () => 'appears', apply: (now, _, __, ___, goal) => place(now, goal) },
  disappear: { name: 'Disappear', set: 'when', secs: 0, fits: any, fields: [], leaves: true, say: () => 'disappears', apply(now) { now.seen = 0; } },
  fadeout: {
    name: 'Fade out', set: 'how long, how far', secs: .9, fits: any, fields: ['pale'], leaves: true, free: true, say: (q) => (q.amount ? 'gets pale' : 'fades out'),
    apply(now, q, from, p) { now.seen = mix(from.seen || 1, q.amount ?? 0, p); },
  },
  words: {
    name: 'Change words', set: 'new words', secs: 0, fits: (k) => withText(k) && k !== 'bucket', fields: ['words'], begin: (s) => ({ words: s.words ? `${s.words} 2` : 'new' }),
    say: (q) => (q.words ? `changes to “${short(q.words)}”` : 'loses its words'), apply(now, q) { now.words = q.words ?? ''; },
  },
  color: {
    name: 'Change color', set: 'new color', secs: 0, fits: any, fields: ['color'], begin: (s) => ({ color: s.color === 'safe' ? 'wait' : 'safe' }),
    say: (q) => `turns ${colorName(q.color ?? 'safe').toLowerCase()}`, apply(now, q) { now.color = q.color ?? 'safe'; },
  },
  sign: {
    name: 'Change sign', set: 'new sign', secs: 0, fits: (k) => k === 'sign' || k === 'square' || k === 'tag', fields: ['sign'], begin: (s) => ({ sign: s.sign === 'tick' ? 'cross' : 'tick' }),
    say: (q) => (q.sign ? `shows: ${signName(q.sign).toLowerCase()}` : 'loses its sign'), apply(now, q) { now.sign = q.sign; },
  },
  thick: {
    name: 'Get thicker', set: 'how thick', secs: 0, fits: (k) => k === 'box' || k === 'line' || k === 'bucket' || k === 'ring', fields: ['thickness'], begin: (s) => ({ amount: (s.thick ?? 2) + 1.5 }),
    say: (q) => ((q.amount ?? 3) > 2 ? 'gets thicker' : 'gets thin again'), apply(now, q, from, p) { now.thick = mix(from.thick ?? 2, q.amount ?? 3, p); },
  },
  look: {
    name: 'Change look', set: 'full, hollow, dashed', secs: 0, fits: (k) => ['box', 'strip', 'tag', 'square', 'dot', 'line', 'tip', 'ring'].includes(k), fields: ['look'], begin: (s) => ({ look: s.look && s.look !== 'full' ? 'full' : s.kind === 'box' || s.kind === 'line' || s.kind === 'ring' ? 'dashed' : 'hollow' }),
    say: (q) => `gets ${q.look ?? 'hollow'}`, apply(now, q) { now.look = q.look ?? 'hollow'; },
  },
  fadein: { name: 'Fade in', set: 'how long', secs: .6, fits: any, fields: [], enters: true, say: () => 'fades in', apply(now, _, __, p, goal) { place(now, goal); now.seen = p; } },
  turn: {
    name: 'Turn', set: 'how far, how long', secs: .4, fits: (k) => k !== 'words' && k !== 'tag' && k !== 'ring', fields: ['angle'], begin: (s) => ({ amount: (s.turn ?? 0) - 40 }),
    say: (q) => (q.amount ? 'turns' : 'turns back'), apply(now, q, from, p) { now.turn = mix(from.turn ?? 0, q.amount ?? 0, ease(p)); },
  },
  empty: {
    name: 'Run empty', set: 'how long, how far', secs: 2, fits: (k) => k === 'bar', fields: ['level'], enters: true, begin: () => ({ amount: 0 }), say: (q) => (q.amount ? `runs down to ${Math.round(q.amount * 100)}%` : 'runs empty'),
    apply(now, q, from, p) { const to = q.amount ?? 0, a = from.fill ?? 1; now.seen = 1; now.fill = mix(a <= to ? 1 : a, to, p); },
  },
  count: {
    name: 'Count', set: 'up or down, how much', secs: .3, fits: withText, fields: ['change'], begin: () => ({ amount: 1 }), say: (q) => `counts ${(q.amount ?? 1) < 0 ? `down by ${-q.amount!}` : `up by ${q.amount ?? 1}`}`,
    apply(now, q, from, p) { const a = numberIn(from.words); now.words = withNumber(from.words ?? '', p < 1 ? Math.round(mix(a, a + (q.amount ?? 1), p)) : +(a + (q.amount ?? 1)).toFixed(2)); },
  },
  follow: {
    name: 'Follow a line', set: 'which line, how long', secs: 1.2, fits: notLine, fields: ['line', 'backwards'], say: (q, _, name) => `follows ${q.line ? name(q.line).toLowerCase() : 'a line'}${q.backwards ? ' backwards' : ''}`,
    apply(now, q, _, p, { way }) { [now.x, now.y] = cut(way, q.backwards ? 1 - ease(p) : ease(p)).at(-1)!; },
  },
  shift: {
    name: 'Move up in line', set: 'how far', secs: .5, fits: notLine, fields: ['to'], begin: (s) => ({ to: { x: -Math.round(bounds(s).x1 - bounds(s).x0 + 8), y: 0 } }), say: () => 'moves up',
    apply(now, q, from, p) { now.x = from.x + (q.to?.x ?? 0) * ease(p); now.y = from.y + (q.to?.y ?? 0) * ease(p); },
  },
  blink: {
    name: 'Blink', set: 'how often', secs: .8, fits: any, fields: ['times'], free: true, begin: () => ({ amount: 2 }), say: () => 'blinks',
    apply(now, q, _, p) { now.seen = clamp(.55 + .45 * Math.cos(p * 2 * Math.PI * Math.max(1, Math.round(q.amount ?? 2)))); },
  },
  size: {
    name: 'Change size', set: 'new size, how long', secs: .5, fits: canResize, fields: ['newSize'], begin: (s) => ({ w: Math.round(s.w * 1.4), h: Math.round(s.h * 1.4) }),
    say: (q, s) => ((q.w ?? 0) * (q.h ?? 0) >= s.w * s.h ? 'gets bigger' : 'gets smaller'), apply(now, q, from, p) { now.w = mix(from.w, q.w ?? from.w, ease(p)); now.h = mix(from.h, q.h ?? from.h, ease(p)); },
  },
  round: {
    name: 'Go round', set: 'which ring, how far', secs: 1.2, fits: (k) => k !== 'line' && k !== 'ring', fields: ['ring', 'until'], say: (q, _, name) => `goes round to ${q.to?.on ? name(q.to.on) : 'the next one on the ring'}`,
    apply(now, _, __, p, { way }) { [now.x, now.y] = cut(way, ease(p)).at(-1)!; },
  },
};

/** The whole sentence of a step. */
export const sentence = (q: Step, find: (id: string) => Shape | undefined) => {
  const s = find(q.shape);
  return s ? `${nameOf(s)} ${MOVES[q.move].say(q, s, (id) => nameOf(find(id)))}` : 'Nothing happens';
};
