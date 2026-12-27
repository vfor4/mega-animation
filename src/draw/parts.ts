import type { Drawing } from '../lessons/lesson';
import type { PacedStory } from '../lessons/time';
import { clamp, LABEL_ROOM, marker, MARKER_ROOM, mix, rect, stepMarks, tag, text } from './svg';

/** Parts that several lessons share: boxes, labels, legends and ways. */

export type Look = NonNullable<Parameters<typeof rect>[4]>;
export type Point = [x: number, y: number];

/** A machine or a person. */
export const box = (x: number, y: number, w: number, h: number, look: Look = {}) => rect(x + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 2, radius: 8, ...look });
/** The look of a box in trouble. */
export const TROUBLE: Look = { stroke: 'var(--fail)', width: 2.4 };
/** The place of something that isn't there. */
export const emptyBox = (x: number, y: number, w: number, h: number, width = 1.4) => rect(x + 1, y + 1, w - 2, h - 2, { stroke: 'var(--rule)', width, dash: '5 5', radius: 8 });

/** A small box with a label. */
export function chip(x: number, y: number, w: number, h: number, label: string | number, look: Look = {}, words: { size?: number; weight?: number; color?: string } = {}) {
  const edge = look.stroke ? .8 : 0, size = words.size ?? 13;
  return rect(x + edge, y + edge, w - edge * 2, h - edge * 2, { radius: 3, ...look })
    + text(x + w / 2, y + h / 2 + size * .36, `${label}`, { size, weight: words.weight ?? 650, anchor: 'middle', color: words.color ?? 'var(--on)' });
}
/** How wide a chip must be for its label. */
export const chipWidth = (label: string, narrow: boolean) => Math.round(label.length * (narrow ? 6.6 : 6.8) + 12);

export const dot = (x: number, y: number, color: string, r = 5.5) => tag('circle', { cx: x, cy: y, r, fill: `var(--${color})` });

/** Where something is on a line with corners. u goes from 0 to 1. */
export function walk(points: Point[], u: number): Point {
  const parts = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i][0], q[1] - points[i][1]));
  let d = clamp(u) * parts.reduce((a, b) => a + b, 0), i = 0;
  while (i < parts.length - 1 && d > parts[i]) d -= parts[i++];
  const r = parts[i] ? Math.min(1, d / parts[i]) : 0;
  return [mix(points[i][0], points[i + 1][0], r), mix(points[i][1], points[i + 1][1], r)];
}

/** One entry of a legend: how wide its sign is, what it means, and the sign. */
export type Meaning = [width: number, label: string, draw: (x: number, y: number) => string];
/** What the small shapes mean. `h` is the height of the picture above it. */
export function legend(h: number, W: number, narrow: boolean, meanings: Meaning[]): Drawing {
  let x = 0, y = h + 12, s = '';
  for (const [width, label, draw] of meanings) {
    const length = width + 6 + label.length * (narrow ? 7.3 : 7);
    if (x + length > W && x) {
      x = 0;
      y += 22;
    }
    s += draw(x, y) + text(x + width + 6, y + 13, label, { size: 14, color: 'var(--sub)' });
    x += length + (narrow ? 12 : 20);
  }
  return { h: y + 20, s };
}
export const fullSquare = (label: string, color: string): Meaning => [17, label, (x, y) => rect(x, y, 17, 17, { fill: `var(--${color})`, radius: 3 })];
export const smallDot = (label: string, color: string): Meaning => [11, label, (x, y) => dot(x + 6, y + 8.5, color)];

/** What a timeline needs: the time now, the place of any moment, and the marks of the steps. */
export function timeline(p: PacedStory, t: number, { x0, x1 }: { x0: number; x1: number }) {
  const X = (u: number) => x0 + (x1 - x0) * u / p.end, now = X(t);
  return {
    x0, x1, now, s: p.sim(t), marks: stepMarks(p.steps, X),
    /** The place of a simulated moment. */
    at: (s: number) => X(p.when(s)),
    /** Puts the marker on top. `labels`: there are labels below. */
    finish: (q: string, bottom: number, labels = false): Drawing => ({ h: bottom + (labels ? LABEL_ROOM : MARKER_ROOM), s: q + marker(now, bottom) }),
  };
}
