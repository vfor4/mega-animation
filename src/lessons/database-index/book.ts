import { rect, text } from '../../draw/svg';
import type { Drawing } from '../lesson';

/** The phone book: which part of a sorted list does a query have to look at? */
type Entry = [last: string, first: string];
const BOOK: Entry[] = [['Adams', 'Ben'], ['Adams', 'Eva'], ['Chen', 'Ana'], ['Jackson', 'Lia'], ['Kim', 'Ana'], ['Kim', 'Joe'], ['Kim', 'Tom'], ['King', 'Ana'], ['Lopez', 'Max'], ['Nelson', 'Ida'], ['Wilson', 'Ana'], ['Wilson', 'Sam']];

/** `finds`: the entries that are wanted. `looksAt`: the ones that the database has to check, all of them if it's left out. */
interface Query { where: string; finds(entry: Entry): boolean; looksAt?(entry: Entry): boolean; why: string }
const isKim = ([last]: Entry) => last === 'Kim', isAnaKim = ([last, first]: Entry) => last === 'Kim' && first === 'Ana', startsWithKi = ([last]: Entry) => last.startsWith('Ki');
const QUERIES: Query[] = [
  { where: 'last = \'Kim\'', finds: isKim, looksAt: isKim, why: 'All the Kims are together. The database jumps to the first one and stops after the last.' },
  { where: 'last = \'Kim\' AND first = \'Ana\'', finds: isAnaKim, looksAt: isAnaKim, why: 'Both columns help. It goes straight to one entry.' },
  { where: 'first = \'Ana\'', finds: ([, first]) => first === 'Ana', why: 'The Anas are spread over the whole book, so the order doesn’t help. If you often ask this, you need another index that starts with first. (Newer PostgreSQL versions can sometimes jump from last name to last name, if there are only a few.)' },
  { where: 'last LIKE \'Ki%\'', finds: startsWithKi, looksAt: startsWithKi, why: 'Names with the same beginning are together too. In PostgreSQL, this often needs an index with text_pattern_ops, because of language rules for sorting.' },
  { where: 'last LIKE \'%son\'', finds: ([last]) => last.endsWith('son'), why: 'The book is sorted by the beginning of the name, not by the end. So every entry has to be checked.' },
  { where: 'lower(last) = \'kim\'', finds: isKim, why: 'The index knows last, but not lower(last). For the database, that’s a different value. You’d need an index on lower(last).' },
];

export const bookHtml = `<section id="book" aria-labelledby="bookh">
<h2 id="bookh">Which queries can use it?</h2>
<p>An index on two columns, <b>(last, first)</b>, is like a phone book: sorted by last name, and only then by first name.</p>
<fieldset id="book-queries"><legend>WHERE</legend>${QUERIES.map((q, i) => `<label><input type="radio" name="book-query" value="${i}"${i ? '' : ' checked'}>${q.where}</label>`).join('')}</fieldset>
<p id="book-says" aria-live="polite"></p>
<svg id="book-names" role="img"></svg>
</section>
`;

function drawBook({ finds, looksAt = () => true }: Query, W: number): Drawing {
  const narrow = W < 560, columns = narrow ? 2 : 3, rows = BOOK.length / columns, gap = narrow ? 8 : 14, w = (W - (columns - 1) * gap) / columns, y = rows * 35 + 8, sub = { size: 14, color: 'var(--sub)' };
  const entries = BOOK.map((entry, i) => {
    const left = Math.floor(i / rows) * (w + gap), top = (i % rows) * 35, found = finds(entry), seen = looksAt(entry), style = { size: narrow ? 14.5 : 16, color: found ? 'var(--on)' : seen ? 'var(--ink)' : 'var(--sub)' };
    return rect(left + 1, top + 1, w - 2, 28, { fill: found ? 'var(--safe)' : 'var(--bg)', stroke: found ? 'var(--safe)' : seen ? 'var(--wait)' : 'var(--rule)', width: seen && !found ? 2.4 : 1.5, radius: 4 })
      + text(left + 11, top + 20, entry[0], { ...style, weight: 650 }) + text(left + w - 11, top + 20, entry[1], { ...style, anchor: 'end' });
  });
  return {
    h: y + 20,
    s: entries.join('') + rect(1, y + 1, 16, 14, { fill: 'var(--safe)', radius: 3 }) + text(23, y + 13, 'found', sub) + rect(76, y + 1, 16, 14, { stroke: 'var(--wait)', width: 2.4, radius: 3 }) + text(98, y + 13, narrow ? 'looked at for nothing' : 'looked at, but not wanted', sub),
  };
}

/** Returns a function that ends it. */
export function connectBook() {
  const queries = document.getElementById('book-queries')!, says = document.getElementById('book-says')!, svg = document.getElementById('book-names') as unknown as SVGSVGElement;
  function draw() {
    const query = QUERIES[Number(queries.querySelector<HTMLInputElement>(':checked')!.value)], W = Math.round(svg.clientWidth);
    if (!W) return;
    const { h, s } = drawBook(query, W), seen = query.looksAt ? BOOK.filter(query.looksAt).length : BOOK.length, found = BOOK.filter(query.finds).length;
    svg.setAttribute('viewBox', `0 0 ${W} ${h}`);
    svg.style.height = `${h}px`;
    svg.innerHTML = s;
    svg.setAttribute('aria-label', `The query looks at ${seen} of 12 entries and finds ${found}`);
    says.innerHTML = `<b>${seen === found ? 'Yes' : 'No'}, it looks at ${seen} of 12. </b>`;
    says.append(query.why);
  }
  queries.onchange = draw;
  const resized = new ResizeObserver(draw);
  resized.observe(svg);
  draw();
  return () => resized.disconnect();
}
