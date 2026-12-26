import { createHash } from 'node:crypto';
import { AppError } from '@farmer/shared';
import { imageSize } from 'image-size';

export type SniffedImage = { mime: 'image/jpeg' | 'image/png' | 'image/webp'; ext: 'jpg' | 'png' | 'webp'; width: number; height: number };
export function sniffImage(bytes: Buffer): SniffedImage {
  if (bytes.length < 12) throw new AppError('INVALID_IMAGE', 'Image too small');
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!isJpeg && !isPng && !isWebp) throw new AppError('INVALID_IMAGE', 'Unsupported image format');
  const mime = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : 'image/webp';
  const ext = isJpeg ? 'jpg' : isPng ? 'png' : 'webp';
  try {
    const dims = imageSize(bytes);
    if (!dims.width || !dims.height) throw new Error('no dimensions');
    return { mime, ext, width: dims.width, height: dims.height };
  } catch {
    throw new AppError('INVALID_IMAGE', 'Corrupt or unreadable image');
  }
}
export function sha256Hex(bytes: Buffer): string { return createHash('sha256').update(bytes).digest('hex'); }
