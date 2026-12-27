import { BENDS, COLORS, LOOKS, RULE_IDS, SIGNS, MOVE_IDS, WIDE, NARROW, type Board, type Color, type Kind, type Shape, type Sign, type Step } from './board';
import { MOVES, sentence, type MoveField } from './moves';
import { isLoop, RULES, type RuleField } from './rules';
import { atStart, colorName, drawShape, nameOf, safeText, SHAPE_FIELDS, signName, type ShapeField } from './shapes';

/** The settings of whatever is picked. Every control carries `data-key`, the name of the setting that it changes. */
type Option = [value: string, html: string, spoken?: string];
const chips = (label: string, key: string, options: Option[], chosen = '') => `<div class="field"><span>${label}</span><div class="chips" role="group" aria-label="${label}">${options.map(([v, html, spoken]) =>
  `<button data-key="${key}" data-v="${v}" aria-pressed="${v === chosen}"${spoken ? ` aria-label="${spoken}" title="${spoken}"` : ''}>${html}</button>`).join('')}</div></div>`;
const stepper = (label: string, key: string, value: number, by: number, low: number, high: number, unit = '') => `<div class="field"><label for="f-${key}">${label}</label><div class="stepper">
<button data-key="${key}" data-by="${-by}" data-low="${low}" data-high="${high}" aria-label="${label}: less">−</button><input id="f-${key}" data-key="${key}" data-number data-low="${low}" data-high="${high}" inputmode="decimal" autocomplete="off" value="${+value.toFixed(2)}">${unit ? `<i>${unit}</i>` : ''}
<button data-key="${key}" data-by="${by}" data-low="${low}" data-high="${high}" aria-label="${label}: more">+</button></div></div>`;
const written = (label: string, key: string, value = '') => `<div class="field"><label for="f-${key}">${label}</label><input id="f-${key}" data-key="${key}" maxlength="80" autocomplete="off" value="${safeText(value)}"></div>`;
const select = (label: string, key: string, options: string, wide = false) => `<div class="field${wide ? ' wide' : ''}"><label for="f-${key}">${label}</label><select id="f-${key}" data-key="${key}">${options}</select></div>`;
const option = (value: string, label: string, chosen: boolean) => `<option value="${value}"${chosen ? ' selected' : ''}>${safeText(label)}</option>`;
const toggle = (label: string, key: string, on: boolean) => `<label class="toggle"><input type="checkbox" id="f-${key}" data-key="${key}"${on ? ' checked' : ''}>${label}</label>`;
const actions = (list: [act: string, label: string, off?: boolean][]) => `<div class="actions">${list.map(([act, label, off]) => `<button data-act="${act}"${off ? ' disabled' : ''}>${label}</button>`).join('')}</div>`;

const icon = (kind: Kind, more: Partial<Shape>) => `<svg viewBox="0 0 30 26" aria-hidden="true">${drawShape(atStart({ id: '', kind, x: 15, y: 13, w: 22, h: 22, color: 'ink', ...more }), () => undefined)}</svg>`;
const MEANS: Partial<Record<Color, string>> = { move: 'moving', safe: 'saved', wait: 'waiting', fail: 'failed' };
const colors = (key: string, chosen: Color | undefined, kind?: Kind) => chips('Color', key, COLORS.filter((c) => c !== 'on' || kind === 'sign' || kind === 'words' || kind === 'square').map((c): Option => [c, `<i class="dot" style="background:var(--${c})"></i>`, `${colorName(c)}${MEANS[c] ? `, means ${MEANS[c]}` : ''}`]), chosen);
const signs = (key: string, chosen: Sign | undefined, none: boolean) => chips('Sign', key, [...(none ? [['', 'None'] as Option] : []), ...SIGNS.map((s): Option => [s, icon('sign', { sign: s }), signName(s)])], chosen ?? '');
const looks = (key: string, chosen: string | undefined, kind: Kind) => chips('Look', key, LOOKS.filter((l) => l !== 'hollow' || (kind !== 'line' && kind !== 'ring')).map((l): Option => [l, (kind === 'line' || kind === 'ring') && l === 'full' ? 'Solid' : kind === 'box' && l === 'hollow' ? 'See-through' : l[0].toUpperCase() + l.slice(1)]), chosen ?? 'full');
const BEND_NAMES = { straight: 'Straight', curve: 'Curved', across: 'Across, then down', down: 'Down, then across' };

/** Shapes in a list. Two with the same name get a number. */
export function shapeOptions(board: Board, chosen: string | undefined, test: (s: Shape) => boolean = () => true) {
  const names = new Map<string, number>();
  return board.shapes.map((s) => {
    const name = nameOf(s), n = (names.get(name) ?? 0) + 1;
    names.set(name, n);
    return test(s) ? option(s.id, n > 1 ? `${name} (${n})` : name, s.id === chosen) : '';
  }).join('');
}

