import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Lesson } from '../src/lessons/lesson';
import { oneCall, strategy } from '../src/lessons/strategy';
import { LISTINGS, PLACES } from '../src/lessons/strategy-code';
import { findProblems } from '../src/log/check';
import { stateAt } from '../src/log/query';
import type { Log, Request } from '../src/log/types';
import { layoutMap } from '../src/views/map/layout';
import { spotter } from '../src/views/map/spot';
import { codeAt } from '../src/views/code/state';

const { log, steps, play } = strategy.lesson as Extract<Lesson['lesson'], { kind: 'script' }>;
const goes = (r: Request) => r.stretches.flatMap((s) => (s.kind === 'go' ? [`${s.from}>${s.to}`] : []));
const chosen = (l: Log) => goes(l.requests.at(-1)!).at(-1)!.split('>')[1];
/** All ways in which three servers can be busy. */
const WORK = Array.from({ length: (PLACES + 1) ** 3 }, (_, i) => [i % 5, Math.floor(i / 5) % 5, Math.floor(i / 25)]);

describe('the program', () => {
  it('writes a sound log', () => {
    expect(findProblems(log)).toEqual([]);
    for (const id of ['turns', 'busy', 'random'] as const) expect(findProblems(oneCall(id, [1, 4, 2], 1).log)).toEqual([]);
  });

  it('takes turns, or finds the least busy server', () => {
    expect([0, 1, 2].map((next) => chosen(oneCall('turns', [1, 3, 0], next).log))).toEqual(['s1', 's2', 's3']);
    for (const work of WORK) expect(chosen(oneCall('busy', work).log)).toBe(`s${work.indexOf(Math.min(...work)) + 1}`);
    const random = new Set(Array.from({ length: 30 }, (_, i) => chosen(oneCall('random', [0, 0, 0], 0, i + 1).log)));
    expect([...random].sort()).toEqual(['s1', 's2', 's3']);
  });

  it('gives the server one more request, but never more than it has places', () => {
    expect(oneCall('turns', [1, 3, 0], 1).work).toEqual([1, 4, 0]);
    expect(oneCall('turns', [1, 4, 0], 1).work).toEqual([1, 4, 0]);
  });
});

