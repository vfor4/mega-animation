import { clamp } from '../draw/svg';
import type { Board, Shape, Step } from './board';
import { MOVES, type Goal } from './moves';
import { isChoice, isLoop, RULES } from './rules';
import { atStart, numberIn, route, spot, wayRound, type State } from './shapes';

/** One move that really happens, at its time. The same step can happen several times. */
export interface Played { step: Step; t: number; d: number; from: State; goal: Goal }
/** The whole animation, worked out from start to end. Every picture is computed from it and the time t. */
export interface Film {
  events: Played[];
  /** When something new starts. */
  marks: number[];
  end: number;
  /** It was cut off, because it would go on for too long. */
  cut: boolean;
}

const MOST_EVENTS = 500;
const LONGEST = 180;

/** A number from 0 to 1 that looks random, but is always the same for the same text. */
function luck(text: string) {
  let n = 2166136261;
  for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}
/** Steps with these rules don't end a row of random pauses. */
const KEEPS_WAITING: Step['rule'][] = ['random', 'with', 'arrive', 'full', 'timeup', 'half'];

/** How one shape looks at the time t. */
function shapeAt(shape: Shape, events: Played[], t: number): State {
  const now = atStart(shape);
  for (const e of events) if (e.step.shape === shape.id && e.t <= t) MOVES[e.step.move].apply(now, e.step, e.from, e.d ? clamp((t - e.t) / e.d) : 1, e.goal);
  return now;
}
/** How all shapes look at the time t, in the order in which they are drawn. */
export function boardAt(board: Board, film: Film, t: number) {
  const all = new Map(board.shapes.map((s) => [s.id, atStart(s)]));
  for (const e of film.events) {
    if (e.t > t) break;
    MOVES[e.step.move].apply(all.get(e.step.shape)!, e.step, e.from, e.d ? clamp((t - e.t) / e.d) : 1, e.goal);
  }
  return all;
}

