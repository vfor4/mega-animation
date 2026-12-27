import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type PoolStory } from './story';

export const connectionPool: Lesson<PoolStory> = {
  id: 'connection-pool',
  name: 'Connection pool',
  title: 'Connection pool animation',
  heading: 'Connection pool',
  intro: 'Your app keeps a few database connections open and lends them to the requests. That works for a surprising number of users, as long as everybody gives them back quickly. If not, the whole app stands still.',
  question: 'What happens?',
  choices: [
    { id: 'normal', label: 'Normal day' },
    { id: 'slow', label: 'Slow query' },
    { id: 'leak', label: 'Never given back' },
    { id: 'outside', label: 'Calls a service' },
    { id: 'size', label: 'Pool size' },
  ],
  variants: {
    slow: { question: 'With', choices: [{ id: 'no', label: 'No time limit' }, { id: 'limit', label: 'Stop after 2 seconds' }] },
    leak: { question: 'And then?', choices: [{ id: 'no', label: 'The code forgets it' }, { id: 'fix', label: 'Always given back' }] },
    outside: { question: 'Meanwhile', choices: [{ id: 'hold', label: 'Keep the connection' }, { id: 'give', label: 'Give it back first' }] },
    size: { question: 'Pool of', choices: [{ id: '2', label: '2 connections' }, { id: '5', label: '5 connections' }, { id: '20', label: '20 connections' }] },
  },
  choiceWidth: '28%',
  start: 'normal',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Requests that wait, a pool of connections, and a database with four cores',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'Why not a new one each time?',
      html: 'For a new connection, both sides have to say hello, check the password and often agree on encryption. In PostgreSQL, the database even starts a new process for it.',
    },
    {
      title: 'How many should I have?',
      html: 'The makers of HikariCP suggest starting near <a href="https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing">twice the number of cores</a> of the database, plus one for a classic hard disk. Then test it.',
    },
    {
      title: 'Count all your servers',
      html: '10 app servers with a pool of 20 are 200 connections. PostgreSQL allows 100 by default. If you have many servers, put a shared pool in between, like PgBouncer.',
    },
    {
      title: 'Don’t wait forever',
      html: 'Set a time limit for getting a connection, a few seconds for example. A quick error is better than a request that hangs, and the user can try again.',
    },
    {
      title: 'Two for one request',
      html: 'If a request holds one connection and needs a second one, all of them can wait for each other, and nobody ever finishes. So use one per request.',
    },
    {
      title: 'What to watch',
      html: 'How many are in use, how many requests are waiting, and how long they wait. If somebody waits all the time, find out who holds the connections before you make the pool bigger.',
    },
  ],
  small: 'The app and the numbers are made up. In real life, most queries only take a few milliseconds, so the same pool can serve many more users than here.',
};
