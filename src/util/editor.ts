import os from 'node:os';
import path from 'node:path';
import { promises as fsp } from 'node:fs';
import { spawn } from 'node:child_process';

function defaultEditor(): string {
  return process.platform.startsWith('win') ? 'notepad' : 'nano';
}

function pickEditor(): string {
  return process.env.VISUAL || process.env.EDITOR || defaultEditor();
}

export async function openInEditor(seedText: string = ''): Promise<string> {
  const tmpdir = await fsp.mkdtemp(path.join(os.tmpdir(), 'prompt-edit-'));
  const tmpPath = path.join(tmpdir, 'prompt_edit.txt');
  await fsp.writeFile(tmpPath, seedText, 'utf-8');
  const editor = pickEditor();

  await new Promise<void>((resolve, reject) => {
    const child = spawn(editor, [tmpPath], { stdio: 'inherit', shell: true });
    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else
        reject(
          Object.assign(new Error(`Editor exited with code ${code}`), {
            exitCode: code,
          })
        );
    });
  });

  return await fsp.readFile(tmpPath, 'utf-8');
}
