import { line, rect, tag, text } from '../../draw/svg';
import type { Extra } from '../lesson';
import { whole } from './bucket';
import './try-it.css';

/** The picture shows this many seconds. */
const SPAN = 20, HEIGHT = 246;

const html = `<section id="try" aria-labelledby="tryh">
<h2 id="tryh">Try it yourself</h2>
<p>This bucket is live. Send requests, and see how many you get through.</p>
<div>
<button id="one">Send 1</button><button id="ten">Send 10 at once</button>
</div>
<div>
<label>Bucket size: <output id="so">5</output><input id="size" type="range" min="1" max="10" value="5"></label>
<label>New tokens per second: <output id="ro">1</output><input id="rate" type="range" min="0.5" max="5" step="0.5" value="1"></label>
</div>
<svg id="live" role="img" aria-label="Your bucket and the last 20 seconds"></svg>
</section>
`;

/** A live bucket, and what happened to it in the last 20 seconds. */
function connect() {
  const $ = <E extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as E;
  const live = $<SVGSVGElement>('live'), sizeInput = $<HTMLInputElement>('size'), rateInput = $<HTMLInputElement>('rate');
  let size = 5, rate = 1, moving = false, gone = false;
  const now = () => performance.now() / 1000;
  const log = [{ t: -1e9, left: 5, size, rate }], sent: { t: number; ok: boolean }[] = [];

  const tokensAt = (t: number) => {
    const last = log.findLast((e) => e.t <= t) || log[0];
    return Math.min(last.size, last.left + (t - last.t) * last.rate);
  };

  function draw() {
    const time = now(), W = Math.round(live.clientWidth);
    if (!W) return;
    const left = tokensAt(time), full = whole(left), step = Math.min(30, (W - 4) / 10), r = step * .4;
    let q = '';
    for (let i = 0; i < size; i++) {
      const cx = i * step + r + 1, cy = r + 2;
      q += tag('circle', i < full ? { cx, cy, r, fill: 'var(--ink)' } : { cx, cy, r: r - .7, fill: 'none', stroke: 'var(--rule)', 'stroke-width': 1.4, 'stroke-dasharray': '3 3' });
      if (i === full) q += tag('circle', { cx, cy, r: r * (left - full), fill: 'var(--sub)' });
    }

    const x1 = W - 2, y = 118, X = (t: number) => x1 * (1 - (time - t) / SPAN);
    const curve = Array.from({ length: 201 }, (_, i) => {
      const t = time - SPAN + SPAN * i / 200;
      return `${X(t).toFixed(1)},${(y - 4.4 * tokensAt(t)).toFixed(1)}`;
    });
    q += text(0, 56, 'Tokens in the last 20 seconds', { size: 14, color: 'var(--sub)' }) + tag('polygon', { points: `0,${y} ${curve.join(' ')} ${x1},${y}`, fill: 'var(--rule)' }) + line(0, y, x1, y, 'var(--sub)', 1.2);

    // One square per request. What was sent together hangs in one column.
    const column = new Map<number, number>();
    for (const { t, ok } of sent) {
      if (t <= time - SPAN) continue;
      const n = column.get(t) ?? 0;
      column.set(t, n + 1);
      q += rect(X(t) - 4, y + 6 + n * 9, 8, 8, { fill: ok ? 'var(--safe)' : 'var(--fail)' });
    }
    const ok = sent.filter((x) => x.ok).length;
    q += rect(0, 228, 10, 10, { fill: 'var(--safe)' }) + text(16, 238, `${ok} let through`, { size: 15, weight: 650 }) + rect(140, 228, 10, 10, { fill: 'var(--fail)' }) + text(156, 238, `${sent.length - ok} refused`, { size: 15, weight: 650 });
    live.setAttribute('viewBox', `0 0 ${W} ${HEIGHT}`);
    live.style.height = `${HEIGHT}px`;
    live.innerHTML = q;
  }

  /** Draws on as long as something still moves. */
  function frame() {
    if (gone) return;
    draw();
    const time = now(), recent = (t?: number) => t !== undefined && t > time - SPAN - .2;
    moving = tokensAt(time) < size || recent(sent.at(-1)?.t) || recent(log.at(-1)!.t);
    if (moving) requestAnimationFrame(frame);
  }
  function note(t: number, left: number) {
    log.push({ t, left, size, rate });
    if (moving) return;
    moving = true;
    requestAnimationFrame(frame);
  }

  const send = (n: number) => {
    const t = now();
    let left = tokensAt(t);
    for (let i = 0; i < n; i++) {
      const ok = left >= 1 - 1e-9;
      if (ok) left--;
      sent.push({ t, ok });
    }
    note(t, left);
  };
  $('one').onclick = () => send(1);
  $('ten').onclick = () => send(10);
  sizeInput.oninput = rateInput.oninput = () => {
    const t = now(), left = tokensAt(t);
    size = +sizeInput.value;
    rate = +rateInput.value;
    $('so').textContent = `${size}`;
    $('ro').textContent = `${rate}`;
    note(t, Math.min(left, size));
  };

  const watch = new ResizeObserver(draw);
  watch.observe(live);
  return () => {
    gone = true;
    watch.disconnect();
  };
}

export const tryIt: Extra = { html, connect };
