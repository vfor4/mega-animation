/** Something on its way, from t0 to t1. */
export interface Timed { t0: number; t1: number }
export interface Spot { x: number; y: number; w: number; h: number }
/** Every value that a fact had, and since when. */
export type History<Facts> = { [K in keyof Facts]?: { t: number; v: Facts[K] }[] };
/** What somebody says or does right now. The colour is a name, like "fail". */
export interface Remark { s: string; color?: string }

/** Things on their way must not cover each other at these widths. */
export const CHECKED_WIDTHS = [328, 358, 662, 984];

/** The script of a story: things that move, and facts that change over time. `spots` says where a thing is, once for each width. */
export function makeScript<Thing extends Timed, Facts>(spots: ((thing: Thing, s: number) => Spot)[] = []) {
  const flights: Thing[] = [], history: History<Facts> = {};

  const set = <K extends keyof Facts>(t: number, key: K, v: Facts[K]) => {
    const list = (history[key] ??= []) as { t: number; v: Facts[K] }[];
    list.push({ t, v });
    list.sort((a, b) => a.t - b.t);
  };
  const get = <K extends keyof Facts>(key: K, t: number): Facts[K] | undefined => history[key]?.findLast((x) => x.t <= t + 1e-9)?.v;

  const covers = (f: Thing, spot: (typeof spots)[number]) => {
    for (let u = 0; u <= 1.001; u += .05) {
      const s = f.t0 + (f.t1 - f.t0) * u, a = spot(f, s);
      for (const o of flights) {
        if (s < o.t0 || s >= o.t1) continue;
        const b = spot(o, s);
        if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 1 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 1) return true;
      }
    }
    return false;
  };
  /** Sends a thing. It starts a little later if it would run into another one. Returns when it arrives. */
  const fly = (t: number, thing: Omit<Thing, 't0' | 't1'>, time = .9) => {
    const f = { ...thing, t0: t, t1: t + time } as Thing;
    for (let i = 0; i < 60; i++) {
      f.t0 = t + i * .06;
      f.t1 = f.t0 + time;
      if (!spots.some((spot) => covers(f, spot))) break;
    }
    flights.push(f);
    return f.t1;
  };
  return { flights, history, set, get, fly };
}

export const isFlying = (f: Timed, s: number) => s >= f.t0 && s < f.t1;
/** How far it is, from 0 to 1. */
export const progress = (f: Timed, s: number) => Math.max(0, Math.min(1, (s - f.t0) / (f.t1 - f.t0)));
