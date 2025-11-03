import type { PromptInfo, PromptRef, PromptVersion } from '../domain.js';

export interface StoragePort {
  ensureInitialized(): Promise<void>;
  keyExists(key: string): Promise<boolean>;
  addPrompt(key: string, customDir?: string | null): Promise<PromptRef>;
  getPromptRef(key: string): Promise<PromptRef>;
  listPrompts(): Promise<ReadonlyArray<PromptInfo>>;
  writeNewVersion(key: string, content: string): Promise<PromptVersion>;
  deleteLatest(key: string): Promise<PromptVersion>;
  deleteAll(key: string): Promise<number>;
  readVersion(key: string, version?: number | null): Promise<string>;
}


