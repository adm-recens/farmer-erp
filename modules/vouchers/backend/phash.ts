import sharp from 'sharp';
import { AppError } from '@farmer/shared';

export const PHASH_ALGO = 'dhash64-v1';

export interface PhashResult {
  hex: string;
  bands: [number, number, number, number];
}

/**
 * 64-bit difference hash: auto-orient, grayscale, resize to 9x8, then compare each
 * pixel with its right neighbour. Resistant to recompression and resizing.
 */
export async function computePhash(bytes: Buffer): Promise<PhashResult> {
  let raw: Buffer;
  try {
    raw = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .greyscale()
      .resize(9, 8, { fit: 'fill' })
      .raw()
      .toBuffer();
  } catch {
    throw new AppError('INVALID_IMAGE', 'Could not compute perceptual hash');
  }
  if (raw.length !== 9 * 8) {
    throw new AppError('INVALID_IMAGE', 'Could not compute perceptual hash');
  }

  let bits = '';
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      bits += raw[y * 9 + x]! > raw[y * 9 + x + 1]! ? '1' : '0';
    }
  }
  const hex = BigInt(`0b${bits}`).toString(16).padStart(16, '0');
  return {
    hex,
    bands: [
      parseInt(hex.slice(0, 4), 16),
      parseInt(hex.slice(4, 8), 16),
      parseInt(hex.slice(8, 12), 16),
      parseInt(hex.slice(12, 16), 16),
    ],
  };
}

const HEX_64 = /^[0-9a-f]{16}$/;

export function hammingDistanceHex(a: string, b: string): number {
  if (!HEX_64.test(a) || !HEX_64.test(b)) throw new Error('Expected 16-character hex hashes');
  let distance = 0;
  for (let i = 0; i < 16; i += 1) {
    let x = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16);
    while (x) {
      distance += x & 1;
      x >>= 1;
    }
  }
  return distance;
}
