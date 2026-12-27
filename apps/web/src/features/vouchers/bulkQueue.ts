import { BULK_MAX_FILE_BYTES } from './bulkConfig.js';

export type BulkItemStatus =
  | 'queued'
  | 'preparing'
  | 'extracting'
  | 'succeeded'
  | 'failed'
  | 'duplicate'
  | 'possible-duplicate';

export interface SelectionClassification {
  accepted: File[];
  skippedType: string[];
  skippedSize: string[];
  skippedDuplicate: string[];
  truncated: number;
}

const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;

export function fileFingerprint(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function isAcceptedImage(file: File): boolean {
  const type = file.type.toLowerCase();
  if (IMAGE_MIME.has(type)) return true;
  if (!type || type === 'application/octet-stream') return IMAGE_EXT.test(file.name);
  return false;
}

export function classifySelection(
  files: readonly File[],
  existingFingerprints: ReadonlySet<string>,
  max: number,
): SelectionClassification {
  const accepted: File[] = [];
  const skippedType: string[] = [];
  const skippedSize: string[] = [];
  const skippedDuplicate: string[] = [];
  const seen = new Set(existingFingerprints);
  let truncated = 0;

  for (const file of files) {
    if (!isAcceptedImage(file)) {
      skippedType.push(file.name);
      continue;
    }
    if (file.size <= 0 || file.size > BULK_MAX_FILE_BYTES) {
      skippedSize.push(file.name);
      continue;
    }
    const fingerprint = fileFingerprint(file);
    if (seen.has(fingerprint)) {
      skippedDuplicate.push(file.name);
      continue;
    }
    if (accepted.length >= max) {
      truncated += 1;
      continue;
    }
    seen.add(fingerprint);
    accepted.push(file);
  }

  return { accepted, skippedType, skippedSize, skippedDuplicate, truncated };
}

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const concurrency = Math.max(1, Math.floor(limit));
  const results = new Array<R>(items.length);
  if (items.length === 0) return results;

  let next = 0;
  let active = 0;
  let completed = 0;

  return new Promise<R[]>((resolve, reject) => {
    let failed = false;
    const launch = (): void => {
      if (failed) return;
      if (completed === items.length) {
        resolve(results);
        return;
      }
      while (active < concurrency && next < items.length) {
        const index = next;
        next += 1;
        active += 1;
        Promise.resolve()
          .then(() => worker(items[index] as T, index))
          .then(
            (value) => {
              results[index] = value;
              active -= 1;
              completed += 1;
              launch();
            },
            (error: unknown) => {
              failed = true;
              reject(error);
            },
          );
      }
    };
    launch();
  });
}
