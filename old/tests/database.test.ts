import { describe, expect, it } from 'vitest';
import { database } from '../src/lessons/database';
import type { Lesson } from '../src/lessons/lesson';
import { findProblems, findTrafficProblems } from '../src/log/check';
import { stateAt } from '../src/log/query';
import type { Log } from '../src/log/types';
import { DATABASE, DatabaseTraffic, type DatabaseSettings } from '../src/sim/database';

const { traffic } = database.lesson as Extract<Lesson['lesson'], { kind: 'traffic' }>;
const SLOTS = { db1: DATABASE.slots, db2: DATABASE.slots, db3: DATABASE.slots };
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const base: DatabaseSettings = { rate: 80, writes: 0.5, standby: true, replica: true, shards: false, copying: 'later', health: 'ok', losesOne: false };
const run = (settings: DatabaseSettings, ms: number, seed?: number) => {
  const sim = new DatabaseTraffic(settings, seed);
  sim.run(ms);
  return sim;
};
const value = (log: Log, of: string, key: string, t = log.end) => stateAt(log, of, key, t)?.value;
const stored = (log: Log, db: string, t?: number) => Number(value(log, db, 'stored', t));
const worked = (log: Log, db: string) => log.requests.filter((r) => r.stretches.some((s) => s.kind === 'work' && s.at === db));
const sound = ({ log }: DatabaseTraffic) =>
  expect([...findProblems(log), ...findTrafficProblems(log, SLOTS), ...findProblems({ ...log, requests: log.copies }), ...findProblems({ ...log, requests: log.checks })]).toEqual([]);

describe('the database simulation', () => {
  it.each(SEEDS)('writes a sound log while everything changes (seed %i)', (seed) => {
    const sim = run({ ...base, rate: 160 }, 200, seed);
    const story: Partial<DatabaseSettings>[] = [
      { health: 'down' },
      {},
      { copying: 'wait' },
      { copying: 'wait', health: 'down' },
      { health: 'down', replica: false },
      { replica: false },
      { health: 'down', losesOne: true },
      { rate: 200, writes: 0.9 },
      { shards: true },
    ];
    for (const change of story) {
      sim.apply({ ...base, rate: 160, ...change });
      for (let i = 0; i < 12; i++) {
        sim.run(sim.now + 13.3);
        sound(sim);
      }
    }
  });

  it('gives the same log for the same seed, however it is stepped', () => {
    const slow = new DatabaseTraffic(base);
    for (let t = 0; t <= 400; t += 3.7) slow.run(t);
    slow.run(400);
    expect(slow.log).toEqual(run(base, 400).log);
  });

  it('gives all writes to the master and all reads to the replica', () => {
    const { log } = run(base, 800);
    expect(worked(log, 'db1').every((r) => r.write)).toBe(true);
    expect(worked(log, 'db3').every((r) => !r.write)).toBe(true);
    expect(worked(log, 'db3').length).toBeGreaterThan(10);
    expect(worked(log, 'db2')).toEqual([]);
  });

  it.each(SEEDS)('never lets a copy be ahead of the master, and the replica is often behind (seed %i)', (seed) => {
    const { log } = run(base, 800, seed);
    const behind = Array.from({ length: 700 }, (_, i) => stored(log, 'db1', 100 + i) - stored(log, 'db3', 100 + i));
    expect(Math.min(...behind)).toBeGreaterThanOrEqual(0);
    expect(behind.filter((n) => n > 0).length).toBeGreaterThan(300);
    expect(Math.min(...Array.from({ length: 700 }, (_, i) => stored(log, 'db1', 100 + i) - stored(log, 'db2', 100 + i)))).toBeGreaterThanOrEqual(0);
  });

  it.each(SEEDS)('fails over, and then works again (seed %i)', (seed) => {
    const sim = run({ ...base, replica: false }, 300, seed);
    sim.apply({ ...base, replica: false, health: 'down' });
    sim.run(700);
    const { log } = sim;
    const at = log.changes.find((c) => c.of === 'db2' && c.key === 'role' && c.value === 'master')!.t;
    expect(at - 300).toBeGreaterThan(DATABASE.copy * 2);
    expect(at - 300).toBeLessThan(120);
    expect(log.requests.filter((r) => r.failed && r.start > 300).length).toBeGreaterThan(2);
    // Requests that were already on the road to Database 1 still fail.
    expect(log.requests.filter((r) => r.failed && r.start > at)).toEqual([]);
    expect(worked(log, 'db2').length).toBeGreaterThan(10);
  });

  it.each(SEEDS)('loses exactly the writes that were saved but not copied (seed %i)', (seed) => {
    const sim = run({ ...base, writes: 0.4 }, 300, seed);
    sim.apply({ ...base, writes: 0.4, health: 'down', losesOne: true });
    sim.run(700);
    const { log } = sim;
    const lost = log.requests.filter((r) => r.lost);
    expect(lost.length).toBeGreaterThan(0);
    expect(value(log, 'db1', 'lost')).toBe(`${lost.length}`);
    expect(stored(log, 'db1') - stored(log, 'db2', lost[0].lost)).toBe(lost.length);
    // The user was told that it is saved, and it was the yellow one.
    expect(lost.every((r) => r.write && !r.failed && r.end < Infinity)).toBe(true);
    expect(lost.some((r) => log.follow.includes(r.id))).toBe(true);
  });

  it('loses nothing when a write waits for its copy, whenever the master breaks', () => {
    let total = 0;
    for (const copying of ['wait', 'later'] as const) {
      total = 0;
      for (let i = 0; i < 60; i++) {
        const sim = run({ ...base, copying }, 300 + i * 3.1, 1 + (i % 7));
        sim.apply({ ...base, copying, health: 'down' });
        sim.run(sim.now + 200);
        total += Number(value(sim.log, 'db1', 'lost'));
      }
      if (copying === 'wait') expect(total).toBe(0);
    }
    expect(total).toBeGreaterThan(10);
  });

  it('gives a repaired master what it missed', () => {
    const sim = run({ ...base, health: 'down' }, 500);
    sim.apply(base);
    sim.run(501);
    expect(stored(sim.log, 'db1')).toBe(stored(sim.log, 'db2'));
    expect(value(sim.log, 'db1', 'role')).toBe('master');
    expect(value(sim.log, 'db2', 'role')).toBe('standby');
  });
});

