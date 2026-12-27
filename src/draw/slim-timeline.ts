import type { Drawing, Story } from '../lessons/lesson';
import { rect, tag } from './svg';

/** A slim timeline, one block for each step. For lessons whose picture already shows the time. */
export const slimAxis = (W: number) => ({ x0: 9, x1: W - 9 });

export function drawSlimTimeline(p: Story, t: number, W: number): Drawing {
  const { x0, x1 } = slimAxis(W), X = (u: number) => x0 + (x1 - x0) * u / p.end;
  return {
    h: 44,
    s: rect(x0, 19, x1 - x0, 6, { fill: 'var(--soft)' }) + rect(x0, 19, X(t) - x0, 6, { fill: 'var(--ink)' })
      + p.steps.slice(1).map((q) => rect(X(q.t) - 1.5, 15, 3, 14, { fill: 'var(--bg)' })).join('')
      + tag('circle', { cx: X(t), cy: 22, r: 8.5, fill: 'var(--ink)', stroke: 'var(--bg)', 'stroke-width': 2 }),
  };
}
