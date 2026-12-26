import { segAt, type Snap } from '../engine/snap';
import type { Req, Seg } from '../engine/world';
import { dot, ease, font, line, mix, pill, write, type Point, type Surface } from './paint';

type At = [across: number, y: number];
/** The value of a key decides if something is there. It grows and shrinks when that changes. */
type When = [key: string, ...values: unknown[]];

export interface NodePlan {
  id: string;
  /** panel: a box with slots. switch: a circuit breaker. dial: a load balancer. */
  kind: 'people' | 'browser' | 'panel' | 'database' | 'queue' | 'switch' | 'dial';
  name: string;
  /** Where its middle is: a share of the width, and pixels from the top. */
  wide: At;
  tall: At;
  slots?: number;
  cols?: number;
  /** Lines of text inside the box. They keep their place, so return as many as `rows` says. */
  text?: (s: Snap) => string[];
  rows?: number;
  hw?: number;
  /** Something is wrong here: the box and its name turn red. */
  bad?: (s: Snap) => string | false | undefined;
  /** A line under the name. */
  note?: (s: Snap) => string | undefined;
  when?: When;
  /** Where the name goes on a wide and on a tall map. */
  label?: [wide: Side, tall: Side];
  /** switch and dial: what they show. */
  state?: (s: Snap) => any;
  /** Slots that are there only for some values. */
  count?: (s: Snap) => number;
}
type Side = 'below' | 'above' | 'left' | 'right';

export interface RoadPlan {
  a: string;
  b: string;
  /** How far from the middle of `a` it leaves, on a wide and on a tall map. */
  out?: [number, number];
  stub?: number;
  when?: When;
  /** Nobody gets through: only a dotted line. */
  cut?: (s: Snap) => boolean;
  /** An open connection is a line on the road, and a lock says that nobody can read along. */
  link?: (s: Snap) => 'none' | 'known' | 'open' | 'safe';
  /** A thin road for small questions between machines. */
  thin?: boolean;
}

type Pad = [top: number, right: number, bottom: number, left: number];
/** A frame around parts that belong together. */
export interface HousePlan { name: string; around: string[]; pad: [wide: Pad, tall: Pad]; when?: When }

export interface MapPlan {
  label: string;
  height: [wide: number, tall: number];
  nodes: NodePlan[];
  roads: RoadPlan[];
  house?: HousePlan[];
  /** What the yellow label says. The time since it started, if this is left out. */
  pill?: (r: Req, s: Snap) => string;
}

interface Place extends NodePlan { x: number; y: number; hw: number; hh: number; m: number; c: number; hm: number; hc: number }
interface Road extends RoadPlan { p: (Point & { d: number })[]; L: number }
export interface MapLayout { wide: boolean; w: number; h: number; n: Map<string, Place>; e: Road[]; plan: MapPlan; houses: (HousePlan & { x: number; y: number; w: number; h: number })[] }

const OFF = 4.5; // Dots keep to one side, so that requests and answers do not meet.
const GAP = 12; // Between two in a line.
const NOSE = 10; // Between the first in line and the box.
const CELL = 22;
const APPEAR = 14;
const COLS = 7; // How many messages a queue shows.

const cells = (n: NodePlan) => { const k = n.slots ?? 0; const cols = n.cols ?? (k === 4 ? 2 : Math.min(3, k)); return { cols, rows: cols ? Math.ceil(k / cols) : 0 }; };

function sizeOf(n: NodePlan): [number, number] {
  if (n.kind === 'people') return [24, 24];
  if (n.kind === 'browser') return [46, 36];
  if (n.kind === 'switch') return [58, 42];
  if (n.kind === 'dial') return [30, 30];
  if (n.kind === 'queue') return [COLS * 8 + 5, 13];
  const { cols, rows } = cells(n);
  const text = (n.rows ?? 0) * 17;
  return [n.hw ?? Math.max(n.kind === 'database' ? 38 : 30, cols * 11 + 13), (rows * CELL + text) / 2 + (n.kind === 'database' ? 16 : 12)];
}

