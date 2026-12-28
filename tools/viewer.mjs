// Uses the agent viewer like a reader, in a real Chrome: node tools/viewer.mjs [--all]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chrome, OUT, report, ROOT, serve, sleep } from './browser.mjs';

const r = report(process.argv.includes('--all'));
const browser = await chrome();
const page = pathToFileURL(join(ROOT, 'public/agent-viewer/index.html')).href;
const picture = async (tab, name) => writeFileSync(join(OUT, `viewer-${name}.png`), await tab.shot());
/** Loads made-up files, and says in short what the page understood. */
const load = (tab, files) => tab.js(`(() => { sources = []; load(${JSON.stringify(files.map(([name, value]) => ({ name, time: 0, text: typeof value === 'string' ? value : JSON.stringify(value) })))}); return trace && { lanes: trace.lanes.map(l => l.name + ':' + l.calls.map(c => c.number + ' ' + c.kind).join(',')), tokens: totalOf(trace.calls).tokens, dollars: totalOf(trace.calls).dollars, sources: trace.calls.map(c => c.source + '>' + (c.response?.id ?? (c.borrowed ? 'borrowed' : 'none'))) }; })()`);

try {
  const tab = await browser.tab(`${page}#example`, { w: 1600, h: 1000 });
  const state = await tab.js(`({ calls: trace.calls.length, kinds: trace.calls.map(c => c.kind).join(), agents: trace.lanes.filter(l => l.parent).length, arrows: document.querySelectorAll('#arrows g').length, hints: [...document.querySelectorAll('#hints li')].map(l => l.textContent), costs: trace.calls.every(c => c.dollars > 0) })`);
  r.ok('the example has all calls', state.calls === 11 && state.agents === 1, state);
  r.ok('it finds the summary', state.kinds.split(',').filter((k) => k === 'summary').length === 1, state.kinds);
  r.ok('there is an arrow for each tool call, and one more for the agent', state.arrows === 11, state.arrows);
  r.ok('it finds the lost cache', state.hints.some((h) => /lost the cache: the rules/.test(h)), state.hints);
  r.ok('every call has a price', state.costs);
  const order = (call) => tab.js(`[...trace.calls[${call - 1}].elements.row.querySelector('.parts').children].map(c => c.className === 'old' ? c.children.length : c.querySelector('b').textContent).join()`);
  r.ok('changed rules stand between the tools and the messages', /^1,Rules,\d+,Error: Edit$/.test(await order(8)), await order(8));
  await picture(tab, 'dark');
  await tab.colours('light'); await sleep(100);
  await picture(tab, 'light');
  await tab.js(`document.querySelector('[data-tab=numbers]').click()`);
  await picture(tab, 'numbers');
  await tab.js(`document.querySelector('[data-tab=view]').click(); byId('restart').click()`);
  const total = await tab.js('steps.length');
  for (let i = 1; i < total; i++) {
    await tab.js(`byId('next').click()`);
    if (i === 8) { await sleep(900); writeFileSync(join(OUT, 'viewer-step.png'), await tab.shot(false)); }
  }
  r.ok('Next reaches the end', await tab.js(`byId('next').disabled && trace.calls.every(c => !c.elements.row.hidden)`));
  await tab.js(`byId('play').click()`); await sleep(5000);
  r.ok('Play goes on alone', await tab.js('now > 0 && playing'));
  await tab.js('showAll()');
  for (const w of [1100, 390]) {
    await tab.size(w); await sleep(200);
    r.ok(`nothing sticks out at ${w}`, await tab.js('document.documentElement.scrollWidth <= innerWidth'));
    await picture(tab, w);
  }
  r.ok('every box can be opened', await tab.js(`[...document.querySelectorAll('.part, .old button, .name')].every(b => { b.click(); return byId('detail').textContent.length > 20; })`));

  // ---- files in other shapes ----
  const usage = (i, o, more = {}) => ({ input_tokens: i, output_tokens: o, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, ...more });
  const ask = (messages, more = {}) => ({ model: 'claude-opus-5-6', max_tokens: 100, messages, ...more });
  const reply = (id, content, u = usage(1000, 100), more = {}) => ({ id, type: 'message', role: 'assistant', model: 'claude-opus-5-6', content, stop_reason: 'end_turn', usage: u, ...more });
  const user = (content) => ({ role: 'user', content }), model = (content) => ({ role: 'assistant', content });
  const use = (id, name, input) => ({ type: 'tool_use', id, name, input }), result = (id, content) => ({ type: 'tool_result', tool_use_id: id, content });

  const use1 = [use('t1', 'Read', { path: 'a' })];
  const q1 = ask([user('hi')]), q2 = ask([user('hi'), model(use1), user([result('t1', 'ok')])]);
  let got = await load(tab, [['b.json', [{ request: q1, response: reply('m1', use1) }, { request: q2, response: reply('m2', [{ type: 'text', text: 'done' }]) }]]]);
  r.ok('one file with pairs', got.lanes.join() === 'Conversation 1:1 start,2 goes on' && got.sources.join() === 'b.json>m1,b.json>m2', got);
  r.ok('the price is right', Math.abs(got.dollars - (2000 * 4 + 200 * 20) / 1e6) < 1e-9, got.dollars);

  const sse = `event: message_start\ndata: ${JSON.stringify({ type: 'message_start', message: reply('m1', [], usage(1000, 1), { stop_reason: null }) })}\n\nevent: ping\ndata: {"type": "ping"}\n\nevent: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"t1","name":"Read","input":{}}}\n\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"pa"}}\n\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"th\\": \\"a\\"}"}}\n\ndata: {"type":"content_block_stop","index":0}\n\ndata: {"type":"message_delta","delta":{"stop_reason":"tool_use"},"usage":{"output_tokens":100}}\n\ndata: {"type":"message_stop"}\n`;
  got = await load(tab, [['1/request.json', q1], ['1/response.txt', sse], ['2/request.json', q2], ['2/response.json', reply('m2', [])]]);
  r.ok('a raw stream', got.tokens.out === 200 && got.sources[0].endsWith('m1') && await tab.js(`trace.calls[0].answer[0].input.path === 'a'`), got);

  got = await load(tab, [['1-request.json', q1], ['2-request.json', q2], ['2-response.json', reply('m2', [])]]);
  r.ok('a missing response comes from the next request', got.sources.join() === '1-request.json>borrowed,2-request.json>m2', got);
  r.ok('and the page says so', await tab.js(`byId('hints').textContent.includes('without token numbers')`));

  // Two helpers at the same time. Their files are mixed.
  const h1 = 'Search all controllers in the project', h2 = 'Search all database tables here';
  const both = [use('a1', 'Agent', { task: h1 }), use('a2', 'Agent', { task: h2 })];
  const s1 = [use('g1', 'Grep', { pattern: 'x' })], s2 = [use('g2', 'Grep', { pattern: 'y' })];
  got = await load(tab, [['1.json', [ask([user('go')]), reply('m0', both), ask([user(h1)]), ask([user(h2)]), reply('s2', s2), reply('s1', s1),
    ask([user(h1), model(s1), user([result('g1', 'one')])]), ask([user(h2), model(s2), user([result('g2', 'two')])]), reply('e1', [{ type: 'text', text: 'one' }]), reply('e2', [{ type: 'text', text: 'two' }]),
    ask([user('go'), model(both), user([result('a1', 'one'), result('a2', 'two')])]), reply('end', [{ type: 'text', text: 'end' }])]]]);
  r.ok('two helpers at the same time', got.lanes.join(' | ') === 'Conversation 1:1 start,6 goes on | Agent 1:2 start,4 goes on | Agent 2:3 start,5 goes on' && got.sources[1].endsWith('s1') && got.sources[2].endsWith('s2'), got);
  await tab.size(1600); await sleep(100); await picture(tab, 'helpers');

  const long = [user('one'), model('two'), user('three'), model('four'), user('five')];
  await load(tab, [['x.json', [ask(long), reply('m1', [{ type: 'text', text: 'six' }]), ask([...long.slice(0, 2), user('changed'), ...long.slice(3), model('six'), user('seven')]), reply('m2', [])]]]);
  r.ok('a changed message stays at its place', (await order(2)) === '2,User,3,User', await order(2));
  await picture(tab, 'changed');

  // Message threads: a later request has only the new messages. The agent works in the background and reports later.
  const report = 'There is one place:\n  price.sh in line 1 compares with -gt.', go = (id) => ({ thread: { type: 'continue', previous_message_id: id } });
  const start = [use('b1', 'Agent', { prompt: 'Find all comparisons in here' })], look = [use('b2', 'Read', { file_path: '/a/long/path/to/some/price.sh' })], full = [user('go'), model(start), user([result('b1', 'It was started')]), model('I wait')];
  got = await load(tab, [['1.json', [ask([user('go')], { thread: { type: 'create' }, system: 'Rules' }), reply('h1', start), ask([user('Find all comparisons in here')], { thread: { type: 'create' } }), reply('k1', look),
    ask([user([result('b1', 'It was started')])], go('h1')), reply('h2', [{ type: 'text', text: 'I wait' }]), ask([user([result('b2', 'x')])], go('k1')), reply('k2', [{ type: 'text', text: report }]),
    ask([user(`An agent says:\n    ${report.replaceAll('\n', '\n    ')}`)], go('h2')), reply('h3', [{ type: 'text', text: 'done' }]),
    ask([...full, user(`An agent says:\n    ${report.replaceAll('\n', '\n    ')}`), model('done'), user('and now?')], { system: 'Rules' }), reply('h4', [])]]]);
  r.ok('message threads are put together', got.lanes.join(' | ') === 'Conversation 1:1 start,3 goes on,5 goes on,6 goes on | Agent 1:2 start,4 goes on', got);
  r.ok('the report of a background agent has its arrow', await tab.js(`trace.lanes[1].report?.call.number === 5 && document.querySelectorAll('#arrows g').length === 4`));
  r.ok('a path shows the name of the file', (await order(4)).includes('Result: Read') && await tab.js(`trace.calls[1].said[0].about === '…/price.sh'`));
  await picture(tab, 'threads');
  await load(tab, [['1.json', [ask([user('more')], go('nobody')), reply('h9', [])]]]);
  r.ok('a lost start of a thread is named', await tab.js(`byId('hints').textContent.includes('goes on with a thread')`));

  // A summary from the server: the numbers on top leave it out.
  const list = [{ type: 'compaction', ...usage(180000, 3500) }, { type: 'message', ...usage(23000, 1000) }];
  got = await load(tab, [['x.json', [q1, reply('m1', [{ type: 'compaction', content: 'The user said hi.' }, { type: 'text', text: 'ok' }], usage(23000, 1000, { iterations: list }))]]]);
  r.ok('a summary from the server is counted', got.tokens.full === 203000 && got.tokens.out === 4500, got.tokens);

  got = await load(tab, [['x.json', [ask([user('hi')], { model: 'company-model' }), reply('m1', [], usage(10, 10), { model: 'company-model' })]]]);
  r.ok('an unknown model has no price', got.dollars === undefined || got.dollars === null, got);
  await tab.js(`(() => { openTab('numbers'); const f = document.querySelectorAll('td input'); f[0].value = 1; f[4].value = 1; f[4].dispatchEvent(new Event('change')); })()`);
  r.ok('until the reader sets one', Math.abs(await tab.js('totalOf(trace.calls).dollars') - 20 / 1e6) < 1e-12);

  await load(tab, [['x.json', [q1, { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }]]]);
  r.ok('an error is shown', await tab.js(`byId('hints').textContent.includes('Overloaded')`));
  await load(tab, [['x.json', [q1, reply('m1', [], usage(9, 1), { stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' } })]]]);
  r.ok('a refusal without text says so', await tab.js(`document.querySelector('.stop.bad')?.textContent === 'Refused' && byId('hints').textContent.includes('Category: cyber')`));
  got = await load(tab, [['x.json', [{ model: 'claude-opus-5-6', messages: q1.messages }, { input_tokens: 5 }, q1, reply('m1', [])]]]);
  r.ok('count_tokens is no call', got.sources.join() === 'x.json>m1' && await tab.js(`byId('hints').textContent.includes('count_tokens')`), got);

  // ---- files and harnesses that make it hard ----
  const says = (text) => [{ type: 'text', text }], job = 'Find every place that compares an amount';
  const a1 = [use('t1', 'start_agent', { task: job })], a2 = [use('t2', 'Read', { path: 'b' })], found = 'It is in line 7 of the file b';
  const m2 = [user('go'), model(a1), user([result('t1', found)])];
  const hard = [ask([user('go')]), reply('r1', a1), ask([user(job)]), reply('r2', a2), ask([user(job), model(a2), user([result('t2', 'x')])]), reply('r3', says(found)), ask(m2), reply('r4', says('fine')), ask([...m2, model('fine'), user('thanks')]), reply('r5', says('bye'))];
  const wanted = 'Conversation 1:1 start,4 goes on,5 goes on | Agent 1:2 start,3 goes on', ids = ['f3a1', '0b9c', '77de', 'a2c4', '19ff'];
  got = await load(tab, hard.map((one, i) => [`${ids[i >> 1]}-${i % 2 ? 'response' : 'request'}.json`, one]));
  r.ok('random names, all with the same time', got.lanes.join(' | ') === wanted && got.sources.every((s, i) => s.endsWith(`r${i + 1}`)), got);
  r.ok('and no warning, because the names belong together', await tab.js(`!trace.calls.some(c => c.isGuess)`));
  got = await load(tab, hard.map((one, i) => [`${['q', 'c', 'x', 'k', 'b', 'w', 'e', 'n', 'd', 'h'][i]}${i * 7 % 10}z.json`, one]));
  r.ok('names that say nothing at all', got.lanes.join(' | ') === wanted, got);
  r.ok('a warning when it is a guess', await tab.js(`byId('hints').textContent.includes('This is a guess') && trace.calls.filter(c => c.isGuess).length === 2`), await tab.js(`byId('hints').textContent`));

  got = await load(tab, [['x.json', [ask([user('go')]), reply('r1', a1), ask([user('Your work, in other words')]), reply('r2', says(found)), ask(m2), reply('r3', [])]]]);
  r.ok('an agent with a changed task is found by its answer', got.lanes.join(' | ') === 'Conversation 1:1 start,3 goes on | Agent 1:2 start', got);
  const twice = [use('w1', 'Agent', { task: job }), use('w2', 'Agent', { task: job })], s3 = [use('w3', 'Read', { path: 'c' })];
  got = await load(tab, [['x.json', [ask([user('go')]), reply('r1', twice), ask([user(job)]), reply('r2', a2), ask([user(job)]), reply('r3', s3), ask([user(job), model(a2), user([result('t2', 'x')])]), reply('r4', says('one')), ask([user(job), model(s3), user([result('w3', 'x')])]), reply('r5', says('two'))]]]);
  r.ok('two agents with the same task', got.lanes.join(' | ') === 'Conversation 1:1 start | Agent 1:2 start,4 goes on | Agent 2:3 start,5 goes on', got);
  const note = (n) => ({ type: 'text', text: `<system-reminder>It is ${n} o'clock</system-reminder>` }), go1 = { type: 'text', text: 'go' };
  got = await load(tab, [['x.json', [ask([user([go1, note(1)])]), reply('r1', a2), ask([user([go1]), model(a2), user([result('t2', 'x'), note(2)])]), reply('r2', says('ok'))]]]);
  r.ok('a note that moves keeps the conversation together', got.lanes.join() === 'Conversation 1:1 start,2 changed', got);

  await load(tab, [['bad.json', '{"a": 1}'], ['worse.json', '{{{ no']]);
  r.ok('other files are named', await tab.js(`byId('message').textContent.includes('bad.json, worse.json')`));

  // As big as a long day of work.
  const time = await tab.js(`(() => {
    const many = [], history = [{ role: 'user', content: 'Do a lot' }];
    for (let i = 0; i < 150; i++) {
      const content = [{ type: 'tool_use', id: 'z' + i, name: 'Read', input: { path: 'file' + i } }];
      many.push({ model: 'claude-opus-5-6', max_tokens: 100, messages: [...history] }, { id: 'r' + i, type: 'message', role: 'assistant', model: 'claude-opus-5-6', content, stop_reason: 'tool_use', usage: { input_tokens: 9, output_tokens: 9, cache_read_input_tokens: 2000 * i, cache_creation_input_tokens: 2000 } });
      history.push({ role: 'assistant', content }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'z' + i, content: 'x'.repeat(6000) }] });
    }
    const text = JSON.stringify(many), start = performance.now();
    sources = []; load([{ name: 'big.json', time: 0, text }]);
    const opened = performance.now(); go(150); document.body.offsetHeight;
    return [text.length / 1e6, opened - start, performance.now() - opened].map(Math.round);
  })()`);
  r.ok('150 calls open in less than 4 seconds, and a step takes less than 0.2', time[1] < 4000 && time[2] < 200, `${time[0]} MB, ${time[1]} ms, a step ${time[2]} ms`);
  if (process.argv.includes('--all')) console.log(`      ${time[0]} MB in ${time[1]} ms, a step in ${time[2]} ms`);
  await tab.js('byId("restart").click(); byId("next").click()');
  r.ok('no errors in the page', tab.errors.length === 0, tab.errors);
  r.ok('alone, there is no way to the lessons', await tab.js(`byId('home').hidden`));

  // ---- as a part of the site ----
  const site = await serve();
  try {
    const t = await browser.tab(site.url, { w: 390, scheme: 'dark' });
    await t.until(`!!document.querySelector('#home')`, 'the home page');
    await t.js(`document.querySelector('button.theme').click(); document.querySelector('#home a[href^="agent-viewer/"]').click()`);
    await t.until(`document.title === 'Agent viewer' && !!document.getElementById('start')`, 'the viewer');
    await sleep(200);
    r.ok('it has the theme of the site', await t.js(`getComputedStyle(document.body).backgroundColor === 'rgb(244, 246, 245)'`), await t.js(`getComputedStyle(document.body).backgroundColor`));
    r.ok('it fits on a phone', await t.js('document.documentElement.scrollWidth <= innerWidth'));
    await picture(t, 'site');
    await t.js(`document.querySelector('#home').click()`);
    await t.until(`document.title === 'System design in motion' && !!document.querySelector('main#home')`, 'the lessons again');
    r.ok('All lessons goes back', true);
    r.ok('no errors on the way', t.errors.length === 0, t.errors);
  } finally { await site.close(); }
} finally { await browser.close(); }
r.end('agent viewer');
