/** What the reader builds: shapes on a board, and steps that say what happens to them. */

export const COLORS = ['ink', 'sub', 'soft', 'move', 'safe', 'wait', 'fail', 'on'] as const;
export type Color = (typeof COLORS)[number];
export type Kind = 'box' | 'strip' | 'tag' | 'words' | 'line' | 'tip' | 'square' | 'sign' | 'dot' | 'bar' | 'marker' | 'bucket' | 'flag' | 'lines' | 'ring';
export type Sign = 'tick' | 'cross' | 'undo' | 'dots' | 'envelope' | 'key' | 'database';
export type Look = 'full' | 'hollow' | 'dashed';
export type Bend = 'straight' | 'curve' | 'across' | 'down';

/** A place on the board. With `on`, it is counted from the middle of that shape, and follows it. */
export interface Place { x: number; y: number; on?: string }

export interface Shape {
  id: string;
  kind: Kind;
  /** The middle. For words that start at the left: their left edge. */
  x: number;
  y: number;
  w: number;
  h: number;
  color: Color;
  words?: string;
  size?: number;
  bold?: boolean;
  align?: 'start' | 'middle';
  look?: Look;
  round?: boolean;
  sign?: Sign;
  /** In degrees. */
  turn?: number;
  thick?: number;
  /** How full it is, from 0 to 1. */
  fill?: number;
  /** Lines only. */
  bend?: Bend;
  tip?: boolean;
  from?: Place;
  to?: Place;
  /** It is not there at the start. */
  hidden?: boolean;
  group?: string;
}

export type MoveId = 'go' | 'follow' | 'shift' | 'grow' | 'fill' | 'empty' | 'appear' | 'disappear' | 'fadein' | 'fadeout' | 'blink'
  | 'words' | 'count' | 'color' | 'sign' | 'look' | 'thick' | 'size' | 'turn' | 'round';
export type RuleId = 'then' | 'with' | 'arrive' | 'full' | 'timeup' | 'pause' | 'random' | 'half'
  | 'works' | 'fails' | 'tries' | 'enough' | 'room' | 'new' | 'seen' | 'key' | 'first' | 'turn' | 'share' | 'rest' | 'oldest' | 'either' | 'again' | 'repeat';

/** One row of the list: a rule, a shape, and one small move. A loop has no shape and no move. */
export interface Step {
  id: string;
  rule: RuleId;
  shape: string;
  move: MoveId;
  secs: number;
  /** Taken out for now. */
  off?: boolean;
  group?: string;

  // What the rule needs.
  /** The shape that the rule looks at. */
  of?: string;
  wait?: number;
  longer?: boolean;
  part?: number;
  n?: number;
  key?: string;
  /** The step that a loop goes back to. */
  back?: string;

  // What the move needs.
  /** For “Go round”: where it stops. Without it, it stops at the next shape on the ring. */
  to?: Place;
  /** The line it follows, or the ring it goes round. */
  line?: string;
  backwards?: boolean;
  up?: boolean;
  words?: string;
  color?: Color;
  sign?: Sign;
  look?: Look;
  amount?: number;
  w?: number;
  h?: number;
}

export interface Board {
  name: string;
  w: number;
  shapes: Shape[];
  steps: Step[];
  /** The names of the ready-made groups on the board. */
  groups: Record<string, string>;
}

export const NARROW = 360;
export const WIDE = 720;
export const emptyBoard = (w: number, name = 'My animation'): Board => ({ name, w, shapes: [], steps: [], groups: {} });

let last = 0;
/** A short name that no other shape or step has. */
export const newId = () => `${(Date.now() % 1e9).toString(36)}${(last++).toString(36)}`;

