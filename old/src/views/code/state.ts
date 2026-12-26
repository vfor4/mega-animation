import { stateAt } from '../../log/query';
import type { Log } from '../../log/types';

/** What the code view shows at time t. It reads two things from the log: code "files" and code "line". */
export interface CodeState {
  /** The listings on screen. */
  files: string[];
  /** The listing that runs. */
  file: string;
  /** The mark of the line that runs, or nothing between two calls. */
  mark: string;
}

export function codeAt(log: Log, t: number): CodeState {
  const files = stateAt(log, 'code', 'files', t)?.value.split(' ') ?? [];
  const [file, mark = ''] = (stateAt(log, 'code', 'line', t)?.value ?? '').split('#');
  return { files, file, mark };
}

/** Counts the lines that have run, and all lines that will run. */
export function linesRun(log: Log, t: number): [run: number, all: number] {
  const lines = log.changes.filter((c) => c.of === 'code' && c.key === 'line' && c.t >= log.start && !c.value.endsWith('#'));
  return [lines.filter((c) => c.t <= t).length, lines.length];
}
