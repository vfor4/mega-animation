import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/manrope';
import './ui/style.css';
import { lessons } from './lessons/catalog';
import { el, setText } from './ui/dom';
import { homePage } from './ui/home-page';
import { lessonMenu } from './ui/lesson-menu';
import { lessonPage } from './ui/lesson-page';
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
  const id = location.hash.replace(/^#\//, '');
  const i = lessons.findIndex((l) => l.id === id);
  const lesson = lessons.at(i);
  if (i >= 0 && lesson) {
    document.title = `${lesson.title} · ${SITE}`;
    menu.show(lesson);
    stop = lessonPage(lesson, { before: lessons[i - 1], next: lessons[i + 1] }, main);
  } else {
    document.title = SITE;
    menu.show();
    homePage(main);
    stop = () => {};
  }
  if (!moved) return;
  scrollTo(0, 0);
  main.querySelector('h1')?.focus({ preventScroll: true });
}
addEventListener('hashchange', () => open(true));
open(false);
