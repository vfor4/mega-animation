import { describe, expect, it } from 'vitest';
import { findProblems } from '../src/log/check';
import type { Has } from '../src/lessons/one-request';
import { oneRequest, oneVisit } from '../src/lessons/one-request';
import type { Log } from '../src/log/types';

const HAS: Has[] = ['nothing', 'address', 'connection'];

describe('the log', () => {
  it('has no gaps, jumps or shared slots in the guided steps', () => {
    const { lesson } = oneRequest;
    expect(lesson.kind === 'script' && findProblems(lesson.log)).toEqual([]);
  });

  it('has none for any setting in free play', () => {
    for (const has of HAS) for (let trip = 20; trip <= 200; trip += 10) expect(findProblems(oneVisit(has, trip))).toEqual([]);
  });

  it('finds gaps, jumps and shared slots when they are there', () => {
    const broken: Log = structuredClone(oneVisit('address', 80));
    broken.requests[0].stretches.splice(1, 1); // The way to the web server.
    expect(findProblems(broken).some((p) => p.includes('gap'))).toBe(true);
    expect(findProblems(broken).some((p) => p.includes('jumps'))).toBe(true);

    const crowded: Log = structuredClone(oneVisit('address', 80));
    crowded.requests.push({ ...structuredClone(crowded.requests[0]), id: 2 });
    expect(findProblems(crowded).some((p) => p.includes('share slot web/0'))).toBe(true);
  });
});
