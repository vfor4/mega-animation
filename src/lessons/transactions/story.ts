import { NEVER, pace, type PacedStory, type Said } from '../time';
import { CASES, type Case } from './cases';
import { LEVELS, simulate, type Level, type Run } from './database';

export interface TransactionStory extends PacedStory {
  /** The problem, and the way to deal with it: an isolation level or a fix. */
  problem: string; way: string;
  level: Level;
  about: Case;
  run: Run;
}

/** `id` is the problem and the way, like "lost:rc". */
export function plan(id: string): TransactionStory {
  const [problem, way] = id.split(':'), about = CASES[problem], level = way in LEVELS ? way as Level : 'rc';
  const run = simulate(about.rows.map((r) => r.v), about.transactions(way), level), said: Said[] = [], by = (who: string) => run.done.filter((o) => o.who === who);
  about.tell((from, s) => said.push({ from, s }), { a: by('A'), b: by('B'), fixed: run.fixed, way });
  const length = Math.max(...run.transactions.filter((x) => x.end < NEVER).map((x) => x.end)) + 2.2;
  return { ...pace(id, said, length, 1.15), problem, way, level, about, run };
}
