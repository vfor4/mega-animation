import type { Story } from './lesson';

/** Later than anything that happens. */
export const NEVER = 1e9;

/** The last entry of a list that has started by now. */
export const latest = <T extends { t: number }>(list: T[], t: number) => list.findLast((x) => x.t <= t);

/** A sentence, and the simulated time at which it starts. `slow` stretches this step. */
export interface Said { from: number; s: string; slow?: number }
interface PacedStep { t: number; s: string; from: number; to: number; d: number }

/** A story that is simulated first and then told at reading speed. So time on screen and simulated time differ. */
export interface PacedStory extends Story {
  steps: PacedStep[];
  /** How long the simulation is. */
  length: number;
  /** From time on screen to simulated time, and back. */
  sim(t: number): number;
  when(s: number): number;
}

/** Each step runs at the speed that leaves time to read it. */
export function pace(bad: string, sentences: Said[], length: number, slow: number): PacedStory {
  const said = sentences.toSorted((a, b) => a.from - b.from);
  let t = 0;
  const steps = said.map(({ from, s, slow: own }, i): PacedStep => {
    const to = said[i + 1]?.from ?? length, d = Math.max((to - from) * (own ?? slow), s.length / 15), step = { t, s, from, to, d };
    t += d;
    return step;
  });
  return {
    bad, steps, end: t, length,
    sim(u) {
      const q = steps.findLast((q) => u >= q.t) || steps[0];
      return Math.min(q.to, q.from + (q.to - q.from) * (u - q.t) / q.d);
    },
    when(s) {
      const q = steps.findLast((q) => s >= q.from) || steps[0];
      return q.t + q.d * (Math.min(s, q.to) - q.from) / (q.to - q.from);
    },
  };
}
