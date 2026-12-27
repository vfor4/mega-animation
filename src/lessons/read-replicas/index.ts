import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type ReplicaStory } from './story';

export const readReplicas: Lesson<ReplicaStory> = {
  id: 'read-replicas',
  name: 'Read replicas',
  title: 'Read replicas animation',
  heading: 'Read replicas',
  intro: 'Copies of your database can answer a lot of reads. But a copy is always a little behind the original, and that’s where all the strange problems come from. Here, every change is a new comment on a page.',
  question: 'What happens?',
  choices: [
    { id: 'normal', label: 'Normal day' },
    { id: 'own', label: 'Change is gone' },
    { id: 'back', label: 'Back in time' },
    { id: 'dead', label: 'The primary dies' },
  ],
  variants: {
    own: { question: 'Read where?', choices: [{ id: 'any', label: 'From any replica' }, { id: 'primary', label: 'From the primary' }] },
    back: { question: 'Read where?', choices: [{ id: 'any', label: 'Any replica' }, { id: 'same', label: 'Always the same one' }] },
    dead: { question: 'The primary', choices: [{ id: 'no', label: 'It doesn’t wait' }, { id: 'wait', label: 'It waits for a replica' }] },
  },
  start: 'normal',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'An app, a primary database and two replicas, with numbered changes that travel from the primary to the copies',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'Only for reads',
      html: 'Every replica has to make all the changes too. So more replicas don’t help if you have too many <b>writes</b>. Then you need sharding, which means splitting the data.',
    },
    {
      title: 'A replica isn’t a backup',
      html: 'If somebody deletes a table by mistake, it’s deleted on every replica a moment later. So you still need real backups.',
    },
    {
      title: 'How far behind?',
      html: 'In PostgreSQL, a replica is <a href="https://www.postgresql.org/docs/16/warm-standby.html">usually less than a second</a> behind. Watch it all the time, and take a replica out if it falls too far back.',
    },
    {
      title: 'Who says the primary is dead?',
      html: 'Maybe only the network is broken. If two databases both think they’re the primary, the data gets mixed up. So several servers should vote, for example with Patroni.',
    },
    {
      title: 'A smarter way than “a few seconds”',
      html: 'Every change has a position in the log. The app can remember the position of Mia’s last write, and use any replica that has already got that far.',
    },
    {
      title: 'Good for big reports',
      html: 'Put slow queries on a replica of their own, and your users don’t feel them. Very long queries can be cancelled there, though, when a change needs the same rows.',
    },
  ],
  small: 'The page, the numbers and the delays are made up. The delays are much longer here, so that you can see them. “Dies: it waits” is called synchronous replication, and the other one asynchronous. By default, PostgreSQL <a href="https://www.postgresql.org/docs/current/warm-standby.html">doesn’t wait</a>.',
};
