import { roadName, type PartId } from '../../log/types';
import type { Point } from '../paint';

export type PartKind = 'browser' | 'users' | 'dns' | 'server' | 'servers' | 'balancer' | 'cache' | 'database' | 'object' | 'slot' | 'service' | 'monolith' | 'queue';

/** `along` runs with the traffic and `across` runs over it, both from 0 to 1. */
export interface MapPart {
  id: PartId;
  kind: PartKind;
  name: string;
  along: number;
  across: number;
  /** How many requests it works on at the same time, for a database. */
  slots?: number;
  /** A database that shows how many writes it has stored. */
  counts?: boolean;
  /** What a big program is made of, from top to bottom. */
  modules?: string[];
  /** A queue with its name above it, because a road leaves below. */
  nameAbove?: boolean;
}

export interface MapRoad {
  a: PartId;
  b: PartId;
  /** The straight end before `b`. A line of waiting requests needs room there. */
  stub?: number;
  /** Or: from here on, as `along`, the road is straight. It then passes the parts in between. */
  straightFrom?: number;
  /** How far from the middle of `a` the road leaves. */
  out?: number;
}

export interface MapPlan {
  parts: MapPart[];
  roads: MapRoad[];
  height: { wide: number; tall: number };
  /** From this width on, the traffic runs left to right. */
  wideFrom: number;
  /** Show how long the followed request has been on its way. */
  clock?: boolean;
  /** Between objects in a program there are no roads, only thin arrows from one object to another that it uses. */
  arrows?: boolean;
}

export interface Place extends MapPart, Point {
  /** Half of the width and half of the height. */
  hw: number;
  hh: number;
  /** Nothing else stands beside it, so its name can. */
  alone: boolean;
}

export interface Road {
  name: string;
  a: PartId;
  b: PartId;
  points: (Point & { d: number })[];
  length: number;
  stub: number;
  /** How far a dot keeps from the middle. */
  lane: number;
}

export interface MapLayout {
  wide: boolean;
  w: number;
  h: number;
  places: Map<PartId, Place>;
  roads: Road[];
  clock: boolean;
  arrows: boolean;
}

const SIZE: Record<PartKind, [hw: number, hh: number]> = {
  browser: [46, 34],
  users: [46, 34],
  dns: [40, 30],
  server: [58, 28],
  servers: [58, 28],
  balancer: [30, 30],
  cache: [30, 22],
  database: [34, 35],
  object: [62, 34],
  slot: [70, 42],
  service: [62, 34],
  monolith: [80, 58],
  queue: [63, 12],
};
const LANE = 4.5; // Dots keep to one side, so requests and answers do not meet.
const STUB = 24;
const SPREAD = 13;
const LABEL = 32; // Room for the name under a part.

const FLEXIBLE: PartKind[] = ['service', 'monolith', 'queue'];

/** Half of the space between a part and its neighbours in the same row, or the side of the map. */
function roomFor({ parts }: MapPlan, part: MapPart, w: number) {
  const gaps = parts.filter((p) => p !== part && p.along === part.along).map((p) => (Math.abs(p.across - part.across) * w) / 2 - 5);
  return Math.min(...gaps, Math.min(part.across, 1 - part.across) * w - 2);
}

/** On wide screens the traffic runs left to right, and on phones top to bottom. */
export function layoutMap(plan: MapPlan, w: number): MapLayout {
  const wide = w >= plan.wideFrom;
  const h = wide ? plan.height.wide : plan.height.tall;
  const places = new Map<PartId, Place>();
  const lerp = (from: number, to: number, k: number) => from + (to - from) * k;
  /** Boxes with their name inside get narrower on phones, so that neighbours do not touch. */
  const size = (part: MapPart): [hw: number, hh: number] => {
    const [hw, hh] = SIZE[part.kind];
    if (wide) return [hw, hh];
    if (part.kind === 'server') return [Math.min(hw, w / 7, roomFor(plan, part, w)), hh];
    if (part.kind === 'queue') return [hh, hw];
    return part.kind === 'service' || part.kind === 'monolith' ? [Math.min(hw, roomFor(plan, part, w)), hh] : [hw, hh];
  };
  for (const part of plan.parts) {
    const [hw, hh] = size(part);
    const beside = plan.parts.filter((p) => p.along === part.along);
    // Parts of different sizes in one row still line up.
    const row = beside.some((p) => FLEXIBLE.includes(p.kind)) ? beside.map(size) : [[hw, hh]];
    const [rw, rh] = [Math.max(...row.map((r) => r[0])), Math.max(...row.map((r) => r[1]))];
    const pad = part.kind === 'users' ? 16 : 6; // Room for the browsers behind the first one.
    const x = wide ? lerp(rw + pad, w - rw - 6, part.along) : part.across * w;
    const y = wide ? part.across * (h - LABEL) : lerp(rh + pad - 2, h - LABEL - rh, part.along);
    places.set(part.id, { ...part, x, y, hw, hh, alone: beside.length === 1 });
  }
  const lane = plan.arrows ? 0 : LANE;
  const roads = plan.roads.map((road): Road => {
    const [a, b] = [places.get(road.a)!, places.get(road.b)!];
    if (a.along === b.along) return { ...across(a, b, wide), lane };
    return { ...join(road, a, b, wide, road.straightFrom && road.straightFrom * (wide ? w : h - LABEL)), lane };
  });
  return { wide, w, h, places, roads, clock: plan.clock ?? false, arrows: plan.arrows ?? false };
}