export function layoutMap(plan: MapPlan, w: number): MapLayout {
  const wide = w >= 720;
  const h = plan.height[wide ? 0 : 1];
  const n = new Map<string, Place>();
  for (const node of plan.nodes) {
    const [hw, hh] = sizeOf(node);
    const [fx, y] = wide ? node.wide : node.tall;
    const x = Math.max(hw + 2, Math.min(w - hw - 2, fx * w));
    n.set(node.id, { ...node, x, y, hw, hh, m: wide ? x : y, c: wide ? y : x, hm: wide ? hw : hh, hc: wide ? hh : hw });
  }
  const e = plan.roads.map((r) => road(r, n.get(r.a)!, n.get(r.b)!, wide));
  const houses = (plan.house ?? []).map((o) => {
    const all = o.around.map((id) => n.get(id)!);
    const [t, r, b, l] = o.pad[wide ? 0 : 1];
    const x0 = Math.max(2, Math.min(...all.map((p) => p.x - p.hw)) - l);
    const y0 = Math.min(...all.map((p) => p.y - p.hh)) - t;
    return { ...o, x: x0, y: y0, w: Math.min(w - 2, Math.max(...all.map((p) => p.x + p.hw)) + r) - x0, h: Math.max(...all.map((p) => p.y + p.hh)) + b - y0 };
  });
  return { wide, w, h, n, e, plan, houses };
}

function road(plan: RoadPlan, A: Place, B: Place, wide: boolean): Road {
  const P = (m: number, c: number): Point => (wide ? { x: m, y: c } : { x: c, y: m });
  const pts: Point[] = [];
  if (Math.abs(A.m - B.m) < A.hm + B.hm + 8) {
    // They stand side by side.
    const dir = Math.sign(B.c - A.c) || 1;
    const m = (A.m + B.m) / 2;
    pts.push(P(m, A.c + dir * A.hc), P(m, B.c - dir * B.hc));
  } else {
    const dir = B.m > A.m ? 1 : -1;
    const out = plan.out ? plan.out[wide ? 0 : 1] : 0;
    const m0 = A.m + dir * A.hm;
    const m3 = B.m - dir * B.hm;
    const room = Math.abs(m3 - m0);
    const m2 = m3 - dir * Math.min(plan.stub ?? 12, room * 0.6);
    const k = (m2 - m0) / 2;
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const v = 1 - t;
      pts.push(P(v ** 3 * m0 + 3 * v * v * t * (m0 + k) + 3 * v * t * t * (m2 - k) + t ** 3 * m2, (v ** 3 + 3 * v * v * t) * (A.c + out) + (3 * v * t * t + t ** 3) * B.c));
    }
    pts.push(P(m3, B.c));
  }
  let d = 0;
  const p = pts.map((q, i) => ({ ...q, d: (d += i ? Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0) }));
  return { ...plan, p, L: d };
}

function along(e: Road, d: number, dir: number, off = OFF): Point {
  d = Math.max(0, Math.min(e.L, d));
  let i = 1;
  while (i < e.p.length - 1 && e.p[i].d < d) i++;
  const a = e.p[i - 1];
  const b = e.p[i];
  const l = b.d - a.d || 1;
  const k = (d - a.d) / l;
  return { x: a.x + (b.x - a.x) * k - ((b.y - a.y) / l) * off * dir, y: a.y + (b.y - a.y) * k + ((b.x - a.x) / l) * off * dir };
}

