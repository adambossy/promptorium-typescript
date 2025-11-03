export type DiffOp = 'equal' | 'insert' | 'delete';

export interface PromptRef {
  key: string;
  baseDir: string; // absolute path to directory where versions live
  managedByRoot: boolean; // baseDir under <repo-root>/.prompts ?
}

export interface PromptVersion {
  key: string;
  version: number;
  path: string; // absolute file path
}

export interface PromptInfo {
  ref: PromptRef;
  versions: ReadonlyArray<PromptVersion>; // sorted ascending
}

export interface DiffSegment {
  op: DiffOp;
  text: string;
}

export interface DiffResult {
  key: string;
  v1: number;
  v2: number;
  segments: ReadonlyArray<DiffSegment>;
}

export class PromptError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'PromptError';
  }
}

export class PromptAlreadyExists extends PromptError {
  constructor(key: string) {
    super(key);
    this.name = 'PromptAlreadyExists';
  }
}

export class PromptNotFound extends PromptError {
  constructor(key: string) {
    super(key);
    this.name = 'PromptNotFound';
  }
}

export class VersionNotFound extends PromptError {
  constructor(message?: string) {
    super(message);
    this.name = 'VersionNotFound';
  }
}

export class InvalidKey extends PromptError {
  constructor(message?: string) {
    super(message);
    this.name = 'InvalidKey';
  }
}

export class NoContentProvided extends PromptError {
  constructor(message?: string) {
    super(message);
    this.name = 'NoContentProvided';
  }
}


