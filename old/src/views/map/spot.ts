import { ahead, stretchIndexAt, waitsByPart } from '../../log/query';
import type { Log, PartId, Request, Stretch, Wait } from '../../log/types';
import { ease, mix, type Point } from '../paint';
import { bay, pointOn, type MapLayout, type Road } from './layout';

export const LEAVE = 0.12; // The share of a trip used to get from a slot to the road.
const SETTLE = 4; // How long it takes to move from the road into a slot, in ms.
const MOVE_UP = 5; // How long it takes a line to close a gap, in ms.
const SPACE = 12; // Between two requests in a line.
const NOSE = 10; // Between the first in line and the part.

export interface Spot extends Point {
  stretch: Stretch;
  /** 1 on a road, 0 inside a part. */
  onRoad: number;
}

/** Finds where requests are on the map at time t. */
export function spotter(log: Log, map: MapLayout) {
  const waits = waitsByPart(log);

  /** 1 while somebody stands in line, and then down to 0 while the others move up. */
  const present = (w: Wait, t: number) => (t < w.t1 ? 1 : 1 - ease((t - w.t1) / MOVE_UP));

  /** How much of a road is taken by the line at its end. */
  const lineLength = (road: Road, t: number) => {
    let n = 0;
    for (const w of waits.get(road.b) ?? []) if (w.t0 <= t && t < w.t1 + MOVE_UP) n += present(w, t);
    return n ? NOSE * Math.min(1, n) + n * spaceIn(road, n) : 0;
  };
  // The road into a database is short, so a long line there stands closer together.
  const spaceIn = (road: Road, n: number) => (map.places.get(road.b)!.kind === 'database' ? Math.min(SPACE, (road.stub + 24) / Math.max(1, n)) : SPACE);
  const lineCount = (road: Road, t: number) => (waits.get(road.b) ?? []).reduce((n, w) => n + (w.t0 <= t && t < w.t1 + MOVE_UP ? present(w, t) : 0), 0);

  const roadOut = (from: PartId, to: PartId) => map.roads.find((r) => r.a === from && r.b === to);

  const travel = (from: PartId, to: PartId, share: number, t: number, skipped = 0): Point => {
    const out = roadOut(from, to);
    if (out) return pointOn(out, Math.min(out.length * share, out.length - lineLength(out, t)), 1);
    const back = roadOut(to, from);
    if (!back) throw new Error(`There is no road between ${from} and ${to}`);
    return pointOn(back, (back.length - skipped) * (1 - share), -1);
  };

  const inLine = (r: Request, i: number, t: number): Point => {
    const w = r.stretches[i] as Wait;
    const came = r.stretches[i - 1];
    const road = came?.kind === 'go' ? roadOut(came.from, w.at) : undefined;
    if (!road) throw new Error(`Request ${r.id} waits at ${w.at} without coming by road`);
    const before = ahead(waits.get(w.at)!, w).reduce((n, other) => n + present(other, t), 0);
    const nose = NOSE * Math.max(Math.min(1, before), ease((t - w.t0) / SETTLE));
    return pointOn(road, road.length - nose - before * spaceIn(road, lineCount(road, t)), 1);
  };

  const endOf = (r: Request, i: number): Point => {
    const s = r.stretches[i];
    if (s.kind === 'wait') return inLine(r, i, s.t1);
    return s.kind === 'work' ? bay(map.places.get(s.at)!, s.slot) : travel(s.from, s.to, 1, s.t1);
  };

  return (r: Request, t: number): Spot | null => {
    const i = stretchIndexAt(r, t);
    const s = r.stretches[i];
    if (!s || t >= s.t1) return null;
    const before = i ? endOf(r, i - 1) : null;
    if (s.kind === 'wait') return { ...inLine(r, i, t), stretch: s, onRoad: 1 };
    if (s.kind === 'work') {
      const slot = bay(map.places.get(s.at)!, s.slot);
      const k = before ? ease((t - s.t0) / Math.min(SETTLE, (s.planned ?? s.t1) - s.t0)) : 1;
      return { ...mix(before ?? slot, slot, k), stretch: s, onRoad: 1 - k };
    }
    const u = (t - s.t0) / (s.t1 - s.t0);
    // Somebody who is turned away goes back from the end of the line.
    const came = r.stretches[i - 1];
    const wayIn = s.carries === 'failed' && came?.kind === 'go' ? roadOut(came.from, came.to) : undefined;
    const skipped = wayIn && came.kind === 'go' && came.from === s.to ? lineLength(wayIn, s.t0) : 0;
    if (before && u < LEAVE) {
      const k = ease(u / LEAVE);
      return { ...mix(before, travel(s.from, s.to, 0, t, skipped), k), stretch: s, onRoad: k };
    }
    return { ...travel(s.from, s.to, before ? (u - LEAVE) / (1 - LEAVE) : u, t, skipped), stretch: s, onRoad: 1 };
  };
}
