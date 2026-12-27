import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type CapStory } from './story';

export const cap: Lesson<CapStory> = {
  id: 'cap',
  name: 'CAP',
  title: 'CAP animation',
  heading: 'CAP: when the network breaks',
  intro: 'Your data is on servers in different cities, and suddenly they can’t talk to each other. A user is waiting for an answer. Should the server answer with what it has, or say no? That’s all CAP is about.',
  question: 'What happens?',
  choices: [
    { id: 'cut', label: 'Network breaks' },
    { id: 'three', label: 'Three servers' },
    { id: 'merge', label: 'Back together' },
    { id: 'ask', label: 'Ask how many?' },
  ],
  variants: {
    cut: { question: 'The servers', choices: [{ id: 'yes', label: 'Always answer' }, { id: 'no', label: 'Rather say no' }] },
    three: { question: 'It breaks into', choices: [{ id: '21', label: '2 and 1' }, { id: '111', label: '1, 1 and 1' }] },
    merge: { question: 'And then?', choices: [{ id: 'last', label: 'The last change wins' }, { id: 'both', label: 'Keep both changes' }] },
    ask: { question: 'How many?', choices: [{ id: '11', label: '1 to write, 1 to read' }, { id: '22', label: '2 and 2' }, { id: '31', label: '3 to write, 1 to read' }] },
  },
  start: 'cut:yes',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Two users, servers in different cities, and a connection between them that breaks',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'It’s not “pick two of three”',
      html: 'You can’t choose if the network breaks, it just happens. Your only choice is what to do <b>then</b>. Eric Brewer, who came up with CAP, calls the old sentence <a href="https://www.infoq.com/articles/cap-twelve-years-later-how-the-rules-have-changed">misleading</a>.',
    },
    {
      title: 'What the letters mean',
      html: '<b>C</b>, consistency: everybody sees the newest data. <b>A</b>, availability: every server that runs gives a real answer. <b>P</b>, partition: the network is split. It isn’t the same C as in ACID.',
    },
    {
      title: 'What do real cash machines do?',
      html: 'Something in between. Without a connection, many still give you money, but only up to a small limit. If it was too much, the bank gets it back later.',
    },
    {
      title: 'One app, many choices',
      html: 'A shop can always take things into the cart, but be strict when it sells the last one. So don’t choose for the whole system, choose for each kind of data.',
    },
    {
      title: 'Slow is like broken',
      html: 'A server can’t see if the other one is gone, or only slow. So it waits for a certain time, and then it has to decide. A short time limit means that it has to choose more often.',
    },
    {
      title: 'Why 3 or 5 servers?',
      html: 'With two, more than half means both, so one break stops everything. A fourth server doesn’t help either: like with three, <a href="https://etcd.io/docs/v3.3/faq/">only one may be missing</a>.',
    },
  ],
  small: 'The account, the shop and the times are made up. Be careful with calling a whole database “CP” or “AP”: many can do both, depending on the settings, and some <a href="https://martin.kleppmann.com/2015/05/11/please-stop-calling-databases-cp-or-ap.html">fit neither</a>. With “2 and 2”, there are rare exceptions, when several changes happen at the same time.',
};
