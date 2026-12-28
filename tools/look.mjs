// Checks the site in Chrome. `npm run look` for everything, `npm run look -- cache saga` for some lessons and their pictures.
// `npm run keep` remembers all drawings, and `npm run same` says which ones are different now.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chrome, OUT, report, serve, sleep } from './browser.mjs';

const words = process.argv.slice(2), flags = words.filter((w) => w.startsWith('--')), names = words.filter((w) => !w.startsWith('--'));
const mode = ['keep', 'same'].includes(names[0]) ? names.shift() : 'look';
const KEPT = join(OUT, 'before.json'), WIDTHS = [1080, 700, 360];
const { ok, end } = report(flags.includes('--all'));

/** Runs in the page: draws every run of a lesson at many moments and three widths, without the page around it. */
const drawAll = async (ids) => {
  const { inOrder } = await import('/src/lessons/topics.ts');
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) | 0; return h; };
  const out = {};
  for (const l of inOrder.filter((x) => !ids.length || ids.includes(x.id))) {
    const problems = new Set(), pictures = {};
    const runs = l.choices.flatMap((c) => l.variants?.[c.id]?.choices.map((v) => `${c.id}:${v.id}`) ?? [c.id]);
    for (const run of runs) {
      const story = l.plan(run), times = Array.from({ length: 41 }, (_, i) => story.end * i / 40);
      const again = l.plan(run);
      for (const w of [328, 662, 984]) {
        const draw = (t, from = story) => { const a = l.drawStage(from, t, w), b = l.drawTrace(from, t, w); return `${a.h} ${b.h} ${a.s}${b.s}`; };
        const forward = times.map((t) => draw(t)), back = times.toReversed().map((t) => draw(t)).toReversed();
        if (draw(story.end) !== draw(again.end, again)) problems.add(`${run}, ${w} px: planned twice, and the pictures are different`);
        forward.forEach((s, i) => {
          const at = `${run}, ${w} px, ${times[i].toFixed(1)} s`;
          if (/NaN|undefined|Infinity/.test(s)) problems.add(`${at}: a number is missing in the drawing`);
          if (s !== back[i]) problems.add(`${at}: going back in time gives another picture`);
          const own = s.match(/(?:fill|stroke|color)[=:]["']?\s*(?:#[0-9a-f]{3,8}\b|rgb)/i);
          if (own) problems.add(`${at}: a colour that is not from themes.css: ${own[0]}`);
        });
        pictures[`${run}, ${w} px`] = forward.map(hash);
      }
    }
    pictures.texts = [hash(JSON.stringify([l.heading, l.intro, l.question, l.choices, l.variants, l.notes, l.small]))];
    out[l.id] = { problems: [...problems].slice(0, 5), pictures };
  }
  return out;
};
const drawings = (t, ids = []) => t.js(`(${drawAll})(${JSON.stringify(ids)})`);

/** Every step of a lesson in one picture, then the whole page. */
const sheet = async (id, w, light) => {
  const { lessonOf } = await import('/src/lessons/topics.ts');
  const l = lessonOf(id), story = l.plan(l.start), n = story.steps.length;
  if (light) document.documentElement.dataset.theme = 'light';
  document.body.innerHTML = `<div style="display:grid;grid-template-columns:repeat(${Math.min(n, 4)},${w}px);gap:28px 24px;padding:16px;width:max-content">${story.steps.map((s, i) => {
    const t = (story.steps[i + 1]?.t ?? story.end) - .05, svg = (d) => `<svg viewBox="0 0 ${w} ${d.h}" style="display:block;width:${w}px;height:${d.h}px">${d.s}</svg>`;
    return `<div><b>${i + 1}.</b> ${s.s}${svg(l.drawStage(story, t, w))}${svg(l.drawTrace(story, t, w))}</div>`;
  }).join('')}</div>`;
  const box = document.body.firstChild.getBoundingClientRect();
  return [Math.ceil(box.width), Math.ceil(box.height)];
};

// Sliders keep the size of the designs.
const tooSmall = `[...document.querySelectorAll('button,a,input:not([type=range])')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest('p,small,fieldset') && (r.height < 43.5 || r.width < 43.5); }).map((e) => e.outerHTML.slice(0, 80))`;
const wide = 'document.documentElement.scrollWidth';
const text = (q) => `document.querySelector('${q}')?.textContent ?? ''`;

/** The lessons as pages: nothing sticks out, buttons are big enough, every choice works. */
async function pages(t, w, ids) {
  for (const id of ids) {
    await t.js(`location.hash = '#/${id}'`);
    await t.until(`!!document.querySelector('main #stage')?.innerHTML && location.hash === '#/${id}'`, `${id} at ${w} px`);
    const wrong = await t.js(`(async () => {
      const wrong = [], n = document.querySelectorAll('#pick input').length;
      for (let i = 0; i < n; i++) {
        document.querySelectorAll('#pick input')[i].click();
        await new Promise((r) => setTimeout(r, 30));
        if (!document.querySelector('#stage').innerHTML || !document.querySelector('#cap').textContent) wrong.push('choice ' + (i + 1) + ' is empty');
        if (${wide} > ${w}) wrong.push('choice ' + (i + 1) + ' makes the page ' + ${wide} + ' px wide');
      }
      return wrong.concat(${tooSmall}.map((x) => 'too small to tap: ' + x));
    })()`);
    ok(`${id} at ${w} px`, !wrong.length, wrong);
  }
}

/** The home page, the menu and the ways between pages. */
async function navigation(t, w) {
  const at = (name) => `${name} at ${w} px`, click = async (q) => { await t.js(`document.querySelector(${JSON.stringify(q)}).click()`); await sleep(300); };
  const find = (word) => t.js(`(() => { const f = document.querySelector('#find'); f.value = '${word}'; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await t.js(`(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); })()`);
  ok(at('every card has a picture'), await t.js(`[...document.querySelectorAll('#home svg[data-id]')].every((s) => s.innerHTML.length > 50)`));
  ok(at('home fits'), await t.js(wide) === w, await t.js(wide));
  const small = await t.js(tooSmall);
  ok(at('home buttons are big enough'), !small.length, small);
  ok(at('the builder is above the lessons'), await t.js(`document.querySelector('#home a[href="#/build"]').getBoundingClientRect().top < document.querySelector('#find').getBoundingClientRect().top`));
  ok(at('the agent viewer is between the builder and the lessons'), await t.js(`(() => { const top = (q) => document.querySelector(q).getBoundingClientRect().top; return top('#home a[href="#/build"]') < top('#home a[href^="agent-viewer/"]') && top('#home a[href^="agent-viewer/"]') < top('#find'); })()`));
  await find('zzz');
  ok(at('says when nothing is found'), await t.js(`document.querySelector('.nothing').offsetHeight > 0`));
  await find('kafka');
  ok(at('search finds Kafka'), await t.js(`!!document.querySelector('#home a[href="#/kafka-partitions"]').offsetHeight && document.querySelector('.nothing').hidden`));
  await click('#home a[href="#/read-replicas"]');
  ok(at('a card opens its lesson'), await t.js('document.title') === 'Read replicas animation', await t.js('document.title'));
  ok(at('the line says where you are'), /\d+ of \d+/.test(await t.js(text('#bar'))), await t.js(text('#bar')));
  await click('#open-list');
  ok(at('the menu shows the current lesson'), await t.js(`(() => { const r = document.querySelector('[aria-current]').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; })()`));
  await click('#menu a[href="#/cache"]');
  ok(at('the menu jumps and closes'), await t.js(`document.title === 'Cache animation' && !document.querySelector('#menu').open`), await t.js('document.title'));
  await t.js('history.back()');
  await sleep(300);
  ok(at('Back works'), await t.js('document.title') === 'Read replicas animation', await t.js('document.title'));
  await click('nav .build');
  await t.until(`!!document.querySelector('#build')`, 'the builder');
  ok(at('the builder fits'), await t.js(wide) === w, await t.js(wide));
  await t.js(`location.hash = '#/'`);
  await sleep(300);
  ok(at('home remembers the last lesson'), /Continue: Read replicas/.test(await t.js(text('#tools'))), await t.js(text('#tools')));
}

async function themes(browser, url) {
  const t = await browser.tab(url, { w: 360, h: 780, scheme: 'light' }), now = () => t.js('document.documentElement.dataset.theme');
  ok('starts with the theme of the device', await now() === 'light', await now());
  await t.colours('dark');
  await sleep(150);
  ok('follows the device', await now() === 'dark', await now());
  await t.js(`document.querySelector('button.theme').click()`);
  ok('the button switches the theme', await now() === 'light', await now());
  await t.js('location.reload()');
  await sleep(800);
  ok('the choice stays after a reload', await now() === 'light', await now());
  const contrast = await t.js(`(() => {
    const names = ['ink', 'sub', 'move', 'safe', 'wait', 'fail'], out = [];
    const light = (c) => { const [r, g, b] = c.match(/[\\d.]+/g).map((x) => x / 255).map((v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
    const e = document.body.appendChild(document.createElement('i')), colour = (n) => { e.style.color = 'var(--' + n + ')'; return light(getComputedStyle(e).color); };
    for (const theme of ['dark', 'light']) {
      document.documentElement.dataset.theme = theme;
      for (const n of names) { const [a, b] = [colour(n), colour(n === 'ink' || n === 'sub' ? 'bg' : 'on')].sort((x, y) => y - x), c = (a + .05) / (b + .05); if (!(c >= 4.5)) out.push(theme + ' ' + n + ' ' + c.toFixed(1)); }
    }
    return out;
  })()`);
  ok('text is easy to read on every colour (4.5 or more)', !contrast.length, contrast);
  ok('themes without errors', !t.errors.length, t.errors);
}

const site = await serve(), open = [], start = async () => { const c = await chrome(); open.push(c); return c; };
try {
  const known = await (await start()).tab(`${site.url}#/saga`, { still: true }), all = await known.js(`import('/src/lessons/topics.ts').then((m) => m.inOrder.map((l) => l.id))`);
  const unknown = names.filter((n) => !all.includes(n));
  if (unknown.length) throw new Error(`No lesson "${unknown.join(', ')}". There are: ${all.join(' ')}`);

  if (mode === 'keep') {
    const now = await drawings(known);
    writeFileSync(KEPT, JSON.stringify(Object.fromEntries(Object.entries(now).map(([id, l]) => [id, l.pictures]))));
    console.log(`Remembered ${all.length} lessons. After your change: npm run same`);
  } else if (mode === 'same') {
    if (!existsSync(KEPT)) throw new Error('Nothing to compare with. Run "npm run keep" before a change.');
    const before = JSON.parse(readFileSync(KEPT, 'utf8')), now = await drawings(known, names);
    for (const [id, { pictures }] of Object.entries(now)) {
      const old = before[id] ?? {}, changed = [...new Set([...Object.keys(old), ...Object.keys(pictures)])].filter((k) => JSON.stringify(old[k]) !== JSON.stringify(pictures[k]));
      if (changed.length) console.log(`changed  ${id}: ${changed.length > 6 ? `${changed.slice(0, 6).join(' | ')} and ${changed.length - 6} more` : changed.join(' | ')}`);
      else ok(id, true);
    }
    for (const id of Object.keys(before)) if (!all.includes(id)) console.log(`gone     ${id}`);
    end('lessons look the same as before');
  } else {
    const ids = names.length ? names : all;
    const first = async () => { for (const [id, { problems }] of Object.entries(await drawings(known, names))) ok(`${id}: drawings`, !problems.length, problems); };
    await Promise.all([first(), ...WIDTHS.map(async (w) => {
      const browser = await start(), t = await browser.tab(names.length ? `${site.url}#/${ids[0]}` : site.url, { w, h: w < 500 ? 780 : 900 });
      if (!names.length) await navigation(t, w);
      await pages(t, w, ids);
      ok(`no errors at ${w} px`, !t.errors.length, [...new Set(t.errors)]);
    }), ...(names.length ? [] : [start().then((b) => themes(b, site.url))])]);
    if (names.length) for (const id of names) {
      const w = flags.includes('--wide') ? 662 : 340, t = await open[0].tab(`${site.url}#/${id}`, { still: true }), light = flags.includes('--light');
      await t.size(...await t.js(`(${sheet})('${id}', ${w}, ${light})`));
      const file = join(OUT, `${id}.png`);
      writeFileSync(file, await t.shot(false));
      console.log(`picture  ${file}`);
    }
    end(names.length ? names.join(', ') : 'lessons, home page, menu, themes. For the builder: npm run look:builder');
  }
} catch (e) {
  console.log(`STOPPED  ${e.message}`);
  process.exitCode = 1;
} finally {
  await Promise.all(open.map((c) => c.close()));
  await site.close();
}