const SHAPE_FIELD: Record<ShapeField, (s: Shape) => string> = {
  words: (s) => (s.kind === 'bucket' ? written('How many dots', 'words', s.words) : written('Words', 'words', s.words)),
  color: (s) => colors('color', s.color, s.kind), look: (s) => looks('look', s.look, s.kind), sign: (s) => signs('sign', s.sign, s.kind !== 'sign'),
  bend: (s) => chips('Way', 'bend', BENDS.map((b): Option => [b, BEND_NAMES[b]]), s.bend ?? 'straight'), tip: (s) => toggle('Arrow tip at the end', 'tip', !!s.tip), round: (s) => toggle('Round corners', 'round', !!s.round),
  size: (s) => stepper('Text size', 'size', s.size ?? 16, 1, 10, 60), bold: (s) => toggle('Bold', 'bold', !!s.bold), align: (s) => chips('Starts at', 'align', [['start', 'Left'], ['middle', 'Middle']], s.align ?? 'start'),
  turn: (s) => stepper('Direction', 'turn', s.turn ?? 0, 45, -360, 360, '°'), thick: (s) => stepper('Thickness', 'thick', s.thick ?? (s.kind === 'ring' ? 3 : 2), .5, .5, 12), fill: (s) => stepper('Full at the start', 'fill%', (s.fill ?? 0) * 100, 10, 0, 100, '%'),
};
export function shapeSettings(s: Shape, board: Board) {
  const uses = board.steps.flatMap((q, i) => (q.shape === s.id ? [i] : []));
  return `<h2>${safeText(nameOf(s))}</h2>
${actions([['add-move', 'Add a move'], ['copy', 'Duplicate'], ['front', 'To the front'], ['back', 'To the back'], ['delete', 'Delete']])}
<div class="fields">${SHAPE_FIELDS[s.kind].map((f) => SHAPE_FIELD[f](s)).join('')}${toggle('It’s there at the start', 'there', !s.hidden)}</div>
<p class="help">${s.hidden ? 'It’s pale because it isn’t there at the start. It needs a move like “Appear”.' : s.kind === 'line' ? 'Drag its two ends. Drop an end on a shape to join them.' : 'Drag the round handle to another shape to connect them.'}</p>
${uses.length ? `<div class="field wide"><span>Its steps</span><div class="chips">${uses.map((i) => `<button data-step-link="${board.steps[i].id}">${i + 1}. ${safeText(MOVES[board.steps[i].move].name)}</button>`).join('')}</div></div>` : ''}`;
}

