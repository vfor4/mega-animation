import { clamp, ease, mix, rect, tag, text } from '../../draw/svg';
import { latest } from '../time';
import type { Message } from './simulation';
import type { QueueStory } from './story';

export type Point = [number, number];

/** A message: a small box with its number. */
export function box(x: number, y: number, w: number, id: number, fill: string | null, o: { stroke?: string; dash?: string; ink?: string } = {}) {
  return tag('g', { opacity: 1 },
    rect(x - w / 2 + 1, y - 14, w - 2, 28, { fill: fill ?? 'none', stroke: o.stroke || fill!, width: 1.7, radius: 3, dash: o.dash })
    + text(x, y + 5, `${id}`, { size: w < 30 ? 13.5 : 15, weight: 650, anchor: 'middle', color: o.ink || 'var(--on)' }));
}
/** A message that a worker has: its place in the queue is still there, but hidden. */
export const hiddenBox = (x: number, y: number, w: number, id: number) => box(x, y, w, id, null, { stroke: 'var(--sub)', dash: '4 3', ink: 'var(--sub)' });

/** `s` is the picture, and `over` holds the things that move over it. */
export class Layers {
  s = '';
  over = '';
  /** Something on its way along these points: a message, or a dot when it has no number. */
  move(points: Point[], u: number, w: number, id: number | null, fill: string) {
    const parts = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1]));
    let d = parts.reduce((a, b) => a + b, 0) * clamp(u), i = 0;
    while (i < parts.length - 1 && d > parts[i]) d -= parts[i++];
    const v = parts[i] ? d / parts[i] : 1;
    this.put(mix(points[i][0], points[i + 1][0], v), mix(points[i][1], points[i + 1][1], v), w, id, fill);
  }
  put(x: number, y: number, w: number, id: number | null, fill: string) {
    this.over += id == null ? tag('circle', { cx: x, cy: y, r: 7, fill, stroke: 'var(--bg)', 'stroke-width': 1.5 }) : box(x, y, w, id, fill);
  }
}

/** Where a message stands in the line: behind everything that hasn't been removed. The line closes up smoothly. */
export const place = (messages: Message[], m: Message, s: number) =>
  messages.slice(0, messages.indexOf(m)).reduce((a, x) => a + (s < x.out ? 1 : 1 - ease(clamp((s - x.out) / .5))), 0);

export function shopNews(p: QueueStory, s: number, W: number) {
  const narrow = W < 560, news = latest(p.shop, s);
  return rect(0, 0, W, 34, { fill: 'var(--soft)' }) + text(12, 22, narrow ? 'Shop:' : 'In the shop:', { size: 15, color: 'var(--sub)' })
    + (news ? text(narrow ? 56 : 102, 22, news.s, { size: narrow ? 15 : 16, weight: 650 }) : '');
}

export const axis = (W: number) => ({ x0: W < 560 ? 74 : 88, x1: W - 8 });
