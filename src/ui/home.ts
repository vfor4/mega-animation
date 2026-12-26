import { address, tracks } from '../lessons/catalog';
import { el } from './dom';

/** Every lesson, so that the reader can choose one. */
export function homePage(root: HTMLElement) {
  root.replaceChildren(
    el('div', { class: 'in head' }, el('h1', { tabindex: '-1' }, 'System design in motion'), el('p', {}, 'Every lesson is a small system that really runs. Change it, break it, and rewind to see what happened.')),
    ...tracks.map((t, i) => el('section', { class: i % 2 ? 'track' : 'track grey' }, el('div', { class: 'in' },
      el('h2', {}, t.title),
      el('p', { class: 'name' }, t.about),
      el('ol', { class: 'lessons' }, ...t.lessons.map((l, i) => el('li', {}, el('a', { href: address(l) }, el('span', { class: 'n', 'aria-hidden': 'true' }, `${i + 1}`), el('span', {}, el('b', {}, l.title), el('span', { class: 'about' }, l.idea))))))))),
  );
}
