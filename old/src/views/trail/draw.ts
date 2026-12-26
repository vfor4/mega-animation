import { ahead, followedAt, roundTrips, waitsByPart } from '../../log/query';
import type { Log, PartId, Request, Wait } from '../../log/types';
import { dot, font, ON_MARK, pill, STOP_ON_MARK, type Surface } from '../paint';

export interface TrailRow {
  id: PartId;
  /** On phones a name breaks at its spaces. */
  name: string;
  h?: number;
  /** The space under the row. */
  gap?: number;
  /** One line for each slot. */
  slots?: number;
  /** Room above the slots for this many waiting requests. */
  line?: number;
}

export interface TrailPlan {
  /** One row per part, from top to bottom. */
  rows: TrailRow[];
  /**
   * Fixed: the axis stays, and the "now" line moves over it. Good for one story.
   * Scrolling: now is always on the right, and the past moves left. Good for traffic.
   */
  axis: { from: number; to: number } | { wide: number; narrow: number };
  /** A block for every round trip, above the rows. */
  trips?: boolean;
}

interface Row extends TrailRow {
  y: number;
  h: number;
  mid: number;
  slotY: (slot: number | null) => number;
  /** Where a request stands with n others ahead of it. */
  lineY: (n: number) => number;
}

export interface TrailLayout {
  narrow: boolean;
  h: number;
  left: number;
  right: number;
  /** The right side of the drawing. */
  edge: number;
  trips: { y: number; h: number } | null;
  rows: Map<PartId, Row>;
  top: number;
  bottom: number;
  plan: TrailPlan;
}

type X = (t: number) => number;

const LINE_ROOM = 32;

export function layoutTrail(plan: TrailPlan, w: number): TrailLayout {
  const narrow = w < 620;
  const trips = plan.trips ? { y: 2, h: 24 } : null;
  const top = trips ? trips.y + trips.h + 16 : 28;
  const rows = new Map<PartId, Row>();
  let y = top;
  for (const row of plan.rows) {
    const first = row.line ? LINE_ROOM : 12;
    const h = row.h ?? (row.slots ? first + row.slots * 10 : 30);
    const y0 = y;
    const mid = y + h / 2;
    const step = Math.min(3.6, 20 / (row.line ?? 1));
    rows.set(row.id, { ...row, y, h, mid, slotY: (slot) => (row.slots && slot !== null ? y0 + first + slot * 10 : mid), lineY: (n) => y0 + 23 - n * step });
    y += h + (row.gap ?? 34);
  }
  const bottom = y - (plan.rows.at(-1)?.gap ?? 34) + 6;
  const scrolls = 'wide' in plan.axis;
  return { narrow, h: bottom + 22, left: narrow ? (scrolls ? 66 : 52) : 118, right: w - (scrolls ? 18 : narrow ? 8 : 14), edge: w, trips, rows, top, bottom, plan };
}

