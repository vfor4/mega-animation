import type { Entry, Req, World } from './world';

/** What was true at time t. */
export class Snap {
  constructor(readonly w: World, readonly t: number) {}
  private entry(key: string): [now: Entry | undefined, before: Entry | undefined] {
    const log = this.w.logs.get(key);
    if (!log) return [undefined, undefined];
    let i = log.length - 1;
    while (i > 0 && log[i].t > this.t) i--;
    return [log[i], log[i - 1]];
  }
  v<T = any>(key: string): T { return this.entry(key)[0]?.v as T; }
  was<T = any>(key: string): T { const [a, b] = this.entry(key); return (b ?? a)?.v as T; }
  since(key: string) { return this.t - (this.entry(key)[0]?.t ?? -1); }
  /** How many slots are taken. */
  held(id: string) { let n = 0; for (const r of this.w.reqs) for (const h of r.holds) if (h.at === id && h.t0 <= this.t && this.t < h.t1) n++; return n; }
  waiting(id: string) { let n = 0; for (const r of this.w.reqs) for (const s of r.segs) if (s.k === 'wait' && s.at === id && s.t0 <= this.t && this.t < s.t1) n++; return n; }
  /** Those that ended not long ago. */
  ended(kind: string | null, ms = 250) { return this.w.reqs.filter((r) => r.end !== null && r.end <= this.t && r.end > this.t - ms && (kind ? r.kind === kind : r.root === r && r.shape !== 'check')); }
  /** The share of them that got a real answer. */
  good(kind: string | null, ms = 250) { const all = this.ended(kind, ms); return all.length ? `${Math.round((all.filter((r) => r.result === 'full').length / all.length) * 100)}%` : '–'; }
  time(kind: string | null, ms = 300) { const all = this.ended(kind, ms); return all.length ? `${Math.round(all.reduce((n, r) => n + r.end! - r.t0, 0) / all.length)} ms` : '–'; }
  /** The yellow one, even if it has just ended. */
  hero(): Req | null { let h: Req | null = null; for (const r of this.w.reqs) if (r.hero && r.t0 <= this.t) h = r; return h; }
  heroState(): string | null { const h = this.hero(); let v: string | null = null; for (const s of h?.states ?? []) if (s.t <= this.t) v = s.v; return v; }
}

export const segAt = (r: Req, t: number) => { let i = r.segs.length - 1; while (i >= 0 && r.segs[i].t0 > t) i--; return i; };

/** What the yellow request and its messages are doing, in words. */
export function tell(s: Snap): string {
  const h = s.hero();
  if (!h) return 'is about to start';
  const words = (r: Req) => {
    const g = r.segs[segAt(r, s.t)];
    if (!g || g.t0 > s.t || (r.end !== null && s.t >= r.end)) return null;
    const say = Array.isArray(g.say) ? (s.t - g.t0 > g.say[1] ? g.say[2] : g.say[0]) : g.say;
    return say ? { say, idle: !!g.idle, t: g.t0 } : null;
  };
  const own = words(h);
  if (own && !own.idle) return own.say;
  let best = null as ReturnType<typeof words>;
  for (const r of s.w.reqs) if (r.root === h && r !== h && r.shape !== 'check') { const x = words(r); if (x && !x.idle && (!best || x.t > best.t)) best = x; }
  if (best && !own) return best.say;
  if (own) return own.say;
  if (h.end !== null && s.t >= h.end) return h.done || `was answered in ${Math.round(h.end - h.t0)} ms`;
  return 'is on its way';
}
