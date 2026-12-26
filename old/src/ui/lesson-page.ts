import { address, lessons } from '../lessons/catalog';
import type { KeyItem, Lesson, Values } from '../lessons/lesson';
import { el, setText } from './dom';
import { calm } from './motion';
import { scriptPlay, scriptSteps } from './script-lesson';
import { trafficPlay, trafficSteps } from './traffic-lesson';

const KEY: Record<KeyItem, [drawing: string, text: string]> = {
  request: ['<circle cx="9" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="2"/>', 'request'],
  read: ['<circle cx="9" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="2"/>', 'read'],
  write: ['<path d="M4.500 2h6l3 3v9h-9z" fill="none" stroke="currentColor" stroke-width="2"/>', 'write, and its copy'],
  message: ['<path d="M4.500 2h6l3 3v9h-9z" fill="none" stroke="currentColor" stroke-width="2"/>', 'message'],
  answer: ['<circle cx="9" cy="8" r="6" fill="currentColor"/>', 'answer'],
  failed: ['<path d="M9 1l7 7-7 7-7-7z" fill="var(--stop)"/>', 'failed'],
  check: ['<rect x="6" y="5" width="6" height="6" fill="none" stroke="currentColor" stroke-width="1.500"/>', 'health check'],
  call: ['<circle cx="9" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="2"/>', 'call'],
  value: ['<circle cx="9" cy="8" r="6" fill="currentColor"/>', 'answer to a call'],
  uses: ['<path d="M0 8h16M11 3.500l5 4.500-5 4.500" fill="none" stroke="currentColor" stroke-width="1.500"/>', 'can call'],
  busy: ['<rect x="2" y="1" width="14" height="14" rx="4" fill="var(--soft)" stroke="var(--line)" stroke-width="1.500"/>', 'request that a server works on'],
  open: ['<path d="M0 8h18" stroke="currentColor" stroke-width="2"/>', 'open connection'],
  safe: ['<path d="M5 7V5.500a4 4 0 0 1 8 0V7" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2" y="7" width="14" height="9" rx="2" fill="currentColor"/>', 'safe connection'],
  work: ['<rect y="3" width="18" height="10" rx="2" fill="currentColor"/>', 'work'],
  waiting: ['<rect y="5" width="18" height="6" rx="2" fill="var(--soft)"/>', 'waiting for another part'],
};

function keyRow(items: Lesson['key']) {
  const row = el('p', { class: 'key' });
  for (const item of items) {
    const [id, name] = typeof item === 'string' ? [item] : item;
    const [drawing, text] = KEY[id];
    const entry = el('span');
    entry.innerHTML = `<svg width="18" height="16" aria-hidden="true">${drawing}</svg>`;
    entry.append(name ?? text);
    row.append(entry);
  }
  return row;
}

/** Shows a lesson. Returns a function that stops its animations. */
export function lessonPage(page: Lesson, others: { before?: Lesson; next?: Lesson }, root: HTMLElement): () => void {
  const { lesson } = page;
  const steps = lesson.kind === 'script' ? scriptSteps(page, lesson) : trafficSteps(page, lesson.traffic);
  const play = lesson.kind === 'script' ? scriptPlay(page, lesson.play) : trafficPlay(page, lesson.traffic);
  const show = (values: Values) => {
    play.show(values);
    play.node.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
  };
  root.replaceChildren(
    el('div', { class: 'in intro' }, el('h1', { tabindex: '-1' }, page.title), el('p', { class: 'lead' }, page.idea), related(page), keyRow(page.key)),
    steps.node,
    el('div', { class: 'in' }, el('p', { class: 'note' }, page.note)),
    el('section', { class: 'in part' }, el('h2', {}, page.play.title), el('p', {}, page.play.text)),
    play.node,
    el(
      'section',
      { class: 'in part' },
      el('h2', {}, 'Three things to remember'),
      el('ol', { class: 'points' }, ...page.points.map((p) => el('li', {}, el('h3', {}, p.title), el('p', {}, p.text)))),
    ),
    challenge(page, show),
    ...reading(page),
    el('nav', { class: 'in more', 'aria-label': 'More lessons' }, link('Last lesson', others.before), el('a', { href: '#/' }, 'All lessons'), link('Next lesson', others.next)),
  );
  return () => {
    steps.stage.stop();
    play.stage.stop();
  };
}

function related({ related }: Lesson) {
  const other = lessons.find((l) => l.id === related?.id);
  return related && other ? el('p', { class: 'related' }, `${related.text} `, el('a', { href: address(other) }, other.title), '.') : null;
}

function reading({ reading }: Lesson) {
  if (!reading) return [];
  const links = reading.map(({ name, url }) => el('a', { href: url }, name));
  return [el('section', { class: 'in part reading' }, el('h2', {}, 'Read more'), el('p', {}, 'The same patterns, explained in depth on microservices.io:'), el('div', {}, ...links))];
}

const link = (name: string, lesson?: Lesson) => (lesson ? el('a', { href: address(lesson) }, `${name}: ${lesson.title}`) : null);

function challenge(lesson: Lesson, show: (values: Values) => void) {
  const { question, options, watch } = lesson.challenge;
  const reply = el('p', { class: 'reply', role: 'status' });
  const buttons = options.map((o, i) =>
    el(
      'button',
      {
        class: 'go alt',
        type: 'button',
        'aria-pressed': 'false',
        onclick: () => {
          buttons.forEach((b, j) => b.setAttribute('aria-pressed', `${j === i}`));
          setText(reply, o.reply);
          see.hidden = false;
        },
      },
      o.text,
    ),
  );
  const see = el('button', { class: 'go', type: 'button', hidden: true, onclick: () => show(watch) }, 'Watch it run');
  return el(
    'section',
    { class: 'in part challenge' },
    el('h2', {}, 'Challenge'),
    el('p', {}, question),
    el('div', { class: 'answers' }, ...buttons),
    reply,
    see,
  );
}