describe('the steps of Database show what their text says', () => {
  /** What happens in the time after a step has started. */
  const during = (step: number, ms = 500, settle = 0) => {
    const at = (i: number) => Object.assign({}, traffic.before, ...traffic.steps.slice(0, i).map((s) => s.set)) as object;
    const sim = traffic.simulate(at(step - 1));
    sim.run(300);
    sim.apply(at(step));
    sim.run(300 + settle);
    const from = sim.now;
    sim.run(from + ms);
    const { log } = sim;
    const all = log.requests.filter((r) => r.start > from && r.end < Infinity);
    return { log, all, failed: all.filter((r) => r.failed), waiting: all.filter((r) => r.stretches.some((s) => s.kind === 'wait')).length / all.length };
  };

  it('1 to 3: it works, it breaks, and it works again with a standby', () => {
    expect(during(1).failed).toEqual([]);
    const broken = during(2);
    expect(broken.failed.length).toBe(broken.all.length);
    const repaired = during(3);
    expect(repaired.failed).toEqual([]);
    expect(repaired.log.copies.length).toBeGreaterThan(4);
  });
  it('4: requests fail until the failover, a write is lost, and then all is well', () => {
    const { log, failed } = during(4);
    expect(failed.length).toBeGreaterThan(1);
    expect(Number(value(log, 'db1', 'lost'))).toBeGreaterThan(0);
    expect(during(4, 400, 240).failed).toEqual([]);
  });
  it('5: the replica takes the reads, and its answers can be old', () => {
    const { log, failed, waiting } = during(5, 500, 40);
    expect(failed).toEqual([]);
    expect(waiting).toBeLessThan(0.35);
    expect(worked(log, 'db3').length).toBeGreaterThan(20);
  });
  it('6 and 7: writes overload the master, and sharding ends that', () => {
    const { failed, waiting } = during(6);
    expect(failed.some((r) => r.failed!.why === 'full')).toBe(true);
    expect(waiting).toBeGreaterThan(0.5);
    const split = during(7, 400, 150);
    expect(split.failed).toEqual([]);
    for (const db of ['db1', 'db2', 'db3']) expect(worked(split.log, db).length).toBeGreaterThan(10);
  });
});
