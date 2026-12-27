import type { Extra } from '../lesson';
import { LEVELS, type Level } from './database';
import './overview.css';

export const PROBLEMS = { dirty: 'Dirty read', row: 'Row changes', phantom: 'New row', lost: 'Lost update', skew: 'Write skew' };
type Problem = keyof typeof PROBLEMS;

/** What PostgreSQL does. "other": it can happen, but only in other databases. "error": one of the two is stopped. */
type Result = 'ok' | 'no' | 'error' | 'other';
const RESULTS: Record<Problem, Record<Level, Result>> = {
  dirty: { ru: 'other', rc: 'ok', rr: 'ok', s: 'ok' },
  row: { ru: 'no', rc: 'no', rr: 'ok', s: 'ok' },
  phantom: { ru: 'no', rc: 'no', rr: 'ok', s: 'ok' },
  lost: { ru: 'no', rc: 'no', rr: 'error', s: 'error' },
  skew: { ru: 'no', rc: 'no', rr: 'no', s: 'error' },
};
const SPOKEN: Record<Result, string> = { ok: 'can’t happen', no: 'can happen', error: 'stopped with an error', other: 'can happen, but not in PostgreSQL' };
const WRITTEN: Record<Result, string> = { ok: '', no: '', error: 'error', other: 'not in PG' };
const sign = (d: string) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;
const TICK = sign('M4 11l4 4.5L16 5'), CROSS = sign('M5 5l10 10M15 5L5 15');

const levels = Object.keys(LEVELS) as Level[], problems = Object.keys(PROBLEMS) as Problem[];

function field(problem: Problem, level: Level) {
  const result = RESULTS[problem][level], safe = result === 'ok' || result === 'error';
  // PostgreSQL treats Read Uncommitted like Read Committed, so both open the same run.
  const id = `${problem}:${level === 'ru' && problem !== 'dirty' ? 'rc' : level}`;
  return `<td><button class="${safe ? 'ok' : 'no'}" data-run="${id}" aria-label="${PROBLEMS[problem]} at ${LEVELS[level]}: ${SPOKEN[result]}. Watch it">${safe ? TICK : CROSS}${WRITTEN[result]}</button></td>`;
}

const html = `<section id="all" aria-labelledby="allh">
<h2 id="allh">All problems and levels</h2>
<p>A tick means PostgreSQL protects you, and a cross means it can happen. Tap a field to watch it.</p>
<table id="grid"><colgroup><col class="l"><col><col><col><col><col></colgroup>
<thead><tr><td></td>${problems.map((p) => `<th scope="col">${PROBLEMS[p]}</th>`).join('')}</tr></thead>
<tbody>${levels.map((l) => `<tr><th scope="row">${LEVELS[l]}</th>${problems.map((p) => field(p, l)).join('')}</tr>`).join('')}</tbody></table>
<p>“Error” means: the database stops one of the two, and your program has to try again. Only other databases really have Read Uncommitted. PostgreSQL treats it like Read Committed. A deadlock can happen at every level.</p>
</section>
`;

const grid = () => document.getElementById('grid')!;

export const overview: Extra = {
  html,
  connect(open) {
    grid().onclick = (e) => {
      const button = (e.target as Element).closest('button');
      if (!button) return;
      open(button.dataset.run!);
      const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
      document.getElementById('pick')!.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    };
    return () => {};
  },
  opened(id) {
    grid().querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', `${b.dataset.run === id}`));
  },
};
