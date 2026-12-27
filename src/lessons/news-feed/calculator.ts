import { rect, text } from '../../draw/svg';
import type { Extra } from '../lesson';
import './calculator.css';

/** The slider for the opened apps has these steps. */
const OPENS = [.2, .5, 1, 2, 5, 10, 20, 50, 100, 200];
/** How much work one new post is, with each of the two ways. */
const work = (follows: number, opens: number) => ({ collect: 1 + opens * follows, copy: 1 + follows + opens });

const html = `<section id="count" aria-labelledby="counth">
<h2 id="counth">Count the work yourself</h2>
<p>How much work is one new post, with each of the two ways?</p>
<div>
<label>Everybody follows <output id="follows-now">200</output> people<input id="follows" type="range" min="1" max="50" value="10"></label>
<label>For every new post, the app is opened <output id="opens-now">50</output> times<input id="opens" type="range" min="0" max="9" value="7"></label>
</div>
<svg id="count-bars" role="img" aria-label="Two bars that compare the work"></svg>
<p id="count-result" aria-live="polite"></p>
</section>
`;

const written = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : Math.round(n).toLocaleString('en-US'));

function compare(ratio: number) {
  if (ratio > 1.3) return `Copying is about ${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)} times less work.`;
  if (ratio < .77) return `Here, collecting is about ${(1 / ratio).toFixed(1)} times less work, because the app is hardly ever opened.`;
  return 'Here, both ways are nearly the same.';
}

function connect() {
  const $ = <E extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as E;
  const bars = $<SVGSVGElement>('count-bars'), followsInput = $<HTMLInputElement>('follows'), opensInput = $<HTMLInputElement>('opens');

  function draw() {
    const follows = Number(followsInput.value) * 20, opens = OPENS[Number(opensInput.value)], W = Math.round(bars.clientWidth) || 600, narrow = W < 560;
    const { collect, copy } = work(follows, opens), most = Math.max(collect, copy), least = Math.min(collect, copy), x = narrow ? 0 : 190, room = W - x - (narrow ? 80 : 110), h = narrow ? 108 : 78;
    $('follows-now').textContent = `${follows}`;
    $('opens-now').textContent = `${opens}`;
    bars.setAttribute('viewBox', `0 0 ${W} ${h}`);
    bars.setAttribute('height', `${h}`);
    bars.innerHTML = [{ label: 'Collect when reading', n: collect }, { label: 'Copy when posting', n: copy }].map(({ label, n }, i) => {
      const y = i * (narrow ? 54 : 38), w = Math.max(2, room * n / most), style = { size: 15, weight: 650 };
      return text(0, y + (narrow ? 16 : 22), label, style) + rect(x, y + (narrow ? 24 : 6), w, 22, { fill: n === least ? 'var(--safe)' : 'var(--wait)', radius: 2 }) + text(x + w + 8, y + (narrow ? 40 : 22.5), written(n), style);
    }).join('');
    $('count-result').textContent = compare(collect / copy);
  }
  followsInput.oninput = opensInput.oninput = draw;
  const resized = new ResizeObserver(draw);
  resized.observe(bars);
  draw();
  return () => resized.disconnect();
}

export const calculator: Extra = { html, connect };
