import type { Log, Stretch } from './types';

const startsAt = (s: Stretch) => (s.kind === 'go' ? s.from : s.at);
const endsAt = (s: Stretch) => (s.kind === 'go' ? s.to : s.at);

/** Finds what cannot be true in a log. An empty list means the log is sound. */
export function findProblems(log: Log): string[] {
  const problems: string[] = [];
  const slots = new Map<string, { t0: number; t1: number; id: number }[]>();

  for (const r of log.requests) {
    const first = r.stretches[0];
    const last = r.stretches[r.stretches.length - 1];
    if (!first) {
      problems.push(`request ${r.id} has no stretches`);
      continue;
    }
    if (first.t0 !== r.start) problems.push(`request ${r.id} starts before its first stretch`);
    if (r.end !== Infinity && last.t1 !== r.end) problems.push(`request ${r.id} does not end with its last stretch`);
    r.stretches.forEach((s, i) => {
      if (s.t1 <= s.t0) problems.push(`request ${r.id} has a stretch with no length at ${s.t0}`);
      const next = r.stretches[i + 1];
      if (next && next.t0 !== s.t1) problems.push(`request ${r.id} has a gap at ${s.t1}`);
      if (next && startsAt(next) !== endsAt(s)) problems.push(`request ${r.id} jumps at ${s.t1}`);
    });
    // A held slot covers the work done in it, so a request counts once for each slot.
    const spans = [
      ...r.holds,
      ...r.stretches.flatMap((s) =>
        s.kind === 'work' && s.slot !== null && !r.holds.some((h) => h.at === s.at && h.slot === s.slot && h.t0 <= s.t0 && h.t1 >= s.t1) ? [s] : [],
      ),
    ];
    for (const s of spans) {
      const key = `${s.at}/${s.slot}`;
      slots.set(key, [...(slots.get(key) ?? []), { t0: s.t0, t1: s.t1, id: r.id }]);
    }
  }

  for (const [slot, spans] of slots) {
    spans.sort((a, b) => a.t0 - b.t0);
    spans.forEach((s, i) => {
      const next = spans[i + 1];
      if (next && next.t0 < s.t1) problems.push(`requests ${s.id} and ${next.id} share slot ${slot} at ${next.t0}`);
    });
  }

  log.changes.forEach((c, i) => {
    if (i && log.changes[i - 1].t > c.t) problems.push(`change of ${c.of} at ${c.t} is out of order`);
  });
  return problems;
}

/** Finds waiting without a reason, and work in a part that is down. `slots` says how many each part has. */
export function findTrafficProblems(log: Log, slots: Record<string, number>): string[] {
  const problems: string[] = [];
  const busy = log.requests.flatMap((r) => [
    ...r.holds,
    ...r.stretches.flatMap((s) => (s.kind === 'work' && s.slot !== null ? [{ at: s.at, slot: s.slot, t0: s.t0, t1: s.t1 }] : [])),
  ]);
  for (const r of log.requests) {
    for (const w of r.stretches) {
      if (w.kind !== 'wait' || w.t0 < log.start) continue;
      const until = Math.min(w.t1, log.end);
      for (let slot = 0; slot < slots[w.at]; slot++) {
        // Walk through the time in line. Somebody must be in this slot all along.
        let covered = w.t0;
        for (const b of busy.filter((b) => b.at === w.at && b.slot === slot).sort((a, b) => a.t0 - b.t0))
          if (b.t0 <= covered && b.t1 > covered) covered = b.t1;
        if (covered < until) problems.push(`request ${r.id} waits at ${w.at} while slot ${slot} is free at ${covered}`);
      }
    }
  }
  const health = log.changes.filter((c) => c.key === 'health');
  for (const [i, c] of health.entries()) {
    if (c.value !== 'down') continue;
    const up = health.slice(i + 1).find((d) => d.of === c.of)?.t ?? log.end;
    for (const b of busy) if (b.at === c.of && b.t0 < up && Math.min(b.t1, log.end) > c.t) problems.push(`${c.of} works at ${b.t0} but is down`);
  }
  return problems;
}
