import { lessonOf, topicOf, TOPICS } from '../lessons/topics';
import { wasOpened } from './memory';
import { themeButton } from './theme';
import { filter, search, TICK, wordsOf } from './search';
import './menu.css';

const icon = (d: string) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const MENU = icon('M1 2.5h14v2H1zM1 7h14v2H1zM1 11.5h14v2H1z');

/** The line on top of every page but the home page, and the list that it opens. */
const bar = document.createElement('header'), menu = document.createElement('dialog');
bar.id = 'bar';
menu.id = 'menu';
menu.setAttribute('aria-label', 'All lessons');
menu.addEventListener('click', (e) => {
  // A tap next to the list closes it, and so does a tap on any link in it.
  if (e.target === menu || (e.target as Element).closest('a')) menu.close();
});

/** Puts the line above the page that is open. `id` is the lesson, if it is one. */
export function showBar(id = '') {
  const topic = topicOf(id), i = topic?.list.findIndex((x) => x.id === id) ?? 0;
  bar.innerHTML = `<div><button id="open-list">${MENU}All lessons</button>${topic ? `<span>${topic.name}<i> · ${i + 1} of ${topic.list.length}</i></span>` : ''}<div class="right"><a href="#/">Home</a>${themeButton()}</div></div>`;
  bar.querySelector<HTMLElement>('#open-list')!.onclick = () => openMenu(id);
  document.body.prepend(bar);
}
export function hideBar() {
  bar.remove();
}
export const closeMenu = () => menu.close();

function openMenu(now: string) {
  menu.innerHTML = `<div class="head"><h2>All lessons</h2><button id="shut" aria-label="Close">${icon('M3.4 2L8 6.6 12.6 2 14 3.4 9.4 8l4.6 4.6-1.4 1.4L8 9.4 3.4 14 2 12.6 6.6 8 2 3.4z')}</button></div>${search('find-menu')}
<div class="topics">${TOPICS.map((t) => `<section data-topic><h3>${t.name}</h3><ul>${t.list.map(({ id, about }) => `<li data-words="${wordsOf(lessonOf(id)!, about)}"><a href="#/${id}"${id === now ? ' aria-current="page"' : ''}>${lessonOf(id)!.name}${wasOpened(id) && id !== now ? TICK : ''}</a></li>`).join('')}</ul></section>`).join('')}
<p class="nothing" hidden>No lesson has these words.</p></div>
<div class="foot"><a href="#/">Home</a><a href="#/build">Build your own animation</a></div>`;
  menu.querySelector<HTMLElement>('#shut')!.onclick = () => menu.close();
  menu.querySelector<HTMLInputElement>('#find-menu')!.oninput = (e) => filter(menu, (e.target as HTMLInputElement).value);
  if (!menu.isConnected) document.body.append(menu);
  menu.showModal();
  // On a phone, the keyboard stays closed until the reader wants to search.
  const current = menu.querySelector<HTMLElement>('[aria-current]');
  (current ?? menu.querySelector<HTMLElement>('#shut')!).focus({ preventScroll: true });
  current?.scrollIntoView({ block: 'center' });
}
