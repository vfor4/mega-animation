import { drawSlimTimeline, slimAxis } from '../../draw/slim-timeline';
import type { Lesson } from '../lesson';
import { drawStage } from './drawing';
import { plan, type TracingStory } from './story';

const TRACING = 'https://microservices.io/patterns/observability/distributed-tracing.html';

export const tracing: Lesson<TracingStory> = {
  id: 'tracing',
  name: 'Distributed tracing',
  title: 'Distributed tracing animation',
  heading: 'Distributed tracing: follow one click',
  intro: 'One click can pass through many services. When it’s slow, each service knows only its own part. Tracing puts the parts together, so you can see where the time went.',
  question: 'What happens?',
  choices: [
    { id: 'normal', label: 'Normal day' },
    { id: 'slow', label: 'Slow checkout' },
    { id: 'many', label: 'Many calls' },
    { id: 'lost', label: 'Lost ID' },
    { id: 'keep', label: 'Too many traces' },
  ],
  start: 'normal',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  timelineFirst: true,
  stageLabel: 'Five services with their logs, and the trace of one click as bars on a time axis',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace: drawSlimTimeline,
  axis: slimAxis,
  notes: [
    {
      title: 'You don’t write this by hand',
      html: 'Libraries add the ID to each call for you. OpenTelemetry is a common one, and it puts the ID in a <a href="https://opentelemetry.io/docs/concepts/context-propagation/">standard header called traceparent</a>.',
    },
    {
      title: 'Put the ID in your logs too',
      html: `A trace shows where it was slow. The logs often say why. With the same ID <a href="${TRACING}">in every log line</a>, you can jump from one to the other.`,
    },
    {
      title: 'It costs storage',
      html: `Collecting traces can need <a href="${TRACING}">a lot of infrastructure</a>. Big systems often keep <a href="https://opentelemetry.io/docs/concepts/sampling/">1% or less</a>.`,
    },
    {
      title: 'Queues need it as well',
      html: 'If a message waits in a queue, the ID must travel inside the message. Otherwise the trace ends there, as in “Lost ID”.',
    },
  ],
  small: 'All times and IDs are made up, and real IDs are much longer. Real tools show each call on its own row. Here every service has one row, so the picture stays small. The time a call spends on the network is left out.',
};
