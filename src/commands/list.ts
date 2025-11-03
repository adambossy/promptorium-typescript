import { Command } from '@oclif/core';
import { PromptService } from '../services.js';
import { FileSystemPromptStorage } from '../storage/fs.js';
import { findRepoRoot } from '../util/repoRoot.js';

export default class ListCmd extends Command {
  static description = 'List all tracked prompts and their versions';

  async run(): Promise<void> {
    const svc = new PromptService(new FileSystemPromptStorage(await findRepoRoot()));
    const infos = await svc.listPrompts();
    if (!infos.length) {
      this.log('No prompts tracked.');
      return;
    }
    for (const info of infos) {
      this.log(`\n${info.ref.key}  @  ${info.ref.baseDir}`);
      for (const v of info.versions) {
        this.log(`  - v${v.version}: ${v.path}`);
      }
    }
    this.log('');
  }
}


