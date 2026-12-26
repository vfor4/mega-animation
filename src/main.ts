import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/manrope';
import './ui/style.css';
import { address, lessons } from './lessons/catalog';
import { el, setText } from './ui/dom';
import { homePage } from './ui/home';
import { lessonMenu } from './ui/menu';
import { lessonPage } from './ui/page';
import { isDark, onThemeChange, setTheme, startTheme } from './ui/theme';

const SITE = 'System design in motion';
startTheme();

const main = el('main', { id: 'main' });
const menu = lessonMenu();
const theme = el('button', { class: 'plain', type: 'button', onclick: () => setTheme(isDark() ? 'light' : 'dark') });
const nameTheme = () => setText(theme, isDark() ? 'Light mode' : 'Dark mode');
onThemeChange(nameTheme);
nameTheme();
document.body.prepend(el('header', { class: 'in top' }, el('a', { href: '#/' }, SITE), ...menu.nodes, theme), main);

let stop = () => {};
function open(moved: boolean) {
  stop();
  stop = () => {};
  const i = lessons.findIndex((l) => address(l) === location.hash);
  const lesson = lessons[i];
  document.title = lesson ? `${lesson.heading} · ${SITE}` : SITE;
  menu.show(lesson);
  if (lesson) {
    const link = (name: string, l?: (typeof lessons)[number]) => (l ? el('a', { href: address(l) }, `${name}: ${l.title}`) : el('span'));
    stop = lessonPage(lesson, el('nav', { class: 'in pages', 'aria-label': 'More lessons' }, link('Last lesson', lessons[i - 1]), el('a', { href: '#/' }, 'All lessons'), link('Next lesson', lessons[i + 1])), main);
  } else homePage(main);
  if (!moved) return;
  scrollTo(0, 0);
  main.querySelector('h1')?.focus({ preventScroll: true });
}
addEventListener('hashchange', () => open(true));
open(false);
