import type { StoragePort } from './storage/base.js';
import type { DiffResult, PromptInfo, PromptRef, PromptVersion } from './domain.js';
import { InvalidKey, NoContentProvided, PromptAlreadyExists } from './domain.js';
import { buildInlineDiff } from './util/diff.js';
import { generateUniqueKey, isValidKey } from './util/keygen.js';

export class PromptService {
  private readonly s: StoragePort;

  constructor(storage: StoragePort) {
    this.s = storage;
  }

  async init(): Promise<void> {
    await this.s.ensureInitialized();
  }

  async addPrompt(key?: string | null, directory?: string | null): Promise<PromptRef> {
    await this.init();
    let finalKey = key ?? (await generateUniqueKey(this.s));
    if (!isValidKey(finalKey)) {
      throw new InvalidKey(`Invalid key: ${finalKey}`);
    }
    if (await this.s.keyExists(finalKey)) {
      throw new PromptAlreadyExists(finalKey);
    }
    return await this.s.addPrompt(finalKey, directory ?? undefined);
  }

  async updatePrompt(key: string, content: string): Promise<PromptVersion> {
    if (!content) throw new NoContentProvided('No prompt text provided.');
    await this.s.getPromptRef(key); // ensure exists
    return await this.s.writeNewVersion(key, content);
  }

  async listPrompts(): Promise<ReadonlyArray<PromptInfo>> {
    return await this.s.listPrompts();
  }

  async deletePrompt(key: string, deleteAll: boolean = false): Promise<PromptVersion | number> {
    await this.s.getPromptRef(key); // ensure exists
    return deleteAll ? await this.s.deleteAll(key) : await this.s.deleteLatest(key);
  }

  async loadPrompt(key: string, version?: number | null): Promise<string> {
    return await this.s.readVersion(key, version ?? undefined);
  }

  async diffVersions(key: string, v1: number, v2: number, granularity: 'word' | 'char' = 'word'): Promise<DiffResult> {
    const a = await this.s.readVersion(key, v1);
    const b = await this.s.readVersion(key, v2);
    const g = granularity === 'char' ? 'char' : 'word';
    const segments = buildInlineDiff(a, b, g);
    return { key, v1, v2, segments };
  }
}


