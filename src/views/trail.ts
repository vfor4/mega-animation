import { segAt, type Snap } from '../engine/snap';
import type { Req, Seg } from '../engine/world';
import { DARK, dot, font, pill, RED_ON_MARK, write, type Surface } from './paint';

export interface RowPlan {
  id: string;
  name: string;
  /** The name on phones. */
  short?: string;
  /** One line for each slot. */
  slots?: number;
  /** Room for a line in front, above the slots. */
  line?: boolean;
  h?: number;
  /** Shades the time when a value was something else than usual. */
  band?: { key: string; show: (v: any) => { word: string; tone: 'bad' | 'soft' | 'pale' } | null };
}
export interface TrailPlan { label: string; rows: RowPlan[]; span?: [wide: number, narrow: number]; done?: (r: Req) => string }

interface Row extends RowPlan { y: number; h: number; mid: number; end: number; row: (k: number) => number; lineY: (k: number) => number }
export interface TrailLayout { narrow: boolean; g: number; h: number; edge: number; k: number; span: number; bottom: number; L: Map<string, Row>; plan: TrailPlan }

export function layoutTrail(plan: TrailPlan, w: number): TrailLayout {
  const narrow = w < 620;
  const g = narrow ? 78 : 122;
  const L = new Map<string, Row>();
  let y = 12;
  for (const row of plan.rows) {
    const n = row.slots ?? 0;
    const first = row.line ? 32 : 9;
    const step = row.line ? 9 : 7.2;
    const h = row.h ?? (n ? first + (n - 1) * step + 9 : row.line ? 32 : 14);
    const y0 = y;
    L.set(row.id, { ...row, y, h, mid: y + h / 2, end: y + h, row: (k) => (n ? y0 + first + Math.min(k, n - 1) * step : y0 + h / 2), lineY: (k) => y0 + 23 - Math.min(k, 5) * 3.6 });
    y += h + 21;
  }
  const bottom = y - 15;
  const span = plan.span?.[narrow ? 1 : 0] ?? (narrow ? 260 : 480);
  return { narrow, g, L, h: bottom + 20, bottom, edge: w - 18, k: (w - 18 - g) / span, span, plan };
}

type P = [x: number, y: number];

