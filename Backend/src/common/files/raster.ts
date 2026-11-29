import sharp from 'sharp';

/** PDFKit raster input. GIF uses its first frame; invalid/unsupported files are absent. */
export async function toPdfRaster(
  bytes: Buffer,
  forcePng = false,
): Promise<Buffer | null> {
  try {
    const image = sharp(bytes, {
      animated: false,
      limitInputPixels: 40_000_000,
    });
    const { format } = await image.metadata();
    if (format === 'png' || (format === 'jpeg' && !forcePng)) return bytes;
    if (
      format === 'jpeg' ||
      format === 'webp' ||
      format === 'gif' ||
      format === 'heif'
    ) {
      return await image.png().toBuffer();
    }
    return null;
  } catch {
    return null;
  }
}

export async function readRasterStream(
  stream: NodeJS.ReadableStream,
  forcePng = false,
): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  try {
    for await (const chunk of stream)
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return await toPdfRaster(Buffer.concat(chunks), forcePng);
  } catch {
    return null;
  }
}

/** Pixel size of an image stream; null when it cannot be read. */
export async function readImageSize(
  stream: NodeJS.ReadableStream,
): Promise<{ width: number; height: number } | null> {
  const chunks: Buffer[] = [];
  try {
    for await (const chunk of stream)
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const { width, height } = await sharp(Buffer.concat(chunks), {
      animated: false,
      limitInputPixels: 40_000_000,
    }).metadata();
    return width && height ? { width, height } : null;
  } catch {
    return null;
  }
}
