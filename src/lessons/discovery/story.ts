import { pace, type PacedStory, type Said } from '../time';
import { EXPIRE, makeWorld, type World } from './world';

export interface DiscoveryStory extends PacedStory, World {
  /** The copy that the timeline is about. */
  focus: number;
}

const LENGTH: Record<string, number> = { normal: 18, crash: 26, busy: 24, reg: 23, router: 20 };
const FOCUS: Record<string, number> = { normal: 1, crash: 1, busy: 4, reg: 4, router: 2 };

export function plan(bad: string): DiscoveryStory {
  const length = LENGTH[bad], w = makeWorld(bad, length), [left, right] = w.callers, said: Said[] = [];
  const step = (from: number, s: string) => said.push({ from, s });

  if (bad === 'normal') {
    step(0, 'Order needs Payment. Payment runs as 3 copies, so it can serve more customers. Each copy has its own address.');
    step(3, 'Left: one address is typed into Order’s settings. So it always calls copy 1, while copies 2 and 3 have nothing to do.');
    step(6.2, 'Right: each copy tells a registry where it is. That’s like a phone book, but a copy stays in it only while it keeps checking in.');
    step(10.2, 'Order asks the registry for the list and saves it. Then it calls the copies in turn, so they share the work.');
  }
  if (bad === 'crash') {
    const missed = right.calls.find((q) => !q.tries[0].ok)!.t0, gone = w.heard(w.copies[0], 1e3) + EXPIRE, next = right.fetches.find((f) => f.tm > gone)!.t0;
    step(0, 'Both versions work. Left always calls one fixed address. Right has a list and takes turns.');
    step(3.6, 'Copy 1 crashes. Left keeps calling it, because that’s the only address it knows. Every call fails.');
    step(Math.max(missed - .2, 5.2), 'Right: copy 1 is still on the list, so Order calls it too. No answer, so it tries the next copy right away.');
    step(gone - 1.6, 'Copy 1 has stopped checking in. When its time runs out, the registry takes it off the list.');
    step(next + .2, 'Order gets the new list a moment later. Copy 1 is gone, so no more calls are wasted.');
    step(16.2, 'A new copy starts, at a new address. It checks in, and soon it gets calls too. Nobody had to change a setting.');
    step(22, `Left still calls the old address: ${left.calls.filter((q) => !q.ok && q.t1 <= length).length} calls have failed. It stays broken until someone types in a new one.`);
  }
  if (bad === 'busy') {
    step(0, 'Payment runs as 2 copies. Then the shop gets busy.');
    step(3.8, 'Two more copies start. They check in with the registry, so they’re on the list within seconds.');
    step(8, 'Right: Order finds them by itself and spreads the calls over all 4. Left still sends everything to copy 1.');
    step(16.2, 'It’s quiet again, so copy 4 shuts down. It says goodbye first, and the registry takes it off the list at once.');
    step(20, 'So copies can come and go all day, and callers keep up. This is why it matters most in the cloud, where addresses change a lot.');
  }
  if (bad === 'reg') {
    step(0, 'What if the registry itself breaks? Right now, everything works.');
    step(3.6, 'The registry goes down. Right keeps working anyway: Order saved the last list, and the copies are still where they were.');
    step(8.8, 'But a saved list gets old. A new copy starts, and it can’t check in, so nobody can find it.');
    step(15.6, 'The registry is back. Everyone checks in again, and the new copy finally shows up on the list.');
    step(20, 'So a short break does little harm. But a long one does, so real systems run more than one registry.');
  }
  if (bad === 'router') {
    step(0, 'Who does the looking up? On the left, it’s Order: it keeps the list and picks a copy. This is called client-side discovery.');
    step(4, 'On the right, a router does it. Order knows just one address, the router’s. This is called server-side discovery.');
    step(8.2, 'Copy 2 crashes. On the left, Order has to try again by itself. On the right, the router does that, and Order never notices.');
    step(14.5, 'The price: every call makes an extra stop, and nothing works if the router is down. Cloud load balancers work this way.');
  }
  return { ...pace(bad, said, length, 1.25), ...w, focus: FOCUS[bad] };
}
