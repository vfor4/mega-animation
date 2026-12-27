import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type QueueStory } from './story';

const SQS = 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html';

export const queue: Lesson<QueueStory> = {
  id: 'message-queue',
  name: 'Message queue',
  title: 'Message queue animation',
  heading: 'Message queue: a line of work',
  intro: 'Some work doesn’t have to happen right away, like sending an email. A service can put it in a queue and move on, and a worker does it when there’s time.',
  question: 'What happens?',
  choices: [
    { id: 'normal', label: 'One message' },
    { id: 'rush', label: 'Big rush' },
    { id: 'crash', label: 'Worker crashes' },
    { id: 'bad', label: 'Bad message' },
    { id: 'many', label: 'Many services' },
    { id: 'log', label: 'Queue or log?' },
  ],
  choiceWidth: '30%',
  start: 'normal',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'The Order service, a queue of messages, and the workers that handle them',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'The same message can come twice',
      html: `Amazon’s queue, SQS, promises to deliver every message <a href="${SQS}">at least once</a>, not exactly once. So a worker has to notice repeats.`,
    },
    {
      title: 'Set the timer with care',
      html: `In SQS it’s <a href="${SQS}">30 seconds unless you change it</a>. Too short, and slow work gets done twice. Too long, and a lost message waits too long.`,
    },
    {
      title: 'The order can change',
      html: 'With several workers, message 75 may be finished before 74. If the order matters, you need a special kind of queue, or one worker per customer.',
    },
    {
      title: 'A log doesn’t have to keep everything',
      html: 'In Kafka you choose <a href="https://kafka.apache.org/intro">how long events are kept</a>. For event sourcing, you’d keep them forever.',
    },
    {
      title: 'In ActiveMQ, ask for “durable”',
      html: 'A plain ActiveMQ topic only reaches services that are <a href="https://activemq.apache.org/components/classic/documentation/how-does-a-queue-compare-to-a-topic">connected at that moment</a>. For copies to wait while a service is off, as in “Many services”, it needs a durable subscription.',
    },
  ],
  small: 'The shop and all numbers are made up, and time slows down in places. The queue itself is another system that must stay up, so real ones run on several computers. This page follows how Amazon SQS and Kafka work. ActiveMQ and RabbitMQ don’t use a timer for a crash: they notice that the connection to the worker is gone.',
};
