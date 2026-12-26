import { describe, expect, it } from 'vitest';
import { sniffImage } from '../backend/images';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

describe('sniffImage', () => {
  it('accepts png and rejects text', () => {
    const out = sniffImage(PNG_1X1);
    expect(out.ext).toBe('png'); expect(out.width).toBe(1); expect(out.height).toBe(1);
    expect(() => sniffImage(Buffer.from('hello world!!'))).toThrow(/Unsupported/);
  });
});