/** Everything that has happened up to time t, with time running from left to right. */
export function drawTrail(s: Surface, log: Log, t: number, trail: TrailLayout) {
  const { x, colors } = s;
  const { left, right, rows, trips, bottom, plan, narrow } = trail;
  const { axis } = plan;
  const scrolls = 'wide' in axis;
  const span = 'wide' in axis ? (narrow ? axis.narrow : axis.wide) : axis.to - axis.from;
  const start = 'wide' in axis ? t - span : axis.from;
  const X: X = (at) => left + ((at - start) / span) * (right - left);
  x.clearRect(0, 0, s.w, s.h);
  x.lineJoin = 'round';
  x.lineCap = 'butt';

  for (const row of rows.values()) {
    x.fillStyle = colors.road;
    x.fillRect(left, row.y, s.w - left, row.h);
    rowName(s, row.name, row.mid, narrow);
  }
  if (trips) rowName(s, 'Round trips', trips.y + trips.h / 2, narrow);

  x.save();
  if (scrolls) {
    x.beginPath();
    x.rect(left, 0, s.w - left, s.h);
    x.clip();
  }
  const words = drawTrouble(s, log, t, trail, X);
  if (scrolls) drawAges(s, log, t, trail, X, span);
  else drawAxis(s, t, axis.to, trail, X);

  const followed = followedAt(log, t);
  const waits = waitsByPart(log);
  const seen = log.requests.filter((r) => r.start <= t && r.end > start - 20);
  const paths = seen.map((r) => ({ r, path: pathOf(r, t, trail, waits) }));

  // The now line goes under the requests, so that it does not cut through their times.
  x.strokeStyle = colors.ink;
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(X(t), trips ? trips.y : trail.top - 6);
  x.lineTo(X(t), bottom);
  x.stroke();

  if (trips) for (const r of seen) drawTrips(s, r, t, trail, X);
  const marked = (r: Request) => log.follow.includes(r.id);
  for (const p of paths) if (!marked(p.r)) drawRequest(s, p.r, p.path, t, trail, X, 'crowd');
  for (const p of paths) if (marked(p.r) && p.r !== followed) drawRequest(s, p.r, p.path, t, trail, X, 'before');
  for (const p of paths) if (p.r === followed) drawRequest(s, p.r, p.path, t, trail, X, 'followed');

  for (const write of words) write();

  // Everybody who is still on the way has a dot on the now line.
  const active = paths.filter(({ r }) => r.end > t);
  active.sort((a, b) => Number(a.r === followed) - Number(b.r === followed));
  for (const { r, path } of active) dot(s, { x: X(t), y: path.y }, path.carries, r === followed, r.write);
  x.restore();
}

function rowName({ x, colors }: Surface, name: string, y: number, narrow: boolean) {
  x.fillStyle = colors.ink;
  x.font = font(narrow ? 12 : 14, 700);
  x.textAlign = 'left';
  x.textBaseline = 'middle';
  const lines = narrow ? name.split(' ') : [name];
  lines.forEach((line, i) => x.fillText(line, 0, y + (i - (lines.length - 1) / 2) * 13));
}

/** Shades the time when a part was slow or down. Returns the words, to be written on top. */
function drawTrouble({ x, colors }: Surface, log: Log, t: number, trail: TrailLayout, X: X): (() => void)[] {
  const words: (() => void)[] = [];
  const changes = log.changes.filter((c) => c.key === 'health' && c.t <= t);
  changes.forEach((c, i) => {
    const row = trail.rows.get(c.of);
    if (!row || c.value === 'ok') return;
    const until = changes.slice(i + 1).find((d) => d.of === c.of)?.t ?? t;
    const a = Math.max(trail.left, X(c.t));
    const b = X(until);
    if (b <= a) return;
    const color = c.value === 'down' ? colors.stop : colors.ink;
    x.fillStyle = color;
    x.globalAlpha = c.value === 'down' ? 0.16 : 0.1;
    x.fillRect(a, row.y, b - a, row.h);
    x.globalAlpha = 1;
    if (b - a < 46) return;
    words.push(() => {
      x.fillStyle = color;
      x.font = font(13, 800);
      x.textAlign = 'left';
      x.textBaseline = 'middle';
      x.fillText(c.value, a + 6, row.y + 11);
    });
  });
  return words;
}

function tick({ x, colors }: Surface, at: number, trail: TrailLayout) {
  x.strokeStyle = colors.land;
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(at, trail.top);
  x.lineTo(at, trail.bottom);
  x.stroke();
}

function drawAges(s: Surface, log: Log, t: number, trail: TrailLayout, X: X, span: number) {
  const { x, colors } = s;
  const y = trail.bottom + 12;
  x.font = font(13, 600);
  x.textBaseline = 'middle';
  x.textAlign = 'center';
  for (let age = 100; age < span; age += 100) {
    tick(s, X(t - age), trail);
    x.fillStyle = colors.slate;
    x.fillText(`${age} ms ago`, X(t - age), y);
  }
  x.textAlign = 'right';
  x.fillStyle = colors.slate;
  x.fillText(log.end - t < 2 ? 'now' : 'rewound', trail.edge - 2, y);
}

