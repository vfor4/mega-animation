import { expect, it } from 'vitest';
import { lessons, tracks } from '../src/lessons/catalog';

it('every lesson has its own address and is listed once', () => {
  expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
  const titles = tracks.flatMap((t) => t.entries.map((e) => e.title));
  expect(new Set(titles).size).toBe(titles.length);
});
