import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type GfsStory } from './story';

const PAPER = 'https://web.eecs.umich.edu/~manosk/assets/papers/gfs.pdf';

export const gfs: Lesson<GfsStory> = {
  id: 'gfs',
  name: 'GFS',
  title: 'GFS animation',
  heading: 'GFS: huge files on machines that fail',
  intro: 'The Google File System cuts big files into chunks and keeps three copies of each. One master knows where everything is, but the data itself never goes through it.',
  question: 'What happens?',
  choices: [
    { id: 'read', label: 'Read' },
    { id: 'write', label: 'Write' },
    { id: 'append', label: 'Append' },
    { id: 'die', label: 'Server dies' },
    { id: 'crash', label: 'Master crashes' },
    { id: 'disk', label: 'Bad disk' },
  ],
  start: 'read',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Clients, the master, and four servers with chunks',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else is in the paper',
  notes: [
    {
      title: 'Why are chunks so big?',
      html: `With <a href="${PAPER}">64 MB</a> per chunk, clients rarely have to ask the master, and the whole list fits into its memory: less than 64 bytes per chunk.`,
    },
    {
      title: 'When a chunk is full',
      html: `If a new record doesn’t fit any more, the primary <a href="${PAPER}">fills up the rest</a> of the chunk, and the client tries again in the next one.`,
    },
    {
      title: 'Deleted files stay a while',
      html: `A deleted file only gets a hidden name. It’s really removed <a href="${PAPER}">after three days</a>, so mistakes can be undone.`,
    },
    {
      title: 'Shadow masters',
      html: `While the master is down, other machines can <a href="${PAPER}">still answer readers</a>. Their list can be a little behind.`,
    },
    {
      title: '“Consistent” and “defined”',
      html: `Consistent: all copies are the same. Defined: they’re the same, and you see one whole write, <a href="${PAPER}">not a mix</a> of several.`,
    },
    {
      title: 'Snapshots',
      html: 'A copy of a huge file is made almost at once. Both files first share the same chunks, and a chunk is only copied when somebody changes it.',
    },
  ],
  small: 'This follows the paper by Sanjay Ghemawat, Howard Gobioff and Shun-Tak Leung from 2003. The files are made up, and real clusters had hundreds of servers. The paper calls the servers “chunkservers”, and the copies “replicas”. Times aren’t to scale.',
};
