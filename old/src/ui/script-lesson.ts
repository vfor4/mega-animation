import type { Lesson, ScriptPlay, Step, Values } from '../lessons/lesson';
import type { Log } from '../log/types';
import { settings } from './controls';
import { el } from './dom';
import { calm } from './motion';
import { Stage } from './stage';
import { band, playRow, stepBar } from './steps';

/** Steps that each play a part of one story, and then wait for the reader. */
export function scriptSteps(lesson: Lesson, { log, steps }: { log: Log; steps: Step[] }) {
  const stage = new Stage(lesson, { log }, { from: log.start, to: log.end });
  const { player } = stage;

  /** Plays a step. With reduced motion it shows the finished step, and Play still works. */
  const go = (i: number) => {
    bar.show(i);
    const { from, to } = steps[i];
    player.section(from, to, calm.matches ? to : from);
    if (calm.matches) player.pause();
    else player.play();
  };
  const bar = stepBar(steps, go);

  stage.onSeek = (t) => {
    const i = steps.findIndex((s) => t <= s.to);
    if (i !== bar.current) bar.show(i);
    player.section(steps[i].from, steps[i].to, t);
  };

  go(0);
  return { stage, node: band('The lesson in steps', ...bar.nodes, stage.say, stage.map, ...(lesson.trailInPlay ? [playRow(stage)] : [stage.trail, playRow(stage, stage.trailButton)])) };
}

/** Free play that makes a new story for every run. */
export function scriptPlay(lesson: Lesson, play: ScriptPlay) {
  const controls = settings(lesson.play.controls, (id) => {
    if (ran && play.keeps && play.after) controls.set({ ...play.after(before), [id]: controls.values[id] });
    before = controls.values;
    reset();
  });
  let before = controls.values; // The values of the last run.
  const make = () => {
    const { log, axisEnd } = play.run(controls.values);
    return { log, axis: { from: log.start, to: axisEnd } };
  };
  const first = make();
  const stage = new Stage(lesson, first, first.axis);
  let ran = false; // The settings on screen belong to a run that has been played.

  const reset = () => {
    const { log, axis } = make();
    stage.player.pause();
    stage.load(log, axis);
    ran = false;
  };
  const send = () => {
    if (ran && play.after) controls.set(play.after(controls.values));
    before = controls.values;
    reset();
    ran = true;
    if (calm.matches) stage.player.seek(Infinity);
    else stage.player.play();
  };
  const action = el('button', { class: 'go', type: 'button', onclick: send }, play.action);
  return {
    stage,
    node: band(lesson.play.title, el('div', { class: 'ctl' }, action, ...controls.nodes), stage.say, stage.map, stage.trail, playRow(stage, stage.trailButton)),
    show: (to: Values) => {
      controls.set(to);
      ran = false;
      send();
    },
  };
}
