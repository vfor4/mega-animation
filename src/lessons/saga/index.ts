import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type SagaStory } from './story';

export const saga: Lesson<SagaStory> = {
  id: 'saga',
  name: 'Saga pattern',
  title: 'Saga pattern animation',
  heading: 'Saga pattern: one order, four databases',
  intro: 'No single transaction can cover four services. So each one commits on its own, and when a later step fails, the saga undoes the earlier ones.',
  question: 'What goes wrong?',
  choices: [
    { id: 'none', label: 'Nothing' },
    { id: 'stock', label: 'Out of stock' },
    { id: 'card', label: 'Card declined' },
    { id: 'ship', label: 'Shipping fails twice' },
  ],
  start: 'card',
  captionHeight: { wide: '2.7em', phone: '5.6em' },
  stageLabel: 'Map of the four services',
  traceLabel: 'Timeline of the saga. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'Save and send must be one act',
      html: 'If a service saves but crashes before it sends its message, the saga stops halfway. The usual fix is an <a href="https://microservices.io/patterns/data/saga.html">outbox table or event sourcing</a>.',
    },
    {
      title: 'Others can see the middle',
      html: 'A saga has no isolation, so another request may read a half-finished order. The pending status is a warning flag, known as a <a href="https://learn.microsoft.com/en-us/azure/architecture/patterns/saga">semantic lock</a>.',
    },
    {
      title: 'An undo can fail too',
      html: 'Undo steps are ordinary commits, and they <a href="https://learn.microsoft.com/en-us/azure/architecture/patterns/saga">might not succeed</a>. Make them safe to repeat, then retry them.',
    },
  ],
  small: 'Order 71, the price and the stock counts are made up. This is the orchestrated version, where the Order service tells each service what to do. In the choreographed version, services react to each other\'s events instead.',
};
