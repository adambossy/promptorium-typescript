import { promises as fsp } from 'node:fs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export async function ensureParentDir(filePath: string): Promise<void> {
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
}

export async function atomicWriteText(
  filePath: string,
  content: string,
  encoding: BufferEncoding = 'utf-8'
): Promise<void> {
  await ensureParentDir(filePath);
  const dir = path.dirname(filePath);
  const tmpName = path.join(dir, `.tmp_${crypto.randomUUID()}`);
  const handle = await fsp.open(tmpName, 'w');
  try {
    await handle.writeFile(content, { encoding });
    await handle.sync();
  } finally {
    await handle.close();
  }
  // On POSIX, rename is atomic when on same device
  await fsp.rename(tmpName, filePath).catch(async (err) => {
    // On Windows, if destination exists, remove and retry
    try {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
        await fsp.unlink(filePath);
        await fsp.rename(tmpName, filePath);
        return;
      }
    } catch {}
    // Clean up temp file on failure
    try {
      await fsp.unlink(tmpName);
    } catch {}
    throw err;
  });
  // Best-effort fsync the directory to persist the rename
  try {
    const dfd = fs.openSync(dir, 'r');
    try {
      fs.fsyncSync(dfd);
    } finally {
      fs.closeSync(dfd);
    }
  } catch {
    // ignore
  }
}
