import type { Snap } from '../engine/snap';
import type { RowPlan } from '../views/trail';
import type { NodePlan } from '../views/map';

/** Pieces that many lessons use. */
export const users = (wide: [number, number], tall: [number, number], name = 'Users'): NodePlan => ({ id: 'u', kind: 'people', name, wide, tall });
export const userRow = (name = 'Users'): RowPlan => ({ id: 'u', name, h: 10 });

/** A part is in trouble while its setting is one of the bad ones. The words come from the lesson. */
export const trouble = (key: string, words: Record<string, string>) => (s: Snap) => words[s.v(key)];
export const troubleBand = (key: string, words: Record<string, string>): RowPlan['band'] => ({ key, show: (v) => (words[v] ? { word: words[v], tone: 'bad' } : null) });

export const share = (s: Snap, kind: string, ms = 250) => s.good(kind, ms);

/** Small drawings for the cards, in the style of a circuit diagram. */
const node = (x: number, y = 32, r = 5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`;
const ring = (x: number, y = 32, r = 7) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--paper)"/>`;
const bad = (x: number, y = 32, r = 9) => `<path d="M${x} ${y - r}l${r} ${r}-${r} ${r}-${r}-${r}z" fill="var(--stop)" stroke="none"/>`;
const box = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="var(--paper)"/>`;
const path = (d: string, extra = '') => `<path d="${d}" ${extra}/>`;
const red = 'stroke="var(--stop)"';
const dash = 'stroke-dasharray="7 9"';
export const ink = { node, ring, bad, box, path, red, dash };
