import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type RetryStory } from './story';

export const retryStorm: Lesson<RetryStory> = {
  id: 'retry-storm',
  name: 'Retry storm',
  title: 'Retry storm animation',
  heading: 'When retries make it worse',
  intro: 'No answer? Then just try again. For a small problem, that’s a good idea. But if everybody does it at the same time, a server can stay down for hours, although the real problem is long gone.',
  question: 'What happens?',
  choices: [
    { id: 'storm', label: 'A short problem' },
    { id: 'help', label: 'What helps' },
    { id: 'wave', label: 'All at once' },
    { id: 'layer', label: 'Many layers' },
  ],
  variants: {
    storm: { question: 'No answer?', choices: [{ id: 'yes', label: 'The app tries again' }, { id: 'no', label: 'No retries' }] },
    help: { question: 'What helps?', choices: [{ id: 'back', label: 'Wait longer' }, { id: 'budget', label: 'A budget' }, { id: 'shed', label: 'The server says no' }] },
    wave: { question: 'They wait', choices: [{ id: 'no', label: 'Everybody the same' }, { id: 'yes', label: 'A random time' }] },
    layer: { question: 'Who tries again?', choices: [{ id: 'all', label: 'Every layer' }, { id: 'one', label: 'Only one layer' }] },
  },
  start: 'storm:yes',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Users that send requests, and a server with a line of requests',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'This really happens',
      html: 'Researchers read hundreds of reports about big outages. In one group, the ones that go on although the cause is gone, <a href="https://www.usenix.org/publications/loginonline/metastable-failures-wild">more than half</a> were kept alive by retries.',
    },
    {
      title: 'How to get out of it',
      html: 'A restart alone often doesn’t help, because the traffic is still there. You have to let in fewer requests until the line is empty, and then slowly open again.',
    },
    {
      title: 'Is it safe to try twice?',
      html: 'Maybe the first try worked, and only the answer got lost. So only repeat things that may happen twice, or use an <b>idempotency key</b>.',
    },
    {
      title: 'Not every error is worth it',
      html: 'If the password is wrong, it’s still wrong the next time. Only try again when it could help, like after a timeout or a 503.',
    },
    {
      title: 'Tell others when to stop',
      html: 'Send the time limit along with the request. Then a server can see that nobody waits any more, and throw the request away instead of working on it.',
    },
    {
      title: 'And the circuit breaker?',
      html: 'It fits well with this. A retry is for one small error. The breaker stops all requests for a while, when nearly everything fails.',
    },
  ],
  small: 'The server and all the numbers are made up, but nothing on this page is drawn by hand: every line comes from a small simulation with these rules. Real servers handle hundreds of requests at the same time, and their problems last longer.',
};
