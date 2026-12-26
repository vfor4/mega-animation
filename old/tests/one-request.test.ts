import { describe, expect, it } from 'vitest';
import { oneRequest, oneVisit } from '../src/lessons/one-request';
import type { Lesson } from '../src/lessons/lesson';
import { roundTrips, stateAt } from '../src/log/query';
import { roadName } from '../src/log/types';

const script = oneRequest.lesson as Extract<Lesson['lesson'], { kind: 'script' }>;
const topics = (log: ReturnType<typeof oneVisit>, i = 0) => roundTrips(log.requests[i]).map((r) => r.topic);
const travel = (log: ReturnType<typeof oneVisit>) =>
  log.requests[0].stretches.filter((s) => s.kind === 'go' && (s.to === 'web' || s.from === 'web')).reduce((sum, s) => sum + s.t1 - s.t0, 0);

describe('round trips of an HTTPS visit', () => {
  it('takes DNS, TCP, TLS and HTTP the first time, one round trip each', () => {
    const { log } = script;
    expect(topics(log)).toEqual(['DNS', 'TCP', 'TLS', 'HTTP']);
    expect(roundTrips(log.requests[0]).filter((r) => r.to === 'web')).toHaveLength(3);
  });

  it('takes only HTTP the second time', () => {
    const { log } = script;
    expect(log.requests).toHaveLength(2);
    expect(topics(log, 1)).toEqual(['HTTP']);
  });

  it('skips only what the browser still has', () => {
    expect(topics(oneVisit('nothing', 80))).toEqual(['DNS', 'TCP', 'TLS', 'HTTP']);
    expect(topics(oneVisit('address', 80))).toEqual(['TCP', 'TLS', 'HTTP']);
    expect(topics(oneVisit('connection', 80))).toEqual(['HTTP']);
  });

  it('spends one full trip there and back on each of them', () => {
    expect(travel(oneVisit('nothing', 200))).toBe(600);
    expect(travel(oneVisit('connection', 200))).toBe(200);
  });

  it('asks for the page only when the connection is safe', () => {
    const { log } = script;
    for (const r of log.requests) {
      const http = roundTrips(r).at(-1)!;
      expect(stateAt(log, roadName('browser', 'web'), 'link', http.t0)?.value).toBe('safe');
    }
  });

  it('has a right answer in the challenge that matches the run', () => {
    const { options, watch } = oneRequest.challenge;
    const right = options.filter((o) => o.right);
    expect(right).toHaveLength(1);
    const { log } = script.play.run(watch);
    const said = Number(right[0].text.match(/\d+/)![0]);
    expect(Math.abs(log.end - said)).toBeLessThan(60);
  });
});

describe('the steps', () => {
  it('cover the whole log, one after the other', () => {
    const { log, steps: list } = script;
    expect(list[0].from).toBe(log.start);
    expect(list.at(-1)!.to).toBe(log.end);
    list.slice(1).forEach((s, i) => expect(s.from).toBe(list[i].to));
  });

  it('finish one round trip each', () => {
    const { log, steps: list } = script;
    const all = log.requests.flatMap(roundTrips);
    expect(list.map((s) => all.filter((r) => r.t1 > s.from && r.t1 <= s.to).map((r) => r.topic))).toEqual([['DNS'], ['TCP'], ['TLS'], ['HTTP'], ['HTTP']]);
  });
});
