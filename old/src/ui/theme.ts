import type { Colors } from '../views/paint';

const NAMES = ['paper', 'ink', 'slate', 'land', 'road', 'dust', 'line', 'soft', 'mark', 'stop'] as const;
const KEY = 'theme';
const system = matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();
let current: Colors | null = null;

/** The colours of the page, for the canvases. */
export function colors(): Colors {
  if (current) return current;
  const probe = document.body.appendChild(document.createElement('span'));
  const read = NAMES.map((name) => {
    probe.style.color = `var(--${name})`;
    return [name, getComputedStyle(probe).color];
  });
  probe.remove();
  return (current = Object.fromEntries(read) as Colors);
}

export function onThemeChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isDark = () => (document.documentElement.dataset.theme ?? (system.matches ? 'dark' : 'light')) === 'dark';

function changed() {
  current = null;
  for (const listener of listeners) listener();
}

export function setTheme(theme: 'light' | 'dark') {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private windows may refuse. The choice then lasts until the page closes.
  }
  changed();
}

export function startTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
  } catch {
    // Follow the system.
  }
  system.addEventListener('change', changed);
  // Canvas text needs the font to be there before it is drawn.
  document.fonts.load('700 14px "Manrope Variable"').then(changed, () => {});
}
