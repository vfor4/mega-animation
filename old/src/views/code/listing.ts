/** A piece of code to show. Lines that the trace points at end with a mark such as `//#pick`. */
export interface Listing {
  id: string;
  /** The heading above it. */
  name: string;
  /** Listings of one group stand together. Without room for all of them, only the group that is running shows. */
  group: string;
  lines: Line[];
}

export interface Line {
  text: string;
  mark?: string;
}

export function listing(id: string, name: string, group: string, code: string): Listing {
  const lines = code
    .trim()
    .split('\n')
    .map((line) => {
      const [text, mark] = line.split('//#');
      return mark ? { text: text.trimEnd(), mark: mark.trim() } : { text };
    });
  return { id, name, group, lines };
}

export interface Piece {
  text: string;
  kind: 'keyword' | 'quiet' | 'plain';
}

const WORDS = /(\/\/.*|"[^"]*"|\b(?:class|interface|implements|private|public|void|int|return|for|if|else|new|this|null)\b)/;

/** Cuts a line of Java into words to stress, words to quieten and the rest. */
export const pieces = (text: string): Piece[] =>
  text
    .split(WORDS)
    .filter((part) => part)
    .map((part) => ({ text: part, kind: part.startsWith('//') || part.startsWith('"') ? 'quiet' : WORDS.test(part) ? 'keyword' : 'plain' }));