function bay(map: MapLayout, id: string, slot: number): Point {
  const p = map.n.get(id)!;
  const { cols, rows } = cells(p);
  if (p.kind === 'queue') return { x: p.x + ((COLS - 1) / 2 - Math.min(slot, COLS - 1)) * 16, y: p.y };
  if (!cols) return { x: p.x, y: p.kind === 'browser' ? p.y + 9 : p.y - p.hh + 4 };
  const top = p.y - ((p.rows ?? 0) * 17) / 2 + (p.kind === 'database' ? 5 : 0);
  return { x: p.x + ((slot % cols) - (cols - 1) / 2) * CELL, y: top + (Math.floor(slot / cols) - (rows - 1) / 2) * CELL };
}

/** 1 while it is there, 0 while it is not, and in between while it appears. */
export function there(s: Snap, when?: When): number {
  if (!when) return 1;
  const [key, ...values] = when;
  const now = values.includes(s.v(key));
  if (now === values.includes(s.was(key))) return now ? 1 : 0;
  const k = ease(s.since(key) / APPEAR);
  return now ? k : 1 - k;
}

/* ---------- where a request is ---------- */
const stay = (g: Seg, t: number) => (t < g.t1 ? 1 : 1 - ease((t - g.t1) / 5));

function spotter(map: MapLayout, s: Snap) {
  const { t } = s;
  const find = (a: string, b: string) => map.e.find((e) => e.a === a && e.b === b);
  const into = (at: string, r?: Req, j = 0) => { const g = r?.segs[j - 1]; return (g?.k === 'go' && (find(g.a!, at) ?? null)) || map.e.find((e) => e.b === at)!; };
  const lines = new Map<string, number>();
  for (const r of s.w.reqs) r.segs.forEach((g) => { if (g.k === 'wait' && !g.inside && g.t0 <= t && t < g.t1 + 5) lines.set(g.at!, (lines.get(g.at!) ?? 0) + stay(g, t)); });
  const queue = (at: string) => map.n.get(at)!.kind === 'queue';
  /** A long line on a short road stands closer together. */
  const gap = (e: Road, n: number) => Math.min(GAP, Math.max(3, (e.L - NOSE - 14) / Math.max(1, n)));

  const inLine = (r: Req, j: number, t: number): Point => {
    const g = r.segs[j];
    let k = 0;
    for (const o of g.ahead ?? []) k += stay(o, t);
    if (g.inside && !queue(g.at!)) return bay(map, g.at!, Math.min(Math.round(k), (map.n.get(g.at!)!.slots ?? 1) - 1));
    if (queue(g.at!)) { const a = bay(map, g.at!, Math.floor(k)); return mix(a, bay(map, g.at!, Math.floor(k) + 1), k % 1); }
    const e = into(g.at!, r, j);
    return along(e, e.L - (k ? NOSE + k * gap(e, lines.get(g.at!) ?? 0) : NOSE * ease((t - g.t0) / 4)), 1);
  };
  const inside = (r: Req, j: number): Point | null => {
    const g = r.segs[j];
    if (!g) return null;
    if (g.k === 'stay') return bay(map, g.at!, g.slot!);
    if (g.k === 'wait') return inLine(r, j, g.t1);
    const f = find(g.a!, g.b!);
    return f ? along(f, f.L, 1) : along(find(g.b!, g.a!)!, 0, -1);
  };
  return (r: Req): (Point & { road: number; g: Seg }) | null => {
    const i = segAt(r, t);
    const g = r.segs[i];
    if (!g || t >= g.t1) return null;
    let p: Point;
    let onRoad = 1;
    if (g.k === 'go') {
      const f = find(g.a!, g.b!);
      const e = f ?? find(g.b!, g.a!);
      if (!e) throw new Error(`No road between ${g.a} and ${g.b}`);
      const u = (t - g.t0) / (g.t1 - g.t0);
      const from = inside(r, i - 1);
      const lead = !from || g.skip || r.segs[i - 1].k === 'go' ? 0 : 0.15;
      const n = lines.get(g.b!) ?? 0;
      const stop = f && n && !queue(g.b!) ? NOSE * Math.min(1, n) + n * gap(f, n) : 0;
      const cut = g.skip ? NOSE + g.skip * gap(e, g.skip) : 0;
      const on = (v: number) => (f ? along(e, Math.min(e.L * v, e.L - stop), 1) : along(e, (e.L - cut) * (1 - v), -1));
      if (u < lead) { onRoad = ease(u / lead); p = mix(from!, on(0), onRoad); } else p = on((u - lead) / (1 - lead));
    } else if (g.k === 'wait') { p = inLine(r, i, t); onRoad = g.inside ? 0 : 1; }
    else {
      const b = bay(map, g.at!, g.slot!);
      const k = ease((t - g.t0) / Math.min(4, g.t1 - g.t0));
      const from = g.snap ? null : inside(r, i - 1);
      p = from ? mix(from, b, k) : b;
      onRoad = 1 - k;
    }
    return { ...p, road: onRoad, g };
  };
}

