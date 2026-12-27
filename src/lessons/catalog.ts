import { cache } from './cache';
import { cap } from './cap';
import { circuitBreaker } from './circuit-breaker';
import { connectionPool } from './connection-pool';
import { cqrs } from './cqrs';
import { databaseIndex } from './database-index';
import { discovery } from './discovery';
import { eventSourcing } from './event-sourcing';
import { gfs } from './gfs';
import { idempotency } from './idempotency';
import { kafka } from './kafka';
import type { Lesson } from './lesson';
import { liveUpdates } from './live-updates';
import { mapReduce } from './mapreduce';
import { newsFeed } from './news-feed';
import { oauth } from './oauth';
import { outbox } from './outbox';
import { queue } from './queue';
import { rateLimiter } from './rate-limiter';
import { readReplicas } from './read-replicas';
import { releases } from './releases';
import { retryStorm } from './retry-storm';
import { saga } from './saga';
import { splittingData } from './splitting-data';
import { tracing } from './tracing';
import { transactions } from './transactions';

/** Every lesson of the site, in the order they were built. `topics.ts` says how readers see them. */
export const lessons: Lesson<any>[] = [
  saga, outbox, idempotency, circuitBreaker, eventSourcing, cqrs, tracing, discovery, queue, kafka, cache, rateLimiter, mapReduce, gfs, transactions,
  databaseIndex, connectionPool, readReplicas, splittingData, cap, newsFeed, liveUpdates, retryStorm, releases, oauth,
];
