import type { Snap } from '../engine/snap';
import { DARK, ease, RED_ON_MARK, write, type Point, type Surface } from './paint';

export interface BoxPlan {
  name: string;
  /** The middle: a share of the width, and pixels from the top. */
  at: [number, number];
  /** What is in the box: a bar that fills up, marks for good and bad results, or words. */
  sub?: (s: Snap, on: boolean) => { bar?: number; marks?: (boolean | null)[]; text?: string };
}
/** Where an arrow starts or ends: a side of a box, and how far from its middle, from -1 to 1. */
type End = [box: string, side: 't' | 'b' | 'l' | 'r', shift?: number];
export interface ArrowPlan {
  from?: End;
  to: End;
  label: string;
  /** Where the words go, seen from the number. */
  words?: [dx: number, dy: number, align?: CanvasTextAlign];
  /** Where the number is on the way, from 0 to 1, on a wide and on a narrow drawing. */
  at?: number | [number, number];
  /** How far the ends run straight out of the boxes. */
  reach?: number | [number, number];
}
export interface FlowPlan {
  label: string;
  height: number;
  boxes: Record<string, BoxPlan>;
  arrows: ArrowPlan[];
  /** The box that is yellow now. */
  state: (s: Snap) => string | null;
  /** Only moves of the yellow item light up. */
  hero?: boolean;
}

type Curve = [Point, Point, Point, Point];
export interface FlowLayout { wide: boolean; w: number; h: number; bw: number; bh: number; n: Record<string, Point>; p: Curve[]; plan: FlowPlan }

const GLOW = 15; // How long an arrow stays lit, in ms.
const WAY = { t: [0, -1], b: [0, 1], l: [-1, 0], r: [1, 0] } as const;

export function layoutFlow(plan: FlowPlan, w: number): FlowLayout {
  const wide = w >= 540;
  const columns = new Set(Object.values(plan.boxes).map((b) => b.at[0])).size;
  const bw = wide ? Math.min(88, w / columns / 2 - 26) : Math.min(62, w / 2 / Math.max(2, columns) - (columns > 2 ? 14 : 8));
  const bh = wide ? 40 : columns > 2 ? 44 : 38;
  const n: Record<string, Point> = {};
  for (const [id, b] of Object.entries(plan.boxes)) n[id] = { x: bw + 14 + b.at[0] * (w - 2 * bw - 28), y: b.at[1] };
  const end = ([id, side, shift = 0]: End): Point => {
    const [dx, dy] = WAY[side];
    return { x: n[id].x + dx * bw + (dy ? shift * bw : 0), y: n[id].y + dy * bh + (dx ? shift * bh : 0) };
  };
  const p = plan.arrows.map((a): Curve => {
    const z = end(a.to);
    if (!a.from) { const [dx, dy] = WAY[a.to[1]]; const far = (d: number) => ({ x: z.x + dx * d, y: z.y + dy * d }); return [far(56), far(38), far(20), z]; }
    const s = end(a.from);
    const pick = Array.isArray(a.reach) ? a.reach[wide ? 0 : 1] : a.reach;
    if (a.from[0] === a.to[0] && a.from[1] === a.to[1]) {
      const [dx, dy] = WAY[a.to[1]];
      const out = pick ?? 66;
      const spread = wide ? 18 : 10;
      const way = Math.sign(dy ? z.x - s.x : z.y - s.y);
      return [s, { x: s.x + dx * out - (dy ? way * spread : 0), y: s.y + dy * out - (dx ? way * spread : 0) }, { x: z.x + dx * out + (dy ? way * spread : 0), y: z.y + dy * out + (dx ? way * spread : 0) }, z];
    }
    const far = pick ?? Math.hypot(z.x - s.x, z.y - s.y) * 0.45;
    const [ax, ay] = WAY[a.from[1]];
    const [bx, by] = WAY[a.to[1]];
    return [s, { x: s.x + ax * far, y: s.y + ay * far }, { x: z.x + bx * far, y: z.y + by * far }, z];
  });
  return { wide, w, h: plan.height, bw, bh, n, p, plan };
}

const curve = (p: Curve, t: number): Point => {
  const u = 1 - t;
  const f = (k: 'x' | 'y') => u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k];
  return { x: f('x'), y: f('y') };
};

/** The moves that are lit at this time, and how far they are. */
export function hotMoves(plan: FlowPlan, s: Snap): Map<number, number> {
  const hot = new Map<number, number>();
  const hero = plan.hero ? s.hero() : null;
  for (const m of s.w.moves) if (m.t <= s.t && s.t - m.t < GLOW && (!plan.hero || m.r === hero)) hot.set(m.n, (s.t - m.t) / GLOW);
  return hot;
}

/** Words that are too wide for a box go on two lines, as even as possible. */
function lines({ x }: Surface, text: string, room: number): string[] {
  x.font = '600 13px "Manrope Variable"';
  if (x.measureText(text).width <= room * 1.12 || !text.includes(' ')) return [text];
  const all = text.split(' ');
  const cuts = all.slice(1).map((_, i) => [all.slice(0, i + 1).join(' '), all.slice(i + 1).join(' ')]);
  return cuts.reduce((a, b) => (Math.max(...b.map((l) => l.length)) < Math.max(...a.map((l) => l.length)) ? b : a));
}

