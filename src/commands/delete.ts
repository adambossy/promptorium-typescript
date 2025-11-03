import { Args, Command, Flags } from '@oclif/core';
import { PromptService } from '../services.js';
import { FileSystemPromptStorage } from '../storage/fs.js';
import { findRepoRoot } from '../util/repoRoot.js';
import { PromptError } from '../domain.js';

export default class DeleteCmd extends Command {
  static description = 'Delete the latest or all versions of a prompt';

  static args = {
    key: Args.string({ required: true })
  } as const;

  static flags = {
    all: Flags.boolean({ description: 'Delete all versions', default: false })
  };

  async run(): Promise<void> {
    const { args, flags } = await this.parse(DeleteCmd);
    const svc = new PromptService(new FileSystemPromptStorage(await findRepoRoot()));
    try {
      if (flags.all) {
        const n = await svc.deletePrompt(args.key, true);
        this.log(`Deleted ${n} version(s) for '${args.key}'.`);
      } else {
        const v = await svc.deletePrompt(args.key, false);
        if (typeof v === 'number') {
          this.log(`Deleted ${v} version(s) for '${args.key}'.`);
        } else {
          this.log(`Deleted latest version v${v.version} for '${args.key}'.`);
        }
      }
    } catch (e) {
      if (e instanceof PromptError) {
        this.logToStderr(String(e));
        this.exit(1);
      }
      throw e;
    }
  }
}


