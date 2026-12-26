import type { Choice, Range, Values } from '../lessons/lesson';
import { el, newId, setText } from './dom';

export interface Control {
  node: HTMLElement;
  set: (value: string) => void;
}

/** A row of options, of which one is on. */
export function choice(c: Omit<Choice, 'kind' | 'id'>, change: (value: string) => void): Control {
  const name = newId('choice');
  const inputs = c.options.map((o) => {
    const input = el('input', { type: 'radio', name, value: o.value, onchange: () => change(o.value) });
    input.checked = o.value === c.start;
    return input;
  });
  const labels = c.options.map((o, i) => el('label', {}, inputs[i], o.name));
  return {
    node: el('fieldset', {}, el('legend', {}, c.name), el('div', { class: 'seg' }, ...labels)),
    set: (value) => inputs.forEach((input) => (input.checked = input.value === value)),
  };
}

export function range(r: Omit<Range, 'kind' | 'id'>, change: (value: string) => void): Control {
  const id = newId('range');
  const out = el('output', { for: id });
  const input = el('input', { type: 'range', id, min: `${r.min}`, max: `${r.max}`, step: `${r.step}`, value: r.start });
  const show = () => {
    setText(out, r.show(Number(input.value)));
    input.setAttribute('aria-valuetext', r.show(Number(input.value)));
  };
  input.addEventListener('input', () => {
    show();
    change(input.value);
  });
  show();
  return {
    node: el('div', { class: 'slide' }, el('label', { class: 'lab', for: id }, el('span', {}, r.name), out), input),
    set: (value) => {
      input.value = value;
      show();
    },
  };
}

/** The controls of free play and their values. */
export function settings(list: (Choice | Range)[], changed: (id: string) => void) {
  let values: Values = Object.fromEntries(list.map((c) => [c.id, c.start]));
  const controls = new Map<string, Control>();
  for (const c of list) {
    const change = (value: string) => {
      values = { ...values, [c.id]: value };
      changed(c.id);
    };
    controls.set(c.id, c.kind === 'choice' ? choice(c, change) : range(c, change));
  }
  return {
    get values() {
      return values;
    },
    /** Moves the controls without calling `changed`. */
    set(to: Values) {
      values = { ...to };
      for (const [id, control] of controls) control.set(values[id]);
    },
    nodes: [...controls.values()].map((c) => c.node),
  };
}
