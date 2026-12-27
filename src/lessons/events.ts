/** The queue of a simulation: things that will happen, in order of time. Things within `tolerance` count as the same moment. */
export function makeAgenda(tolerance = 0) {
  const queue: { t: number; f: (t: number) => void }[] = [];
  return {
    at(t: number, f: (t: number) => void) {
      let i = queue.length;
      while (i && queue[i - 1].t > t + tolerance) i--;
      queue.splice(i, 0, { t, f });
    },
    /** Lets everything happen, up to and including this moment. */
    run(until: number) {
      while (queue.length && queue[0].t <= until) {
        const e = queue.shift()!;
        e.f(e.t);
      }
    },
  };
}
