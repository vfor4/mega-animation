import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type LiveStory } from './story';

export const liveUpdates: Lesson<LiveStory> = {
  id: 'live-updates',
  name: 'Live updates',
  title: 'Live updates animation',
  heading: 'Live updates',
  intro: 'A new message is on the server. How does it get onto the screen, without anybody pressing reload? That’s harder than it sounds, because a server can only answer. It can’t call the browser by itself.',
  question: 'What happens?',
  choices: [
    { id: 'problem', label: 'The problem' },
    { id: 'ways', label: 'Four ways' },
    { id: 'drop', label: 'Connection drops' },
    { id: 'many', label: 'Several servers' },
    { id: 'all', label: 'Compare all' },
  ],
  variants: {
    ways: { question: 'Which one?', choices: [{ id: 'poll', label: 'Polling' }, { id: 'long', label: 'Long polling' }, { id: 'sse', label: 'Server-sent events' }, { id: 'ws', label: 'WebSocket' }] },
    drop: { question: 'With', choices: [{ id: 'sse', label: 'Server-sent events' }, { id: 'ws', label: 'WebSocket' }] },
    many: { question: 'The servers', choices: [{ id: 'no', label: 'They don’t talk' }, { id: 'yes', label: 'They tell each other' }] },
  },
  choiceWidth: '28%',
  start: 'problem',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Mia’s browser, a server and Tom, with messages and requests that travel between them',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'Which one should I take?',
      html: 'Order status or a dashboard: polling is fine. Notifications, live scores, progress or AI answers: server-sent events. Chats, games or editing together: WebSocket.',
    },
    {
      title: 'Six connections, that’s all',
      html: 'With the old HTTP/1.1, a browser only opens <a href="https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events">6 connections</a> to one site. With server-sent events, six open tabs use them all up. With HTTP/2, it’s not a problem.',
    },
    {
      title: 'Is anybody still there?',
      html: 'If a phone loses the network, the server often doesn’t notice. So send a small “ping” now and then, and close the connection if nothing comes back.',
    },
    {
      title: 'Things in between',
      html: 'Load balancers and proxies like to close connections that are quiet for a minute or so. The ping helps here too, or you change their time limit.',
    },
    {
      title: 'Open connections cost memory',
      html: 'Every user who’s online keeps one open, even if nothing happens. So your server should be able to hold many of them without one thread for each.',
    },
    {
      title: 'When the app is closed',
      html: 'All four ways only work while the page is open. For everything else, you need push notifications, which go through Google, Apple or the browser’s maker.',
    },
  ],
  small: 'The chat and the times are made up. In real life, a message only needs some milliseconds to travel, and polling often waits longer than 2 seconds.',
};
