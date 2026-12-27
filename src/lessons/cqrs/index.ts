import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type CqrsStory } from './story';

const FOWLER = 'https://martinfowler.com/bliki/CQRS.html';
const MICROSOFT = 'https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs';

export const cqrs: Lesson<CqrsStory> = {
  id: 'cqrs',
  name: 'CQRS',
  title: 'CQRS animation',
  heading: 'CQRS: one copy to change, one to ask',
  intro: 'A shop does two kinds of work: it changes things, like a sale, and it answers questions, like “what’s running low?”. CQRS keeps a separate copy of the data for each.',
  question: 'What happens?',
  choices: [
    { id: 'none', label: 'Normal day' },
    { id: 'old', label: 'Old answer' },
    { id: 'stop', label: 'Updater stops' },
    { id: 'new', label: 'New question' },
    { id: 'three', label: 'Three services' },
  ],
  start: 'none',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'A shop with one copy of its data, and a shop with one copy for changes and a list for questions',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'Most apps don’t need it',
      html: `Martin Fowler, a well-known software author, says to be <a href="${FOWLER}">“very cautious”</a> with CQRS, because it adds a lot of complexity. If one table answers your questions fast enough, keep one table.`,
    },
    {
      title: 'Use it in one place, not everywhere',
      html: `He also says to split only <a href="${FOWLER}">the part of a system</a> that really needs it.`,
    },
    {
      title: 'Get every change across',
      html: `If an event is lost, the list stays wrong. Microsoft suggests <a href="${MICROSOFT}">an outbox</a> for sending events, and an updater that can handle the same one twice.`,
    },
    {
      title: 'You don’t have to store events',
      html: `CQRS also works <a href="${MICROSOFT}">without event sourcing</a>. The two are often used together, because events are hard to search.`,
    },
  ],
  small: 'The shop and all numbers are made up. The updater is slowed down so you can see it: in a real system the list is usually only a moment behind. The top version stores events, like on the <a href="#/event-sourcing">event sourcing page</a>. With a plain table, its answers would come faster.',
};
