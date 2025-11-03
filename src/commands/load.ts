import { Args, Command, Flags } from '@oclif/core';
import { PromptService } from '../services.js';
import { FileSystemPromptStorage } from '../storage/fs.js';
import { findRepoRoot } from '../util/repoRoot.js';
import { PromptError } from '../domain.js';

export default class Load extends Command {
  static description = 'Print a prompt version to stdout';

  static args = {
    key: Args.string({ required: true }),
  } as const;

  static flags = {
    version: Flags.integer({ description: 'Specific version to load' }),
  };

  async run(): Promise<void> {
    const { args, flags } = await this.parse(Load);
    const svc = new PromptService(new FileSystemPromptStorage(await findRepoRoot()));
    try {
      const text = await svc.loadPrompt(args.key, flags.version ?? undefined);
      this.log(text);
    } catch (e) {
      if (e instanceof PromptError) {
        this.logToStderr(String(e));
        this.exit(1);
      }
      throw e;
    }
  }
}
