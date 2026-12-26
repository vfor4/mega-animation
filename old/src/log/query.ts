import type { Go, Log, PartId, Request, Stretch, Wait } from './types';

/** What is true at time t. Nothing here changes the log. */

export function stretchIndexAt(request: Request, t: number): number {
  if (t < request.start || t >= request.end) return -1;
  let i = request.stretches.length - 1;
  while (i > 0 && request.stretches[i].t0 > t) i--;
  return i;
}

export function stretchAt(request: Request, t: number): Stretch | null {
  return request.stretches[stretchIndexAt(request, t)] ?? null;
}

export interface State {
  value: string;
  /** The value before this one, or the same value if it never changed. */
  before: string;
  since: number;
}

export function stateAt(log: Log, of: string, key: string, t: number): State | null {
  let found: State | null = null;
  for (const c of log.changes) {
    if (c.t > t) break;
    if (c.of !== of || c.key !== key) continue;
    found = { value: c.value, before: found ? found.value : c.value, since: c.t };
  }
  return found;
}

/** The request to mark yellow: the latest one on the list that has started. */
export function followedAt(log: Log, t: number): Request | null {
  let found: Request | null = null;
  for (const r of log.requests) if (r.start <= t && log.follow.includes(r.id)) found = r;
  return found;
}

/** Follows this request from time t on, in place of the one that was followed then. */
export function follow(log: Log, request: Request, t: number) {
  const others = log.requests.filter((r) => log.follow.includes(r.id) && (r.end <= t || r.start > request.end));
  log.follow = [...others.filter((r) => r.end <= t && r.start < request.start), request, ...others.filter((r) => r.start > request.end)].map((r) => r.id);
}

/** Everybody who has stood in line, for each part, in the order they came. */
export function waitsByPart(log: Log): Map<PartId, Wait[]> {
  const waits = new Map<PartId, Wait[]>();
  for (const r of log.requests)
    for (const s of r.stretches) if (s.kind === 'wait') waits.set(s.at, [...(waits.get(s.at) ?? []), s]);
  for (const line of waits.values()) line.sort((a, b) => a.t0 - b.t0);
  return waits;
}

/** Who was already in line when this one came. */
export const ahead = (line: Wait[], wait: Wait) => line.slice(0, line.indexOf(wait)).filter((w) => w.t1 > wait.t0);

export interface RoundTrip {
  topic: string;
  from: PartId;
  to: PartId;
  t0: number;
  t1: number;
}

/** One message out and its answer back, between the same two parts. */
export function roundTrips(request: Request): RoundTrip[] {
  const trips: RoundTrip[] = [];
  let out: Go | null = null;
  for (const s of request.stretches) {
    if (s.kind !== 'go') continue;
    if (s.carries === 'request') out = s;
    else if (out && out.from === s.to && out.to === s.from) {
      trips.push({ topic: out.topic ?? '', from: out.from, to: out.to, t0: out.t0, t1: s.t1 });
      out = null;
    }
  }
  return trips;
}
