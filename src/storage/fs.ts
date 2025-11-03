import path from 'node:path';
import { promises as fsp } from 'node:fs';
import fs from 'node:fs';
import type { StoragePort } from './base.js';
import type { PromptInfo, PromptRef, PromptVersion } from '../domain.js';
import { PromptNotFound, VersionNotFound } from '../domain.js';
import { atomicWriteText } from '../util/ioSafety.js';

const SCHEMA_VERSION = 1;

type Meta = {
  schema: number;
  custom_dirs: Record<string, string>;
};

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class FileSystemPromptStorage implements StoragePort {
  private readonly repoRoot: string;
  private readonly root: string;
  private readonly metaPath: string;

  constructor(repoRoot: string) {
    this.repoRoot = path.resolve(repoRoot);
    this.root = path.join(this.repoRoot, '.prompts');
    this.metaPath = path.join(this.root, '_meta.json');
  }

  // --- helpers ---
  private async loadMeta(): Promise<Meta> {
    try {
      const raw = await fsp.readFile(this.metaPath, 'utf-8');
      const data = JSON.parse(raw) as Partial<Meta>;
      const schema = Number(data.schema ?? 0);
      if (schema !== SCHEMA_VERSION) {
        return {
          schema: SCHEMA_VERSION,
          custom_dirs: { ...(data.custom_dirs ?? {}) },
        } satisfies Meta;
      }
      return {
        schema,
        custom_dirs: { ...(data.custom_dirs ?? {}) },
      } satisfies Meta;
    } catch (err) {
      return { schema: SCHEMA_VERSION, custom_dirs: {} };
    }
  }

  private async saveMeta(meta: Meta): Promise<void> {
    await atomicWriteText(
      this.metaPath,
      JSON.stringify({ schema: meta.schema, custom_dirs: meta.custom_dirs }, null, 2) + '\n'
    );
  }

  private resolveDirValue(value: string): string {
    if (path.isAbsolute(value)) return path.resolve(value);
    return path.resolve(this.repoRoot, value);
  }

  private storeDirValue(absPath: string): string {
    const rel = path.relative(this.repoRoot, path.resolve(absPath));
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
      return toPosix(rel);
    }
    return path.resolve(absPath);
  }

  private defaultKeyDir(key: string): string {
    return path.join(this.root, key);
  }

  private isDefaultManaged(baseDir: string): boolean {
    const rel = path.relative(this.root, path.resolve(baseDir));
    return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
  }

  private async customDirForKey(key: string): Promise<string | null> {
    const meta = await this.loadMeta();
    const v = meta.custom_dirs[key];
    return v ? this.resolveDirValue(v) : null;
  }

  private async scanDefaultVersions(key: string): Promise<Array<[number, string]>> {
    const base = this.defaultKeyDir(key);
    try {
      const entries = await fsp.readdir(base, { withFileTypes: true });
      const out: Array<[number, string]> = [];
      for (const e of entries) {
        if (!e.isFile()) continue;
        const m = e.name.match(/^(\d+)\.md$/);
        if (m) out.push([Number(m[1]), path.join(base, e.name)]);
      }
      out.sort((a, b) => a[0] - b[0]);
      return out;
    } catch {
      return [];
    }
  }

  private async scanCustomVersions(key: string, baseDir: string): Promise<Array<[number, string]>> {
    const pattern = new RegExp(`^${escapeRegExp(key)}-(\\d+)\\.md$`);
    try {
      const entries = await fsp.readdir(baseDir, { withFileTypes: true });
      const out: Array<[number, string]> = [];
      for (const e of entries) {
        if (!e.isFile()) continue;
        const m = e.name.match(pattern);
        if (m) out.push([Number(m[1]), path.join(baseDir, e.name)]);
      }
      out.sort((a, b) => a[0] - b[0]);
      return out;
    } catch {
      return [];
    }
  }

  // --- API ---
  async ensureInitialized(): Promise<void> {
    await fsp.mkdir(this.root, { recursive: true });
    try {
      await fsp.access(this.metaPath, fs.constants.F_OK);
    } catch {
      await this.saveMeta({ schema: SCHEMA_VERSION, custom_dirs: {} });
    }
  }

  async keyExists(key: string): Promise<boolean> {
    try {
      const stat = await fsp.stat(this.defaultKeyDir(key));
      if (stat.isDirectory()) return true;
    } catch {}
    const meta = await this.loadMeta();
    return Object.prototype.hasOwnProperty.call(meta.custom_dirs, key);
  }

  async addPrompt(key: string, customDir?: string | null): Promise<PromptRef> {
    await this.ensureInitialized();
    if (!customDir) {
      const base = this.defaultKeyDir(key);
      await fsp.mkdir(base, { recursive: true });
      return { key, baseDir: base, managedByRoot: true };
    }
    const base = path.isAbsolute(customDir) ? path.resolve(customDir) : path.resolve(this.repoRoot, customDir);
    await fsp.mkdir(base, { recursive: true });
    const meta = await this.loadMeta();
    meta.custom_dirs[key] = this.storeDirValue(base);
    await this.saveMeta(meta);
    return { key, baseDir: base, managedByRoot: false };
  }

  async getPromptRef(key: string): Promise<PromptRef> {
    const custom = await this.customDirForKey(key);
    if (custom) return { key, baseDir: custom, managedByRoot: false };
    const base = this.defaultKeyDir(key);
    try {
      const st = await fsp.stat(base);
      if (st.isDirectory()) return { key, baseDir: base, managedByRoot: true };
    } catch {}
    throw new PromptNotFound(key);
  }

  async listPrompts(): Promise<ReadonlyArray<PromptInfo>> {
    await this.ensureInitialized();
    const meta = await this.loadMeta();
    const keys = new Map<string, PromptRef>();
    // default-managed
    try {
      const entries = await fsp.readdir(this.root, { withFileTypes: true });
      for (const e of entries) {
        if (e.isDirectory() && e.name !== '__pycache__') {
          keys.set(e.name, {
            key: e.name,
            baseDir: path.join(this.root, e.name),
            managedByRoot: true,
          });
        }
      }
    } catch {}
    // custom-managed
    for (const [key, dirval] of Object.entries(meta.custom_dirs)) {
      const base = this.resolveDirValue(dirval);
      keys.set(key, { key, baseDir: base, managedByRoot: false });
    }
    const out: PromptInfo[] = [];
    for (const [key, ref] of [...keys.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const pairs = ref.managedByRoot
        ? await this.scanDefaultVersions(key)
        : await this.scanCustomVersions(key, ref.baseDir);
      const versions: PromptVersion[] = pairs.map(([n, p]) => ({
        key,
        version: n,
        path: p,
      }));
      out.push({ ref, versions });
    }
    return out;
  }

  private async nextVersion(key: string, ref: PromptRef): Promise<number> {
    const pairs = ref.managedByRoot
      ? await this.scanDefaultVersions(key)
      : await this.scanCustomVersions(key, ref.baseDir);
    return pairs.length > 0 ? pairs[pairs.length - 1][0] + 1 : 1;
  }

  async writeNewVersion(key: string, content: string): Promise<PromptVersion> {
    const ref = await this.getPromptRef(key);
    const next = await this.nextVersion(key, ref);
    const p = ref.managedByRoot ? path.join(ref.baseDir, `${next}.md`) : path.join(ref.baseDir, `${key}-${next}.md`);
    await atomicWriteText(p, content);
    return { key, version: next, path: p };
  }

  private async latestVersionPair(key: string, ref: PromptRef): Promise<[number, string]> {
    const pairs = ref.managedByRoot
      ? await this.scanDefaultVersions(key)
      : await this.scanCustomVersions(key, ref.baseDir);
    if (pairs.length === 0) throw new VersionNotFound(`No versions for key: ${key}`);
    return pairs[pairs.length - 1];
  }

  async deleteLatest(key: string): Promise<PromptVersion> {
    const ref = await this.getPromptRef(key);
    const [ver, p] = await this.latestVersionPair(key, ref);
    await fsp.unlink(p);
    return { key, version: ver, path: p };
  }

  async deleteAll(key: string): Promise<number> {
    const ref = await this.getPromptRef(key);
    if (ref.managedByRoot) {
      const pairs = await this.scanDefaultVersions(key);
      for (const [, p] of pairs) {
        try {
          await fsp.unlink(p);
        } catch {}
      }
      // remove directory afterwards
      try {
        await fsp.rmdir(ref.baseDir);
      } catch {}
      return pairs.length;
    }
    // custom-managed
    const pairs = await this.scanCustomVersions(key, ref.baseDir);
    for (const [, p] of pairs) {
      try {
        await fsp.unlink(p);
      } catch {}
    }
    const meta = await this.loadMeta();
    if (Object.prototype.hasOwnProperty.call(meta.custom_dirs, key)) {
      delete meta.custom_dirs[key];
      await this.saveMeta(meta);
    }
    return pairs.length;
  }

  async readVersion(key: string, version?: number | null): Promise<string> {
    const ref = await this.getPromptRef(key);
    if (version == null) {
      const [, p] = await this.latestVersionPair(key, ref);
      return await fsp.readFile(p, 'utf-8');
    }
    const p = ref.managedByRoot
      ? path.join(ref.baseDir, `${version}.md`)
      : path.join(ref.baseDir, `${key}-${version}.md`);
    try {
      await fsp.access(p, fs.constants.F_OK);
    } catch {
      throw new VersionNotFound(`Version ${version} not found for key: ${key}`);
    }
    return await fsp.readFile(p, 'utf-8');
  }
}
