/** The small drawing kit that all lessons share. Every function returns svg text. */

type Attrs = Record<string, string | number>;

export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (p: number) => (p < .5 ? 4 * p * p * p : 1 - ((2 - 2 * p) ** 3) / 2);

export const tag = (name: string, attrs: Attrs, inside?: string) =>
  `<${name} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}${inside == null ? '/>' : `>${inside}</${name}>`}`;

interface TextStyle { size?: number; weight?: number; color?: string; anchor?: string; transform?: string; halo?: boolean }
export const text = (x: number, y: number, s: string, o: TextStyle = {}) =>
  tag('text', {
    x, y, 'font-size': o.size || 15, 'font-weight': o.weight || 400, fill: o.color || 'var(--ink)', 'text-anchor': o.anchor || 'start',
    ...(o.transform ? { transform: o.transform } : {}),
    ...(o.halo ? { stroke: 'var(--bg)', 'stroke-width': 5, 'stroke-linejoin': 'round', 'paint-order': 'stroke' } : {}),
  }, s);

export const line = (x1: number, y1: number, x2: number, y2: number, color: string, width = 1.5, dash = '') =>
  tag('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': width, ...(dash ? { 'stroke-dasharray': dash } : {}) });

interface RectStyle { fill?: string; stroke?: string; width?: number; dash?: string; radius?: number; opacity?: number }
export const rect = (x: number, y: number, w: number, h: number, o: RectStyle = {}) =>
  tag('rect', {
    x, y, width: Math.max(0, w), height: h, fill: o.fill || 'none',
    ...(o.stroke ? { stroke: o.stroke, 'stroke-width': o.width || 1.5 } : {}),
    ...(o.dash ? { 'stroke-dasharray': o.dash } : {}),
    ...(o.radius ? { rx: o.radius } : {}),
    ...(o.opacity != null ? { opacity: o.opacity } : {}),
  });

export const path = (d: string, color: string, width = 2) =>
  tag('path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

export const tick = (x: number, y: number, color: string) => path(`M${x - 4.5} ${y + .5}l3.2 3.5l6-7.5`, color, 2.3);
export const cross = (x: number, y: number, color: string, r = 4) =>
  path(`M${x - r} ${y - r}l${2 * r} ${2 * r}M${x - r} ${y + r}l${2 * r} ${-2 * r}`, color, 2.6);
export const undoArrow = (x: number, y: number, color: string) =>
  path(`M${x - 5} ${y - 2}h6.5a3.4 3.4 0 0 1 0 6.8h-3.5M${x - 2} ${y - 5}l-3 3l3 3`, color, 2);

export type Mark = '' | 'safe' | 'failed' | 'undone' | 'wait';

/** One small square that shows how something stands. */
export const cell = (x: number, y: number, mark: Mark, w = 22, h = 22) => {
  const cx = x + w / 2, cy = y + h / 2;
  switch (mark) {
    case 'safe': return rect(x, y, w, h, { fill: 'var(--safe)' }) + tick(cx, cy, 'var(--on)');
    case 'failed': return rect(x, y, w, h, { fill: 'var(--fail)' }) + cross(cx, cy, 'var(--on)');
    case 'undone': return rect(x + 1, y + 1, w - 2, h - 2, { stroke: 'var(--safe)', width: 2 }) + undoArrow(cx, cy, 'var(--safe)');
    case 'wait': return rect(x, y, w, h, { fill: 'var(--wait)' }) + [-5, 0, 5].map((d) => tag('circle', { cx: cx + d, cy, r: 1.7, fill: 'var(--on)' })).join('');
    default: return rect(x + .75, y + .75, w - 1.5, h - 1.5, { stroke: 'var(--rule)' });
  }
};

/** The sign for a database. */
export const database = (x: number, y: number, color = 'var(--ink)') =>
  path(`M${x} ${y}a7 3 0 0 1 14 0v11a7 3 0 0 1-14 0zM${x} ${y}a7 3 0 0 0 14 0`, color, 1.6);

/** The tip of an arrow at (x, y) that points along (ux, uy). */
export const arrowHead = (x: number, y: number, ux: number, uy: number, color: string, open: boolean, n = 9) => {
  const a = x - ux * n, b = y - uy * n, h = n * .5, points = `${a - uy * h},${b + ux * h} ${x},${y} ${a + uy * h},${b - ux * h}`;
  return open ? tag('polyline', { points, fill: 'none', stroke: color, 'stroke-width': 1.8 }) : tag('polygon', { points, fill: color });
};

interface TokenStyle { fill?: string; stroke?: string; ink?: string; dash?: string; opacity?: number; message?: boolean; ticked?: boolean }
const TOKEN_H = 24;
/** A square token is an order. One with an envelope is a message about that order. */
export function token(cx: number, cy: number, label: number | string, o: TokenStyle = {}) {
  const w = o.message ? 50 : 34, x = cx - w / 2, y = cy - TOKEN_H / 2, color = o.ink || 'var(--on)';
  const sign = !o.message ? '' : o.ticked ? tick(cx - 12, cy, color) : path(`M${cx - 19} ${cy - 5}h14v10h-14zl7 6l7-6`, color, 1.5);
  return tag('g', { opacity: o.opacity ?? 1 },
    rect(x + 1, y + 1, w - 2, TOKEN_H - 2, { fill: o.fill, stroke: o.stroke || o.fill, width: 1.8, dash: o.dash, radius: o.message ? 4 : 0 })
    + sign + text(cx + (o.message ? 10 : 0), cy + 5, `${label}`, { size: 15, weight: 650, color, anchor: 'middle' }));
}

/** The marker of the timeline. Its arrow points up from below, so it never covers a label. (The designs have it on top.) */
export const marker = (x: number, bottom: number) =>
  line(x, 20, x, bottom, 'var(--ink)', 2.4)
  + tag('polygon', { points: `${x - 8},${bottom + 12} ${x + 8},${bottom + 12} ${x},${bottom - 1}`, fill: 'var(--ink)' });
/** Room under the timeline for the arrow. */
export const MARKER_ROOM = 14;
/** Labels under a timeline stand this far down, below the arrow. A timeline with labels is LABEL_ROOM higher. */
export const LABEL_Y = 28;
export const LABEL_ROOM = 34;
/** Small lines above the timeline, where a new step starts. */
export const stepMarks = (steps: { t: number }[], X: (t: number) => number) => steps.slice(1).map((k) => line(X(k.t), 20, X(k.t), 26, 'var(--sub)', 1.5)).join('');
