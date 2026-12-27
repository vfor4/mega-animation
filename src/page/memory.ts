/** Which lessons this browser has opened. It stays in the browser, and the site also works without it. */
const KEY = 'lessons';
let opened: string[] = [], last = '';
try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  if (Array.isArray(saved?.opened)) opened = saved.opened.filter((x: unknown) => typeof x === 'string');
  if (typeof saved?.last === 'string') last = saved.last;
} catch { /* It works without. */ }

export const wasOpened = (id: string) => opened.includes(id);
export const lastOpened = () => last;
export function remember(id: string) {
  last = id;
  if (!opened.includes(id)) opened.push(id);
  try {
    localStorage.setItem(KEY, JSON.stringify({ opened, last }));
  } catch { /* It works without. */ }
}