describe('the code on screen', () => {
  const twice = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);

  it('has every line that runs, once, in a listing that is on screen', () => {
    for (const f of LISTINGS) expect(twice(f.lines.flatMap((l) => l.mark ?? []))).toEqual([]);
    const logs = [log, ...(['turns', 'busy', 'random'] as const).map((id) => oneCall(id, [2, 1, 0]).log)];
    const used = new Set<string>();
    for (const l of logs) {
      for (const c of l.changes.filter((c) => c.key === 'line' && !c.value.endsWith('#'))) {
        const { files, file, mark } = codeAt(l, c.t);
        used.add(c.value);
        expect(files).toContain(file);
        expect(LISTINGS.find((f) => f.id === file)!.lines.some((line) => line.mark === mark), c.value).toBe(true);
      }
    }
    // And no mark is there for nothing.
    expect(LISTINGS.flatMap((f) => f.lines.flatMap((l) => (l.mark ? [`${f.id}#${l.mark}`] : []))).filter((m) => !used.has(m))).toEqual([]);
  });

  it('fits on a phone', () => {
    for (const { text } of LISTINGS.flatMap((f) => f.lines)) expect(text.length, text).toBeLessThanOrEqual(44);
  });

  const java = (ids: string[]) => ids.map((id) => LISTINGS.find((f) => f.id === id)!.lines.map((l) => l.text).join('\n')).join('\n');
  const hasJava = (() => {
    try {
      execFileSync('javac', ['-version'], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  })();

  it.skipIf(!hasJava)('is Java that compiles, and it chooses the same servers as the animation', { timeout: 60_000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'strategy-'));
    try {
      const rest = 'class Request {}\nclass Server { int busy; int got; Server(int b) { busy = b; } int busy() { return busy; } void handle(Request r) { got++; } }\n';
      // LoadBalancer has no constructor on screen, so the test fills in its list of servers.
      const main = `
public class Main {
  static void run(Strategy s, List<Server> servers, int calls) throws Exception {
    LoadBalancer lb = new LoadBalancer();
    var field = LoadBalancer.class.getDeclaredField("servers"); field.setAccessible(true); field.set(lb, servers);
    lb.setStrategy(s);
    for (int i = 0; i < calls; i++) lb.handle(new Request());
    for (Server server : servers) System.out.print(server.got);
    System.out.println();
  }
  public static void main(String[] a) throws Exception {
    for (int i = 0; i < 125; i++) run(new LeastBusy(), List.of(new Server(i % 5), new Server(i / 5 % 5), new Server(i / 25)), 1);
    for (int calls = 1; calls < 5; calls++) run(new RoundRobin(), List.of(new Server(0), new Server(0), new Server(0)), calls);
    run(new RandomPick(), List.of(new Server(0), new Server(0), new Server(0)), 9);
  }
}`;
      writeFileSync(join(dir, 'Main.java'), `import java.util.*;\n${java(['balancer', 'strategy', 'turns', 'busy', 'random'])}\n${rest}${main}`);
      writeFileSync(join(dir, 'Long.java'), `package inside;\nimport java.util.*;\n${java(['long'])}\n${rest}`);
      execFileSync('javac', ['-d', dir, join(dir, 'Main.java'), join(dir, 'Long.java')]);
      const out = execFileSync('java', ['-cp', dir, 'Main'], { encoding: 'utf8' }).trim().split('\n');
      const got = (server: string) => ['s1', 's2', 's3'].map((id) => (id === server ? 1 : 0)).join('');
      expect(out.slice(0, 125)).toEqual(WORK.map((work) => got(chosen(oneCall('busy', work).log))));
      const turns = [0, 1, 2, 0].map((next) => ['s1', 's2', 's3'].indexOf(chosen(oneCall('turns', [0, 0, 0], next).log)));
      expect(out.slice(125, 129)).toEqual([1, 2, 3, 4].map((n) => [0, 1, 2].map((i) => turns.slice(0, n).filter((t) => t === i).length).join('')));
      expect([...out[129]].reduce((sum, n) => sum + Number(n), 0)).toBe(9);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

describe('the steps show what their text says', () => {
  const during = (i: number) => log.requests.filter((r) => r.start >= steps[i].from && r.end <= steps[i].to);
  const linesOf = (i: number, file: string) =>
    log.changes.filter((c) => c.key === 'line' && c.t >= steps[i].from && c.t < steps[i].to && c.value.startsWith(`${file}#`) && !c.value.endsWith('#') && !c.value.endsWith('#set')).map((c) => c.value);
  const before = (i: number) => ['s1', 's2', 's3'].map((id) => Number(stateAt(log, id, 'busy', steps[i].from)!.value));

  it('cover the whole log, one after the other', () => {
    expect(steps[0].from).toBe(log.start);
    expect(steps.at(-1)!.to).toBe(log.end);
    steps.slice(1).forEach((s, i) => expect(s.from).toBe(steps[i].to));
  });
  it('each step ends with its own last picture: a server works on the request', () => {
    for (const { from, to } of steps) {
      expect(strategy.say(log, to)).toMatch(/^is done: Server \d/);
      expect(log.changes.filter((c) => c.t === from && c.t > log.start)).toEqual([]);
    }
  });
  it('2: taking turns chooses the busiest server', () => {
    const to = goes(during(1).at(-1)!).at(-1)!;
    expect(to).toBe(`lb>s${before(1).indexOf(Math.max(...before(1))) + 1}`);
  });
  it('3: the least busy server is chosen, after asking all three', () => {
    const calls = goes(during(2).at(-1)!);
    expect(['busy>s1', 'busy>s2', 'busy>s3'].every((c) => calls.includes(c))).toBe(true);
    expect(calls.at(-1)).toBe(`lb>s${before(2).indexOf(Math.min(...before(2))) + 1}`);
  });
  it('2 to 4: the load balancer runs the same lines each time', () => {
    expect(linesOf(1, 'balancer')).toEqual(['balancer#pick', 'balancer#pick', 'balancer#send']);
    expect(linesOf(2, 'balancer')).toEqual(linesOf(1, 'balancer'));
    expect(linesOf(3, 'balancer')).toEqual(linesOf(1, 'balancer'));
  });
});

it('free play remembers the servers between calls, and a slow server fills up', () => {
  let values: Record<string, string> = { strategy: 'turns', server2: 'slow' };
  for (let i = 0; i < 6; i++) values = play.after!(values);
  expect(values.work.split(' ')[1]).toBe(`${PLACES}`);
  expect(chosen(play.run({ ...values, strategy: 'busy' }).log)).not.toBe('s2');
});

it.each([328, 380, 560])('the call moves without jumps and stays on the map (%i px)', (w) => {
  const layout = layoutMap(strategy.map, w);
  for (const l of [log, oneCall('busy', [2, 1, 0]).log]) {
    const spotAt = spotter(l, layout);
    for (const r of l.requests) {
      let last = spotAt(r, r.start)!;
      for (let t = r.start; t < r.end; t += 0.1) {
        const p = spotAt(r, t)!;
        expect(p.x > 0 && p.x < w && p.y > 0 && p.y < layout.h).toBe(true);
        expect(Math.hypot(p.x - last.x, p.y - last.y), `request ${r.id} at ${t}`).toBeLessThan(16);
        last = p;
      }
    }
  }
});