/* ---------- drawing ---------- */
const TILT: Record<string, number> = { off: 0, closed: 0, open: -0.62, half: -0.27 };

export function drawMap(o: Surface, map: MapLayout, s: Snap): { r: Req; x: number; y: number }[] {
  const { x, c } = o;
  const { t } = s;
  x.clearRect(0, 0, o.w, o.h);
  x.lineCap = 'round';
  x.lineJoin = 'round';

  const outer = new Path2D();
  outer.rect(0, 0, o.w, o.h);
  const inner = new Path2D();
  const houses = map.houses.map((h) => ({ h, k: there(s, h.when) })).filter((a) => a.k > 0);
  for (const { h } of houses) for (const p of [outer, inner]) p.roundRect(h.x, h.y, h.w, h.h, 14);
  for (const { k } of houses) { x.globalAlpha = k; x.fillStyle = c.paper; x.fill(inner); x.globalAlpha = 1; }
  /** A road goes through a switch, also when the switch is not there yet. */
  const end = (id: string) => { const p = map.n.get(id)!; return p.kind === 'switch' ? 1 : there(s, p.when); };
  const seen = (e: Road) => Math.min(there(s, e.when), end(e.a), end(e.b));
  const roads = (color: string) => { for (const e of map.e) { x.globalAlpha = seen(e); if (x.globalAlpha > 0) drawRoad(o, e, s, color); }
    x.globalAlpha = 1;
    for (const p of map.n.values()) if (p.kind === 'switch' && there(s, p.when) < 1) {
      x.strokeStyle = color;
      x.lineWidth = 19;
      line(x, [map.e.find((e) => e.b === p.id)!.p.at(-1)!, map.e.find((e) => e.a === p.id)!.p[0]]);
    }
  };
  if (houses.length) {
    for (const [clip, color] of [[outer, c.road], [inner, c.lane]] as const) { x.save(); x.clip(clip, clip === outer ? 'evenodd' : 'nonzero'); roads(color); x.restore(); }
    for (const { h, k } of houses) { x.globalAlpha = k; x.strokeStyle = c.ink; x.lineWidth = 2; x.beginPath(); x.roundRect(h.x, h.y, h.w, h.h, 14); x.stroke(); write(o, h.name, h.x + 16, h.y + 22, 15, 800, c.ink); }
    x.globalAlpha = 1;
  } else roads(c.road);
  for (const e of map.e) if (e.link && seen(e) > 0) drawLink(o, e, e.link(s));

  const held = new Map<string, Req>();
  const arcs = new Map<string, number>();
  for (const r of s.w.reqs) {
    for (const h of r.holds) if (h.t0 <= t && t < h.t1) held.set(`${h.at}/${h.slot}`, r);
    for (const a of r.timers) if (a.t0 <= t && t < a.t1 && t - a.t0 > 34) arcs.set(`${a.at}/${a.slot}`, (t - a.t0) / a.ms);
  }
  for (const p of map.n.values()) {
    const k = there(s, p.when);
    if (k <= 0) continue;
    x.save();
    x.translate(p.x, p.y);
    x.scale(k, k);
    drawNode(o, map, p, s, held, arcs);
    x.restore();
  }

  const spot = spotter(map, s);
  const drawn: { r: Req; x: number; y: number }[] = [];
  const heroes: [Req, NonNullable<ReturnType<typeof spot>>][] = [];
  for (const r of s.w.reqs) {
    if (r.t0 > t || (r.end !== null && r.end <= t)) continue;
    const p = spot(r);
    if (!p) continue;
    if (r.shape !== 'check' && r.root.follow) drawn.push({ r, ...p });
    if (r.root.hero && r.shape !== 'check') heroes.push([r, p]);
    else dot(o, p, p.g.look, false, r.shape);
  }
  // Those that only wait for others stay small, so that there is one thing to look at.
  heroes.sort((a, b) => Number(b[1].g.idle ?? 0) - Number(a[1].g.idle ?? 0));
  for (const [r, p] of heroes) dot(o, p, p.g.look, true, r.shape);
  const lead = heroes.find(([r]) => r.root === r) ?? heroes.at(-1);
  if (lead) {
    const [r, p] = lead;
    const k = map.wide ? 0 : p.road;
    pill(o, p.x + 38 * k, p.y - 24 * (1 - k), map.plan.pill?.(r.root, s) ?? `${Math.round(t - r.root.t0)} ms`);
  }
  return drawn;
}

