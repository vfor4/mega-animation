import { describe, expect, it } from 'vitest';
import { findProblems, findTrafficProblems } from '../src/log/check';
import { SYSTEM, Traffic, type Settings } from '../src/sim/traffic';

const SERVERS = ['s2', 's1', 's3'];
const SLOTS = { s1: SYSTEM.serverSlots, s2: SYSTEM.serverSlots, s3: SYSTEM.serverSlots, db: SYSTEM.databaseSlots };
const base: Settings = { rate: 60, database: true, balancer: true, servers: SERVERS, checks: true, cache: false, health: {} };
const sound = (sim: Traffic) => expect([...findProblems(sim.log), ...findTrafficProblems(sim.log, SLOTS)]).toEqual([]);
const run = (settings: Settings, ms: number, seed?: number) => {
  const sim = new Traffic(settings, SERVERS, seed);
  sim.run(ms);
  return sim;
};

describe('the traffic simulation', () => {
  it.each([1, 2, 3, 4, 5])('writes a sound log while everything changes (seed %i)', (seed) => {
    const sim = new Traffic({ ...base, rate: 150 }, SERVERS, seed);
    const story: Partial<Settings>[] = [
      { health: { s2: 'slow' } },
      { health: { s2: 'down' } },
      { cache: true, health: { s2: 'down' } },
      { cache: true, rate: 220 },
      { cache: false, health: { s1: 'down' } },
      { balancer: false, servers: ['s1'], checks: false, rate: 80 },
      { rate: 150 },
    ];
    let t = 200;
    for (const change of story) {
      for (let until = t + 170; t < until; t += 7) {
        sim.run(t);
        if (Math.round(t) % 5 === 0) sound(sim);
      }
      sim.apply({ ...base, rate: 150, ...change });
    }
    sim.run(t + 300);
    sound(sim);
    expect(sim.log.requests.some((r) => r.failed?.why === 'full')).toBe(true);
  });

  it('gives the same log for the same seed, however it is stepped', () => {
    const slow = new Traffic(base, SERVERS);
    for (let t = 0; t <= 400; t += 3.7) slow.run(t);
    slow.run(400);
    expect(slow.log).toEqual(run(base, 400).log);
    expect(run(base, 400, 6).log).not.toEqual(slow.log);
  });

  it('gives every healthy server a turn', () => {
    const picks = run(base, 400).log.changes.filter((c) => c.key === 'picks').map((c) => c.value);
    expect(picks.slice(0, 6)).toEqual(['s2', 's1', 's3', 's2', 's1', 's3']);
  });

  it('keeps sending to a broken server without health checks, and stops with them', () => {
    const late = (checks: boolean) => {
      const sim = run({ ...base, checks }, 300);
      sim.apply({ ...base, checks, health: { s2: 'down' } });
      sim.run(800);
      return sim.log.requests.filter((r) => r.start > 450 && r.failed).length;
    };
    expect(late(false)).toBeGreaterThan(3);
    expect(late(true)).toBe(0);
  });

  it('uses a repaired server again', () => {
    const sim = run({ ...base, health: { s2: 'down' } }, 300);
    sim.apply(base);
    sim.run(600);
    expect(sim.log.requests.some((r) => r.start > 450 && r.holds.some((h) => h.at === 's2'))).toBe(true);
  });

  it('finds waiting without a reason and work in a broken server', () => {
    const { log } = run({ ...base, rate: 150 }, 500);
    expect(findTrafficProblems(log, { ...SLOTS, db: 3 }).some((p) => p.includes('is free'))).toBe(true);
    log.changes.push({ t: 200, of: 's1', key: 'health', value: 'down' });
    expect(findTrafficProblems(log, SLOTS).some((p) => p.includes('but is down'))).toBe(true);
  });
});
