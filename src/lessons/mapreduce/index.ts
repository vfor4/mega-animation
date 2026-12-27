import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type MapReduceStory } from './story';
import { words } from './words';

const PAPER = 'https://usenix.org/event/osdi04/tech/full_papers/dean/dean_html';

export const mapReduce: Lesson<MapReduceStory> = {
  id: 'mapreduce',
  name: 'MapReduce',
  title: 'MapReduce animation',
  heading: 'MapReduce: count words on many machines',
  intro: 'You write two small functions, map and reduce. The system runs them on many machines, moves the data in between, and repeats the work when a machine fails.',
  question: 'What happens?',
  choices: [
    { id: 'run', label: 'Normal run' },
    { id: 'die', label: 'Worker dies' },
    { id: 'slow', label: 'Slow worker' },
    { id: 'hot', label: 'Hot key' },
  ],
  start: 'run',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'The master, four workers with their disks, and the output files',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  extra: words,
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else is in the paper',
  notes: [
    {
      title: 'The MIT lab is simpler',
      html: 'In the lab, workers ask the coordinator for tasks, and <a href="https://pdos.csail.mit.edu/6.824/quizzes/q21-1.pdf">no reduce task is handed out</a> before all map tasks are done. A task that takes longer than <a href="https://pdos.csail.mit.edu/6.824/labs/lab-mr.html">10 seconds</a> goes to another worker.',
    },
    {
      title: 'If the master dies',
      html: `There’s only one master, so that’s rare. In the paper, <a href="${PAPER}">the job just stops</a>, and the program can start it again.`,
    },
    {
      title: 'How many tasks?',
      html: `The splits are <a href="${PAPER}">16 to 64 MB</a>, and there are many more tasks than machines. One example: 200,000 map tasks and 5,000 reduce tasks on 2,000 machines.`,
    },
    {
      title: 'Backup tasks are worth it',
      html: `A big sorting job in the paper took <a href="${PAPER}">44% longer</a> without them. They cost only a few percent more work.`,
    },
    {
      title: 'A record that always crashes',
      html: `Sometimes one broken record kills every worker that reads it. When it happens more than once, the master can tell the next worker to <a href="${PAPER}">skip it</a>.`,
    },
    {
      title: 'Your functions must be repeatable',
      html: `Tasks can run twice. If map and reduce always give the same answer for the same input, <a href="${PAPER}">nobody can tell</a> from the result.`,
    },
  ],
  small: 'This follows the paper by Jeffrey Dean and Sanjay Ghemawat from 2004. The job, its times and the hot key are made up. Each split has 2 copies here to keep the picture small, but GFS normally keeps 3. A file called 2-1 comes from map 2 and is for reduce 1.',
};
