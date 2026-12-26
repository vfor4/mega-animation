import { circuitBreaker } from './circuit-breaker';
import { cache } from './cache';
import { database } from './database';
import { frontDoor } from './front-door';
import type { Lesson } from './lesson';
import { moreServers } from './more-servers';
import { messages } from './messages';
import { oneRequest } from './one-request';
import { outbox } from './outbox';
import { reading } from './reading';
import { saga } from './saga';
import { sagaTrouble } from './saga-trouble';
import { sharding } from './sharding';
import { splittingUp } from './splitting-up';
import { strategy } from './strategy';
import { timeoutRetry } from './timeout-retry';
import { waiting } from './waiting';

export interface Track { title: string; about: string; lessons: Lesson[] }

/** Every lesson of the site, in the order to learn them. */
export const tracks: Track[] = [
  { title: 'Systems', about: 'Start with one request and build up to a whole system.', lessons: [oneRequest, moreServers, cache, database, sharding] },
  { title: 'Microservices', about: 'Cut one online shop into services, and solve the problems that come with it, one by one.', lessons: [splittingUp, frontDoor, waiting, timeoutRetry, circuitBreaker, messages, outbox, saga, sagaTrouble, reading] },
  { title: 'Design patterns', about: 'Useful ways to organise code, shown in a system that runs.', lessons: [strategy] },
];

export const lessons: Lesson[] = tracks.flatMap((t) => t.lessons);
export const address = (lesson: Lesson) => `#/${lesson.id}`;
