import type {
  ImageCompressRequest,
  ImageCompressResponse,
} from '../workers/imageCompressor.worker';

export interface CompressedImageResult {
  fullBlob: Blob;
  thumbBlob: Blob;
  fullExt: 'webp' | 'jpg';
  thumbExt: 'webp' | 'jpg';
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function canUseOffscreenWorker(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  );
}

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

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo codificar la imagen en canvas.'));
      },
      mimeType,
      quality,
    );
  });
}

async function encodeOnMainCanvas(
  source: HTMLImageElement,
  maxSide: number,
  webpQuality: number,
): Promise<{ blob: Blob; ext: 'webp' | 'jpg'; targetW: number; targetH: number }> {
  const { targetW, targetH } = computeScaledDimensions(
    source.naturalWidth || source.width,
    source.naturalHeight || source.height,
    maxSide,
  );
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo crear el contexto 2D para comprimir la imagen.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetW, targetH);

  try {
    const webpBlob = await canvasToBlob(canvas, 'image/webp', webpQuality);
    if (webpBlob.type === 'image/webp') {
      return { blob: webpBlob, ext: 'webp', targetW, targetH };
    }
  } catch {
    // Fall through to JPEG
  }

  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', webpQuality);
  return { blob: jpegBlob, ext: 'jpg', targetW, targetH };
}

async function compressOnMainThread(file: File): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('El archivo de imagen no es válido.'));
      el.src = objectUrl;
    });

    const full = await encodeOnMainCanvas(img, 1200, 0.8);
    const thumb = await encodeOnMainCanvas(img, 400, 0.78);

    return {
      fullBlob: full.blob,
      thumbBlob: thumb.blob,
      fullExt: full.ext,
      thumbExt: thumb.ext,
      width: full.targetW,
      height: full.targetH,
      originalBytes: file.size,
      compressedBytes: full.blob.size,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

let sharedWorker: Worker | null = null;
let jobCounter = 0;

function getSharedWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(
      new URL('../workers/imageCompressor.worker.ts', import.meta.url),
      { type: 'module' },
    );
  }
  return sharedWorker;
}

export async function compressProductImage(
  file: File,
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido.');
  }

  if (!canUseOffscreenWorker()) {
    return compressOnMainThread(file);
  }

  try {
    const worker = getSharedWorker();
    const id = `img-${Date.now()}-${++jobCounter}`;

    const response = await new Promise<ImageCompressResponse>((resolve, reject) => {
      const handleMessage = (event: MessageEvent<ImageCompressResponse>) => {
        if (event.data.id !== id) return;
        cleanup();
        resolve(event.data);
      };
      const handleError = () => {
        cleanup();
        reject(new Error('Error en el worker de compresión de imágenes.'));
      };
      const cleanup = () => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      const req: ImageCompressRequest = { id, file };
      worker.postMessage(req);
    });

    if (!response.ok) {
      throw new Error(response.error);
    }

    return {
      fullBlob: response.fullBlob,
      thumbBlob: response.thumbBlob,
      fullExt: response.fullExt,
      thumbExt: response.thumbExt,
      width: response.width,
      height: response.height,
      originalBytes: file.size,
      compressedBytes: response.fullBlob.size,
    };
  } catch {
    // Graceful fallback to main thread if worker or OffscreenCanvas encoding fails
    return compressOnMainThread(file);
  }
}
