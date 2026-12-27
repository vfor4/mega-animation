import './page/themes.css';
import './page/style.css';
import { inOrder } from './lessons/topics';
import { openHome } from './page/home';
import { remember } from './page/memory';
import { closeMenu, hideBar, showBar } from './page/menu';
import { openLesson } from './page/player';

let close = () => {}, turn = 0;

async function open() {
  closeMenu();
  close();
  close = () => {};
  const mine = ++turn, [, page, start] = location.hash.split('/');
  // The builder loads only when somebody opens it.
  if (page === 'build' || page === 'parts') {
    const [{ openBuilder }, { openParts }] = await Promise.all([import('./build/page'), import('./build/parts-page')]);
    if (mine !== turn) return;
    close = page === 'build' ? openBuilder(start) : openParts();
    showBar();
    return;
  }
  const i = inOrder.findIndex((l) => l.id === page);
  if (i < 0) {
    hideBar();
    close = openHome();
    return;
  }
  remember(page);
  close = openLesson(inOrder[i], { previous: inOrder[i - 1], next: inOrder[i + 1] });
  showBar(page);
}

addEventListener('hashchange', () => {
  open();
  scrollTo(0, 0);
});
open();
