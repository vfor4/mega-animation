import type { World } from '../engine/world';
import type { Lesson } from '../lessons/lesson';

/** Runs a new system until a move of the diagram happens. */
export function findMove(lesson: Lesson, n: number): { w: World; t: number } | null {
  const w = lesson.build({ ...lesson.start });
  const until = (k: number) => {
    const from = w.now;
    for (let i = 0; i < 6000; i++) {
      w.advance(w.now + 1);
      const m = w.moves.find((m) => m.n === k && m.t >= from);
      if (m) return m;
    }
    return null;
  };
  const plan = lesson.flow.moves[n - 1].watch;
  w.advance(400);
  for (const item of plan) {
    if (typeof item === 'number') { if (!until(item)) return null; }
    else if (typeof item === 'string') w.advance(w.now + parseFloat(item));
    else for (const [key, v] of Object.entries(item)) w.put(key, v);
  }
  // A change of a setting can be the move itself.
  const m = w.moves.find((m) => m.n === n && m.t >= w.now) ?? until(n);
  if (!m) return null;
  if (lesson.flow.hero && m.r) { for (const r of w.reqs) r.hero = false; w.mark(m.r); }
  return { w, t: m.t };
}
