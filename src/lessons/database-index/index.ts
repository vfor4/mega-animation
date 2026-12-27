import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { sections } from './sections';
import { plan, type IndexStory } from './story';

export const databaseIndex: Lesson<IndexStory> = {
  id: 'database-index',
  name: 'Database index',
  title: 'Database index animation',
  heading: 'Database index: a shortcut to your rows',
  intro: 'Without an index, a database has to look at every row to find one. An index keeps one column in order, as a tree. So a few steps are enough, even with millions of rows.',
  question: 'What happens?',
  choices: [
    { id: 'none', label: 'No index' },
    { id: 'one', label: 'With index' },
    { id: 'range', label: 'Range' },
    { id: 'only', label: 'Index only' },
    { id: 'insert', label: 'Insert' },
    { id: 'many', label: 'No help' },
  ],
  start: 'none',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'An index as a tree of pages, and the pages of the table below it',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  extra: sections,
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'Why so few steps?',
      html: 'Here, a page has space for 4 values. A real one has space for hundreds. So three levels are enough for a million rows, and four for a billion.',
    },
    {
      title: 'In between: the bitmap scan',
      html: 'With a medium number of hits, PostgreSQL first collects all the places from the index. Then it reads each table page only once, in order.',
    },
    {
      title: 'Ask the database',
      html: 'Put EXPLAIN in front of a query to see if it uses an index. Try it <a href="https://www.postgresql.org/docs/current/indexes-examine.html">with real data</a>: with ten rows, it hardly ever does.',
    },
    {
      title: 'Answer from the index alone',
      html: 'If a query also needs the name, you can store it in the index: <a href="https://www.postgresql.org/docs/current/indexes-index-only-scans.html">CREATE INDEX … (points) INCLUDE (name)</a>. It makes the index bigger, though.',
    },
    {
      title: 'Every index costs something',
      html: 'Each INSERT has to update all of them, and they take up space. So delete the ones that nobody uses.',
    },
    {
      title: 'Already there',
      html: 'PostgreSQL makes an index for every primary key and UNIQUE column by itself. But not for foreign keys. People often forget that one.',
    },
  ],
  small: 'This shows a B-tree index in PostgreSQL. The customers are made up, and the pages are tiny. The way the data is spread over the leaves is also known as a B+ tree. Reading a table from start to end is called a sequential scan.',
};
