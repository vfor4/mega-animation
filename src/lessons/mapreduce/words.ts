import { line, rect, text } from '../../draw/svg';
import type { Drawing, Extra } from '../lesson';
import './words.css';

const html = `<section id="words" aria-labelledby="wordsh">
<h2 id="wordsh">What’s inside the files?</h2>
<p>The same job with real words, but smaller: 3 splits and 3 reducers. Pick a word and follow it from top to bottom.</p>
<fieldset id="word">
<legend>Follow</legend>
<label><input type="radio" name="word" value="the" checked>the</label>
<label><input type="radio" name="word" value="cat">cat</label>
<label><input type="radio" name="word" value="dog">dog</label>
</fieldset>
<svg id="flow" role="img"></svg>
</section>
`;

const SPLITS = ['the cat sees the dog', 'the dog runs', 'a cat and the dog'].map((s) => s.split(' ')), ALL = SPLITS.flat();
/** Which reducer gets which word. */
const PART: Record<string, number> = { a: 0, cat: 0, sees: 0, the: 1, and: 2, dog: 2, runs: 2 };
const count = (word: string) => ALL.filter((w) => w === word).length;
const THREE = [0, 1, 2];

let pen: CanvasRenderingContext2D | null = null;
/** How wide a text is. Without a page, this is only a guess. */
function widthOf(s: string, size: number) {
  if (typeof document === 'undefined') return s.length * size * .52;
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = `650 ${size}px "Atkinson Next"`;
  return pen.measureText(s).width;
}

/** From the input at the top to the output at the bottom, with one word marked. */
export function drawFlow(word: string, W: number): Drawing {
  const narrow = W < 560, gap = narrow ? 8 : 18, w = (W - 2 * gap) / 3, x = (i: number) => i * (w + gap), mid = (i: number) => x(i) + w / 2, size = narrow ? 13 : 15.5, lineH = narrow ? 19 : 22;
  const [inputY, mapY, reduceY, outputY] = [22, narrow ? 134 : 112, narrow ? 288 : 268, narrow ? 452 : 420], inputH = narrow ? 70 : 44, mapH = narrow ? 122 : 106, reduceH = mapH, outputH = narrow ? 66 : 50, partH = (mapH - 8) / 3, small = narrow ? 14 : 15;

  /** Writes words one after the other, and marks the chosen one. */
  const write = (left: number, top: number, words: [string, boolean][], right: number) => {
    let q = '', wx = left, wy = top;
    for (const [s, on] of words) {
      const wide = widthOf(s, size) + 6;
      if (wx + wide > right + 3 && wx > left) {
        wx = left;
        wy += lineH;
      }
      if (on) q += rect(wx - 3, wy - (narrow ? 12.5 : 14.5), wide, narrow ? 16.5 : 19, { fill: 'var(--move)', radius: 3 });
      q += text(wx, wy, s, { size, weight: on ? 650 : 400, color: on ? 'var(--on)' : 'var(--ink)' });
      wx += wide + (narrow ? 2 : 4);
    }
    return q;
  };
  const box = (i: number, y: number, h: number) => rect(x(i) + 1, y + 1, w - 2, h - 2, { fill: 'var(--bg)', stroke: 'var(--ink)', width: 1.8, radius: 7 });
  const title = (y: number, s: string) => text(0, y - 8, s, { size: small, weight: 650 });
  const wire = (x1: number, y1: number, x2: number, y2: number, on: boolean) => line(x1, y1, x2, y2, on ? 'var(--move)' : 'var(--rule)', on ? 3 : 1.4);

  // Lines from every map part to its reducer, with the chosen word on top.
  let q = '', marked = '';
  for (const m of THREE) for (const r of THREE) {
    if (!SPLITS[m].some((k) => PART[k] === r)) continue;
    const on = PART[word] === r && SPLITS[m].includes(word), l = wire(x(m) + w * (r + .5) / 3, mapY + mapH, x(r) + w * (m + .5) / 3, reduceY - 2, on);
    if (on) marked += l;
    else q += l;
  }
  q += marked + title(inputY, 'Input, in 3 splits') + title(mapY, narrow ? 'Map: one line per part' : 'Map writes one line per part, on the worker’s own disk') + title(outputY, narrow ? 'Output' : 'Output, one file per reducer');

  for (const i of THREE) {
    q += box(i, inputY, inputH) + write(x(i) + (narrow ? 8 : 12), inputY + (narrow ? 20 : 27), SPLITS[i].map((k) => [k, k === word]), x(i) + w - 4);
    q += wire(mid(i), inputY + inputH, mid(i), mapY - 26, SPLITS[i].includes(word)) + box(i, mapY, mapH);
    for (const r of THREE) {
      const y = mapY + 4 + r * partH, base = y + (narrow ? 15 : 21);
      if (r) q += line(x(i) + 2, y, x(i) + w - 2, y, 'var(--rule)', 1);
      q += text(x(i) + (narrow ? 7 : 12), base, narrow ? `${r}` : `part ${r}`, { size: narrow ? 13 : 14, color: 'var(--sub)' })
        + write(x(i) + (narrow ? 20 : 62), base, SPLITS[i].filter((k) => PART[k] === r).map((k) => [`${k} 1`, k === word]), x(i) + w - 2);
    }
    const words = [...new Set(ALL.filter((k) => PART[k] === i))].sort(), left = x(i) + (narrow ? 9 : 15);
    q += wire(mid(i), reduceY + reduceH, mid(i), outputY - 26, PART[word] === i) + box(i, reduceY, reduceH) + text(x(i) + (narrow ? 7 : 12), reduceY + (narrow ? 18 : 21), `Reduce ${i}`, { size: small, weight: 650 });
    words.forEach((k, j) => { q += write(left, reduceY + (narrow ? 42 : 46) + j * (narrow ? 26 : 25), [[`${k}${' 1'.repeat(count(k))}`, k === word]], Infinity); });
    q += box(i, outputY, outputH) + write(left, outputY + (narrow ? 20 : 30), words.map((k) => [`${k} ${count(k)}`, k === word]), x(i) + w - 2);
  }
  return { h: outputY + outputH + 2, s: q };
}

function connect() {
  const flow = document.getElementById('flow') as unknown as SVGSVGElement, choice = document.getElementById('word')!;
  const draw = () => {
    const word = choice.querySelector<HTMLInputElement>(':checked')!.value, width = Math.round(flow.clientWidth);
    if (!width) return;
    const { h, s } = drawFlow(word, width), part = PART[word];
    flow.setAttribute('viewBox', `0 0 ${width} ${h}`);
    flow.style.height = `${h}px`;
    flow.innerHTML = s;
    flow.setAttribute('aria-label', `The word ${word} turns up ${count(word)} times in the splits. Every map task puts it in part ${part}, so reduce ${part} gets all of them and writes ${word} ${count(word)}`);
  };
  choice.onchange = draw;
  // The words can only be measured when the font is there.
  document.fonts.ready.then(draw);
  const watch = new ResizeObserver(draw);
  watch.observe(flow);
  return () => watch.disconnect();
}

export const words: Extra = { html, connect };