export function drawFlow(o: Surface, map: FlowLayout, s: Snap, picked: number) {
  const { x, c } = o;
  const { plan, n, p, bw, bh, wide } = map;
  const state = plan.state(s);
  const hot = hotMoves(plan, s);
  x.clearRect(0, 0, o.w, o.h);
  x.lineCap = x.lineJoin = 'round';
  x.globalAlpha = state === null ? 0.45 : 1;
  const path = (a: Curve) => { x.beginPath(); x.moveTo(a[0].x, a[0].y); x.bezierCurveTo(a[1].x, a[1].y, a[2].x, a[2].y, a[3].x, a[3].y); };
  p.forEach((a, i) => {
    const on = hot.has(i + 1);
    const q = curve(a, 0.93);
    const z = a[3];
    const l = Math.hypot(z.x - q.x, z.y - q.y) || 1;
    const [ux, uy] = [(z.x - q.x) / l, (z.y - q.y) / l];
    if (on) { path(a); x.strokeStyle = c.mark; x.lineWidth = 9; x.stroke(); }
    path(a);
    x.strokeStyle = c.ink;
    x.lineWidth = on || picked === i + 1 ? 3 : 1.75;
    x.stroke();
    x.fillStyle = c.ink;
    x.beginPath();
    x.moveTo(z.x, z.y);
    x.lineTo(z.x - ux * 11 - uy * 6, z.y - uy * 11 + ux * 6);
    x.lineTo(z.x - ux * 11 + uy * 6, z.y - uy * 11 - ux * 6);
    x.fill();
    if (!plan.arrows[i].from) { x.beginPath(); x.arc(a[0].x, a[0].y, 9, 0, 7); x.fill(); }
  });
  for (const [id, box] of Object.entries(plan.boxes)) {
    const { x: cx, y: cy } = n[id];
    const on = state === id;
    const ink = on ? DARK : c.ink;
    const quiet = on ? DARK : c.slate;
    x.fillStyle = on ? c.mark : c.paper;
    x.strokeStyle = c.ink;
    x.lineWidth = 2.5;
    x.beginPath();
    x.roundRect(cx - bw, cy - bh, bw * 2, bh * 2, 10);
    x.fill();
    x.stroke();
    const sub = box.sub?.(s, on) ?? {};
    const graphic = sub.bar !== undefined || !!sub.marks;
    let size = wide ? 18 : 16;
    x.font = `800 ${size}px "Manrope Variable"`;
    size = Math.min(size, (size * (bw * 2 - 12)) / x.measureText(box.name).width);
    const words = sub.text ? lines(o, sub.text, bw * 2 - 10) : [];
    const up = words.length > 1 ? 7 : 0;
    write(o, box.name, cx, cy + (graphic ? -16 : sub.text ? -10 : 1) - up, size, 800, ink, 'center');
    if (sub.bar !== undefined) { const w = bw * 1.4; x.fillStyle = on ? 'rgba(16,20,24,.2)' : c.soft; x.fillRect(cx - w / 2, cy + 3 - up, w, 8); if (on) { x.fillStyle = DARK; x.fillRect(cx - w / 2, cy + 3 - up, w * Math.max(0, Math.min(1, sub.bar)), 8); } }
    sub.marks?.forEach((r, i, all) => {
      const a = cx + (i - (all.length - 1) / 2) * 16;
      const y = cy + 7 - up;
      x.beginPath();
      if (r === null) { x.strokeStyle = on ? DARK : c.dust; x.lineWidth = 1.5; x.arc(a, y, 4.5, 0, 7); x.stroke(); }
      else if (r) { x.fillStyle = on ? DARK : c.ink; x.arc(a, y, 5, 0, 7); x.fill(); }
      else { x.fillStyle = on ? RED_ON_MARK : c.stop; x.moveTo(a, y - 7); x.lineTo(a + 7, y); x.lineTo(a, y + 7); x.lineTo(a - 7, y); x.fill(); }
    });
    words.forEach((line, i) => {
      x.font = '600 13px "Manrope Variable"';
      write(o, line, cx, cy + (graphic ? 26 : 13) - up + i * 13, Math.min(13, (13 * (bw * 2 - 8)) / x.measureText(line).width), 600, quiet, 'center');
    });
  }
  p.forEach((a, i) => {
    const plan1 = plan.arrows[i];
    const on = hot.has(i + 1);
    const chosen = picked === i + 1;
    const q = curve(a, Array.isArray(plan1.at) ? plan1.at[wide ? 0 : 1] : (plan1.at ?? 0.5));
    x.fillStyle = on ? c.mark : chosen ? c.ink : c.paper;
    x.strokeStyle = c.ink;
    x.lineWidth = 2;
    x.beginPath();
    x.arc(q.x, q.y, 11.5, 0, 7);
    x.fill();
    x.stroke();
    write(o, `${i + 1}`, q.x, q.y + 1, 13, 800, on ? DARK : chosen ? c.paper : c.ink, 'center');
    if (wide) { const [dx, dy, align = dx > 8 ? 'left' : dx < -8 ? 'right' : 'center'] = plan1.words ?? [0, -22]; write(o, plan1.label, q.x + dx, q.y + dy, 14, 600, c.ink, align); }
    if (on) { const m = curve(a, ease(hot.get(i + 1)!)); x.fillStyle = c.mark; x.strokeStyle = c.ink; x.lineWidth = 2.5; x.beginPath(); x.arc(m.x, m.y, 7, 0, 7); x.fill(); x.stroke(); }
  });
  x.globalAlpha = 1;
}
