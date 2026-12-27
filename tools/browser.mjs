// Opens the site in a real Chrome for the checks. No packages needed.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

export const ROOT = join(import.meta.dirname, '..');
/** Pictures and the remembered drawings. Not in git. */
export const OUT = join(ROOT, '.look');
mkdirSync(OUT, { recursive: true });
// So Chrome also stops when somebody stops a check.
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Starts the site on a free port, so a dev server that already runs is left alone. */
export async function serve() {
  const server = await createServer({
    root: ROOT, logLevel: 'error', cacheDir: join(OUT, 'vite'),
    server: { host: '127.0.0.1', port: 5300, hmr: false, watch: null },
  });
  await server.listen();
  return { url: `http://127.0.0.1:${server.httpServer.address().port}/`, close: () => server.close() };
}

/** Starts a Chrome of its own. `CHROME` can name another program. */
export async function chrome() {
  const profile = mkdtempSync(join(tmpdir(), 'look-'));
  const program = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--remote-debugging-port=0', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const kill = () => program.kill(), stop = () => { kill(); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); };
  process.once('exit', stop);
  const address = await new Promise((done, fail) => {
    let text = '';
    program.once('error', () => fail(new Error('Chrome does not start. Set CHROME to its path.')));
    program.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/\S+/); if (m) done(m[0]); });
  });
  const base = `http://${new URL(address).host}`;

  const close = async () => {
    process.off('exit', stop);
    await new Promise((r) => { program.once('exit', r); kill(); });
    await sleep(150); // Its helpers are still writing.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* The system cleans it up later. */ }
  };

  /** Opens a page. `errors` fills up with everything that goes wrong in it. */
  async function tab(url, { w = 1080, h = 1000, scheme = 'dark', still = false } = {}) {
    const { webSocketDebuggerUrl } = await (await fetch(`${base}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(webSocketDebuggerUrl), waiting = new Map(), errors = [];
    await new Promise((r) => { socket.onopen = r; });
    let id = 0;
    socket.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); }
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`${m.params.entry.text} ${m.params.entry.url}`);
    };
    const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); socket.send(JSON.stringify({ id, method, params })); });
    /** Runs code in the page and gives back its value. */
    const js = async (expression) => {
      const { result, error } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (error || result.exceptionDetails) throw new Error(`In the page: ${error?.message ?? result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
      return result.result.value;
    };
    const size = (width, height = 1000) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const media = (name, value) => ({ name, value });
    const colours = (s) => send('Emulation.setEmulatedMedia', { features: [media('prefers-color-scheme', s), media('prefers-reduced-motion', still ? 'reduce' : 'no-preference')] });
    /** A picture of the whole page, or only of what is on the screen. */
    const shot = async (whole = true) => {
      const clip = whole ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: await js('innerWidth'), height: await js('document.documentElement.scrollHeight'), scale: 1 } } : {};
      return Buffer.from((await send('Page.captureScreenshot', { format: 'png', ...clip })).result.data, 'base64');
    };
    /** Waits until something is true in the page. */
    const until = async (expression, what = expression) => {
      for (let i = 0; i < 100; i++) { if (await js(expression)) return; await sleep(50); }
      throw new Error(`Waited too long for: ${what}`);
    };
    await Promise.all([send('Runtime.enable'), send('Log.enable'), send('Page.enable'), size(w, h), colours(scheme)]);
    await send('Page.navigate', { url });
    await send('Page.bringToFront');
    await until(`document.readyState === 'complete' && !!document.querySelector('main')`, 'the page');
    await js('document.fonts.ready.then(() => 1)');
    return { send, js, size, colours, shot, until, errors };
  }
  return { tab, close };
}

/** Collects results, and prints only what failed. `all` prints everything. */
export function report(all = false) {
  let good = 0, bad = 0;
  return {
    ok(name, fine, more = '') {
      if (fine) { good++; if (all) console.log(`ok    ${name}`); return; }
      bad++;
      process.exitCode = 1;
      console.log(`FAIL  ${name}${more === '' ? '' : `\n      ${(typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 400)}`}`);
    },
    end: (what) => console.log(`${bad ? `${bad} FAILED, ` : ''}${good} fine: ${what}`),
  };
}