function drawRoad({ x, c }: Surface, e: Road, s: Snap, color: string) {
  const link = e.link?.(s);
  const cut = e.cut?.(s) || link === 'none';
  x.strokeStyle = cut ? c.line : color;
  x.lineWidth = cut ? 3 : e.thin ? 9 : 19;
  x.setLineDash(cut ? [2, 9] : []);
  line(x, e.p);
  x.setLineDash([]);
}

function drawLink({ x, c }: Surface, e: Road, link: string) {
  if (link !== 'open' && link !== 'safe') return;
  x.strokeStyle = c.dust;
  x.lineWidth = 2;
  line(x, e.p);
  if (link !== 'safe') return;
  const p = along(e, e.L / 2, -1, 28);
  x.strokeStyle = x.fillStyle = c.ink;
  x.beginPath();
  x.arc(p.x, p.y - 2, 4.5, Math.PI, 0);
  x.stroke();
  x.beginPath();
  x.roundRect(p.x - 7.5, p.y - 2, 15, 11, 2);
  x.fill();
}

function drawNode(o: Surface, map: MapLayout, p: Place, s: Snap, held: Map<string, Req>, arcs: Map<string, number>) {
  const { x, c } = o;
  const { hw, hh } = p;
  const trouble = p.bad?.(s);
  const edge = trouble ? c.stop : c.ink;
  const box = (r = 7, color = edge) => { x.fillStyle = c.paper; x.strokeStyle = color; x.lineWidth = 2; x.beginPath(); x.roundRect(-hw, -hh, hw * 2, hh * 2, r); x.fill(); x.stroke(); };

  if (p.kind === 'people') {
    const one = (dx: number, k: number, color: string) => {
      x.fillStyle = color;
      x.beginPath();
      x.arc(dx, -9 * k + (1 - k) * 10, 7 * k, 0, 7);
      x.fill();
      x.beginPath();
      x.moveTo(dx - 13 * k, 16);
      x.quadraticCurveTo(dx - 13 * k, 2, dx, 2);
      x.quadraticCurveTo(dx + 13 * k, 2, dx + 13 * k, 16);
      x.fill();
    };
    one(-15, 0.8, c.dust);
    one(15, 0.8, c.dust);
    one(0, 1, c.ink);
  } else if (p.kind === 'browser') {
    box(8);
    x.fillStyle = c.line;
    for (const i of [0, 1, 2]) { x.beginPath(); x.arc(-hw + 11 + i * 9, -hh + 9, 2.5, 0, 7); x.fill(); }
    x.strokeStyle = c.line;
    x.lineWidth = 1.5;
    line(x, [{ x: -hw, y: -hh + 18 }, { x: hw, y: -hh + 18 }]);
  } else if (p.kind === 'switch') drawSwitch(o, map, p, s);
  else if (p.kind === 'dial') {
    box(12);
    const order = map.e.filter((e) => e.a === p.id).map((e) => map.n.get(e.b)!).sort((a, b) => a.c - b.c).map((n) => n.id);
    const step = (id: string) => (order.includes(id) ? order.indexOf(id) - (order.length - 1) / 2 : 0) * 13;
    const at = (m: number, k: number) => (map.wide ? { x: m, y: k } : { x: k, y: m });
    const { v, was, since } = p.state!(s);
    x.fillStyle = c.line;
    for (const id of order) { const q = at(21, step(id)); x.beginPath(); x.arc(q.x, q.y, 3.5, 0, 7); x.fill(); }
    x.strokeStyle = x.fillStyle = c.ink;
    x.lineWidth = 4;
    const from = at(-15, 0);
    line(x, [from, at(19, step(was) + (step(v) - step(was)) * ease(since / 4))]);
    x.beginPath();
    x.arc(from.x, from.y, 6, 0, 7);
    x.fill();
  } else if (p.kind === 'database') {
    const top = 8;
    x.fillStyle = c.paper;
    x.strokeStyle = edge;
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(-hw, -hh + top);
    x.lineTo(-hw, hh - top);
    x.ellipse(0, hh - top, hw, top, 0, Math.PI, 0, true);
    x.lineTo(hw, -hh + top);
    x.ellipse(0, -hh + top, hw, top, 0, 0, Math.PI, true);
    x.fill();
    x.stroke();
    x.beginPath();
    x.ellipse(0, -hh + top, hw, top, 0, 0, Math.PI);
    x.stroke();
  } else if (p.kind === 'queue') {
    box(6);
    x.strokeStyle = c.line;
    x.lineWidth = 1.5;
    for (let i = 0; i < COLS; i++) { const b = bay(map, p.id, i); x.beginPath(); x.roundRect(b.x - p.x - 6.5, -6.5, 13, 13, 2); x.stroke(); }
  } else box();

  const shown = p.count?.(s) ?? p.slots ?? 0;
  for (let i = 0; i < shown; i++) {
    const b = bay(map, p.id, i);
    const [bx, by] = [b.x - p.x, b.y - p.y];
    const key = `${p.id}/${i}`;
    x.fillStyle = held.has(key) ? c.soft : c.paper;
    x.strokeStyle = c.line;
    x.lineWidth = 1.5;
    x.beginPath();
    x.roundRect(bx - 8, by - 8, 16, 16, 4);
    x.fill();
    x.stroke();
    const arc = arcs.get(key);
    if (arc) { x.strokeStyle = c.ink; x.lineWidth = 2.5; x.lineCap = 'butt'; x.beginPath(); x.arc(bx, by, 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, arc)); x.stroke(); x.lineCap = 'round'; }
  }
  if (p.text) p.text(s).forEach((text, i) => {
    const first = i === 0 && !(p.slots ?? 0);
    x.font = font(first ? 14 : 13, first ? 800 : 600);
    const width = x.measureText(text).width;
    write(o, text, 0, hh - (p.kind === 'database' ? 11 : 10) - 17 * ((p.rows ?? 1) - 1 - i) - 3, Math.min(first ? 14 : 13, ((first ? 14 : 13) * (hw * 2 - 8)) / width), first ? 800 : 600, first ? c.ink : c.slate, 'center');
  });

  if (p.kind === 'switch') return;
  const side = p.label?.[map.wide ? 0 : 1] ?? (p.kind === 'people' && !map.wide ? 'right' : 'below');
  const note = p.note?.(s);
  const name = trouble && trouble !== p.name ? (trouble.startsWith('=') ? trouble.slice(1) : `${p.name} ${trouble}`) : p.name;
  const wideName = [name, note ?? ''].reduce((a, b) => (a.length > b.length ? a : b));
  x.font = font(14, 700);
  const half = x.measureText(wideName).width / 2;
  // A long name near the side of the map moves inwards.
  const shift = side === 'below' || side === 'above' ? Math.max(0, half + 1 - p.x) + Math.min(0, o.w - 1 - p.x - half) : 0;
  const nx = side === 'left' ? -hw - 9 : side === 'right' ? hw + 10 : shift;
  const ny = side === 'below' ? hh + (p.kind === 'people' ? 11 : 15) : side === 'above' ? -hh - (note ? 30 : 13) : note ? -8 : 0;
  const align = side === 'left' ? 'right' : side === 'right' ? 'left' : 'center';
  write(o, name, nx, ny, 14, 700, trouble ? c.stop : c.ink, align);
  if (note) write(o, note, nx, ny + 17, 13, 600, c.slate, align);
}