const RULE_FIELD: Record<RuleField, (q: Step, board: Board, i: number) => string> = {
  wait: (q) => stepper('How long', 'wait', q.wait ?? .5, .1, 0, 60, 's'), most: (q) => stepper('At most', 'wait', q.wait ?? 2, .1, 0, 60, 's'), every: (q) => stepper('One in', 'n', q.n ?? 4, 1, 1, 100), longer: (q) => toggle('Longer each time', 'longer', !!q.longer), part: (q) => stepper('How far', 'part%', (q.part ?? .5) * 100, 10, 0, 100, '%'),
  of: (q, board) => select(RULES[q.rule].type === 'choice' ? 'Look at' : 'Of which one', 'of', option('', RULES[q.rule].type === 'choice' ? 'the shape of this step' : 'the last one above', !q.of) + shapeOptions(board, q.of, RULES[q.rule].looksAt)),
  fails: (q) => stepper('How often it fails', 'n', q.n ?? 1, 1, 0, 10, (q.n ?? 1) >= 10 ? 'always' : 'times'), tries: (q) => stepper('At most', 'n', q.n ?? 3, 1, 1, 10, 'tries'), limit: (q) => stepper('How much', 'n', q.n ?? 3, 1, 0, 1000),
  key: (q) => written('These words', 'key', q.key), times: (q) => stepper('How often in all', 'n', q.n ?? 3, 1, 1, 20, 'times'),
  back: (q, board, i) => select('Go back to', 'back', board.steps.slice(0, i).map((x, k) => (isLoop(x.rule) ? '' : option(x.id, `Step ${k + 1}: ${sentence(x, (id) => board.shapes.find((s) => s.id === id))}`, x.id === q.back))).join(''), true),
};
const MOVE_FIELD: Record<MoveField, (q: Step, board: Board, s: Shape) => string> = {
  to: (q, board, s) => (q.move === 'shift' ? stepper('To the right', 'to.x', q.to?.x ?? 0, 2, -2000, 2000) + stepper('Down', 'to.y', q.to?.y ?? 0, 2, -2000, 2000)
    : select('Goes to', 'to', option('', 'a place on the board', !q.to?.on) + shapeOptions(board, q.to?.on, (x) => x.id !== s.id && x.kind !== 'line'), true)) + '<p class="help">Drag the pale shape on the board to change where it goes.</p>',
  line: (q, board) => select('Which line', 'line', option('', 'none', !q.line) + shapeOptions(board, q.line, (s) => s.kind === 'line')),
  ring: (q, board) => select('Which ring', 'line', option('', 'none', !q.line) + shapeOptions(board, q.line, (s) => s.kind === 'ring')),
  until: (q, board, s) => select('Until', 'to', option('', 'the next one on the ring', !q.to?.on) + shapeOptions(board, q.to?.on, (x) => x.id !== s.id && x.kind !== 'line' && x.kind !== 'ring'), true) + '<p class="help">It goes clockwise. “The next one” is the next shape of another kind that stands on the ring at that moment.</p>',
  backwards: (q) => toggle('Backwards', 'backwards', !!q.backwards), up: (q, _, s) => (s.kind === 'line' ? '' : toggle('From the bottom up', 'up', !!q.up)),
  words: (q) => written('New words', 'words', q.words), color: (q, _, s) => colors('color', q.color, s.kind), sign: (q, _, s) => signs('sign', q.sign, s.kind !== 'sign'), look: (q, _, s) => looks('look', q.look, s.kind),
  level: (q) => stepper('Until', 'amount%', (q.amount ?? (q.move === 'fill' ? 1 : 0)) * 100, 10, 0, 100, '%'), pale: (q) => stepper('Still visible at the end', 'amount%', (q.amount ?? 0) * 100, 10, 0, 100, '%'), thickness: (q) => stepper('How thick', 'amount', q.amount ?? 3, .5, .5, 12),
  angle: (q) => stepper('Turns to', 'amount', q.amount ?? 0, 5, -720, 720, '°'), change: (q) => stepper('Up or down by', 'amount', q.amount ?? 1, 1, -1e6, 1e6), times: (q) => stepper('How often', 'amount', q.amount ?? 2, 1, 1, 20, 'times'),
  newSize: (q, _, s) => stepper('New width', 'w', q.w ?? s.w, 10, 2, 2000) + stepper('New height', 'h', q.h ?? s.h, 10, 2, 2000),
};
const CLOCK = ['time', 'choice'] as const, CLOCK_NAMES = { time: 'It starts', choice: 'It only happens' };
export function stepSettings(q: Step, i: number, board: Board) {
  const s = board.shapes.find((s) => s.id === q.shape), loop = isLoop(q.rule), rule = RULES[q.rule];
  const rules = loop ? RULE_IDS.filter(isLoop).map((r) => option(r, RULES[r].name, r === q.rule)).join('')
    : CLOCK.map((type) => `<optgroup label="${CLOCK_NAMES[type]}">${RULE_IDS.filter((r) => RULES[r].type === type).map((r) => option(r, RULES[r].name, r === q.rule)).join('')}</optgroup>`).join('');
  return `<h2>Step ${i + 1}</h2>
${actions([['earlier', 'Earlier', !i], ['later', 'Later', i === board.steps.length - 1], ['out', q.off ? 'Put back' : 'Take out'], ...(loop ? [] : [['copy', 'Duplicate'] as [string, string]]), ['delete', 'Delete']])}
<div class="fields">${select('When', 'rule', rules)}${rule.fields.map((f) => RULE_FIELD[f](q, board, i)).join('')}</div><p class="help">${rule.help}</p>
${loop || !s ? '' : `<div class="fields line">${select('What', 'shape', shapeOptions(board, q.shape))}${select('Move', 'move', MOVE_IDS.filter((m) => MOVES[m].fits(s.kind)).map((m) => option(m, MOVES[m].name, m === q.move)).join(''))}
${stepper('How long', 'secs', q.secs, .1, 0, 60, 's')}${MOVES[q.move].fields.map((f) => MOVE_FIELD[f](q, board, s)).join('')}</div>`}`;
}

export function groupSettings(id: string, board: Board) {
  const shapes = board.shapes.filter((s) => s.group === id).length, steps = board.steps.filter((q) => q.group === id).length;
  return `<h2>${safeText(board.groups[id])}</h2>${actions([['copy', 'Duplicate'], ['ungroup', 'Break up'], ['delete', 'Delete']])}
<div class="fields">${written('Name', 'group', board.groups[id])}</div><p class="help">${shapes} shapes and ${steps} steps. Drag any of its shapes to move all of them.</p>`;
}

export function boardSettings(board: Board) {
  return `<h2>The board</h2>${actions([['clear', 'Clear the board', !board.shapes.length && !board.steps.length]])}
<div class="fields">${chips('Width', 'board-w', [[`${NARROW}`, 'Narrow, for a phone'], [`${WIDE}`, 'Wide']], `${board.w}`)}</div>
${board.shapes.length ? `<div class="field wide"><span>On the board. Tap one to change it</span><div class="chips">${board.shapes.map((s) => `<button data-shape-link="${s.id}">${safeText(nameOf(s))}</button>`).join('')}</div></div>` : '<p class="help">The board is empty.</p>'}`;
}
