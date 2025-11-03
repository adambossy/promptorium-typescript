import path from 'node:path';
import { promises as fsp } from 'node:fs';

async function exists(p: string): Promise<boolean> {
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function findRepoRoot(start?: string): Promise<string> {
  const startDir = path.resolve(start ?? process.cwd());
  const hasMarkers = async (dir: string): Promise<boolean> =>
    (await exists(path.join(dir, '.git'))) ||
    (await exists(path.join(dir, '.prompts'))) ||
    (await exists(path.join(dir, 'package.json')));

  if (await hasMarkers(startDir)) return startDir;
  let current = startDir;
  while (true) {
    const parent = path.dirname(current);
    if (parent === current) return startDir;
    if (await hasMarkers(parent)) return parent;
    current = parent;
  }
}