function drawAxis(s: Surface, t: number, end: number, trail: TrailLayout, X: X) {
  const { x, colors } = s;
  const step = [20, 50, 100, 200, 500].find((ms) => X(ms) - X(0) >= 84) ?? 1000;
  const y = trail.bottom + 12;
  x.textBaseline = 'middle';
  x.textAlign = 'center';

  const nowText = `${Math.max(0, Math.round(t))} ms`;
  x.font = font(13, 800);
  const half = x.measureText(nowText).width / 2;
  const nowX = Math.max(half, Math.min(trail.edge - half, X(t)));
  x.fillStyle = colors.ink;
  x.fillText(nowText, nowX, y);

  x.font = font(13, 600);
  for (let at = 0; at <= end; at += step) {
    tick(s, X(at), trail);
    const text = `${at} ms`;
    const width = x.measureText(text).width / 2;
    if (Math.abs(X(at) - nowX) < width + half + 8 || X(at) + width > trail.edge) continue;
    x.fillStyle = colors.slate;
    x.fillText(text, X(at), y);
  }
}

/** One block for each round trip. Its name appears when the answer is back. */
function drawTrips({ x, colors }: Surface, r: Request, t: number, trail: TrailLayout, X: X) {
  const { y, h } = trail.trips!;
  for (const trip of roundTrips(r)) {
    if (trip.t0 > t) break;
    const a = X(trip.t0);
    const width = X(Math.min(t, trip.t1)) - a;
    x.fillStyle = colors.soft;
    x.beginPath();
    x.roundRect(a, y, Math.max(1, width), h, Math.min(3, width / 2));
    x.fill();
    if (trip.t1 > t) continue;
    x.fillStyle = colors.ink;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = font(trail.narrow ? 11 : 13, 700);
    const full = `${trip.topic} ${Math.round(trip.t1 - trip.t0)} ms`;
    x.fillText(x.measureText(full).width + 10 <= width ? full : trip.topic, a + width / 2, y + h / 2 + 1);
  }
}

interface PathPoint {
  t: number;
  y: number;
}

interface Path {
  /** The line it has drawn. It is red on the way back after a failure, and may try again after that. */
  lines: { red: boolean; points: PathPoint[] }[];
  bars: { t0: number; t1: number; y: number; done: boolean }[];
  waits: { points: PathPoint[]; t0: number; t1: number; done: boolean }[];
  /** Where it is now, and as what. */
  y: number;
  carries: Request['stretches'][number]['carries'];
}

/** The line that a request has drawn up to time t. */
function pathOf(r: Request, t: number, { rows }: TrailLayout, waits: Map<PartId, Wait[]>): Path {
  const path: Path = { lines: [{ red: false, points: [] }], bars: [], waits: [], y: 0, carries: 'request' };
  const add = (at: number, y: number) => {
    path.y = y;
    path.lines.at(-1)!.points.push({ t: at, y });
  };
  for (const s of r.stretches) {
    if (s.t0 > t) break;
    const until = Math.min(s.t1, t);
    const red = s.carries === 'failed';
    if (red !== path.lines.at(-1)!.red) path.lines.push({ red, points: [{ t: s.t0, y: path.y }] });
    path.carries = s.carries;
    if (s.kind === 'work') {
      const y = rows.get(s.at)!.slotY(s.slot);
      add(s.t0, y);
      add(until, y);
      path.bars.push({ t0: s.t0, t1: until, y, done: s.t1 <= t });
    } else if (s.kind === 'wait') {
      // One step down for everybody ahead who leaves the line.
      const { lineY } = rows.get(s.at)!;
      const others = ahead(waits.get(s.at)!, s);
      const { points } = path.lines.at(-1)!;
      const first = points.length;
      let n = others.length;
      add(s.t0, lineY(n));
      for (const w of others.filter((w) => w.t1 < until).sort((a, b) => a.t1 - b.t1)) {
        add(w.t1, lineY(n));
        add(w.t1, lineY(--n));
      }
      add(until, lineY(n));
      path.waits.push({ points: points.slice(first), t0: s.t0, t1: until, done: s.t1 <= t });
    } else {
      const a = rows.get(s.from)!;
      const b = rows.get(s.to)!;
      const down = a.y < b.y;
      const y0 = down ? a.y + a.h : a.y;
      const y1 = down ? b.y : b.y + b.h;
      add(s.t0, y0);
      add(until, y0 + ((y1 - y0) * (until - s.t0)) / (s.t1 - s.t0));
    }
  }
  return path;
}

