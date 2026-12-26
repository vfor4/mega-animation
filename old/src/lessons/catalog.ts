import { database } from './database';
import { failingService } from './failing-service';
import { frontDoor } from './front-door';
import type { Lesson } from './lesson';
import { messages } from './messages';
import { moreServers } from './more-servers';
import { oneRequest } from './one-request';
import { outbox } from './outbox';
import { reading } from './reading';
import { saga } from './saga';
import { sagaTrouble } from './saga-trouble';
import { splittingUp } from './splitting-up';
import { strategy } from './strategy';
import { waiting } from './waiting';

/** A lesson in the overview. Without `lesson` it is planned, but not built yet. */
export interface Entry {
  title: string;
  about: string;
  lesson?: Lesson;
}

export interface Track {
  title: string;
  about: string;
  entries: Entry[];
}

const ready = (lesson: Lesson): Entry => ({ title: lesson.title, about: lesson.idea, lesson });

/** Every lesson of the site, in the order to learn them. */
export const tracks: Track[] = [
  {
    title: 'Systems',
    about: 'Start with one request and build up to a whole system. Each lesson continues from the last one.',
    entries: [
      ready(oneRequest),
      ready(moreServers),
      ready(database),
      { title: 'System design', about: 'A URL shortener, a chat and a news feed.' },
    ],
  },
  {
    title: 'Microservices',
    about: 'Cut one online shop into services, and solve the problems that come with it, one by one.',
    entries: [splittingUp, frontDoor, waiting, failingService, messages, outbox, saga, sagaTrouble, reading].map(ready),
  },
  {
    title: 'Design patterns',
    about: 'Useful ways to organise code, shown with the objects that run it. Take them in any order.',
    entries: [
      ready(strategy),
      { title: 'Observer', about: 'Tell everyone who wants to know when something changes.' },
      { title: 'Proxy', about: 'Put a stand-in in front of an object, like a cache in front of a database.' },
      { title: 'State', about: 'Let an object behave differently in each state, like a circuit breaker.' },
      { title: 'Decorator', about: 'Add a feature to an object without changing its class.' },
      { title: 'Factory', about: 'Let one place decide which object to make.' },
    ],
  },
];

/** The lessons that can be opened, in order. */
export const lessons: Lesson[] = tracks.flatMap((t) => t.entries.flatMap((e) => e.lesson ?? []));

export const address = (lesson: Lesson) => `#/${lesson.id}`;
