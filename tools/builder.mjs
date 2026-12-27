// Uses the builder like a reader does, in Chrome: `npm run look:builder`, or one part with `npm run look:builder -- phone`.
import { writeFileSync } from 'node:fs';
import { chrome, OUT as dir, report, serve, sleep } from './browser.mjs';

const only = process.argv.slice(2).filter((w) => !w.startsWith('--')), out = report(process.argv.includes('--all')), site = await serve();
async function open(w, h, hash = '#/build', opts = {}) {
  const c = await chrome(), t = await c.tab(site.url + hash, { w, h, ...opts });
  await t.send('Page.bringToFront');
  for (let i = 0; i < 60 && !(await t.js(`!!document.querySelector('#steps li, #origins')`)); i++) await sleep(100);
  const at = async (sel) => { const p = await t.js(`(()=>{const e=typeof ${JSON.stringify(sel)}==='string'?document.querySelector(${JSON.stringify(sel)}):null;if(!e)return null;const f=e.getBoundingClientRect();if(f.top<0||f.bottom>innerHeight)e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (!p) throw new Error('not there: ' + sel); return p; };
  const m = (type, [x, y], buttons = 0) => t.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
  const u = {
    ...t, c, at,
    click: async (sel) => { const p = typeof sel === 'string' ? await at(sel) : sel; await m('mouseMoved', p); await m('mousePressed', p, 1); await m('mouseReleased', p); await sleep(60); },
    drag: async (a, b, after) => { const p = typeof a === 'string' ? await at(a) : a, q = typeof b === 'string' ? await at(b) : b; await m('mouseMoved', p); await m('mousePressed', p, 1); for (let i = 1; i <= 8; i++) { await m('mouseMoved', [p[0] + (q[0] - p[0]) * i / 8, p[1] + (q[1] - p[1]) * i / 8], 1); await sleep(12); } if (after) await after(); await m('mouseReleased', q); await sleep(80); },
    touch: async (a, b, hold) => { const p = await at(a), q = typeof b === 'string' ? await at(b) : b; const go = (type, pts) => t.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) }); await go('touchStart', [p]); await sleep(hold); for (let i = 1; i <= 10; i++) { await go('touchMove', [[p[0] + (q[0] - p[0]) * i / 10, p[1] + (q[1] - p[1]) * i / 10]]); await sleep(16); } await go('touchEnd', []); await sleep(100); },
    key: async (key, mod = 0, code = 0) => { const p = { key, modifiers: mod, windowsVirtualKeyCode: code, ...(key.length === 1 && !mod ? { text: key } : {}) }; await t.send('Input.dispatchKeyEvent', { type: 'keyDown', ...p }); await t.send('Input.dispatchKeyEvent', { type: 'keyUp', ...p }); await sleep(50); },
    type: (text) => t.send('Input.insertText', { text }),
    board: async () => { await sleep(380); return t.js(`(d=>d.all.find(x=>x.id===d.current)?.board)(JSON.parse(localStorage['build-your-own']))`); },
    pic: async (name) => writeFileSync(`${dir}/${name}.png`, await t.shot()),
    toast: () => t.js(`document.getElementById('toast').textContent`),
    onBoard: async (x, y) => t.js(`(()=>{const s=document.getElementById('stage-own'),p=new DOMPoint(${x},${y}).matrixTransform(s.getScreenCTM());return [p.x,p.y]})()`),
  };
  return u;
}
const ok = (log, name, good, more) => out.ok(`${log}: ${name}`, good, more);
const sort = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
/** The window never changes its size in these parts. So the timeline's width is measured once, and Chrome doesn't lay out the page again after each of thousands of clicks. */
const fixWidth = `(()=>{const real=Object.getOwnPropertyDescriptor(Element.prototype,'clientWidth').get;let w=0;Object.defineProperty(Element.prototype,'clientWidth',{configurable:true,get(){return this.id==='time'?w||=real.call(this):real.call(this)}})})()`;
const tests = {
  async newParts(log) {
    const u = await open(1440, 2000);
    try {
      await u.click('[data-act=new]');
      await u.drag('[data-tile=dot]', await u.onBoard(100, 250));
      await u.click('[data-tab=moves]'); await u.click('[data-tile=round]');
      ok(log, 'Go round without a ring gives a hint', /ring/.test(await u.toast()), await u.toast());
      await u.click('[data-tab=shapes]'); await u.drag('[data-tile=ring]', await u.onBoard(300, 150));
      await u.drag('[data-tile=square]', await u.onBoard(375, 150)); await u.drag('[data-tile=square]', await u.onBoard(300, 225));
      let b = await u.board(); const [D, R, S1, S2] = b.shapes;
      ok(log, 'ring and squares are on the board', b.shapes.length === 4 && R.kind === 'ring', b.shapes);
      await u.drag(await u.onBoard(D.x, D.y), await u.onBoard(225, 150)); await u.click('[data-tab=moves]'); await u.click('[data-tile=round]'); await sleep(2300);
      b = await u.board(); ok(log, 'a tapped move takes the ring', b.steps[0]?.move === 'round' && b.steps[0].line === R.id, b.steps);
      const end = async () => { await u.js(`(()=>{const c=document.getElementById('time'),r=c.getBoundingClientRect();c.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.right-9,clientY:r.top+5,bubbles:true,pointerId:1}));c.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:1}))})()`); return u.js(`(()=>{const c=document.querySelector('[data-id="${D.id}"] circle');return [+c.getAttribute('cx'),+c.getAttribute('cy')]})()`); };
      let p = await end(); ok(log, 'it stops at the next square, clockwise', Math.hypot(p[0] - S1.x, p[1] - S1.y) < 2, [p, S1, S2]);
      await u.js(`document.querySelector('#steps [data-step-link]').click()`);
      await u.js(`(()=>{const e=document.querySelector('#settings [data-key=to]');e.value='${S2.id}';e.dispatchEvent(new Event('change',{bubbles:true}))})()`);
      await sleep(2300); p = await end(); ok(log, 'or at the shape you choose', Math.hypot(p[0] - S2.x, p[1] - S2.y) < 2, p);
      await u.js(`document.querySelector('#steps [data-step-link]').click()`); await u.pic('ring');
      await u.js(`document.getElementById('stage-own').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
      const g = [R.x - 53, R.y - 53]; await u.click(await u.onBoard(...g)); await u.drag(await u.onBoard(...g), await u.onBoard(g[0] + 60, g[1])); b = await u.board();
      ok(log, 'a ring takes along what stands on it', b.shapes[1].x - R.x > 40 && Math.abs((b.shapes[2].x - S1.x) - (b.shapes[1].x - R.x)) < 1.5, b.shapes.map((s) => s.x));
      ok(log, 'no errors', !u.errors.length, u.errors);
    } finally { u.c.close(); }
  },
  async fromNothing(log) {
    const u = await open(1440, 1100);
    try {
      await u.click('[data-act=new]');
      let b = await u.board();
      ok(log, 'New gives an empty board', b.shapes.length === 0 && b.steps.length === 0, b);
      await u.click('[data-tile=box]');
      await u.click('[data-act=play]');
      ok(log, 'Play without steps gives a hint', /no steps/.test(await u.toast()), await u.toast());
      await u.drag('[data-tile=box]', await u.onBoard(500, 200));
      b = await u.board();
      ok(log, 'tap and drag put two boxes', b.shapes.length === 2 && Math.abs(b.shapes[1].x - 500) < 3 && Math.abs(b.shapes[1].y - 200) < 3, b.shapes);
      const [A, B] = b.shapes;
      await u.click(`#f-words`); await u.key('a', 2, 65); await u.type('Payment');
      b = await u.board(); ok(log, 'typing changes the words', b.shapes[1].words === 'Payment', b.shapes[1]);
      // connect
      await u.click(await u.onBoard(A.x, A.y));
      await u.pic('one'); const j = await u.at('[data-h=join] circle');
      await u.drag(j, await u.onBoard(500, 200), () => u.pic('joining'));
      b = await u.board();
      ok(log, 'the connect handle joins two boxes', b.shapes[2]?.kind === 'line' && b.shapes[2].from.on === A.id && b.shapes[2].to.on === B.id, b.shapes[2]);
      // move box: line follows
      const d0 = await u.js(`document.querySelector('[data-id="${b.shapes[2].id}"] path').getAttribute('d')`);
      await u.drag(await u.onBoard(500, 200), await u.onBoard(560, 120));
      b = await u.board();
      ok(log, 'a box can be dragged', b.shapes[1].x !== 500 && b.shapes[1].y < 140, b.shapes[1]);
      ok(log, 'the line follows', d0 !== await u.js(`document.querySelector('[data-id="${b.shapes[2].id}"] path').getAttribute('d')`));
      // resize
      const w0 = b.shapes[1].w, sz = await u.at('[data-h=size] rect');
      await u.drag(sz, [sz[0] + 40, sz[1] + 20]);
      b = await u.board(); ok(log, 'the corner changes the size', b.shapes[1].w > w0 + 20, [w0, b.shapes[1].w]);
      // tag, go, drag target
      await u.drag('[data-tile=tag]', await u.onBoard(A.x, A.y + 5));
      b = await u.board(); const T = b.shapes[3];
      await u.click('[data-tab=moves]'); await u.click('[data-tile=go]'); 
      b = await u.board();
      ok(log, 'a tapped move makes a step', b.steps.length === 1 && b.steps[0].move === 'go' && b.steps[0].shape === T.id && b.steps[0].to.on === B.id, b.steps);
      await sleep(1700); await u.click('#steps [data-step-link]'); await u.pic('go');
      await u.click(await u.onBoard(b.shapes[1].x, b.shapes[1].y + 50)); // empties the pick or not
      await u.click('#steps [data-step-link]');
      await u.drag('[data-h=target] circle:last-of-type', await u.onBoard(620, 220));
      b = await u.board(); ok(log, 'the goal can be dragged', b.steps[0].to && !b.steps[0].to.on && Math.abs(b.steps[0].to.x - 620) < 4, b.steps[0].to);
      await u.drag('[data-h=target] circle:last-of-type', await u.onBoard(b.shapes[1].x + 5, b.shapes[1].y));
      b = await u.board(); ok(log, 'a goal dropped in a box belongs to it', b.steps[0].to.on === B.id, b.steps[0].to);
      // move by drag on shape
      await u.click('[data-act=start]');
      await u.drag('[data-tile=thick]', await u.onBoard(b.shapes[1].x, b.shapes[1].y), () => u.pic('dropmove'));
      b = await u.board(); ok(log, 'a move dropped on a shape makes a step', b.steps.length === 2 && b.steps[1].shape === B.id && b.steps[1].move === 'thick', b.steps);
      // rule by drag
      await u.click('[data-tab=rules]');
      await u.drag('[data-tile=arrive]', '#steps li[data-step]:nth-of-type(2)');
      b = await u.board(); ok(log, 'a rule dropped on a step', b.steps[1].rule === 'arrive', b.steps[1]);
      await u.click('[data-tile=with]'); b = await u.board(); ok(log, 'a tapped rule', b.steps[1].rule === 'with', b.steps[1]);
      await u.click('[data-tile=again]').catch(() => {}); 
      await u.click('[data-tile=repeat]'); b = await u.board(); ok(log, '“Again and again” makes a step of its own', b.steps.length === 3 && b.steps[2].rule === 'repeat' && b.steps[2].back === b.steps[0].id, b.steps);
      const len = await u.js(`document.getElementById('how-many').textContent`);
      await u.pic('built');
      // undo everything, redo everything
      let n = 0; while (!(await u.js(`document.getElementById('undo').disabled`)) && n < 60) { await u.key('z', 2, 90); n++; }
      let e = await u.board(); ok(log, `undo ${n} times ends at the empty board`, e.shapes.length === 0 && e.steps.length === 0, e);
      while (!(await u.js(`document.getElementById('redo').disabled`)) && n > 0) { await u.key('y', 2, 89); n--; }
      e = await u.board(); ok(log, 'redo brings it all back', JSON.stringify(e) === JSON.stringify(b), [e, b]);
      // reload
      await u.send('Page.reload'); await sleep(1200);
      e = await u.board(); ok(log, 'after a reload it is all still there', sort(e) === sort(b), [e, b]);
      ok(log, 'no errors', !u.errors.length, u.errors);
    } finally { u.c.close(); }
  },
  async listAndKeys(log) {
    const u = await open(1440, 1000);
    try {
      let b = await u.board(); const s0 = b.steps.map((q) => q.id);
      ok(log, 'first visit has an example with a group', b.steps.length === 18 && Object.values(b.groups)[0] === 'Service', b.groups);
      await u.drag('#steps li[data-step]:nth-of-type(2) .grip', '#steps li[data-step]:nth-of-type(5) .grip');
      b = await u.board(); ok(log, 'a step can be dragged down', b.steps[0].id !== s0[0] && b.steps.length === 18, b.steps.map((q) => s0.indexOf(q.id)));
      await u.key('z', 2, 90); b = await u.board(); ok(log, 'undo puts it back', b.steps.every((q, i) => q.id === s0[i]));
      await u.click('#steps [data-out]'); b = await u.board(); ok(log, 'Take out', b.steps[0].off === true, b.steps[0]);
      await u.click('#steps [data-out]'); b = await u.board(); ok(log, 'Put back', !b.steps[0].off, b.steps[0]);
      await u.click('.fold'); ok(log, 'a group folds', await u.js(`document.querySelectorAll('#steps [data-step]').length`) === 0); await u.click('.fold');
      // move whole group
      await u.click('[data-group-link]'); await u.pic('group'); const x0 = b.shapes.map((s) => s.x);
      await u.drag(await u.onBoard(100, 190), await u.onBoard(300, 200)); 
      b = await u.board(); ok(log, 'a picked group moves as a whole', b.shapes.every((s, i) => s.kind === 'line' || Math.abs(s.x - x0[i] - 200) < 8), b.shapes.map((s, i) => s.x - x0[i]));
      await u.key('z', 2, 90);
      await u.click('[data-act=start]');
      // box takes inside along
      b = await u.board(); const st = b.shapes.find((s) => s.words === 'Stock'), db = b.shapes.find((s) => s.sign === 'database' || s.kind === 'database') ?? b.shapes.find((s) => s.words === '5 in stock');
      await u.key('Escape', 0, 27);
      await u.drag(await u.onBoard(st.x, st.y - st.h / 2 + 8), await u.onBoard(st.x + 100, st.y - st.h / 2 + 30));
      let c = await u.board(); const st2 = c.shapes.find((s) => s.id === st.id), db2 = c.shapes.find((s) => s.id === db.id), or = c.shapes.find((s) => s.words === 'Order');
      ok(log, 'a box takes along what is inside', st2.x - st.x > 80 && Math.abs((db2.x - db.x) - (st2.x - st.x)) < 1 && or.x === b.shapes.find((s) => s.id === or.id).x, [st2.x - st.x, db2.x - db.x]);
      const y0 = st2.y; await u.key('ArrowDown', 0, 40); await u.key('ArrowDown', 8, 40);
      c = await u.board(); ok(log, 'arrow keys move it', c.shapes.find((s) => s.id === st.id).y === y0 + 11, c.shapes.find((s) => s.id === st.id).y - y0);
      const n = c.shapes.length; await u.key('d', 2, 68); c = await u.board(); ok(log, 'Ctrl+D copies', c.shapes.length === n + 1, c.shapes.length);
      await u.key('Delete', 0, 46); c = await u.board(); ok(log, 'Delete removes', c.shapes.length === n, c.shapes.length);
      await u.click(await u.onBoard(st.x + 100, 40)); // nothing
      await u.click('.fold'); await u.click('.fold');
      // delete the group
      await u.click('[data-group-link]'); await u.click('#settings [data-act=copy]'); c = await u.board();
      ok(log, 'a group can be copied', c.steps.length === 36 && Object.keys(c.groups).length === 2 && new Set(c.steps.map((q) => q.id)).size === 36, [c.steps.length, c.groups]);
      const inA = new Set(c.shapes.slice(0, n).map((s) => s.id)); ok(log, 'the copied steps move the copied shapes', c.steps.slice(18).every((q) => !inA.has(q.shape) && !(q.to?.on && inA.has(q.to.on)) && !(q.of && inA.has(q.of))), c.steps.slice(18));
      await u.pic('twogroups');
      await u.click('#settings [data-act=delete]'); c = await u.board(); ok(log, 'and deleted', c.steps.length === 18 && c.shapes.length === n, [c.steps.length, c.shapes.length]);
      // names, list of animations
      await u.click('#name'); await u.key('a', 2, 65); await u.type('<b>Mine</b>'); 
      await u.click('[data-act=new]'); await u.click('[data-act=mine]'); await u.pic('mine');
      ok(log, 'names are shown as plain text', await u.js(`document.querySelector('dialog').textContent.includes('<b>Mine</b>')`), await u.js(`document.querySelector('dialog').innerHTML`));
      await u.click('dialog li:nth-child(2) [data-open]'); c = await u.board(); ok(log, 'an older animation opens again', c.name === '<b>Mine</b>' && c.steps.length === 18, c.name);
      await u.click('[data-act=mine]'); await u.click('dialog li:nth-child(1) [data-remove]'); await u.click('dialog li:nth-child(1) [data-remove]');
      await u.click('dialog [data-act=close]');
      // text
      await u.js(`navigator.clipboard.writeText=t=>{window.copied=t;return Promise.resolve()}`);
      await u.click('[data-act=export]'); const text = await u.js('window.copied');
      ok(log, 'Copy as text', !!text && !!JSON.parse(text).shapes, text);
      await u.click('[data-act=import]'); await u.click('#text'); await u.type('hello'); await u.click('[data-act=paste]'); ok(log, 'wrong text gives a message', /not a saved/.test(await u.toast()));
      const bad = JSON.stringify({ name: '<img src=x onerror=window.hacked=1>', w: 360, shapes: [{ id: 'a"><script>', kind: 'box', x: 50, y: 50, w: 80, h: 40, color: 'red;}', words: '<img src=x onerror=window.hacked=1>' }, { id: 'b', kind: 'evil', x: 1, y: 1 }], steps: [{ id: 'q', rule: 'then', shape: 'a"><script>', move: 'appear', secs: 'x' }, { id: 'r', rule: 'nope', shape: 'zz', move: 'go' }], groups: { g: '<b>' } });
      await u.js(`document.getElementById('text').value=${JSON.stringify(bad)}`); await u.click('[data-act=paste]'); await sleep(300);
      ok(log, 'strange text does no harm', !(await u.js('window.hacked')) && !(await u.js(`!!document.querySelector('#build img, #build script')`)), await u.board());
      ok(log, 'no errors', !u.errors.length, u.errors);
    } finally { u.c.close(); }
  },
  async longList(log) {
    const u = await open(1440, 700);
    try {
      let b = await u.board(); const ids = b.steps.map((q) => q.id);
      // hold the first step at the lower edge until the list has scrolled
      const p = await u.at('#steps li[data-step] .grip'), m = (type, [x, y], buttons) => u.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
      await m('mousePressed', p, 1); for (let i = 1; i < 9; i++) await m('mouseMoved', [p[0], p[1] + (690 - p[1]) * i / 8], 1);
      await sleep(1600); await u.pic('creep'); await m('mouseReleased', [p[0], 690], 0);
      b = await u.board(); ok(log, 'the list scrolls along with a dragged step', b.steps.findIndex((q) => q.id === ids[0]) >= 15, b.steps.findIndex((q) => q.id === ids[0]));
      await u.js(`document.getElementById('list').scrollTop=0`);
      await u.click('[data-tab=rules]'); const r = await u.at('[data-tile=pause]');
      await m('mousePressed', r, 1); const q = await u.at('#steps li[data-step] .grip'); for (let i = 1; i < 9; i++) { await m('mouseMoved', [r[0] + (q[0] + 60 - r[0]) * i / 8, r[1] + (690 - r[1]) * i / 8], 1); await sleep(10); }
      await sleep(1500); await u.pic('rule-carry'); await m('mouseReleased', [q[0] + 60, 690], 0); await sleep(100);
      const c = await u.board(), at = c.steps.findIndex((x, i) => x.rule !== b.steps[i].rule || x.wait !== b.steps[i].wait); ok(log, 'and with a dragged rule', at >= 8, at);
      // a second tab with the same storage
      const other = await u.c.tab(site.url + '#/build', { w: 1200, h: 800 }); await other.send('Page.bringToFront'); await sleep(300);
      await other.js(`document.querySelector('[data-act=new]').click()`); await sleep(500);
      await u.send('Page.bringToFront'); await u.click('[data-tab=shapes]'); await u.click('[data-tile=flag]'); await sleep(450);
      const names = await u.js(`JSON.parse(localStorage['build-your-own']).all.map(x=>x.board.name)`);
      ok(log, 'two tabs keep each other’s animations', names.length === 2 && names.includes('New animation'), names);
      ok(log, 'no errors', !u.errors.length && !other.errors.length, [u.errors, other.errors]);
    } finally { u.c.close(); }
  },
  async sideways(log) {
    const u = await open(740, 360);
    try {
      await u.click('[data-panel=settings]'); await u.js(`document.getElementById('settings').scrollIntoView()`); await sleep(100);
      ok(log, 'a phone held sideways can reach the settings', await u.js(`document.elementFromPoint(100,60)?.closest('#settings')!==null`));
      await u.size(360, 740); await sleep(200); await u.click('[data-panel=parts]'); await u.js('scrollTo(0,620)'); await sleep(200);
      ok(log, 'upright, the board stays on top', await u.js(`Math.round(document.getElementById('screen').getBoundingClientRect().top)`) === 0);
      const r = await u.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(dir + '/phone-view.png', Buffer.from(r.result.data, 'base64'));
      ok(log, 'no errors', !u.errors.length, u.errors);
    } finally { u.c.close(); }
  },
  async phone(log) {
    const u = await open(360, 740);
    try {
      await u.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      let b = await u.board(); const n = b.shapes.length;
      ok(log, 'the phone starts with a narrow board', b.w === 360, b.w);
      await u.js('scrollTo(0,260)'); await sleep(100);
      await u.touch('[data-tile=dot]', '#stage-own', 400);
      b = await u.board(); ok(log, 'hold and drag puts a shape on the board', b.shapes.length === n + 1 && b.shapes.at(-1).kind === 'dot', b.shapes.length);
      const y = await u.js('scrollY'); await u.touch('[data-tile=square]', [180, 420], 0);
      b = await u.board(); ok(log, 'a quick swipe adds nothing', b.shapes.length === n + 1, b.shapes.length);
      await u.pic('phone-parts');
      const dot = b.shapes.at(-1); await u.js('scrollTo(0,300)');
      const p0 = await u.onBoard(dot.x, dot.y), y0 = await u.js('scrollY');
      const go = (type, pts) => u.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
      await go('touchStart', [p0]); for (let i = 1; i < 9; i++) { await go('touchMove', [[p0[0] - i * 6, p0[1] + i * 3]]); await sleep(16); } await go('touchEnd', []);
      b = await u.board(); ok(log, 'a finger moves a shape and the page stays', Math.abs(b.shapes.at(-1).x - dot.x) > 20 && await u.js('scrollY') === y0, [dot.x, b.shapes.at(-1).x, y0, await u.js('scrollY')]);
      await u.click('[data-panel=steps]'); await u.pic('phone-steps');
      await u.click('#steps li[data-step] .row'); await sleep(200); await u.pic('phone-settings');
      ok(log, 'a tapped step opens its settings', await u.js(`document.getElementById('build').dataset.panel`) === 'settings');
      ok(log, 'nothing is wider than the page', await u.js('document.documentElement.scrollWidth') === 360, await u.js('document.documentElement.scrollWidth'));
      const small = await u.js(`[...document.querySelectorAll('#build button,#build input,#build select')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&e.type!=='checkbox'&&(r.height<43.5||r.width<43.5)}).map(e=>e.outerHTML.slice(0,80))`);
      ok(log, 'all buttons are big enough', !small.length, small);
      ok(log, 'no errors', !u.errors.length, u.errors);
    } finally { u.c.close(); }
  },
  async everyMove(log) {
    const u = await open(1440, 1000, '#/build', { still: true });
    try {
      const r = await u.js(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],bad=[];let n=0,frames=0;
        const html=()=>$('#stage-own').innerHTML;
        $('[data-tab=shapes]').click();const shapes=$$('[data-tile]').map(e=>e.dataset.tile);$('[data-tab=moves]').click();const moves=$$('[data-tile]').map(e=>e.dataset.tile);
        for(const s of shapes){
          $('[data-act=new]').click();$('[data-tile=line]').click();$('[data-tile=ring]').click();$('[data-tile=box]').click();$('[data-tile="'+s+'"]').click();
          const name=$('#settings h2').textContent;$('[data-tab=moves]').click();
          for(const m of moves){const t=$('[data-tile="'+m+'"]');if(t.getAttribute('aria-disabled')==='true')continue;
            const before=$$('#steps [data-step]').length;t.click();const after=$$('#steps [data-step]').length;
            if(after!==before+1){bad.push([s,m,'no step',$('#toast').textContent]);continue}
            n++;
            // does the picture change between the start and the end of this step?
            const clock=$('#time'),b=clock.getBoundingClientRect(),seen=new Set();
            for(let k=0;k<=24;k++){const x=b.left+8+(b.width-16)*k/24;clock.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:b.top+5,bubbles:true,pointerId:1}));const h=html().replace(/<g data-h=.*$/,'');if(/NaN|undefined|Infinity/.test(h))bad.push([s,m,'NaN']);seen.add(h);frames++}
            if(seen.size<2)bad.push([s,m,'nothing changes']);
            $('#steps [data-step-link]').click();if(/NaN|undefined/.test($('#settings').innerHTML))bad.push([s,m,'settings']);
            $('#undo').click();$('#stage-own [data-id]:last-child')||0;
            // pick the shape again
            const link=$$('#settings [data-shape-link]');link.length?link.at(-1).click():bad.push([s,m,'cannot pick again']);
          }
        }
        return {n,frames,bad:bad.slice(0,12),count:bad.length}})()`.replace("setPointerCapture", "x"));
      ok(log, `${r.n} pairs of a shape and a move work (${r.frames} pictures)`, !r.count && r.n > 100, r);
      ok(log, 'no errors', !u.errors.length, u.errors.slice(0, 3));
    } finally { u.c.close(); }
  },
  ...Object.fromEntries([0, 1, 2, 3, 4].map((part) => ['settings' + part, async (log) => {
    const u = await open(1440, 1000, '#/parts', { still: true });
    try {
      await u.js(fixWidth);
      const r = await u.js(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],bad=[];let n=0;const wait=ms=>new Promise(r=>setTimeout(r,ms));
        const ids=$$('.open a').map(a=>a.getAttribute('href').split('/')[2]).filter((x,i)=>i%5===${part});
        const check=(w)=>{const h=$('#stage-own').innerHTML+$('#steps').innerHTML+$('#settings').innerHTML+$('#how-many').textContent;if(/NaN|undefined|\\[object/.test(h))bad.push(w)};
        for(const id of ids){const old=$('#stage-own');location.hash='#/build/'+id;for(let k=0;k<100&&(!$('#steps [data-step-link]')||$('#stage-own')===old);k++)await wait(20);
          const count=$$('#steps [data-step-link]').length;
          for(let i=0;i<count;i++){
            $$('#steps [data-step-link]')[i].click();
            // every rule for this step
            const rules=[...$('#settings [data-key=rule]').options].map(o=>o.value);
            for(const v of i%4===0?rules:[]){const e=$('#settings [data-key=rule]');e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}));n++;check([id,i,'rule',v]);
              const now=$('#settings [data-key=rule]');if(now&&now.value!==v&&$$('#steps [data-step-link]').length===count)bad.push([id,i,'rule not taken',v,now.value,$('#toast').textContent]);
              while($$('#steps [data-step-link]').length>count||($('#settings [data-key=rule]')?.value!==rules[0]&&0))$('#undo').click();
              $$('#steps [data-step-link]')[i].click()}
            // every button and list in the settings, each pressed once
            const keys=$$('#settings button[data-key]').map(b=>[b.dataset.key,b.dataset.v,b.dataset.by]);
            for(const [k,v,by] of keys){const b=$$('#settings button[data-key]').find(b=>b.dataset.key===k&&b.dataset.v===v&&b.dataset.by===by);if(b){b.click();n++;check([id,i,k,v,by])}}
          }
          const shapes=(()=>{$('#stage-own').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return $$('#settings [data-shape-link]').length})();
          for(let i=0;i<shapes;i++){$('#stage-own').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));const l=$$('#settings [data-shape-link]')[i];if(!l){bad.push([id,'no link',i]);break}l.click();
            for(const [k,v,by] of $$('#settings button[data-key]').map(b=>[b.dataset.key,b.dataset.v,b.dataset.by])){const b=$$('#settings button[data-key]').find(b=>b.dataset.key===k&&b.dataset.v===v&&b.dataset.by===by);if(b){b.click();n++;check([id,'shape',i,k,v,by])}}
            const c=$('#settings input[type=checkbox]');if(c){c.click();n++;check([id,'shape',i,'check'])}
          }
        }
        return {n,bad:bad.slice(0,10),count:bad.length}})()`);
      ok(log, `part ${part + 1}: ${r.n} settings changed`, !r.count && r.n > 100, r);
      ok(log, 'no errors', !u.errors.length, u.errors.slice(0, 3));
    } finally { u.c.close(); }
  }])),
  async everyGroup(log) {
    const u = await open(1100, 1000, '#/parts');
    try {
      const ids = await u.js(`[...document.querySelectorAll('.open a')].map(a=>a.getAttribute('href').split('/')[2])`), bad = [];
      for (const id of ids) {
        await u.js(`location.hash='#/build/${id}'`); await sleep(220);
        const r = await u.js(`(()=>{const m=document.querySelectorAll('main').length,steps=document.querySelectorAll('#steps [data-step]').length,shapes=document.querySelectorAll('#stage-own [data-id]').length;return{m,steps,shapes,hash:location.hash,text:document.getElementById('how-many').textContent,nan:/NaN|undefined/.test(document.getElementById('build').innerHTML)}})()`);
        if (r.m !== 1 || !r.steps || !r.shapes || r.nan || r.hash !== '#/build/' + id) bad.push([id, r]);
        // every step of the list can be picked, and shows its settings
        const e = await u.js(`(()=>{const bad=[];const n=document.querySelectorAll('#steps [data-step-link]').length;for(let i=0;i<n;i++){document.querySelectorAll('#steps [data-step-link]')[i].click();const s=document.getElementById('settings').innerHTML;if(!s||/NaN|undefined/.test(s+document.getElementById('stage-own').innerHTML))bad.push(i)}return bad})()`);
        if (e.length) bad.push([id, e]);
        await u.js(`location.hash='#/parts'`); await sleep(60);
      }
      ok(log, `${ids.length} ready-made groups open and every step can be picked`, !bad.length, bad);
      ok(log, 'no errors', !u.errors.length, u.errors.slice(0, 3));
    } finally { u.c.close(); }
  },
};
const names = Object.keys(tests), unknown = only.filter((n) => !names.includes(n));
if (unknown.length) { console.log(`No part "${unknown.join(', ')}". There are: ${names.join(' ')}`); process.exitCode = 1; }
// The slow ones first. Never more than three Chromes at the same time.
const slow = (n) => /^(settings|every)/.test(n), queue = (only.length ? only.filter((n) => tests[n]) : names).sort((a, b) => slow(b) - slow(a)), done = queue.length;
await Promise.all([1, 2, 3].map(async () => {
  for (let n; (n = queue.shift());) {
    const start = Date.now();
    try { await tests[n](n); } catch (e) { out.ok(`${n} ran to the end`, false, e.message); }
    if (process.argv.includes('--all')) console.log(`      ${n}: ${((Date.now() - start) / 1000).toFixed(0)} s`);
  }
}));
out.end(`${done} parts of the builder`);
await site.close();
