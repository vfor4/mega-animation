import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type BreakerStory } from './story';

export const circuitBreaker: Lesson<BreakerStory> = {
  id: 'circuit-breaker',
  name: 'Circuit breaker',
  title: 'Circuit breaker animation',
  heading: 'Circuit breaker: stop calling what’s broken',
  intro: 'When one service stops answering, the services that call it get stuck waiting, and the failure spreads. A circuit breaker stops the calls for a while, so the caller stays alive.',
  question: 'What goes wrong?',
  choices: [
    { id: 'none', label: 'Nothing' },
    { id: 'blip', label: 'One quick error' },
    { id: 'down', label: 'Payment goes down' },
    { id: 'long', label: 'Down for longer' },
  ],
  start: 'down',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Two versions of the Order service calling Payment, one with a circuit breaker, and a close-up of the breaker',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'Real settings are slower',
      html: 'Resilience4j, a Java library, looks at <a href="https://resilience4j.readme.io/docs/circuitbreaker">100 calls and waits 60 seconds</a> by default. It can also count calls that are just too slow.',
    },
    {
      title: 'Don’t retry in step',
      html: 'If every caller waits the same time, they all come back at once. AWS adds <a href="https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter">a random delay</a> to spread them out.',
    },
    {
      title: 'It has a cost',
      html: 'AWS also warns that breakers are <a href="https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter">hard to test and can slow recovery</a>. You can see it here: Payment is back before the breaker finds out.',
    },
    {
      title: 'When you don’t need one',
      html: 'Services that talk through a message queue often have <a href="https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker">their own retries</a>, so a breaker adds little.',
    },
  ],
  small: 'All numbers are made up and small, so you can follow them, and time slows down in places. With a library like Resilience4j, each copy of Order keeps its own breaker. The rule that one failed test opens it again comes from Microsoft’s description. Libraries differ a little.',
};
