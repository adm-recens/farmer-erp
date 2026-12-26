import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export type ImageExt = 'jpg' | 'png' | 'webp';
export interface StorageService {
  put(bytes: Buffer, ext: ImageExt): Promise<{ storageKey: string }>;
  get(storageKey: string): Promise<Buffer>;
  delete(storageKey: string): Promise<void>;
  checkWritable(): Promise<boolean>;
}
const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function createLocalStorage(dir: string): StorageService {
  const resolveKey = (key: string): string => {
    if (!KEY_RE.test(key)) throw new Error('Invalid storage key');
    return path.join(dir, key);
  };
  return {
    async put(bytes, ext) {
      await mkdir(dir, { recursive: true });
      const storageKey = `${randomUUID()}.${ext}`;
      await writeFile(resolveKey(storageKey), bytes, { flag: 'wx' });
      return { storageKey };
    },
    async get(key) { return readFile(resolveKey(key)); },
    async delete(key) { await unlink(resolveKey(key)).catch((err: NodeJS.ErrnoException) => { if (err.code !== 'ENOENT') throw err; }); },
    async checkWritable() {
      await mkdir(dir, { recursive: true });
      const probe = path.join(dir, `.ready-${randomUUID()}`);
      try { await writeFile(probe, 'ok'); await unlink(probe); return true; } catch { return false; }
    },
  };
}
