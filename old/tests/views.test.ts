import { describe, expect, it } from 'vitest';
import { database } from '../src/lessons/database';
import type { Lesson } from '../src/lessons/lesson';
import { moreServers } from '../src/lessons/more-servers';
import { oneRequest } from '../src/lessons/one-request';
import { strategy } from '../src/lessons/strategy';
import type { Log } from '../src/log/types';
import { drawMap } from '../src/views/map/draw';
import { layoutMap } from '../src/views/map/layout';
import { spotter } from '../src/views/map/spot';
import type { Colors, Surface } from '../src/views/paint';
import { drawTrail, layoutTrail, type TrailPlan } from '../src/views/trail/draw';

/** A canvas that writes down everything that is done to it. */
function recorder(w: number, h: number) {
  const calls: string[] = [];
  const state: Record<string, unknown> = {};
  const x = new Proxy(state, {
    get: (_, name: string) => {
      if (name === 'measureText') return (text: string) => ({ width: text.length * 7 });
      if (name in state) return state[name];
      return (...args: unknown[]) => void calls.push(`${name}(${args.join()})`);
    },
    set: (_, name: string, value) => {
      state[name] = value;
      calls.push(`${name}=${value}`);
      return true;
    },
  });
  const colors = new Proxy({}, { get: (_, name) => String(name) }) as Colors;
  return { surface: { x: x as unknown as CanvasRenderingContext2D, w, h, colors } satisfies Surface, calls };
}

function picture(lesson: Lesson, axis: TrailPlan['axis'], log: Log, w: number, t: number) {
  const map = layoutMap(lesson.map, w);
  const a = recorder(w, map.h);
  drawMap(a.surface, log, t, map);
  if (!lesson.rows) return a.calls.join('\n');
  const trail = layoutTrail({ rows: lesson.rows, axis, trips: lesson === oneRequest }, w);
  const b = recorder(w, trail.h);
  drawTrail(b.surface, log, t, trail);
  return [...a.calls, ...b.calls].join('\n');
}

const trafficOf = (lesson: Lesson) => (lesson.lesson as Extract<Lesson['lesson'], { kind: 'traffic' }>).traffic;
/** Every lesson with live traffic, and settings of its free play that break things. */
const LIVE = [
  {
    name: 'More servers',
    lesson: moreServers,
    settings: [
      { rate: '150', s2: 'ok', cache: 'off' },
      { rate: '150', s2: 'slow', cache: 'off' },
      { rate: '150', s2: 'down', cache: 'off' },
      { rate: '200', s2: 'ok', cache: 'on' },
    ],
  },
  {
    name: 'Database',
    lesson: database,
    settings: [
      { rate: '100', db1: 'ok', copying: 'later', replica: 'on' },
      { rate: '100', db1: 'down', copying: 'later', replica: 'on' },
      { rate: '150', db1: 'ok', copying: 'wait', replica: 'on' },
      { rate: '150', db1: 'down', copying: 'wait', replica: 'off' },
    ],
  },
];
const AXIS = { wide: 340, narrow: 180 };

/** All steps of the traffic lesson, one after the other. */
function wholeStory(lesson: Lesson, until = trafficOf(lesson).steps.length) {
  const traffic = trafficOf(lesson);
  const sim = traffic.simulate(traffic.before);
  sim.run(100);
  let settings = traffic.before;
  for (const step of traffic.steps.slice(0, until)) {
    settings = { ...settings, ...step.set };
    sim.apply(settings);
    sim.run(sim.now + 110);
  }
  return sim;
}

