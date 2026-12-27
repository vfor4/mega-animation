import { clamp, mix } from '../../draw/svg';

/** A file that goes from one machine to another, or into the output. */
export interface Move { out?: boolean; from: number; to: number; s: string; big?: number; t0: number; t1: number }

/** Where everything stands: the master on the left, four workers in the middle, the output on the right. */
export function places(W: number) {
  const narrow = W < 560, masterW = narrow ? 82 : Math.round(W * .222), leftGap = narrow ? 28 : Math.round(W * .122), workerW = narrow ? 118 : Math.round(W * .338), outW = narrow ? 48 : Math.round(W * .136);
  const rightGap = W - masterW - leftGap - workerW - outW, workerX = masterW + leftGap, workerEnd = workerX + workerW, workerH = narrow ? 84 : 80, gap = narrow ? 6 : 8;
  return {
    narrow, masterW, workerX, workerW, workerH, workerEnd, outW, outX: W - outW, h: 4 * workerH + 3 * gap + 2, fileW: narrow ? 11 : 29,
    row: (k: number) => k * (workerH + gap),
    /** The lines on which messages and files travel, inside the row of a worker. */
    line: (l: number) => (narrow ? 13 : 11.5) + l * 19,
    /** The network on the right has one lane for each worker. */
    lane: (k: number) => (narrow ? workerEnd + 9 + k * 10.6 : workerEnd + 17 + k * (rightGap - 34) / 3),
  };
}
export type Places = ReturnType<typeof places>;

/** Where a file is right now, and how big it is. */
export function spot(G: Places, m: Move, s: number) {
  const h = G.narrow ? 11 : 17, u = clamp((s - m.t0) / (m.t1 - m.t0));
  if (m.out) {
    const w = G.narrow ? 11 : 42;
    return { x: mix(G.workerEnd + w / 2 + 2, G.outX - w / 2 - 2, u), y: G.row(m.from) + G.workerH / 2, w, h };
  }
  // Out to the network, up or down in its lane, and back in.
  const start = G.workerEnd + G.fileW / 2 + 2, lane = G.lane(m.to), y0 = G.row(m.from) + G.line(m.to), y1 = G.row(m.to) + G.line(m.to), across = lane - start, along = Math.abs(y1 - y0), d = u * (2 * across + along), size = { w: G.fileW, h };
  if (d < across) return { x: start + d, y: y0, ...size };
  if (d < across + along) return { x: lane, y: y0 + Math.sign(y1 - y0) * (d - across), ...size };
  return { x: lane - (d - across - along), y: y1, ...size };
}