/** Goes through the list of steps once, and writes down what happens when. */
export function makeFilm(board: Board): Film {
  const { steps } = board, shapes = new Map(board.shapes.map((s) => [s.id, s])), events: Played[] = [], marks: number[] = [];
  /** When the last group of steps started, and when all of it is over. */
  let start = .4, stop = .4, cut = false;
  /** The steps that started together. */
  let flock: Played[] = [];
  /** The step that leads a group was taken out, so the next one leads it. */
  let lead = true;

  const passes = new Map<string, number>(), jumps = new Map<string, number>(), seen = new Map<string, Set<string>>();
  const pass = (key: string) => {
    const n = (passes.get(key) ?? 0) + 1;
    passes.set(key, n);
    return n;
  };
  const stateOf = (id: string | undefined, t: number) => {
    const shape = id ? shapes.get(id) : undefined;
    return shape && shapeAt(shape, events, t);
  };
  const over = (e: Played) => e.t + e.d;
  const latest = (test: (e: Played) => boolean) => events.reduce<Played | undefined>((a, e) => (test(e) && (!a || order.get(e)! > order.get(a)!) ? e : a), undefined);
  /** Which event was written down after which. The list itself is sorted by time. */
  const order = new Map<Played, number>();
  const travels = (e: Played) => e.step.move === 'go' || e.step.move === 'follow' || e.step.move === 'shift' || e.step.move === 'round';

  // ---- choices
  const family = (q: Step) => {
    const { family } = RULES[q.rule];
    return family && (family === 'count' || family === 'seen' || family === 'key') ? `${family}:${q.of ?? q.shape}` : family;
  };
  const nextChoice = (i: number) => {
    let k = i + 1;
    while (k < steps.length && !isChoice(steps[k].rule)) k++;
    return k;
  };
  /** The choices that belong together: only one of them happens. */
  const chainFrom = (i: number) => {
    const chain = [i], name = family(steps[i]);
    for (let k = nextChoice(i); name && k < steps.length && family(steps[k]) === name; k = nextChoice(k)) chain.push(k);
    return chain;
  };
  /** When a row of random pauses began. */
  let waiting = -1;
  let chain: number[] = [], chosen = -1, failed = false, gaveUp = false, moment = 0;
  function choose() {
    const q = steps[chain[0]], key = q.id;
    moment = stop;
    const test = (check: (q: Step) => boolean) => chain.find((k) => check(steps[k])) ?? -1;
    switch (RULES[q.rule].family) {
      case 'try': {
        const n = steps[chain.find((k) => steps[k].rule === 'fails') ?? -1]?.n ?? 0;
        failed = pass(key) <= n || n >= 10;
        gaveUp = false;
        return test((x) => x.rule === (failed ? 'fails' : 'works'));
      }
      case 'count': return test((x) => (numberIn(stateOf(x.of ?? x.shape, stop)?.words) >= (x.n ?? 0)) === (x.rule === 'enough'));
      case 'seen': {
        const of = q.of ?? q.shape, words = stateOf(of, stop)?.words ?? '', known = seen.get(of) ?? new Set();
        const before = known.has(words);
        seen.set(of, known.add(words));
        return test((x) => (x.rule === 'seen') === before);
      }
      case 'key': return test((x) => (stateOf(x.of ?? x.shape, stop)?.words ?? '').toLowerCase().includes((x.key ?? '').toLowerCase()));
      case 'turn': return chain[(pass(key) - 1) % chain.length];
      case 'share': {
        const hit = pass(key) % (steps[chain.find((k) => steps[k].rule === 'share') ?? -1]?.n ?? 4) === 0;
        return test((x) => (x.rule === 'share') === hit);
      }
      case 'oldest': {
        const age = (k: number) => Math.max(-1, ...events.filter((e) => e.step.shape === (steps[k].of ?? steps[k].shape)).map(over));
        return chain.reduce((a, k) => (age(k) < age(a) ? k : a));
      }
      case 'first': {
        const arrival = (k: number) => { const e = latest((e) => travels(e) && e.step.shape === (steps[k].of ?? steps[k].shape)); return e ? over(e) : 1e9; };
        const winner = chain.reduce((a, k) => (arrival(k) < arrival(a) ? k : a));
        if (arrival(winner) < 1e9) moment = arrival(winner);
        return winner;
      }
      default: return chain[0];
    }
  }

  /** When does this step start? */
  function time(q: Step) {
    const of = (move: (e: Played) => boolean) => latest((e) => move(e) && (!q.of || e.step.shape === q.of));
    switch (q.rule) {
      case 'with': return lead ? stop : start;
      case 'pause': return stop + (q.wait ?? .5) * (q.longer ? pass(`${q.id} pause`) : 1);
      case 'random': {
        if (waiting < 0) waiting = stop;
        return waiting + (q.wait ?? 2) * luck(`${q.id} ${pass(`${q.id} random`)}`);
      }
      case 'arrive': { const e = of(travels); return e ? over(e) : stop; }
      case 'full': { const e = of((e) => e.step.move === 'fill'); return e ? over(e) : stop; }
      case 'timeup': { const e = of((e) => e.step.move === 'empty'); return e ? over(e) : stop; }
      case 'half': { const e = q.of ? of(() => true) : latest((e) => e.step.shape === q.shape && e.d > 0 && over(e) >= stop - 1e-6) ?? flock.findLast((e) => e.d > 0); return e ? e.t + e.d * (q.part ?? .5) : stop; }
      case 'first': return moment;
      default: return stop;
    }
  }

  let i = 0, turns = 0;
  while (i < steps.length) {
    if (events.length > MOST_EVENTS || stop > LONGEST || ++turns > 5000) {
      cut = true;
      break;
    }
    const q = steps[i];
    if (!KEEPS_WAITING.includes(q.rule)) waiting = -1;

    if (isChoice(q.rule)) {
      if (q.rule === 'either') [chain, chosen] = [[i], i];
      else if (!chain.includes(i) || chain[0] === i) {
        chain = chainFrom(i);
        chosen = choose();
      }
      const happens = q.rule === 'tries' ? gaveUp : chosen === i;
      if (q.rule === 'tries') gaveUp = false;
      if (!happens) {
        i = nextChoice(i);
        lead = true;
        continue;
      }
    }

    if (isLoop(q.rule)) {
      const to = steps.findIndex((x) => x.id === q.back), done = jumps.get(q.id) ?? 0;
      if (q.off || to < 0 || to >= i) {
        i++;
        if (q.rule === 'again') gaveUp = true;
        continue;
      }
      if (done < (q.n ?? 3) - 1) {
        jumps.set(q.id, done + 1);
        // Going back means that every choice is made again.
        [chain, chosen, lead, i] = [[], -1, true, to];
      } else {
        jumps.delete(q.id);
        if (q.rule === 'again') gaveUp = true;
        i++;
      }
      continue;
    }

    i++;
    const shape = shapes.get(q.shape), move = MOVES[q.move];
    if (q.off || !shape || !move.fits(shape.kind)) {
      if (q.rule !== 'with') lead = true;
      continue;
    }
    const t = Math.max(0, time(q)), together = q.rule === 'with' && !lead, find = (id: string) => stateOf(id, t);
    const line = q.move === 'follow' || q.move === 'round' ? stateOf(q.line, t) : undefined, from = shapeAt(shape, events, t);
    if ((q.move === 'follow' && line?.kind !== 'line') || (q.move === 'round' && line?.kind !== 'ring')) continue;
    const way = line?.kind === 'ring' ? wayRound(line, from, board.shapes.map((s) => find(s.id)!), q.to && spot(q.to, find)) : line ? route(line, find) : [q.move === 'go' && q.to ? spot(q.to, find) : [from.x, from.y] as [number, number]];
    const e: Played = { step: q, t, d: q.secs, from, goal: { placed: atStart(shape), way } };
    order.set(e, order.size);
    // Keeps the list sorted by time.
    let at = events.length;
    while (at && events[at - 1].t > t + 1e-9) at--;
    events.splice(at, 0, e);
    // Something may happen to a shape before a step that is already written down. Then that step starts from the new look.
    for (let k = at + 1; k < events.length; k++) if (events[k].step.shape === shape.id) events[k].from = shapeAt(shape, events.slice(0, k), events[k].t);

    if (!together) {
      flock = [];
      marks.push(t);
    }
    flock.push(e);
    start = t;
    lead = false;
    if (!move.free) stop = Math.max(stop, over(e));
  }

  const sorted = [...new Set(marks.map((m) => +m.toFixed(3)))].sort((a, b) => a - b);
  return { events, marks: sorted, end: events.length ? Math.max(...events.map(over), stop) + 1.6 : 0, cut };
}