/** Reads a saved or pasted animation. Anything that doesn't fit is left out, so a broken text can't break the page. */
export function readBoard(data: unknown): Board | null {
  const b = data as Board;
  if (!b || typeof b !== 'object' || !Array.isArray(b.shapes) || !Array.isArray(b.steps)) return null;
  const text = (v: unknown, most = 80) => (typeof v === 'string' ? v.slice(0, most) : undefined);
  const number = (v: unknown, low: number, high: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : undefined);
  const name = (v: unknown) => (typeof v === 'string' && /^[\w-]{1,24}$/.test(v) ? v : undefined);
  const one = <T extends string>(v: unknown, list: readonly T[]) => (list.includes(v as T) ? (v as T) : undefined);
  const place = (v: unknown): Place | undefined => {
    const p = v as Place, x = number(p?.x, -2000, 4000), y = number(p?.y, -2000, 4000);
    return x == null || y == null ? undefined : { x, y, ...(name(p.on) ? { on: p.on } : {}) };
  };
  const tidy = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== false)) as T;

  const shapes = b.shapes.slice(0, 300).flatMap((s): Shape[] => {
    const id = name(s?.id), kind = one(s?.kind, KINDS);
    if (!id || !kind) return [];
    return [tidy({
      id, kind, x: number(s.x, -2000, 4000) ?? 100, y: number(s.y, -2000, 4000) ?? 100, w: number(s.w, 2, 2000) ?? 40, h: number(s.h, 2, 2000) ?? 40, color: one(s.color, COLORS) ?? 'ink',
      words: text(s.words), size: number(s.size, 10, 60), bold: !!s.bold, align: one(s.align, ['start', 'middle']), look: one(s.look, LOOKS), round: !!s.round, sign: one(s.sign, SIGNS),
      turn: number(s.turn, -360, 360), thick: number(s.thick, .5, 12), fill: number(s.fill, 0, 1), bend: one(s.bend, BENDS), tip: !!s.tip, from: place(s.from), to: place(s.to), hidden: !!s.hidden, group: name(s.group),
    })];
  }).filter((s) => s.kind !== 'line' || (s.from && s.to));
  const known = new Set(shapes.map((s) => s.id));
  const steps = b.steps.slice(0, 400).flatMap((s): Step[] => {
    const id = name(s?.id), rule = one(s?.rule, RULE_IDS), move = one(s?.move, MOVE_IDS), loop = rule === 'again' || rule === 'repeat';
    if (!id || !rule || !move || (!loop && !known.has(s.shape))) return [];
    return [tidy({
      id, rule, move, shape: loop ? '' : s.shape, secs: number(s.secs, 0, 60) ?? 0, off: !!s.off, group: name(s.group), of: name(s.of), wait: number(s.wait, 0, 60), longer: !!s.longer, part: number(s.part, 0, 1),
      n: number(s.n, 0, 1000), key: text(s.key), back: name(s.back), to: place(s.to), line: name(s.line), backwards: !!s.backwards, up: !!s.up, words: text(s.words), color: one(s.color, COLORS), sign: one(s.sign, SIGNS),
      look: one(s.look, LOOKS), amount: number(s.amount, -1e6, 1e6), w: number(s.w, 2, 2000), h: number(s.h, 2, 2000),
    })];
  });
  const groups = Object.fromEntries(Object.entries(b.groups ?? {}).filter(([k, v]) => name(k) && typeof v === 'string').map(([k, v]) => [k, v.slice(0, 40)]));
  return { name: text(b.name, 60) || 'My animation', w: b.w === NARROW ? NARROW : WIDE, shapes, steps, groups };
}

export const KINDS: readonly Kind[] = ['box', 'strip', 'tag', 'words', 'line', 'tip', 'square', 'sign', 'dot', 'bar', 'marker', 'bucket', 'flag', 'lines', 'ring'];
export const SIGNS: readonly Sign[] = ['tick', 'cross', 'undo', 'dots', 'envelope', 'key', 'database'];
export const LOOKS: readonly Look[] = ['full', 'hollow', 'dashed'];
export const BENDS: readonly Bend[] = ['straight', 'curve', 'across', 'down'];
export const MOVE_IDS: readonly MoveId[] = ['go', 'grow', 'fill', 'appear', 'disappear', 'fadeout', 'words', 'color', 'sign', 'thick', 'look', 'fadein', 'turn', 'empty', 'count', 'follow', 'shift', 'blink', 'size', 'round'];
export const RULE_IDS: readonly RuleId[] = ['then', 'with', 'arrive', 'full', 'pause', 'works', 'fails', 'again', 'half', 'new', 'seen', 'timeup', 'enough', 'room', 'repeat', 'either', 'first', 'turn', 'tries', 'key', 'oldest', 'share', 'rest', 'random'];