/** One row for each part, and time from left to right. Now is always on the right. */
export function drawTrail(o: Surface, map: TrailLayout, s: Snap) {
  const { x, c } = o;
  const { g, L, edge, k, span, narrow, bottom } = map;
  const { w, t } = s;
  const X = (at: number) => edge - (t - at) * k;
  x.clearRect(0, 0, o.w, o.h);
  for (const l of L.values()) {
    x.fillStyle = c.road;
    x.fillRect(g, l.y, o.w - g, l.h);
    write(o, narrow ? (l.short ?? l.name) : l.name, 0, l.mid, narrow ? 13 : 14, 700, c.ink);
  }
  x.save();
  x.beginPath();
  x.rect(g, 0, o.w - g, o.h);
  x.clip();

  const notes: [string, number, number, string][] = [];
  for (const l of L.values()) {
    if (!l.band) continue;
    const log = w.logs.get(l.band.key) ?? [];
    log.forEach((e, i) => {
      if (e.t > t) return;
      const style = l.band!.show(e.v);
      const a = Math.max(g, X(e.t));
      const b = X(Math.min(t, log[i + 1]?.t ?? t));
      if (!style || b <= g) return;
      const color = style.tone === 'bad' ? c.stop : c.ink;
      x.globalAlpha = { bad: 0.18, soft: 0.14, pale: 0.05 }[style.tone];
      x.fillStyle = color;
      x.fillRect(a, l.y, b - a, l.h);
      x.globalAlpha = 1;
      x.fillStyle = c.land;
      if (a > g) x.fillRect(a - 1, l.y, 2, l.h);
      x.font = font(13, 800);
      if (b - a > x.measureText(style.word).width + 12) notes.push([style.word, a + 6, l.slots ? l.end - 8 : l.mid, color]);
    });
  }
  for (let a = 100; a < span; a += 100) {
    x.strokeStyle = c.land;
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(X(t - a), 6);
    x.lineTo(X(t - a), bottom - 6);
    x.stroke();
    write(o, `${a} ms ago`, X(t - a), o.h - 9, 13, 600, c.slate, 'center');
  }
  write(o, w.now - t < 2 ? 'now' : 'rewound', o.w - 2, o.h - 9, 13, 600, c.slate, 'right');

  const trace = (p: P[], color: string, width: number) => {
    if (p.length < 2) return;
    x.strokeStyle = color;
    x.lineWidth = width;
    x.beginPath();
    p.forEach((q, i) => (i ? x.lineTo(...q) : x.moveTo(...q)));
    x.stroke();
  };
  const bar = (a: number, b: number, y: number, h: number, fill: string, edgeColor?: string) => {
    a = Math.max(g - 9, X(a));
    b = X(b);
    if (b < g) return;
    x.fillStyle = fill;
    x.beginPath();
    x.roundRect(a, y - h / 2, Math.max(1, b - a), h, 2);
    x.fill();
    if (edgeColor) { x.strokeStyle = edgeColor; x.lineWidth = 1.5; x.stroke(); }
  };

  const route = (r: Req) => {
    const paths: { red: boolean; p: P[] }[] = [{ red: false, p: [] }];
    const bars: [Seg, number, number][] = [];
    const waits: P[][] = [];
    const marks: { at: number; y: number; look: 'fail' | 'quick' }[] = [];
    let y = L.get(r.segs[0]?.a ?? r.segs[0]?.at ?? '')?.mid ?? 0;
    let look = 'ring';
    const add = (at: number, v: number) => { y = v; paths.at(-1)!.p.push([X(at), v]); };
    for (const s of r.segs) {
      if (s.t0 > t) break;
      const z = Math.min(s.t1, t);
      const red = s.look === 'fail';
      if (red !== paths.at(-1)!.red) paths.push({ red, p: [[X(s.t0), y]] });
      if (s.k === 'go') {
        const A = L.get(s.a!);
        const B = L.get(s.b!);
        if (!A || !B) continue;
        const down = A.y < B.y;
        const a = down ? A.end : A.y;
        const b = down ? B.y : B.end;
        add(s.t0, a);
        if (s.look !== look && (red || s.look === 'quick')) marks.push({ at: s.t0, y: a, look: s.look as 'fail' });
        add(z, a + ((b - a) * (z - s.t0)) / (s.t1 - s.t0 || 1));
      } else if (s.k === 'stay') {
        const l = L.get(s.at!);
        if (!l) continue;
        const v = l.row(s.slot!);
        add(s.t0, v);
        if (s.look !== look && (red || s.look === 'quick')) marks.push({ at: s.t0, y: v, look: s.look as 'fail' });
        add(z, v);
        if (!s.idle) bars.push([s, v, z]);
      } else {
        const l = L.get(s.at!);
        if (!l) continue;
        const ahead = s.ahead ?? [];
        let n = ahead.length;
        const p: P[] = [[X(s.t0), l.lineY(n)]];
        add(s.t0, l.lineY(n));
        for (const at of ahead.map((a) => a.t1).filter((a) => a > s.t0 && a < z).sort((a, b) => a - b)) { add(at, l.lineY(n)); p.push([X(at), l.lineY(n)]); n--; add(at, l.lineY(n)); p.push([X(at), l.lineY(n)]); }
        add(z, l.lineY(n));
        p.push([X(z), l.lineY(n)]);
        waits.push(p);
      }
      look = s.look;
    }
    return { paths, bars, waits, marks, y };
  };

  const all = w.reqs.filter((r) => r.t0 <= t && r.segs.length && (r.end === null || r.end > t - span - 20)).map((r) => [r, route(r)] as const);
  const heroic = (r: Req) => r.root.hero && r.shape !== 'check';
  x.lineJoin = 'round';
  x.lineCap = 'butt';
  const crowd = all.filter(([r]) => !heroic(r));
  const heroes = all.filter(([r]) => heroic(r));
  const marks = (v: ReturnType<typeof route>) => { for (const m of v.marks) if (X(m.at) > g - 8) dot(o, { x: X(m.at), y: m.y }, m.look, false); };
  for (const [r, v] of crowd) for (const { red, p } of v.paths) trace(p, red ? c.stop : c.line, r.shape === 'check' ? 0.75 : 1.25);
  const holds = (r: Req, h: number, color: string) => { for (const a of r.holds) { const l = L.get(a.at); if (l && a.t0 <= t) bar(a.t0, Math.min(a.t1, t), l.row(a.slot), h, color); } };
  for (const [r] of crowd) holds(r, 6, c.soft);
  for (const [r, v] of crowd) {
    for (const [b, y, z] of v.bars) bar(b.t0, z, y, r.shape === 'check' ? 3 : 6, c.dust);
    for (const p of v.waits) trace(p, c.dust, 2.2);
    if (r.shape !== 'check') marks(v);
  }
  for (const [r, v] of heroes) { for (const { p } of v.paths) trace(p, c.mark, 7); holds(r, 8, c.mark); }
  for (const [, v] of heroes) {
    for (const { red, p } of v.paths) trace(p, red ? RED_ON_MARK : DARK, red ? 2.5 : 2);
    for (const [b, y, z] of v.bars) bar(b.t0, z, y, 9, c.mark, DARK);
    marks(v);
  }
  for (const [text, a, y, color] of notes) write(o, text, a, y, 13, 800, color);
  for (const [r, v] of heroes) {
    for (const a of r.timers) if (a.t1 <= t && a.t1 - a.t0 >= a.ms - 0.5 && X(a.t0) > g) pill(o, X((a.t0 + a.t1) / 2), (L.get(a.at)?.row(a.slot) ?? 0) - 15, `gave up after ${a.ms} ms`);
    if (r.root === r && r.end !== null && r.end <= t && X(r.end) > g + 40) pill(o, X(r.end) + 4, v.y, map.plan.done?.(r) ?? (r.result === 'fail' ? 'failed' : `${Math.round(r.end - r.t0)} ms`), o.w - 6);
  }
  x.strokeStyle = c.ink;
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(edge, 6);
  x.lineTo(edge, bottom - 6);
  x.stroke();
  for (const pass of [false, true]) for (const [r, v] of all) if (heroic(r) === pass && (r.end === null || r.end > t) && r.shape !== 'check') dot(o, { x: edge, y: v.y }, r.segs[segAt(r, t)]?.look ?? 'ring', pass, r.shape);
  x.restore();
}
