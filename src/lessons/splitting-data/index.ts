import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type SplitStory } from './story';

export const splittingData: Lesson<SplitStory> = {
  id: 'splitting-data',
  name: 'Splitting data',
  title: 'Splitting data animation',
  heading: 'Splitting data over servers',
  intro: 'Your data doesn’t fit on one database any more, so you split it. Each server gets a part of the users. The hard question comes later: what has to move when one more server is added?',
  question: 'What happens?',
  choices: [
    { id: 'add', label: 'Add a server' },
    { id: 'dies', label: 'A server dies' },
    { id: 'star', label: 'A star' },
    { id: 'key', label: 'What do you ask?' },
  ],
  variants: {
    add: { question: 'With', choices: [{ id: 'mod', label: 'Simple rule' }, { id: 'ring', label: 'Ring' }, { id: 'slots', label: 'Fixed slots' }] },
    dies: { question: 'On the ring', choices: [{ id: 'one', label: 'One place each' }, { id: 'many', label: 'Many places each' }] },
    star: { question: 'Her page is', choices: [{ id: 'one', label: 'On one server' }, { id: 'copies', label: 'Copied to all' }] },
    key: { question: 'You search', choices: [{ id: 'id', label: 'By user ID' }, { id: 'mail', label: 'By email' }] },
  },
  start: 'add:mod',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Users that are split over several servers, and a ring or a table that says who belongs where',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'Do it late',
      html: 'Splitting makes everything harder. So first try an index, a cache, a bigger machine and <b>read replicas</b>. Split when there are too many writes, or too much data for one server.',
    },
    {
      title: 'Sharding or partitioning?',
      html: 'A part of the data is called a shard or a partition. Many people use both words for the same thing. In PostgreSQL, partitions usually stay on the same server.',
    },
    {
      title: 'Splitting by range',
      html: 'You can also split by name or date, like A to F, G to M. Then it’s easy to ask for a whole range. But with dates, today’s server gets all the new data.',
    },
    {
      title: 'Two users on two servers',
      html: 'If Mia sends money to Tom, and they’re on different servers, one normal transaction isn’t enough. That’s where the saga pattern comes in.',
    },
    {
      title: 'A shard is more than one server',
      html: 'Every shard has its own replicas. So if a server dies, one of its copies takes over. Splitting is for size, copies are for safety.',
    },
    {
      title: 'Ring or slots?',
      html: 'The ring came first, <a href="https://people.csail.mit.edu/karger/Papers/web.pdf">for caches</a> on the web in 1997. Slots are easier to understand and to control, so <a href="https://redis.io/docs/latest/operate/oss_and_stack/management/scaling/">Redis Cluster</a> uses them. In an interview, you can explain either one.',
    },
  ],
  small: 'The users and servers are made up, and with only 24 users, the numbers jump around more than in real life. The places on the ring come from a hash of the ID, so they look random. Real systems use many more slots or places.',
};
