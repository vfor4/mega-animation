type Child = Node | string | null | undefined;

/** Makes an element. Names that start with "on" become listeners, and `html` is for our own texts only. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === 'html') node.innerHTML = value;
    else if (typeof value === 'function') node.addEventListener(name.slice(2), value);
    else if (typeof value === 'boolean') node.toggleAttribute(name, value);
    else node.setAttribute(name, value);
  }
  node.append(...children.filter((c): c is Node | string => c !== null && c !== undefined));
  return node;
}

export function setText(node: HTMLElement, text: string) { if (node.textContent !== text) node.textContent = text; }

/** Remembers a choice for the next visit. Private windows may refuse, and then it lasts until the page closes. */
export function keep(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* not kept */ } }
export function kept(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } }

/** True when the reader asked their system for less motion. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
