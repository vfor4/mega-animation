import { address, tracks, type Entry, type Track } from '../lessons/catalog';
import { el } from './dom';

/** Shows every lesson, so that the reader can choose one. */
export function homePage(root: HTMLElement) {
  root.replaceChildren(
    el(
      'div',
      { class: 'in intro' },
      el('h1', { tabindex: '-1' }, 'Choose a lesson'),
      el('p', { class: 'lead' }, 'Learn system design by watching it work. Every lesson has short steps, a part where you try things yourself, and one challenge.'),
    ),
    el('div', { class: 'in tracks' }, ...tracks.map(track)),
  );
}

function track({ title, about, entries }: Track) {
  const rows = (open: boolean) => entries.flatMap((entry, i) => (!!entry.lesson === open ? [row(entry, i + 1)] : []));
  const [ready, later] = [rows(true), rows(false)];
  return el(
    'section',
    {},
    el('h2', {}, title),
    el('p', {}, about),
    ready.length ? el('ol', { class: 'lessons' }, ...ready) : null,
    later.length ? el('h3', { class: 'later' }, 'Coming later') : null,
    later.length ? el('ol', { class: 'lessons' }, ...later) : null,
  );
}

function row({ title, about, lesson }: Entry, number: number) {
  const words = [el('span', { class: 'number', 'aria-hidden': 'true' }, `${number}`), el('span', {}, el('b', {}, title), ' ', el('span', { class: 'about' }, about))];
  return el('li', { value: `${number}` }, lesson ? el('a', { href: address(lesson) }, ...words) : el('div', {}, ...words));
}
