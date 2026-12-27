import sharp from 'sharp';
import { AppError } from '@farmer/shared';

export const PHASH_ALGO = 'dhash64-v1';
export const PHASH256_ALGO = 'dhash256-v1';

export interface PhashResult {
  hex: string;
  bands: [number, number, number, number];
  hex256: string;
  bands256: number[];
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

  let wideRaw: Buffer;
  try {
    wideRaw = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .greyscale()
      .resize(17, 16, { fit: 'fill' })
      .raw()
      .toBuffer();
  } catch {
    throw new AppError('INVALID_IMAGE', 'Could not compute perceptual hash');
  }
  if (wideRaw.length !== 17 * 16) {
    throw new AppError('INVALID_IMAGE', 'Could not compute perceptual hash');
  }
  let wideBits = '';
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      wideBits += wideRaw[y * 17 + x]! > wideRaw[y * 17 + x + 1]! ? '1' : '0';
    }
  }
  const hex256 = BigInt(`0b${wideBits}`).toString(16).padStart(64, '0');
  const bands256: number[] = [];
  for (let i = 0; i < 16; i += 1) bands256.push(parseInt(hex256.slice(i * 4, i * 4 + 4), 16));

  return {
    hex,
    bands: [
      parseInt(hex.slice(0, 4), 16),
      parseInt(hex.slice(4, 8), 16),
      parseInt(hex.slice(8, 12), 16),
      parseInt(hex.slice(12, 16), 16),
    ],
    hex256,
    bands256,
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

const HEX_256 = /^[0-9a-f]{64}$/;

export function hammingDistanceHex256(a: string, b: string): number {
  if (!HEX_256.test(a) || !HEX_256.test(b)) throw new Error('Expected 64-character hex hashes');
  let distance = 0;
  for (let i = 0; i < 64; i += 1) {
    let x = parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16);
    while (x) {
      distance += x & 1;
      x >>= 1;
    }
  }
  return distance;
}

export function bandsFromHex256(hex: string): number[] {
  if (!HEX_256.test(hex)) throw new Error('Expected 64-character hex hashes');
  const bands: number[] = [];
  for (let i = 0; i < 16; i += 1) bands.push(parseInt(hex.slice(i * 4, i * 4 + 4), 16));
  return bands;
}
