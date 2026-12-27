import type { Lesson } from '../lessons/lesson';
import { topicOf } from '../lessons/topics';

export const search = (id: string) => `<label class="search" for="${id}"><span>Find a lesson</span><input id="${id}" type="search" autocomplete="off" placeholder="cache, retry, kafka …"></label>`;

/** Hides what doesn't fit the words in the search field. */
export function filter(root: ParentNode, words: string) {
  const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
  let found = 0;
  root.querySelectorAll<HTMLElement>('[data-topic]').forEach((topic) => {
    let some = 0;
    topic.querySelectorAll<HTMLElement>('[data-words]').forEach((e) => {
      const fits = parts.every((p) => e.dataset.words!.includes(p));
      e.hidden = !fits;
      if (fits) some++;
    });
    topic.hidden = !some;
    found += some;
  });
  root.querySelector<HTMLElement>('.nothing')!.hidden = found > 0;
}
/** The words that a lesson can be found by. */
export const wordsOf = (l: Lesson<any>, about: string) => `${l.name} ${l.heading} ${about} ${topicOf(l.id)?.name}`.toLowerCase().replace(/"|<[^>]*>/g, '');

export const TICK = '<svg class="tick" viewBox="0 0 16 16" role="img" aria-label="opened"><path d="M2.5 8.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';
