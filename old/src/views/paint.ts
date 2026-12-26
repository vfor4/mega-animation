import type { Carries } from '../log/types';

/** Shared drawing helpers. A view gets a Surface and never reads the page. */
export interface Colors {
  paper: string;
  ink: string;
  slate: string;
  land: string;
  road: string;
  dust: string;
  line: string;
  soft: string;
  mark: string;
  stop: string;
}

export interface Surface {
  x: CanvasRenderingContext2D;
  w: number;
  h: number;
  colors: Colors;
}

export interface Point {
  x: number;
  y: number;
}

/** Text and lines on yellow are always dark, in light and dark mode. */
export const ON_MARK = '#101418';
export const STOP_ON_MARK = '#cc2a1b';

export const font = (px: number, weight: number) => `${weight} ${px}px "Manrope Variable", system-ui, sans-serif`;

/** Starts and stops gently. */
export const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

export const mix = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** Hollow = request, filled = answer, red diamond = failed. A write is a small page. The followed one sits on yellow. */
export function dot({ x, colors }: Surface, p: Point, carries: Carries, followed: boolean, write = false) {
  if (followed) {
    x.fillStyle = colors.mark;
    x.beginPath();
    x.arc(p.x, p.y, 12.5, 0, 7);
    x.fill();
  }
  if (carries === 'failed') {
    const r = followed ? 7.5 : 6.5;
    x.fillStyle = followed ? STOP_ON_MARK : colors.stop;
    x.beginPath();
    x.moveTo(p.x, p.y - r);
    x.lineTo(p.x + r, p.y);
    x.lineTo(p.x, p.y + r);
    x.lineTo(p.x - r, p.y);
    x.fill();
    return;
  }
  const ink = followed ? ON_MARK : colors.dust;
  x.beginPath();
  if (write) {
    const [w, h, fold] = followed ? [5, 6.5, 4] : [4, 5.2, 3];
    x.moveTo(p.x - w, p.y - h);
    x.lineTo(p.x + w - fold, p.y - h);
    x.lineTo(p.x + w, p.y - h + fold);
    x.lineTo(p.x + w, p.y + h);
    x.lineTo(p.x - w, p.y + h);
    x.closePath();
  } else x.arc(p.x, p.y, followed ? 5.5 : 4, 0, 7);
  x.lineWidth = followed ? 2.5 : 2;
  x.strokeStyle = ink;
  x.fillStyle = carries === 'answer' ? ink : followed ? '#ffffff' : colors.road;
  x.fill();
  x.stroke();
}

/** A yellow label, kept inside the drawing. */
export function pill({ x, w, colors }: Surface, cx: number, cy: number, text: string) {
  x.font = font(13, 700);
  const width = x.measureText(text).width + 14;
  const left = Math.max(1, Math.min(w - width - 1, cx - width / 2));
  x.fillStyle = colors.mark;
  x.beginPath();
  x.roundRect(left, cy - 11, width, 22, 4);
  x.fill();
  x.fillStyle = ON_MARK;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, left + width / 2, cy + 1);
}
