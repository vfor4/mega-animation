import { address, tracks } from '../lessons/catalog';
import type { Lesson } from '../lessons/lesson';
import { el } from './dom';

/** A button that opens a list of all lessons. The browser closes it on Escape or a click outside. */
export function lessonMenu() {
  const links = new Map<string, HTMLAnchorElement>();
  const link = (href: string, text: string) => { const a = el('a', { href, onclick: () => panel.hidePopover() }, text); links.set(href, a); return el('li', {}, a); };
  const groups = tracks.flatMap((t) => [el('h2', {}, t.title), el('ul', {}, ...t.lessons.map((l, i) => link(address(l), `${i + 1}. ${l.title}`)))]);
  const panel = el('nav', { id: 'lesson-menu', class: 'menu', popover: 'auto', 'aria-label': 'Lessons' }, ...groups, el('ul', {}, link('#/', 'See all lessons')));
  const button = el('button', { class: 'plain', type: 'button', popovertarget: panel.id }, 'Lessons');
  const show = (lesson?: Lesson) => { const here = lesson ? address(lesson) : '#/'; for (const [href, a] of links) if (href === here) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); };
  return { nodes: [button, panel], show };
}