/** The circuit breaker: a switch, and under it what it remembers or how long it waits. */
function drawSwitch(o: Surface, map: MapLayout, p: Place, s: Snap) {
  const { x, c } = o;
  const { hw, hh } = p;
  const B = p.state!(s) as { v: string; was: string; since: number; outs: boolean[]; size: number; left: number; total: number; sub: string; word: string };
  const red = B.v === 'open';
  const tilt = TILT[B.was] + (TILT[B.v] - TILT[B.was]) * ease(B.since / 5);
  x.fillStyle = c.paper;
  x.strokeStyle = red ? c.stop : c.ink;
  x.lineWidth = 2.5;
  x.beginPath();
  x.roundRect(-hw, -hh, hw * 2, hh * 2, 9);
  x.fill();
  x.stroke();
  const y = map.wide ? 0 : -2;
  x.strokeStyle = c.ink;
  x.lineWidth = 4;
  if (map.wide) { line(x, [{ x: -hw, y: 0 }, { x: -32, y: 0 }]); line(x, [{ x: 32, y: 0 }, { x: hw, y: 0 }]); }
  x.strokeStyle = red ? c.stop : c.ink;
  x.setLineDash(B.v === 'half' ? [7, 9] : []);
  line(x, [{ x: -32, y }, { x: -32 + 64 * Math.cos(tilt), y: y + 64 * Math.sin(tilt) }]);
  x.setLineDash([]);
  x.fillStyle = c.ink;
  for (const a of [-32, 32]) { x.beginPath(); x.arc(a, y, 5, 0, 7); x.fill(); }
  if (red) { x.fillStyle = c.soft; x.fillRect(-40, 21, 80, 7); x.fillStyle = c.stop; x.fillRect(-40, 21, 80 * (1 - B.left / B.total), 7); }
  else for (let i = 0; i < B.size; i++) {
    const q = { x: (i - (B.size - 1) / 2) * 15, y: 25 };
    if (B.outs[i] !== undefined) dot(o, q, B.outs[i] ? 'full' : 'fail', false);
    else { x.strokeStyle = c.line; x.lineWidth = 1.5; x.beginPath(); x.arc(q.x, q.y, 4, 0, 7); x.stroke(); }
  }
  const color = red ? c.stop : c.ink;
  if (map.wide) { write(o, p.name, 0, -56, 14, 700, c.ink, 'center'); write(o, B.word, 0, 58, 16, 800, color, 'center'); write(o, B.sub, 0, 78, 13, 600, c.slate, 'center'); }
  else { p.name.split(' ').forEach((part, i) => write(o, part, -hw - 9, -28 + i * 17, 13, 700, c.ink, 'right')); write(o, B.word, -16, hh + 18, 16, 800, color, 'right'); write(o, B.sub, -16, hh + 38, 13, 600, c.slate, 'right'); }
}
