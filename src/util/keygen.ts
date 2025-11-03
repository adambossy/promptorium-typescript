import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidKey(key: string): boolean {
  return KEY_RE.test(key);
}

let WORDS_CACHE: ReadonlyArray<string> | null = null;

async function loadWordlist(): Promise<ReadonlyArray<string>> {
  if (WORDS_CACHE) return WORDS_CACHE;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const p = path.resolve(here, '../data/wordlist.txt');
  const raw = await readFile(p, 'utf-8');
  WORDS_CACHE = raw
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith('#'));
  return WORDS_CACHE;
}

export async function generateHumanKey(numWords: number = 3): Promise<string> {
  const words = await loadWordlist();
  let out: string[] = [];
  for (let i = 0; i < numWords; i++) {
    const idx = Math.floor(Math.random() * words.length);
    out.push(words[idx]);
  }
  return out.join('-');
}

export interface KeyExistenceChecker {
  keyExists(key: string): Promise<boolean>;
}

export async function generateUniqueKey(store: KeyExistenceChecker, maxAttempts: number = 256): Promise<string> {
  for (let i = 0; i < maxAttempts; i++) {
    const candidate = await generateHumanKey();
    if (!(await store.keyExists(candidate))) return candidate;
  }
  throw new Error('Could not generate a unique key after many attempts');
}


