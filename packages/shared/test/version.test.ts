import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../src/constants';

describe('APP_VERSION', () => {
  it('matches the root VERSION file', () => {
    const fileVersion = readFileSync(path.resolve(process.cwd(), 'VERSION'), 'utf8').trim();
    expect(APP_VERSION).toBe(fileVersion);
  });
});
