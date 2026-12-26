/// <reference lib="dom" />

export type ImageCompressRequest = {
  id: string;
  file: Blob;
};

export type ImageCompressResponse =
  | {
      id: string;
      ok: true;
      fullBlob: Blob;
      thumbBlob: Blob;
      fullExt: 'webp' | 'jpg';
      thumbExt: 'webp' | 'jpg';
      width: number;
      height: number;
    }
  | {
      id: string;
      ok: false;
      error: string;
    };

interface MinimalWorkerScope {
  onmessage: ((event: MessageEvent<ImageCompressRequest>) => void) | null;
  postMessage: (message: ImageCompressResponse) => void;
}

const workerScope = self as unknown as MinimalWorkerScope;

function computeScaledDimensions(
  width: number,
  height: number,
  maxSide: number,
): { targetW: number; targetH: number } {
  if (width <= maxSide && height <= maxSide) {
    return { targetW: Math.max(1, width), targetH: Math.max(1, height) };
  }
  const scale = width >= height ? maxSide / width : maxSide / height;
  return {
    targetW: Math.max(1, Math.round(width * scale)),
    targetH: Math.max(1, Math.round(height * scale)),
  };
}

async function encodeWithWebpFallback(
  bitmap: ImageBitmap,
  maxSide: number,
  webpQuality: number,
): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const { targetW, targetH } = computeScaledDimensions(
    bitmap.width,
    bitmap.height,
    maxSide,
  );

  const canvas = new OffscreenCanvas(targetW, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto 2D en OffscreenCanvas.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);

  // Try WebP first; verify actual encoded blob.type (some browsers silently return PNG/JPEG)
  try {
    const webpBlob = await canvas.convertToBlob({
      type: 'image/webp',
      quality: webpQuality,
    });
    if (webpBlob.type === 'image/webp') {
      return { blob: webpBlob, ext: 'webp' };
    }
  } catch {
    // Fall through to JPEG encoding
  }

  const jpegBlob = await canvas.convertToBlob({
    type: 'image/jpeg',
    quality: webpQuality,
  });
  return { blob: jpegBlob, ext: 'jpg' };
}

workerScope.onmessage = (event) => {
  const { id, file } = event.data;

  void (async () => {
    let bitmap: ImageBitmap | null = null;
    try {
      // createImageBitmap + redrawing onto OffscreenCanvas strips all EXIF/GPS metadata
      bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });

      const [full, thumb] = await Promise.all([
        encodeWithWebpFallback(bitmap, 1200, 0.8),
        encodeWithWebpFallback(bitmap, 400, 0.78),
      ]);

      const fullDims = computeScaledDimensions(bitmap.width, bitmap.height, 1200);

      workerScope.postMessage({
        id,
        ok: true,
        fullBlob: full.blob,
        thumbBlob: thumb.blob,
        fullExt: full.ext,
        thumbExt: thumb.ext,
        width: fullDims.targetW,
        height: fullDims.targetH,
      });
    } catch (err: unknown) {
      workerScope.postMessage({
        id,
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo comprimir la imagen seleccionada.',
      });
    } finally {
      bitmap?.close();
    }
  })();
};
