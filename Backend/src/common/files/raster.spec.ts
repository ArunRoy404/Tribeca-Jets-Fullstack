import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { toPdfRaster } from './raster.js';

describe('PDF and email image conversion', () => {
  const tiny = () =>
    sharp({
      create: { width: 3, height: 2, channels: 4, background: '#b44ff3' },
    });
  for (const format of ['webp', 'gif', 'avif'] as const)
    it(`converts ${format} to PNG`, async () => {
      const bytes = await tiny()[format]().toBuffer();
      const result = await toPdfRaster(bytes);
      expect(result).not.toBeNull();
      expect((await sharp(result!).metadata()).format).toBe('png');
    });
  for (const format of ['png', 'jpeg'] as const)
    it(`preserves ${format} byte for byte`, async () => {
      const bytes = await tiny()[format]().toBuffer();
      expect(await toPdfRaster(bytes)).toBe(bytes);
    });
  it('forces JPEG to PNG for email and rejects garbage', async () => {
    expect(
      (
        await sharp(
          (await toPdfRaster(await tiny().jpeg().toBuffer(), true))!,
        ).metadata()
      ).format,
    ).toBe('png');
    expect(await toPdfRaster(Buffer.from('not an image'))).toBeNull();
  });
});
