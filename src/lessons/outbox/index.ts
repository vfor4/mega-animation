import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type OutboxStory } from './story';

export const outbox: Lesson<OutboxStory> = {
  id: 'outbox',
  name: 'Transactional outbox',
  title: 'Transactional outbox animation',
  heading: 'Transactional outbox: save and send as one',
  intro: 'A service must save an order and also tell Shipping. The database and the message broker can’t commit together, so a crash in between can lose the message.',
  question: 'What goes wrong?',
  choices: [
    { id: 'none', label: 'Nothing' },
    { id: 'svc', label: 'Service crashes' },
    { id: 'relay', label: 'Relay crashes' },
    { id: 'down', label: 'Broker goes down' },
  ],
  start: 'svc',
  captionHeight: { wide: '2.7em', phone: '5.6em' },
  stageLabel: 'Two versions of an order service, one with an outbox and one without',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'Sending first doesn’t help',
      html: 'If the message goes out and the save then fails, others act on an order that doesn’t exist. AWS describes both sides of this <a href="https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html">dual write problem</a>.',
    },
    {
      title: 'Expect the same message twice',
      html: 'An outbox never loses a saved message, but it can repeat one. So the receiver must <a href="https://microservices.io/patterns/data/transactional-outbox.html">remember the ids</a> it has already handled.',
    },
    {
      title: 'Two ways to build the relay',
      html: 'It can check the outbox table every so often, as it does here, or <a href="https://microservices.io/patterns/data/transactional-outbox.html">read the database’s transaction log</a>.',
    },
  ],
  small: 'The order numbers are made up, and time is slowed down: a real relay usually catches up much faster. In the top version, the service gives up after one failed send. Retrying from memory helps, but only until the service restarts.',
};
