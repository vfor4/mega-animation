/** Dark or light. At first the page follows the device, and the button makes a choice that stays in this browser.
    `index.html` sets the first theme, before anything is drawn. The colours are in `themes.css`. */
export type Theme = 'dark' | 'light';
const KEY = 'theme', root = document.documentElement, device = matchMedia('(prefers-color-scheme: light)');

export const theme = (): Theme => (root.dataset.theme === 'light' ? 'light' : 'dark');

const SUN = 'M7.2 0h1.6v2.4H7.2zM7.2 13.6h1.6V16H7.2zM0 7.2h2.4v1.6H0zM13.6 7.2H16v1.6h-2.4zM1.8 2.9l1.1-1.1 1.7 1.7-1.1 1.1zM11.4 12.5l1.1-1.1 1.7 1.7-1.1 1.1zM1.8 13.1l1.7-1.7 1.1 1.1-1.7 1.7zM11.4 3.5l1.7-1.7 1.1 1.1-1.7 1.7zM8 4.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z';
const MOON = 'M6.2 1.2A7 7 0 1 0 14.8 9.8 6 6 0 0 1 6.2 1.2z';
const inside = () => {
  const other = theme() === 'dark' ? 'light' : 'dark';
  return { label: `Switch to the ${other} theme`, icon: `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${other === 'light' ? SUN : MOON}"/></svg>` };
};
/** The button that switches. It shows the theme that you get. */
export function themeButton() {
  const { label, icon } = inside();
  return `<button class="theme" aria-label="${label}" title="${label}">${icon}</button>`;
}

function show(next: Theme) {
  if (next === theme()) return;
  root.dataset.theme = next;
  const { label, icon } = inside();
  document.querySelectorAll<HTMLElement>('button.theme').forEach((b) => {
    b.ariaLabel = b.title = label;
    b.innerHTML = icon;
  });
  dispatchEvent(new Event('themechange'));
}
const chosen = () => {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'dark' || saved === 'light' ? saved : null;
  } catch {
    return null;
  }
};
document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest?.('button.theme')) return;
  show(theme() === 'dark' ? 'light' : 'dark');
  try {
    localStorage.setItem(KEY, theme());
  } catch { /* It works without, until the page closes. */ }
});
device.addEventListener('change', () => { if (!chosen()) show(device.matches ? 'light' : 'dark'); });
/** Another tab made a choice. */
addEventListener('storage', (e) => { if (e.key === KEY) show(chosen() ?? (device.matches ? 'light' : 'dark')); });
