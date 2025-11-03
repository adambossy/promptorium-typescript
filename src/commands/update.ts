import { Args, Command, Flags } from '@oclif/core';
import { PromptService } from '../services.js';
import { FileSystemPromptStorage } from '../storage/fs.js';
import { openInEditor } from '../util/editor.js';
import { findRepoRoot } from '../util/repoRoot.js';
import { PromptError } from '../domain.js';
import { promises as fsp } from 'node:fs';

async function readAllStdin(): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(String(c))));
    process.stdin.on('error', reject);
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
  });
}

export default class Update extends Command {
  static description = 'Create a new version for an existing prompt';

  static args = {
    key: Args.string({ required: true }),
  } as const;

  static flags = {
    file: Flags.string({ description: 'Read prompt text from file' }),
    edit: Flags.boolean({
      description: 'Open $EDITOR to edit the prompt text',
      default: false,
    }),
  };

  async run(): Promise<void> {
    const { args, flags } = await this.parse(Update);
    const svc = new PromptService(new FileSystemPromptStorage(await findRepoRoot()));
    try {
      if (flags.file && flags.edit) {
        this.logToStderr('Use either --file or --edit, not both.');
        this.exit(64);
      }

      let text: string;
      if (flags.file) {
        text = await fsp.readFile(flags.file, 'utf-8');
      } else if (flags.edit) {
        try {
          const seed = await svc.loadPrompt(args.key);
          text = await openInEditor(seed);
        } catch (e) {
          text = await openInEditor('');
        }
      } else {
        if (process.stdin.isTTY) {
          this.logToStderr('Provide content via --file, --edit, or STDIN.');
          this.exit(64);
        }
        text = await readAllStdin();
      }

      const v = await svc.updatePrompt(args.key, text);
      this.log(`Updated ${v.key} -> v${v.version} (${v.path})`);
    } catch (e) {
      if (e instanceof PromptError) {
        this.logToStderr(String(e));
        this.exit(1);
      }
      throw e;
    }
  }
}
