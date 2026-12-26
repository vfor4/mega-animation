import type { Lesson, TrafficLesson, Values } from '../lessons/lesson';
import { settings } from './controls';
import { el } from './dom';
import { calm } from './motion';
import { Stage } from './stage';
import { band, playRow, stepBar } from './steps';

const WARM_UP = 300; // Traffic is already on its way when the reader comes, in ms.
const SETTLED = 200; // With reduced motion, a step shows what the system looks like after this.
const AXIS = { wide: 340, narrow: 180 };

/** Steps that change a running system. The traffic goes on between them. */
export function trafficSteps<S extends object>(lesson: Lesson, traffic: TrafficLesson<S>) {
  const { steps, before } = traffic;
  const after = (i: number): S => Object.assign({}, before, ...steps.slice(0, i + 1).map((s) => s.set));
  const start = (i: number) => {
    const sim = traffic.simulate(after(i - 1));
    sim.run(WARM_UP);
    return sim;
  };

  let sim = start(0);
  const stage = new Stage(lesson, sim, AXIS);

  /** The next step changes the traffic on screen. Any other step starts from the one before it. */
  const go = (i: number, jump = i !== bar.current + 1) => {
    if (jump) sim = start(i);
    const floor = sim.now;
    sim.apply(after(i));
    if (calm.matches) sim.run(sim.now + SETTLED);
    bar.show(i);
    stage.live(sim, floor);
    if (calm.matches) stage.player.pause();
    else stage.player.play();
  };
  const bar = stepBar(steps, (i) => go(i));

  go(0, true);
  return { stage, node: band('The lesson in steps', ...bar.nodes, stage.say, stage.map, playRow(stage, stage.followButton)) };
}

/** Free play with a system that never stops. */
export function trafficPlay<S extends object>(lesson: Lesson, traffic: TrafficLesson<S>) {
  const change = (id: string) => {
    stage.toNow();
    sim.apply(traffic.settings(controls.values));
    // Dragging a slider leaves a paused picture alone. Breaking something should be seen.
    if (id !== 'rate' && !calm.matches) stage.player.play();
  };
  const controls = settings(lesson.play.controls, change);
  const sim = traffic.simulate(traffic.settings(controls.values));
  sim.run(WARM_UP * 2);
  const stage = new Stage(lesson, sim, AXIS);
  stage.live(sim, 0);
  if (!calm.matches) stage.player.play();

  return {
    stage,
    node: band(lesson.play.title, el('div', { class: 'ctl' }, ...controls.nodes), stage.say, stage.map, stage.trail, playRow(stage, stage.trailButton, stage.followButton)),
    show: (to: Values) => {
      controls.set(to);
      change('');
    },
  };
}
