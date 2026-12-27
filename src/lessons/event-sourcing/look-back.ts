import type { Control } from '../lesson';
import './look-back.css';
import { count, saved, type EventsStory } from './story';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;

/** The slider that shows the count after any earlier event. */
export const lookBack: Control<EventsStory> = {
  html: '<div id="look"><label for="back-to">Look back</label><input type="range" id="back-to" min="1" max="1" value="1" step="1"><output for="back-to" id="then"></output></div>',

  connect(change) {
    $('back-to').oninput = (e) => change((p) => { p.look = +(e.target as HTMLInputElement).value; });
  },

  update(p, t) {
    const events = saved(p, t), slider = $<HTMLInputElement>('back-to'), last = Math.max(1, events.length), at = p.look ?? last;
    $('look').hidden = p.bad === 'many';
    slider.disabled = !events.length;
    slider.max = `${last}`;
    slider.value = `${at}`;
    const mugs = count(events.slice(0, at));
    const words = p.look == null ? 'Drag to see an earlier count.' : `After event ${at}, there ${mugs === 1 ? 'was 1 mug' : `were ${mugs} mugs`}.`;
    if ($('then').textContent !== words) $('then').textContent = words;
  },

  reset(p) {
    p.look = null;
  },
};
