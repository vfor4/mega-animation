import { drawSlimTimeline, slimAxis } from '../../draw/slim-timeline';
import type { Lesson } from '../lesson';
import { drawStage } from './drawing';
import { plan, type IdempotencyStory } from './story';

export const idempotency: Lesson<IdempotencyStory> = {
  id: 'idempotency',
  name: 'Idempotency key',
  title: 'Idempotency key animation',
  heading: 'Idempotency key: safe to ask twice',
  intro: 'When no reply comes, a service can’t know whether its request worked. It has to ask again, and asking again must not charge the customer again.',
  question: 'What goes wrong?',
  choices: [
    { id: 'none', label: 'Nothing' },
    { id: 'req', label: 'Request gets lost' },
    { id: 'rep', label: 'Reply gets lost' },
    { id: 'slow', label: 'Reply is slow' },
  ],
  start: 'rep',
  captionHeight: { wide: '2.7em', phone: '6.7em' },
  timelineFirst: true,
  stageLabel: 'The messages between Order and Payment, without a key on the left and with a key on the right',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace: drawSlimTimeline,
  axis: slimAxis,
  notes: [
    {
      title: 'Save the key and the charge together',
      html: 'If only one of them is saved, a retry goes wrong again. AWS says both must be part of <a href="https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/">one atomic operation</a>.',
    },
    {
      title: 'One key per payment, not per try',
      html: 'A new key on each try protects nothing. Reusing a key for a different payment is a bug, and <a href="https://docs.stripe.com/api/idempotent_requests">Stripe answers it with an error</a>.',
    },
    {
      title: 'Keys don’t last forever',
      html: 'Stripe’s first API version can <a href="https://docs.stripe.com/api/idempotent_requests">remove a key after 24 hours</a>. After that, the same request counts as new.',
    },
  ],
  small: 'The price and the key “a7” are made up, and real keys are long random strings. The time between tries is not to scale. “Still working” is what the <a href="https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/">draft web standard</a> calls a 409 reply. A reply that arrives after the caller gave up isn’t drawn.',
};
