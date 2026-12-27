import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type OAuthStory } from './story';

export const oauth: Lesson<OAuthStory> = {
  id: 'oauth',
  name: 'OAuth',
  title: 'OAuth animation',
  heading: 'OAuth: log in without giving your password away',
  intro: 'Your app wants to read a user’s calendar, which is stored at another company. OAuth lets it do that without ever seeing the password. The trick is who gets which key, and for how long.',
  question: 'What happens?',
  choices: [
    { id: 'code', label: 'Normal login' },
    { id: 'stolen', label: 'Stolen code' },
    { id: 'service', label: 'Two services' },
    { id: 'expire', label: 'Token expires' },
    { id: 'logout', label: 'Logout' },
  ],
  variants: {
    stolen: { question: 'How?', choices: [{ id: 'no', label: 'Without PKCE' }, { id: 'pkce', label: 'With PKCE' }] },
    expire: { question: 'And then?', choices: [{ id: 'ok', label: 'Nothing bad' }, { id: 'thief', label: 'A thief has it too' }] },
    logout: { question: 'Who checks it?', choices: [{ id: 'jwt', label: 'The API itself' }, { id: 'ask', label: 'The login server' }] },
  },
  choiceWidth: '28%',
  start: 'code',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'A browser, an app, a login server and an API, and the tokens that travel between them',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notesLabel: 'What else to know',
  notes: [
    {
      title: 'OAuth isn’t the login itself',
      html: 'It only says what an app may do. To learn <b>who</b> the user is, OpenID Connect is added on top. It’s behind most “Log in with …” buttons, and gives your app one more token: the ID token.',
    },
    {
      title: 'Anybody can read a JWT',
      html: 'It has three parts: which algorithm, the content, and the signature. The signature stops people from changing it, but not from reading it. So never put secrets in it.',
    },
    {
      title: 'Always use PKCE',
      html: 'It was made for phone apps, but the <a href="https://datatracker.ietf.org/doc/html/rfc9700">current rules</a> say that login servers must support it, and it’s a good idea for normal web apps too. You say it like “pixy”.',
    },
    {
      title: 'Tokens in the browser?',
      html: 'If bad code gets into your page, it can take every token that’s there. The <a href="https://www.rfc-editor.org/info/rfc10017/">safest way</a> is the one in “Normal login”: your server keeps them, and the browser gets a cookie.',
    },
    {
      title: 'Ask for little',
      html: 'A <b>scope</b> says what a token may do, for example only read the calendar. If the token is stolen, the thief can’t do more than that.',
    },
    {
      title: 'Two old ways to avoid',
      html: 'Sending the token directly through the browser (implicit), and typing the password into the app itself. You’ll still find both in old articles, but don’t use them any more.',
    },
  ],
  small: 'The app and the user are made up, and the times are much shorter than in real life. Often, an access token lives for some minutes up to an hour, and a refresh token for days or months. Not every login server changes the refresh token each time.',
};
