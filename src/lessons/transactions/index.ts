import type { Choice, Lesson } from '../lesson';
import { LEVELS, type Level } from './database';
import { axis, drawStage, drawTrace } from './drawing';
import { overview, PROBLEMS } from './overview';
import { plan, type TransactionStory } from './story';

const POSTGRES = 'https://www.postgresql.org/docs/current/transaction-iso.html';

const at = (...levels: Level[]): Choice[] => levels.map((id) => ({ id, label: LEVELS[id] }));
const tryWith = (choices: Choice[]) => ({ question: 'Try it with', choices });

export const transactions: Lesson<TransactionStory> = {
  id: 'transactions',
  name: 'Transactions',
  title: 'Transactions animation',
  heading: 'Transactions: what do others see?',
  intro: 'A database does many things at the same time. A transaction groups several steps, so that they count together or not at all. The isolation level decides how much two of them notice of each other.',
  question: 'What happens?',
  choices: [{ id: 'basic', label: 'Basics' }, ...Object.entries(PROBLEMS).map(([id, label]) => ({ id, label })), { id: 'dead', label: 'Deadlock' }],
  choiceWidth: '22%',
  variants: {
    basic: { question: 'How does it go?', choices: [{ id: 'ok', label: 'All goes well' }, { id: 'crash', label: 'Crash halfway' }] },
    dirty: tryWith(at('ru', 'rc', 'rr', 's')),
    row: tryWith(at('rc', 'rr', 's')),
    phantom: tryWith(at('rc', 'rr', 's')),
    lost: tryWith([...at('rc', 'rr', 's'), { id: 'atomic', label: 'Atomic update' }, { id: 'lock', label: 'FOR UPDATE' }, { id: 'ver', label: 'Version column' }]),
    skew: tryWith(at('rc', 'rr', 's')),
    dead: { question: 'Which order?', choices: [{ id: 'mix', label: 'Different order' }, { id: 'order', label: 'Same order' }] },
  },
  start: 'basic:ok',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'A table with versions of its rows, and two transactions that use it',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  extra: overview,
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: '@Transactional isn’t enough',
      html: `Spring uses <a href="https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/transaction/annotation/Isolation.html">the database’s default level</a>, and in PostgreSQL that’s <a href="${POSTGRES}">Read Committed</a>. Lost updates and write skew are still possible there.`,
    },
    {
      title: 'Retry the whole thing',
      html: `After a serialization error, start <a href="${POSTGRES}">from the beginning</a>, with all the reads too. The error code to look for is 40001.`,
    },
    {
      title: 'When does a snapshot start?',
      html: `Not at BEGIN, but at <a href="${POSTGRES}">the first query</a>. At Read Committed, every statement gets a new one.`,
    },
    {
      title: 'MySQL is different',
      html: 'Its default is <a href="https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html">Repeatable Read</a>. But in the lost update case it gives no error at that level: the second write simply wins.',
    },
    {
      title: 'Old versions need cleaning',
      html: 'PostgreSQL removes them later, when no snapshot can see them any more. This is called vacuum. A transaction that stays open for hours holds it up.',
    },
    {
      title: 'Which level should I use?',
      html: 'The default is fine for most work, if you protect “read, then write” with one of the fixes in the lost update case. Serializable is the safest, but needs retries.',
    },
  ],
  small: 'This shows PostgreSQL. The people, prices and times are made up, and everything is slowed down. “Row changes” is called a non-repeatable read, and “New row” a phantom read. Keeping several versions of a row is called MVCC.',
};
