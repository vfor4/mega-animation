import type { RuleId, Shape, Step } from './board';
import { nameOf } from './shapes';

export type RuleField = 'wait' | 'longer' | 'part' | 'of' | 'fails' | 'tries' | 'limit' | 'key' | 'back' | 'times' | 'most' | 'every';

interface RuleInfo {
  name: string;
  /** Grey words above the sentence of a step. */
  say(q: Step, name: (id: string | undefined) => string): string;
  /** `time` says when a step starts. `choice` says if it happens at all, together with the steps below it. `loop` goes back. */
  type: 'time' | 'choice' | 'loop';
  /** Choices of the same family belong together, and only one of them happens. */
  family?: string;
  fields: RuleField[];
  /** What `of` may be. */
  looksAt?: (s: Shape) => boolean;
  begin?: Partial<Step>;
  help: string;
}

const counts = (s: Shape) => ['words', 'bucket', 'box', 'tag', 'strip'].includes(s.kind);
const speaks = (s: Shape) => ['tag', 'words', 'box', 'strip'].includes(s.kind);
const moves = (s: Shape) => s.kind !== 'line';
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

export const RULES: Record<RuleId, RuleInfo> = {
  then: { name: 'Then', type: 'time', fields: [], say: () => 'then', help: 'It waits until everything above is finished.' },
  with: { name: 'At the same time', type: 'time', fields: [], say: () => 'at the same time', help: 'It starts together with the step above.' },
  arrive: { name: 'When it arrives', type: 'time', fields: ['of'], looksAt: moves, say: (q, name) => (q.of ? `when ${name(q.of)} arrives` : 'when it arrives'), help: 'It starts as soon as something has reached its place.' },
  full: { name: 'When it’s full', type: 'time', fields: ['of'], looksAt: (s) => s.kind === 'bar', say: () => 'when it’s full', help: 'It starts as soon as a thin bar is full.' },
  timeup: { name: 'When time is up', type: 'time', fields: ['of'], looksAt: (s) => s.kind === 'bar', say: () => 'when time is up', help: 'It starts as soon as a thin bar is empty.' },
  pause: { name: 'After a pause', type: 'time', fields: ['wait', 'longer'], begin: { wait: .5 }, say: (q) => `after ${q.wait ?? .5} s${q.longer ? ', longer each time' : ''}`, help: 'It waits a little longer than “Then”.' },
  random: { name: 'After a random pause', type: 'time', fields: ['most'], begin: { wait: 2 }, say: (q) => `after a random pause, up to ${q.wait ?? 2} s`, help: 'Give it to several steps in a row. They all start to wait at the same moment, but each one for a different time. The times stay the same when you play it again.' },
  half: { name: 'Part of the way', type: 'time', fields: ['part', 'of'], begin: { part: .5 }, looksAt: () => true, say: (q) => ((q.part ?? .5) === .5 ? 'half way' : `after ${Math.round((q.part ?? .5) * 100)}% of the way`), help: 'It starts while something is still moving. Good for messages that get lost.' },

  fails: { name: 'If it fails', type: 'choice', family: 'try', fields: ['fails'], begin: { n: 1 }, say: (q) => `if it fails (${(q.n ?? 1) >= 10 ? 'always' : times(q.n ?? 1)})`, help: 'You say how often it fails. After that, it works.' },
  works: { name: 'If it works', type: 'choice', family: 'try', fields: [], say: () => 'if it works', help: 'It only happens when it doesn’t fail.' },
  tries: { name: 'After 3 tries', type: 'choice', family: 'try', fields: [], say: () => 'after the last try', help: 'It only happens when “Again, until it works” has given up.' },
  enough: { name: 'If it’s enough', type: 'choice', family: 'count', fields: ['of', 'limit'], begin: { n: 3 }, looksAt: counts, say: (q, name) => `if ${name(q.of)} is ${q.n ?? 0} or more`, help: 'It looks at the number in some words, or in a bucket.' },
  room: { name: 'If there is room', type: 'choice', family: 'count', fields: ['of', 'limit'], begin: { n: 3 }, looksAt: counts, say: (q, name) => `if ${name(q.of)} is below ${q.n ?? 0}`, help: 'It looks at the number in some words, or in a bucket.' },
  new: { name: 'If it’s new', type: 'choice', family: 'seen', fields: ['of'], looksAt: speaks, say: (q, name) => `if ${name(q.of)} is new`, help: 'It remembers the words. The same words are only new once.' },
  seen: { name: 'If it was seen before', type: 'choice', family: 'seen', fields: ['of'], looksAt: speaks, say: (q, name) => `if ${name(q.of)} was seen before`, help: 'It remembers the words, and happens from the second time on.' },
  key: { name: 'If it says …', type: 'choice', family: 'key', fields: ['of', 'key'], begin: { key: 'A' }, looksAt: speaks, say: (q, name) => `if ${name(q.of)} has “${q.key ?? ''}” in it`, help: 'It reads the words. So the words decide where something goes.' },
  first: { name: 'If it’s the first', type: 'choice', family: 'first', fields: ['of'], looksAt: moves, say: (q, name) => `if ${name(q.of)} is there first`, help: 'Two or more things race. It happens for the one that arrives first.' },
  turn: { name: 'Take turns', type: 'choice', family: 'turn', fields: [], say: () => 'when it’s this one’s turn', help: 'Give this rule to several steps. Each time, the next one of them happens.' },
  share: { name: 'One in ten', type: 'choice', family: 'share', fields: ['every'], begin: { n: 4 }, say: (q) => `for one in ${q.n ?? 4}`, help: 'It counts how often it comes here, so it needs “Again and again” below it.' },
  rest: { name: 'All the others', type: 'choice', family: 'share', fields: [], say: () => 'for all the others', help: 'Put it below “One in ten”. It happens every time when that one doesn’t.' },
  oldest: { name: 'If it’s the oldest', type: 'choice', family: 'oldest', fields: ['of'], looksAt: () => true, say: (q, name) => `if ${name(q.of)} waited the longest`, help: 'It picks the shape for which nothing has happened for the longest time.' },
  either: { name: 'Either way', type: 'choice', fields: [], say: () => 'either way', help: 'It ends an “if”. From here on, everything happens again.' },

  again: { name: 'Again, until it works', type: 'loop', fields: ['back', 'tries'], begin: { n: 3 }, say: (q) => `again, until it works (at most ${times(q.n ?? 3).replace('once', '1 try').replace('twice', '2 tries').replace('times', 'tries')})`, help: 'Put it below “If it fails”.' },
  repeat: { name: 'Again and again', type: 'loop', fields: ['back', 'times'], begin: { n: 3 }, say: (q) => `again, ${times(q.n ?? 3)} in all`, help: 'It goes back and plays the same steps again.' },
};

export const isLoop = (r: RuleId) => RULES[r].type === 'loop';
export const isChoice = (r: RuleId) => RULES[r].type === 'choice';
export const ruleWords = (q: Step, i: number, find: (id: string) => Shape | undefined) => (i === 0 && q.rule === 'then' ? 'at the start' : RULES[q.rule].say(q, (id) => (id ? nameOf(find(id)) : 'it')));
/** The steps that only happen together with a choice above them. */
export const insideChoice = (steps: Step[]) => {
  let inside = false;
  return steps.map((q) => {
    const starts = isChoice(q.rule);
    if (starts) inside = q.rule !== 'either';
    return inside && !starts;
  });
};
