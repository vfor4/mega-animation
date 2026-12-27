import { NEVER, pace, type PacedStory, type Said } from '../time';
import { simulate, START, THREADS, type Run, type Version } from './simulation';

export interface BreakerStory extends PacedStory {
  /** Without a breaker, and with one. */
  runs: [Run, Run];
  /** When Payment gives no answer, in simulated time. */
  down: [number, number];
}

const DOWN: Record<string, [number, number]> = { none: [NEVER, NEVER], blip: [NEVER, NEVER], down: [START, 17.8], long: [START, 26] };
const LENGTH: Record<string, number> = { none: 12, blip: 14, down: 28, long: 41 };

/** Runs both versions, and then says what happened. */
export function plan(bad: string): BreakerStory {
  const down = DOWN[bad], length = LENGTH[bad];
  const runs: [Run, Run] = [simulate(0, bad, down, length), simulate(1, bad, down, length)];
  const states = runs[1].states;
  const away = (r: Version) => runs[r].reqs.filter((q) => q.out === 'away').length;

  const said: Said[] = [];
  const step = (from: number, s: string) => said.push({ from, s });

  step(0, 'Orders come in. A “buy” request holds a thread while it waits for Payment. A “view” request doesn’t need Payment at all.');
  step(3.4, 'The breaker watches every call to Payment. It won’t judge until it has seen at least 5.');

  if (bad === 'none') step(6.6, 'Payment answers every time, so the breaker stays closed and changes nothing. Both versions behave the same.');

  if (bad === 'blip') {
    step(START, 'One call comes back with an error. Order waits a moment, then tries again.');
    step(9, 'The second try works. One failure is far below half, so the breaker stays closed. For a short problem, a retry is enough.');
  }

  if (bad === 'down' || bad === 'long') {
    const opens = states[1].t, full = runs[0].busy.find((b) => b.n === THREADS)!.t;
    step(START, 'Payment stops answering. Each call holds a thread until it times out, then tries again after a longer wait.');
    step(opens - 1.3, 'Bottom: half of the calls have failed now, so the breaker opens.');
    step(full + .5, 'Top: all 8 threads are stuck. New requests are turned away, even a “view” that never needed Payment.');
    step(opens + 3.6, 'Bottom: Order no longer calls Payment. It tells customers right away to pay later, and its threads are free again.');
    if (bad === 'down') {
      step(down[1] - .2, 'Payment works again. The breaker can’t know that yet, so it waits until its timer runs out.');
      step(states[2].t - .2, 'Now it’s half-open: only 3 test calls may go through. All of them work, so the breaker closes.');
      step(states[3].t + .8, `Both work again. Top turned away ${away(0)} requests. Bottom turned away ${away(1) || 'none'}, but some customers still have to pay later.`);
    } else {
      step(states[2].t - .4, 'The timer runs out, so the breaker lets test calls through. But Payment still doesn’t answer.');
      step(states[3].t - .3, 'One failed test is enough. The breaker opens again, and the timer starts over.');
      step(states[4].t - 1.4, 'The next tests work, so the breaker closes. Payment had been back for a while by then: that’s the price of waiting.');
      step(states[5].t + .8, `The top version turned away ${away(0)} requests. The bottom one turned away ${away(1) || 'none'}, but its customers couldn’t pay for a while.`);
    }
  }

  return { ...pace(bad, said, length, 1.25), runs, down };
}
