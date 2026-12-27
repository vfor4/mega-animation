import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type LimiterStory } from './story';
import { tryIt } from './try-it';

export const rateLimiter: Lesson<LimiterStory> = {
  id: 'rate-limiter',
  name: 'Rate limiter',
  title: 'Rate limiter animation',
  heading: 'Rate limiter: not too much at once',
  intro: 'A rate limiter stands in front of a service and counts. Whoever asks too often gets a “no” for a while. That keeps the service alive when someone sends far too many requests.',
  question: 'What happens?',
  choices: [
    { id: 'pace', label: 'The basics' },
    { id: 'burst', label: 'Sudden rush' },
    { id: 'greedy', label: 'Greedy customer' },
    { id: 'window', label: 'Minute trick' },
    { id: 'many', label: 'Many servers' },
  ],
  start: 'pace',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'A customer sending requests, a rate limiter, and the API behind it',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  extra: tryIt,
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'Tell them when to come back',
      html: 'A good “429” answer also says <a href="https://alivedise.github.io/backend-engineering-essentials/distributed-systems/distributed-rate-limiting-algorithms">how long to wait</a>, in a field called Retry-After. Otherwise, everyone just tries again at once.',
    },
    {
      title: 'Wait longer each time',
      html: 'On the other side, a good app <a href="https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html">slows down</a> after a “no”: it waits 1 second, then 2, then 4.',
    },
    {
      title: 'Read and add in one step',
      html: 'If two servers read “4” from the shared counter at the same time, both let a request through. So <a href="https://redis.io/blog/api-throttling-algorithms-patterns/">checking and counting</a> must be one single step.',
    },
    {
      title: 'What if the counter is down?',
      html: 'Decide it before it happens: let everyone in, and risk too much work, or let nobody in, and be closed for everyone.',
    },
  ],
  small: 'All numbers are made up. The bucket is called a “token bucket”. Counting per minute is a “fixed window”, and counting the last 60 seconds is a “sliding window”. In “Minute trick”, one minute is shown as a few seconds.',
};
