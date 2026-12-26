/** Calls every running stage once per frame, with the seconds since the last frame. */
type Frame = (seconds: number) => void;

const LONGEST_FRAME = 0.06; // After a hidden tab, go on from where the reader left.
const frames = new Set<Frame>();
let last = 0;
let handle = 0;

function run(now: number) {
  const seconds = Math.min(LONGEST_FRAME, (now - last) / 1000);
  last = now;
  for (const frame of frames) frame(seconds);
  handle = requestAnimationFrame(run);
}

/** Returns a function that stops the calls. */
export function everyFrame(frame: Frame): () => void {
  frames.add(frame);
  if (!handle) {
    last = performance.now();
    handle = requestAnimationFrame(run);
  }
  return () => {
    frames.delete(frame);
    if (!frames.size) {
      cancelAnimationFrame(handle);
      handle = 0;
    }
  };
}