describe.each([328, 1176])('the views at %i px', (w) => {
  it.each([oneRequest, strategy])('draw the same picture for the same time, in any order ($title)', (lesson) => {
    const { log } = lesson.lesson as Extract<Lesson['lesson'], { kind: 'script' }>;
    const axis = { from: log.start, to: log.end };
    const times = Array.from({ length: 60 }, (_, i) => log.start + (i / 59) * (log.end - log.start));
    const forward = times.map((t) => picture(lesson, axis, log, w, t));
    const backward = [...times].reverse().map((t) => picture(lesson, axis, log, w, t)).reverse();
    expect(backward).toEqual(forward);
    expect(new Set(forward).size).toBeGreaterThan(50);
  });

  it.each(LIVE)('draw the past as it was, after live traffic has gone on and parts have broken ($name)', ({ lesson, settings }) => {
    const traffic = trafficOf(lesson);
    const sim = traffic.simulate(traffic.settings(settings[0]));
    sim.run(200);
    const live = new Map<number, string>();
    for (const change of settings.slice(1)) {
      sim.run(sim.now + 0.1); // A change belongs to the time after the last picture.
      sim.apply(traffic.settings(change));
      for (let i = 0; i < 25; i++) {
        sim.run(sim.now + 4.3);
        // The word under the now line is "now" live and "rewound" later. Everything else must be the same.
        live.set(sim.now, picture(lesson, AXIS, sim.log, w, sim.now).replace('fillText(now', 'fillText(rewound'));
      }
    }
    sim.run(sim.now + 30);
    for (const [t, before] of live) expect(picture(lesson, AXIS, sim.log, w, t) === before, `the picture at ${t}`).toBe(true);
  });

  it.each(LIVE)('move every dot without jumps and keep it on the map ($name)', ({ lesson }) => {
    const layout = layoutMap(lesson.map, w);
    const sim = wholeStory(lesson);
    const spotAt = spotter(sim.log, layout);
    for (const r of [...sim.log.requests, ...sim.log.copies, ...sim.log.checks]) {
      let last = spotAt(r, r.start);
      for (let t = r.start; t < Math.min(r.end, sim.now); t += 0.25) {
        const p = spotAt(r, t);
        expect(p, `request ${r.id} at ${t}`).not.toBeNull();
        expect(p!.x > 0 && p!.x < w && p!.y > 0 && p!.y < layout.h, `request ${r.id} at ${t} is on the map`).toBe(true);
        if (last) expect(Math.hypot(p!.x - last.x, p!.y - last.y), `request ${r.id} at ${t}`).toBeLessThan(w / 14);
        last = p;
      }
    }
  });
});

describe('the sentences', () => {
  it('always say what the yellow request is doing', () => {
    for (const { lesson } of LIVE) {
      const sim = wholeStory(lesson);
      for (let t = 50; t < sim.now; t += 2) expect(lesson.say(sim.log, t)).toMatch(/^(is|was|has|took|takes|brings|makes|goes|finds|failed|wants|asks)\b(?!.*undefined)/);
    }
    const { log } = oneRequest.lesson as Extract<Lesson['lesson'], { kind: 'script' }>;
    for (let t = log.start; t < log.end; t += 2) expect(oneRequest.say(log, t)).toMatch(/^(is|asks|brings) /);
  });
});

describe('the steps of More servers show what their text says', () => {
  /** Requests that started some time after a step, and what became of them. */
  const during = (step: number) => {
    const sim = wholeStory(moreServers, step);
    const from = sim.now;
    sim.run(from + 500);
    const all = sim.log.requests.filter((r) => r.start > from && r.end < Infinity);
    const waited = all.reduce((ms, r) => ms + r.stretches.reduce((sum, s) => sum + (s.kind === 'wait' ? s.t1 - s.t0 : 0), 0), 0) / all.length;
    return { failed: all.filter((r) => r.failed).length / all.length, full: all.filter((r) => r.failed?.why === 'full').length, waited };
  };

  it('one server is calm, and then it turns requests away', () => {
    expect(during(1).failed).toBe(0);
    expect(during(2).full).toBeGreaterThan(3);
  });
  it('the load balancer ends that', () => {
    expect(during(3).failed).toBe(0);
  });
  it('a broken server fails every third request, until health checks find it', () => {
    expect(during(4).failed).toBeGreaterThan(0.25);
    expect(during(4).failed).toBeLessThan(0.42);
    expect(during(5).failed).toBeLessThan(0.05);
  });
  it('the busy database makes everybody wait, and the cache ends that', () => {
    expect(during(6).waited).toBeGreaterThan(50);
    expect(during(7).waited).toBeLessThan(10);
    expect(during(7).failed).toBe(0);
  });
});