type Look = 'followed' | 'before' | 'crowd';

function drawRequest(s: Surface, r: Request, path: Path, t: number, trail: TrailLayout, X: X, look: Look) {
  const { x, colors } = s;
  const { rows, narrow, plan } = trail;
  const followed = look === 'followed';
  const trace = (points: PathPoint[], color: string, width: number) => {
    if (points.length < 2) return;
    x.strokeStyle = color;
    x.lineWidth = width;
    x.beginPath();
    points.forEach((p, i) => (i ? x.lineTo(X(p.t), p.y) : x.moveTo(X(p.t), p.y)));
    x.stroke();
  };
  const bar = (t0: number, t1: number, y: number, h: number, color: string, grow = 0) => {
    x.fillStyle = color;
    x.beginPath();
    x.roundRect(X(t0) - grow, y - h / 2 - grow, Math.max(1, X(t1) - X(t0)) + grow * 2, h + grow * 2, 2);
    x.fill();
  };
  const holds = r.holds.filter((h) => h.t0 <= t && rows.has(h.at)).map((h) => ({ t0: h.t0, t1: Math.min(h.t1, t), y: rows.get(h.at)!.slotY(h.slot) }));

  if (followed) {
    for (const { points } of path.lines) trace(points, colors.mark, 7);
    for (const h of holds) bar(h.t0, h.t1, h.y, 6, colors.mark, 3);
  }
  for (const { red, points } of path.lines) {
    if (red) trace(points, followed ? STOP_ON_MARK : colors.stop, followed ? 2.5 : 1.5);
    else trace(points, followed ? ON_MARK : look === 'before' ? colors.dust : colors.line, followed ? 2 : look === 'before' ? 1.5 : 1.25);
  }
  for (const h of holds) bar(h.t0, h.t1, h.y, look === 'crowd' ? 5 : 6, colors.soft);
  for (const w of path.waits) trace(w.points, followed ? ON_MARK : colors.dust, 2.2);
  for (const b of path.bars) {
    if (followed) bar(b.t0, b.t1, b.y, plan.trips ? 10 : 8, colors.mark, 3);
    bar(b.t0, b.t1, b.y, plan.trips ? 10 : 7, followed ? ON_MARK : colors.dust);
  }
  for (const { red, points } of path.lines) if (red) dot(s, { x: X(points[0].t), y: points[0].y }, 'failed', false);

  if (look === 'crowd') return;
  if (followed && !plan.trips) {
    const note = (t0: number, t1: number, y: number, word = '') => {
      if (t1 - t0 > 6) pill(s, (X(t0) + X(t1)) / 2, y, `${word}${Math.round(t1 - t0)} ms`);
    };
    for (const b of path.bars) if (b.done) note(b.t0, b.t1, b.y - 18);
    for (const w of path.waits) if (w.done) note(w.t0, w.t1, w.points.at(-1)!.y - 14, 'waited ');
  }
  if (r.end > t) return;
  const last = r.stretches.at(-1)!;
  const home = rows.get(last.kind === 'go' ? last.to : last.at)!;
  const ms = `${Math.round(r.end - r.start)} ms`;
  const total = r.failed ? 'failed' : narrow ? ms : `${ms} in total`;
  const y = home.y - 14;
  if (followed) return pill(s, X(r.end) - 10, y, total);
  x.font = font(13, 700);
  x.textAlign = 'right';
  x.textBaseline = 'middle';
  x.fillStyle = colors.ink;
  x.fillText(total, X(r.end) + 4, y);
}
