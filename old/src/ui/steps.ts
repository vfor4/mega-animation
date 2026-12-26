import type { StepText } from '../lessons/lesson';
import { el, setText } from './dom';
import type { Stage } from './stage';

/** The row of steps, the text of the current one, and Back and Next. */
export function stepBar(steps: StepText[], go: (i: number) => void) {
  let current = 0;
  const title = el('h2');
  const text = el('p');
  // Every text is there, but only the current one can be seen. So the box is always as high as the longest needs.
  const room = steps.map((s) => el('div', { class: 'room', 'aria-hidden': 'true' }, el('p', { class: 'title' }, s.title), el('p', {}, s.text)));
  const back = el('button', { class: 'go alt', type: 'button', onclick: () => go(current - 1) }, 'Back');
  const next = el('button', { class: 'go', type: 'button', onclick: () => go(current === steps.length - 1 ? 0 : current + 1) });
  const tabs = steps.map((s, i) => el('button', { type: 'button', 'aria-label': `Step ${i + 1}: ${s.tab}`, onclick: () => go(i) }, `${i + 1} `, el('span', {}, s.tab)));
  const items = tabs.map((tab) => el('li', {}, tab));
  const list = el('ol', { class: 'steps' }, ...items);
  list.style.setProperty('--steps', `${steps.length}`);

  return {
    get current() {
      return current;
    },
    show(i: number) {
      current = i;
      setText(title, steps[i].title);
      setText(text, steps[i].text);
      setText(next, i === steps.length - 1 ? 'Start again' : 'Next step');
      back.disabled = i === 0;
      tabs.forEach((tab, j) => {
        items[j].className = j < i ? 'done' : '';
        if (j === i) tab.setAttribute('aria-current', 'step');
        else tab.removeAttribute('aria-current');
      });
    },
    nodes: [list, el('div', { class: 'lead-in' }, el('div', { class: 'tale' }, el('div', { 'aria-live': 'polite' }, title, text), ...room), el('div', { class: 'ctl' }, back, next))],
  };
}

/** A grey band across the page with a stage in it. */
export const band = (label: string, ...children: (Node | null)[]) => el('section', { class: 'stage', 'aria-label': label }, el('div', { class: 'in' }, ...children));

export const playRow = (stage: Stage, ...more: (Node | null)[]) => el('div', { class: 'ctl' }, stage.playButton, ...more, stage.speed, stage.time);
