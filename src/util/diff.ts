import { diffArrays } from 'diff';
import type { DiffSegment } from '../domain.js';

function tokenize(text: string, granularity: 'word' | 'char'): string[] {
  if (granularity === 'char') return [...text];
  const pattern = /\s+|\w+|[^\w\s]/gu;
  const tokens: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) tokens.push(m[0]);
  return tokens;
}

function coalesce(tokens: Iterable<string>): string {
  return Array.from(tokens).join('');
}

export function buildInlineDiff(
  a: string,
  b: string,
  granularity: 'word' | 'char' = 'word'
): ReadonlyArray<DiffSegment> {
  const g = granularity === 'char' ? 'char' : 'word';
  const aTokens = tokenize(a, g);
  const bTokens = tokenize(b, g);
  const changes = diffArrays(aTokens, bTokens, {
    comparator: (x, y) => x === y,
  });

  const segments: DiffSegment[] = [];
  for (const ch of changes) {
    if (ch.added) {
      const text = coalesce(ch.value);
      if (text) segments.push({ op: 'insert', text });
    } else if (ch.removed) {
      const text = coalesce(ch.value);
      if (text) segments.push({ op: 'delete', text });
    } else {
      const text = coalesce(ch.value);
      if (text) segments.push({ op: 'equal', text });
    }
  }

  if (segments.length === 0) return [];
  const merged: DiffSegment[] = [segments[0]];
  for (let i = 1; i < segments.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = segments[i];
    if (cur.op === prev.op) {
      merged[merged.length - 1] = { op: prev.op, text: prev.text + cur.text };
    } else {
      merged.push(cur);
    }
  }
  return merged;
}
