import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type ReleaseStory } from './story';

export const releases: Lesson<ReleaseStory> = {
  id: 'releases',
  name: 'Releases without downtime',
  title: 'Releases without downtime animation',
  heading: 'Releases without downtime',
  intro: 'A new version of your code has to go online while people are using the old one. There are several ways to do it, and each one has its own price. It gets interesting when the new version has a bug.',
  question: 'What happens?',
  choices: [
    { id: 'stop', label: 'Stop and start' },
    { id: 'roll', label: 'Rolling' },
    { id: 'blue', label: 'Blue-green' },
    { id: 'canary', label: 'Canary' },
    { id: 'one', label: 'Only one server' },
    { id: 'column', label: 'Change a column' },
  ],
  variants: {
    stop: { question: 'And then?', choices: [{ id: 'ok', label: 'Version 2 works' }, { id: 'bug', label: 'Version 2 has a bug' }] },
    roll: { question: 'And then?', choices: [{ id: 'ok', label: 'Version 2 works' }, { id: 'bug', label: 'Version 2 has a bug' }] },
    blue: { question: 'And then?', choices: [{ id: 'ok', label: 'Version 2 works' }, { id: 'bug', label: 'Version 2 has a bug' }] },
    canary: { question: 'And then?', choices: [{ id: 'ok', label: 'Version 2 works' }, { id: 'bug', label: 'Version 2 has a bug' }] },
    one: { question: 'And then?', choices: [{ id: 'ok', label: 'Version 2 works' }, { id: 'bug', label: 'Version 2 has a bug' }] },
    column: { question: 'How?', choices: [{ id: 'one', label: 'In one step' }, { id: 'small', label: 'In small steps' }] },
  },
  choiceWidth: '28%',
  start: 'stop:ok',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Users, a load balancer, and servers with an old and a new version',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'Two kinds of health check',
      html: '“Is it running?” and “is it ready for users?” are different questions. A server that has just started may still be connecting to the database, so it shouldn’t get requests yet.',
    },
    {
      title: 'What Kubernetes does',
      html: 'It uses a rolling update. By default, up to <a href="https://kubernetes.io/docs/tasks/run-application/update-deployment-rolling/">25% extra</a> servers may start before old ones stop, so there’s enough power all the time.',
    },
    {
      title: 'Feature flags',
      html: 'You can also bring the new code online switched off, and turn it on later, for a few users first. Then going back is just a click, without a new release.',
    },
    {
      title: 'Even a fast ALTER TABLE can hurt',
      html: 'It needs a short, strong lock. If a long query is running, it has to wait, and everyone else waits behind it. So set a <b>lock_timeout</b> and try again later.',
    },
    {
      title: 'Adding a column is quick',
      html: 'In PostgreSQL, even with a <a href="https://www.postgresql.org/docs/current/ddl-alter.html">fixed default value</a> on a huge table. Changing a column’s type is different: often, the whole table is written again.',
    },
    {
      title: 'Really able to go back?',
      html: 'Only if the old version still works with the data that the new one has written. That’s why the database changes first, in small steps, and is cleaned up last.',
    },
  ],
  small: 'The app, the times and the numbers are made up, and everything is much faster than in real life. In the column case, there’s often one more version in between, which reads the new column but still writes both, so that you can go back.',
};
