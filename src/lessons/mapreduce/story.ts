import { pace, type PacedStory, type Said } from '../time';
import { MESSAGE, SILENT, simulate, type Job } from './simulation';

export interface MapReduceStory extends PacedStory {
  jobs: Job[];
  /** The job at a moment. */
  job(s: number): Job;
}

export function plan(bad: string): MapReduceStory {
  const said: Said[] = [], step = (from: number, s: string, slow?: number) => said.push({ from, s, slow });
  let jobs: Job[] = [], length = 0;

  if (bad === 'run') {
    const job = simulate(), first = job.runs.find((e) => e.type === 'reduce')!, map5 = job.runs.find((e) => e.type === 'map' && e.id === 5)!, last = job.lastMap;
    jobs = [job];
    length = job.end + 1.2;
    step(0, 'The input is already in GFS, cut into 6 splits. Each split has a copy on two of the machines. The master has a list of all tasks.');
    step(.85, 'Every free worker gets a map task, if possible on a machine that already has the split. Then nothing has to cross the network.');
    step(3.9, 'A map task writes its result to the worker’s own disk, in 4 parts: one for each reduce task. Then it tells the master.');
    step(map5.t0 - .4, 'Worker 2 gets map 5, but has no copy of split 5. It’s the only task left, so the split has to travel over the network.');
    step(first.t0 - .2, 'Other free workers get reduce tasks. The master tells them which files are ready, and they fetch their part right away.');
    step(last - 1.9, 'But nobody can start adding up yet. Map 5 is still running, and any word could still turn up in it.');
    step(last + .35, 'The last part is here. Now the reducer sorts everything by word, so that equal words are next to each other, and adds them up.');
    step(first.end - .2, 'Each reducer writes one output file to GFS. When all 4 are done, the master wakes up your program.');
  }

  if (bad === 'die') {
    const t = simulate().runs.find((e) => e.type === 'reduce' && e.id === 0)!.end + MESSAGE + .04, job = simulate({ die: { w: 2, t } }), again = job.runs.findLast((e) => e.type === 'map')!;
    jobs = [job];
    length = job.end + 1.6;
    step(0, 'The same job again. Worker 3 has already done map 2, and now it works on reduce 0.', .62);
    step(t - 1, 'Reduce 0 is finished, and its output is safe in GFS. Then worker 3 dies.');
    step(t + .7, 'The master pings every worker again and again. Worker 3 doesn’t answer, and after a while the master gives it up.');
    step(t + SILENT - .1, 'Reduce 0 stays done. But map 2 has to run again: its files were on worker 3’s own disk, and reduce 3 still needs one of them.');
    step(again.t0 + 1, 'Worker 4 runs map 2 again. Then the master tells reduce 3 the new place, and it fetches the last part from there.');
    step(again.end + MESSAGE * 2 + 1.4, 'Reduce 1 and 2 already had their part of map 2, so they didn’t notice anything. One dead machine, one task repeated.');
  }

  if (bad === 'slow') {
    const job = simulate({ slow: { w: 1, t: simulate().lastMap, factor: 3 }, backup: true }), slow = job.runs.find((e) => e.type === 'reduce' && e.id === 3 && !e.backup)!, backup = job.runs.find((e) => e.backup)!;
    jobs = [job];
    length = slow.end + 2;
    step(0, 'The same job, but the disk of worker 2 is about to fail. It still works, only much more slowly.', .62);
    step(job.lastMap + .6, 'Worker 2 gets reduce 3, and needs three times as long for everything. The other reducers don’t wait for it.');
    step(backup.t0 - 2, 'Three reduce tasks are done, and one is left. One slow machine holds up the whole job. That’s called a straggler.');
    step(backup.t0 - .4, 'So near the end, the master gives the tasks that are still running to a second worker. This is a backup task.');
    step(backup.add + .2, 'Both write to a file with a temporary name. The backup is first, and renames its file to “out 3” in one single step.');
    step(backup.end + 1.1, 'The job is done. When worker 2 finishes too, its file replaces the first one. It has the same content, and nobody ever sees half a file.');
  }

  if (bad === 'hot') {
    const hot = simulate({ big: (reduce) => (reduce === 1 ? 2.7 : 1) }), fixed = simulate({ offset: hot.end + 1.4, mapTimes: [2.4, 2.9, 3.4, 3.9, 2.5, 3] });
    const others = hot.reduces.filter((r) => r.i !== 1).map((r) => r.log.at(-1)!.t).sort((a, b) => a - b);
    jobs = [hot, fixed];
    length = fixed.end + 1.4;
    step(0, 'Most words are rare, but “the” is everywhere. Equal words always go to the same reducer. Here, that makes part 1 of every file huge.', .75);
    step(hot.lastMap + .3, 'Reduce 1 has to fetch, sort and add up much more than the others.');
    step(others[1] + .2, 'The others are done, and everyone waits for reduce 1. A backup task wouldn’t help: a second worker would have just as much to do.');
    step(fixed.offset - .3, 'The fix is a combiner. Each map task first adds up its own words. Instead of 1,000 times “the 1”, it writes “the 1000” once.', .8);
    step(fixed.lastMap - 1, 'Now every part is small, and reduce 1 has no more to do than the others.');
    step(fixed.end - 1.2, 'All counts of “the” still go to one reducer, there are just far fewer of them. A combiner works when values can be added up early.');
  }

  return { ...pace(bad, said, length, 1.15), jobs, job: (s) => jobs.findLast((j) => s >= j.offset - .3) || jobs[0] };
}
