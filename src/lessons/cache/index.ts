import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type CacheStory } from './story';

const CACHE_ASIDE = 'https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside';
const CHALLENGES = 'https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies';

export const cache: Lesson<CacheStory> = {
  id: 'cache',
  name: 'Cache',
  title: 'Cache animation',
  heading: 'Cache: keep a copy close by',
  intro: 'Asking the database again and again for the same thing is slow. A cache keeps copies of the answers in fast memory. The hard part is that a copy can be old, missing, or gone.',
  question: 'What happens?',
  choices: [
    { id: 'hit', label: 'The basics' },
    { id: 'old', label: 'Old price' },
    { id: 'rush', label: 'All at once' },
    { id: 'full', label: 'Cache is full' },
    { id: 'down', label: 'Cache goes down' },
  ],
  start: 'hit',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'The Shop service, a cache with three places, and a database that does three questions at a time',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'How long should a copy live?',
      html: `Too short, and there are many misses. Too long, and people see <a href="${CACHE_ASIDE}">old data</a>. Things that rarely change can stay longer.`,
    },
    {
      title: 'Two time limits are better',
      html: `After the first one, the shop tries to get a fresh copy. If the database doesn’t answer, it can <a href="${CHALLENGES}">keep using the old one</a> until the second one.`,
    },
    {
      title: 'One cache or many?',
      html: `Each copy of a service can also have a small cache in its own memory. That’s even faster, but two of them can give <a href="${CACHE_ASIDE}">different answers</a>.`,
    },
    {
      title: 'Count the hits',
      html: `If most questions are misses, the cache only adds <a href="${CHALLENGES}">cost and trouble</a>. So measure how often it really helps.`,
    },
  ],
  small: 'The shop, the prices and the times are made up, and everything is slowed down a lot. The way the Shop works here is called “cache-aside”. The time limit is also called TTL, “time to live”, and sharing one answer is called “request coalescing”.',
};
