import type { Look, Shape } from '../engine/world';

export const COLOR_NAMES = ['paper', 'ink', 'slate', 'land', 'road', 'lane', 'dust', 'line', 'soft', 'mark', 'stop'] as const;
export type Colors = Record<(typeof COLOR_NAMES)[number], string>;
export interface Surface { x: CanvasRenderingContext2D; w: number; h: number; c: Colors }
export interface Point { x: number; y: number }

/** Text and lines on yellow are always dark. */
export const DARK = '#101418';
export const RED_ON_MARK = '#cc2a1b';

export const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
export const mix = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
export const font = (px: number, weight: number) => `${weight} ${px}px "Manrope Variable", system-ui, sans-serif`;

export function write({ x }: Surface, text: string, px: number, py: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left') {
  x.font = font(size, weight);
  x.fillStyle = color;
  x.textAlign = align;
  x.textBaseline = 'middle';
  x.fillText(text, px, py);
}

/** The outline of a dot, a small page or a small square. */
function outline(x: CanvasRenderingContext2D, { x: px, y: py }: Point, shape: Shape, hero: boolean) {
  x.beginPath();
  if (shape === 'dot') return x.arc(px, py, hero ? 5.5 : 4, 0, 7);
  if (shape === 'check') return x.rect(px - 2.5, py - 2.5, 5, 5);
  const [w, h, fold] = hero ? [5, 6.5, 4] : [4, 5.2, 3];
  x.moveTo(px - w, py - h);
  x.lineTo(px + w - fold, py - h);
  x.lineTo(px + w, py - h + fold);
  x.lineTo(px + w, py + h);
  x.lineTo(px - w, py + h);
  x.closePath();
}

export function dot({ x, c }: Surface, p: Point, look: Look, hero: boolean, shape: Shape = 'dot') {
  if (hero && shape !== 'check') {
    x.fillStyle = c.mark;
    x.beginPath();
    x.arc(p.x, p.y, 12.5, 0, 7);
    x.fill();
  }
  const ink = hero ? DARK : c.dust;
  if (look === 'fail') {
    const s = shape === 'check' ? 4.5 : hero ? 7.5 : 6.5;
    x.fillStyle = hero ? RED_ON_MARK : c.stop;
    x.beginPath();
    x.moveTo(p.x, p.y - s);
    x.lineTo(p.x + s, p.y);
    x.lineTo(p.x, p.y + s);
    x.lineTo(p.x - s, p.y);
    x.fill();
    return;
  }
  if (look === 'quick') {
    const s = hero ? 5.5 : 4.5;
    x.fillStyle = ink;
    x.fillRect(p.x - s, p.y - s, s * 2, s * 2);
    return;
  }
  outline(x, p, shape, hero && shape !== 'check');
  x.lineWidth = shape === 'check' ? 1.5 : hero ? 2.5 : 2;
  x.strokeStyle = ink;
  x.fillStyle = look === 'full' ? ink : hero ? '#fff' : c.road;
  x.fill();
  x.stroke();
}

/** A yellow label, kept inside the drawing. */
export function pill(s: Surface, px: number, py: number, text: string, right = s.w) {
  const { x, c } = s;
  x.font = font(13, 700);
  const tw = x.measureText(text).width + 12;
  const at = Math.max(tw / 2 + 1, Math.min(right - tw / 2 - 1, px));
  x.fillStyle = c.mark;
  x.beginPath();
  x.roundRect(at - tw / 2, py - 10, tw, 20, 4);
  x.fill();
  write(s, text, at, py + 1, 13, 700, DARK, 'center');
}

export function line(x: CanvasRenderingContext2D, points: Point[]) {
  x.beginPath();
  points.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
  x.stroke();
}
