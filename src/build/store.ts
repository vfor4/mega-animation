import { emptyBoard, newId, readBoard, type Board } from './board';

/** The reader's animations, saved in this browser only. Without storage, they live until the page closes. */
interface Saved { id: string; at: number; board: Board }
const KEY = 'build-your-own';
let all: Saved[] = [], current = '';
const gone = new Set<string>();

/** What the browser has saved. */
function saved(): { current: string; all: Saved[] } {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return { current: `${data?.current ?? ''}`, all: (Array.isArray(data?.all) ? data.all : []).flatMap((x: Saved): Saved[] => {
      const board = readBoard(x?.board);
      return board && typeof x.id === 'string' ? [{ id: x.id, at: +x.at || 0, board }] : [];
    }) };
  } catch {
    return { current: '', all: [] };
  }
}
function write() {
  // Another tab may have saved something since this page opened.
  for (const x of saved().all) {
    const mine = all.find((y) => y.id === x.id);
    if (!mine && !gone.has(x.id)) all.push(x);
    if (mine && x.id !== current && x.at > mine.at) Object.assign(mine, x);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ current, all }));
    return true;
  } catch {
    return false;
  }
}

/** Reads what was saved. Returns the animation that was open last, or nothing. */
export function load(): Board | null {
  const was = saved();
  // Without storage, the animations of this visit are still here.
  if (was.all.length) all = was.all;
  current = all.some((x) => x.id === was.current) ? was.current : all.some((x) => x.id === current) ? current : all[0]?.id ?? '';
  return all.find((x) => x.id === current)?.board ?? null;
}
/** Saves the open animation. Returns false when the browser can't keep it. */
export function save(board: Board) {
  const x = all.find((x) => x.id === current);
  if (!x) return add(board);
  Object.assign(x, { board, at: Date.now() });
  return write();
}
/** Adds an animation, and opens it. */
export function add(board: Board) {
  current = newId();
  all.unshift({ id: current, at: Date.now(), board });
  return write();
}
export function open(id: string): Board | null {
  const x = all.find((x) => x.id === id);
  if (!x) return null;
  current = id;
  write();
  return x.board;
}
/** Takes an animation away. When it was the open one, the next one opens. */
export function remove(id: string): Board {
  gone.add(id);
  all = all.filter((x) => x.id !== id);
  if (current === id) {
    if (!all.length) add(emptyBoard(720));
    else current = all[0].id;
  }
  write();
  return all.find((x) => x.id === current)!.board;
}
export const list = () => [...all].sort((a, b) => b.at - a.at).map((x) => ({ ...x, open: x.id === current }));
