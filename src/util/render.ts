import chalk from 'chalk';
import type { DiffResult } from '../domain.js';

export function renderDiffToConsole(result: DiffResult): void {
  let out = '';
  for (const seg of result.segments) {
    if (seg.op === 'equal') out += seg.text;
    else if (seg.op === 'insert') out += chalk.green(seg.text);
    else if (seg.op === 'delete') out += chalk.red.strikethrough(seg.text);
  }
  // Using process.stdout.write preserves no extra newline differences
  process.stdout.write(out + '\n');
}