/** A straight road between two parts that stand next to each other. */
function across(a: Place, b: Place, wide: boolean): Omit<Road, 'lane'> {
  const from = wide ? { x: a.x, y: a.y + a.hh } : { x: a.x + a.hw, y: a.y };
  const to = wide ? { x: b.x, y: b.y - b.hh } : { x: b.x - b.hw, y: b.y };
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { name: roadName(a.id, b.id), a: a.id, b: b.id, points: [{ ...from, d: 0 }, { ...to, d: length }], length, stub: length };
}

function join({ stub = STUB, out }: MapRoad, a: Place, b: Place, wide: boolean, straightFrom?: number): Omit<Road, 'lane'> {
  const at = (along: number, across: number): Point => (wide ? { x: along, y: across } : { x: across, y: along });
  const [a0, ac] = wide ? [a.x + a.hw, a.y] : [a.y + a.hh, a.x];
  const [b0, bc] = wide ? [b.x - b.hw, b.y] : [b.y - b.hh, b.x];
  const from = ac + (out ?? Math.sign(bc - ac) * SPREAD);
  const turn = Math.max(a0 + 10, straightFrom ?? b0 - stub);
  const reach = (turn - a0) / 2;
  const points: Road['points'] = [];
  const add = (p: Point) => {
    const last = points[points.length - 1];
    points.push({ ...p, d: last ? last.d + Math.hypot(p.x - last.x, p.y - last.y) : 0 });
  };
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const u = 1 - t;
    const along = u ** 3 * a0 + 3 * u * u * t * (a0 + reach) + 3 * u * t * t * (turn - reach) + t ** 3 * turn;
    add(at(along, (u ** 3 + 3 * u * u * t) * from + (3 * u * t * t + t ** 3) * bc));
  }
  add(at(b0, bc));
  return { name: roadName(a.id, b.id), a: a.id, b: b.id, points, length: points[points.length - 1].d, stub: b0 - turn };
}

/** The point at distance d along a road. `side` 1 is the way out, -1 the way back, 0 the middle. */
export function pointOn(road: Road, d: number, side: -1 | 0 | 1, lane = road.lane): Point {
  const at = Math.max(0, Math.min(road.length, d));
  let i = 1;
  while (i < road.points.length - 1 && road.points[i].d < at) i++;
  const p = road.points[i - 1];
  const q = road.points[i];
  const len = q.d - p.d || 1;
  const k = (at - p.d) / len;
  return {
    x: p.x + (q.x - p.x) * k - ((q.y - p.y) / len) * lane * side,
    y: p.y + (q.y - p.y) * k + ((q.x - p.x) / len) * lane * side,
  };
}

const SERVER_SLOTS = 4;
export const CELLS = 8; // How many messages a queue shows. The others stand behind the last one.
export const CELL = 15;
export const MODULE = 34; // The height of one part of a big program.
export const slotsOf = (place: Place) => (place.kind === 'server' ? SERVER_SLOTS : place.kind === 'database' ? (place.slots ?? 2) : 0);

/** Where a request stands inside a part. */
export function bay(place: Place, slot: number | null): Point {
  const { x, y, kind } = place;
  const i = slot ?? 0;
  if (kind === 'server') return { x: x + (i - (SERVER_SLOTS - 1) / 2) * Math.min(20, place.hw / 2.6), y: y - 7 };
  if (kind === 'service') return { x: x + i * 19, y: y - 17 };
  if (kind === 'monolith') return { x: x - place.hw + 18, y: y + (i - ((place.modules?.length ?? 1) - 1) / 2) * MODULE };
  if (kind === 'queue') {
    // The first in line stands next to the way out.
    const ahead = ((CELLS - 1) / 2 - Math.min(i, CELLS - 1)) * CELL;
    return place.hw > place.hh ? { x: x + ahead, y } : { x, y: y + ahead };
  }
  if (kind === 'database' && !slotsOf(place)) return { x, y: y - 4 };
  if (kind === 'database') return { x: x + (i - (slotsOf(place) - 1) / 2) * 22, y: y + (place.counts ? -4 : 6) };
  if (kind === 'object') return { x, y: y - 17 };
  if (kind === 'servers') return { x, y: y - 10 };
  if (kind === 'browser' || kind === 'users') return { x, y: y + 8 };
  return { x, y };
}
