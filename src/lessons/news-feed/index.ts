import type { Lesson } from '../lesson';
import { calculator } from './calculator';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type FeedStory } from './story';

export const newsFeed: Lesson<FeedStory> = {
  id: 'news-feed',
  name: 'News feed',
  title: 'News feed animation',
  heading: 'How a news feed works',
  intro: 'You open the app, and the newest posts of everybody you follow are there, already sorted. Somebody has to do that work. The big question is when: at the moment you open the app, or earlier, when a post is written?',
  question: 'What happens?',
  choices: [
    { id: 'open', label: 'Open the app' },
    { id: 'post', label: 'Somebody posts' },
    { id: 'star', label: 'A star posts' },
  ],
  variants: {
    open: { question: 'How?', choices: [{ id: 'collect', label: 'Collect on read' }, { id: 'copy', label: 'Copy on post' }] },
    post: { question: 'How?', choices: [{ id: 'collect', label: 'Collect on read' }, { id: 'copy', label: 'Copy on post' }] },
    star: { question: 'How?', choices: [{ id: 'copy', label: 'Copy to everybody' }, { id: 'mix', label: 'Mix of both' }] },
  },
  choiceWidth: '28%',
  start: 'open:collect',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Four authors with their posts, the server with ready feeds, and three users',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  extra: calculator,
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'Two names for the interview',
      html: 'Copying when somebody posts is called <b>fan-out on write</b>, or push. Collecting when somebody reads is <b>fan-out on read</b>, or pull.',
    },
    {
      title: 'Only the number is copied',
      html: 'A feed is just a list of post numbers. The text, the pictures and the likes are loaded at the end. So a copy is tiny, and an edited or deleted post is right everywhere.',
    },
    {
      title: 'People who never come',
      html: 'Many users haven’t opened the app for months. Copying posts for them is wasted work. So drop their feed, and collect it once when they come back.',
    },
    {
      title: 'Feeds have an end',
      html: 'Nobody scrolls back to last year. So a ready feed only keeps the newest few hundred posts, usually in memory, for example in Redis.',
    },
    {
      title: 'Real numbers',
      html: 'Around 2013, Twitter had about 6,000 new posts per second, but <a href="https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/">300,000 feeds were opened</a>. That’s 50 times more, so the work was better done when posting.',
    },
    {
      title: 'Not sorted by time',
      html: 'Today, most feeds show first what you’ll probably like. The first part stays the same: get a few hundred posts quickly. Then a model puts them in order.',
    },
  ],
  small: 'The people, the numbers and the times are made up, except for the ones from Twitter. In real life, all of this takes milliseconds, and only the 10 million copies take longer.',
};
