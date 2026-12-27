import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { lookBack } from './look-back';
import { plan, type EventsStory } from './story';

const MICROSOFT = 'https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing';

export const eventSourcing: Lesson<EventsStory> = {
  id: 'event-sourcing',
  name: 'Event sourcing',
  title: 'Event sourcing animation',
  heading: 'Event sourcing: keep what happened',
  intro: 'Most apps save only the latest number and overwrite the old one. Event sourcing saves every change instead, like a bank statement, and works out the number from those.',
  question: 'What goes wrong?',
  choices: [
    { id: 'none', label: 'Nothing' },
    { id: 'wrong', label: 'The count is wrong' },
    { id: 'race', label: 'Two sales at once' },
    { id: 'many', label: 'Too many events' },
  ],
  start: 'wrong',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  control: lookBack,
  stageLabel: 'A shop’s mug count kept in two ways: a plain table with one number, and a row of events',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'It’s hard to search',
      html: '“Which items are running low?” would mean replaying every item. So event sourcing is usually <a href="https://microservices.io/patterns/data/event-sourcing.html">paired with CQRS</a>, which keeps a second copy made for searching.',
    },
    {
      title: 'Old events stay forever',
      html: `When your code changes, it still has to understand events from years ago. Microsoft lists <a href="${MICROSOFT}">four ways to handle that</a>.`,
    },
    {
      title: 'Personal data',
      html: `If nothing can be deleted, a customer’s name can’t be either. One answer is to <a href="${MICROSOFT}">keep it somewhere else</a> and put only an id in the event.`,
    },
    {
      title: 'When to skip it',
      html: `A simple app that doesn’t need its history <a href="${MICROSOFT}">doesn’t need this</a>. It’s more work to build and to learn.`,
    },
  ],
  small: 'The shop and all numbers are made up. A plain table can have a separate history table too. That helps, but it’s a second copy, so it can miss a change. With event sourcing, the events are the real data, so the count can’t disagree with them.',
};
