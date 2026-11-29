import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { SettingsService } from './settings.service.js';
import { SettingsController } from './settings.controller.js';

const id = '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b';
describe('public branding raster routes', () => {
  for (const dark of [false, true])
    it(`serves original bytes or PNG for ${dark ? 'dark' : 'main'} logo`, async () => {
      const bytes = await sharp({
        create: { width: 2, height: 2, channels: 4, background: 'purple' },
      })
        .webp()
        .toBuffer();
      const uploads = {
        openVouched: vi.fn(async () => ({
          stream: Readable.from(bytes),
          contentType: 'image/webp',
          size: bytes.length,
          filename: 'brand.webp',
        })),
      };
      const service = new SettingsService(
        {} as never,
        {} as never,
        uploads as never,
      );
      vi.spyOn(service, 'read').mockResolvedValue({
        logoUrl: `/api/uploads/${id}`,
        logoOnDarkUrl: `/api/uploads/${id}`,
      } as never);
      const controller = new SettingsController(service);
      const method = dark
        ? controller.logoOnDark.bind(controller)
        : controller.logo.bind(controller);
      const headers = new Map();
      const response = {
        setHeader: (key: string, value: string) => headers.set(key, value),
      };
      for (const format of [undefined, 'png']) {
        const file = await method(format, response as never);
        const chunks: Buffer[] = [];
        for await (const chunk of file.getStream())
          chunks.push(Buffer.from(chunk));
        const body = Buffer.concat(chunks);
        expect(headers.get('Content-Type')).toBe(
          format ? 'image/png' : 'image/webp',
        );
        expect(headers.get('Content-Length')).toBe(String(body.length));
        if (format) expect((await sharp(body).metadata()).format).toBe('png');
        else expect(body).toEqual(bytes);
      }
      vi.spyOn(service, 'read').mockResolvedValue({
        logoUrl: null,
        logoOnDarkUrl: null,
      } as never);
      await expect(method('png', response as never)).rejects.toMatchObject({
        status: 404,
      });
    });
  it('converts PDF photos through the same path and returns null for invalid bytes', async () => {
    const image = await sharp({
      create: { width: 2, height: 2, channels: 3, background: 'purple' },
    })
      .avif()
      .toBuffer();
    const uploads = {
      openVouched: vi.fn(async () => ({ stream: Readable.from(image) })),
    };
    const service = new SettingsService(
      {} as never,
      {} as never,
      uploads as never,
    );
    const result = await service.readUploadRaster(`/api/uploads/${id}`);
    expect((await sharp(result!).metadata()).format).toBe('png');
    uploads.openVouched.mockResolvedValue({
      stream: Readable.from(Buffer.from('garbage')),
    });
    expect(await service.readUploadRaster(`/api/uploads/${id}`)).toBeNull();
  });
});
