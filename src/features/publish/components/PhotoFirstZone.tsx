import { useEffect, useRef, useState } from 'react';
import Sortable from 'sortablejs';
import {
  AlertCircle,
  Film,
  GripVertical,
  ImagePlus,
  Loader2,
  Trash2,
  Video,
} from 'lucide-react';
import type { MediaDraftItem, NewMediaDraftItem } from '../queries';
import { compressProductImage, formatFileSize } from '../services/imagePipeline';
import { VideoTrimmerModal, type TrimmedVideoResult } from './VideoTrimmerModal';

const MAX_IMAGES = 6;
const MAX_VIDEOS = 1;

interface PhotoFirstZoneProps {
  items: MediaDraftItem[];
  onChange: (next: MediaDraftItem[]) => void;
  onRemoveItem: (item: MediaDraftItem) => void;
  disabled?: boolean;
}

export function PhotoFirstZone({
  items,
  onChange,
  onRemoveItem,
  disabled = false,
}: PhotoFirstZoneProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [isCompressing, setIsCompressing] = useState(false);
  const [zoneError, setZoneError] = useState<string | null>(null);
  const [pendingVideoFile, setPendingVideoFile] = useState<File | null>(null);

  const imageCount = items.filter((i) => i.media_type === 'image').length;
  const videoCount = items.filter((i) => i.media_type === 'video').length;

  // Touch-friendly SortableJS with DOM rollback so React 19 owns reconciliation
  useEffect(() => {
    const container = listRef.current;
    if (!container || disabled) return;

    const sortable = Sortable.create(container, {
      animation: 180,
      handle: '.apex-drag-handle',
      draggable: '.apex-media-tile',
      delay: 120,
      delayOnTouchOnly: true,
      touchStartThreshold: 5,
      ghostClass: 'opacity-40',
      onEnd: (evt) => {
        const { oldIndex, newIndex, item, from } = evt;
        if (
          oldIndex === undefined ||
          newIndex === undefined ||
          oldIndex === newIndex
        ) {
          return;
        }

        // Restore DOM node so React reconciles cleanly without mismatch errors
        from.removeChild(item);
        const refNode = from.children[oldIndex] ?? null;
        from.insertBefore(item, refNode);

        const next = [...itemsRef.current];
        const [moved] = next.splice(oldIndex, 1);
        if (moved) {
          next.splice(newIndex, 0, moved);
          onChangeRef.current(next);
        }
      },
    });

    return () => {
      sortable.destroy();
    };
  }, [disabled, items.length]);

  async function handleImageFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setZoneError(null);

    const remaining = MAX_IMAGES - imageCount;
    if (remaining <= 0) {
      setZoneError(`Ya agregaste el máximo de ${MAX_IMAGES} fotos por publicación.`);
      return;
    }

    const selected = Array.from(fileList).slice(0, remaining);
    if (fileList.length > remaining) {
      setZoneError(
        `Solo se añadieron ${remaining} foto(s) para respetar el límite de ${MAX_IMAGES}.`,
      );
    }

    setIsCompressing(true);
    try {
      const added: NewMediaDraftItem[] = [];
      for (const file of selected) {
        const compressed = await compressProductImage(file);
        const previewUrl = URL.createObjectURL(compressed.thumbBlob);
        added.push({
          id: `new-img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          kind: 'new',
          media_type: 'image',
          previewUrl,
          fullBlob: compressed.fullBlob,
          fullExt: compressed.fullExt,
          thumbBlob: compressed.thumbBlob,
          thumbExt: compressed.thumbExt,
          sizeBytes: compressed.compressedBytes,
          originalBytes: compressed.originalBytes,
        });
      }
      onChangeRef.current([...itemsRef.current, ...added]);
    } catch (err: unknown) {
      setZoneError(
        err instanceof Error
          ? err.message
          : 'No se pudieron comprimir las imágenes seleccionadas.',
      );
    } finally {
      setIsCompressing(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
  }

  function handleVideoSelect(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setZoneError(null);

    if (videoCount >= MAX_VIDEOS) {
      setZoneError('Solo se permite 1 video corto (máx. 30s) por publicación.');
      if (videoInputRef.current) videoInputRef.current.value = '';
      return;
    }

    const file = fileList[0];
    if (!file.type.startsWith('video/')) {
      setZoneError('Selecciona un archivo de video válido (MP4, MOV o WebM).');
      if (videoInputRef.current) videoInputRef.current.value = '';
      return;
    }

    setPendingVideoFile(file);
    if (videoInputRef.current) videoInputRef.current.value = '';
  }

  function handleTrimConfirmed(result: TrimmedVideoResult) {
    const posterPreview = URL.createObjectURL(result.posterBlob);
    const newItem: NewMediaDraftItem = {
      id: `new-vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      kind: 'new',
      media_type: 'video',
      previewUrl: posterPreview,
      fullBlob: result.videoBlob,
      fullExt: result.videoExt,
      posterBlob: result.posterBlob,
      posterExt: result.posterExt,
      durationSec: result.durationSec,
      sizeBytes: result.sizeBytes,
    };

    onChangeRef.current([...itemsRef.current, newItem]);
    setPendingVideoFile(null);
  }

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface-elevated p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-text-primary">
            Fotos y video del artículo
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            Hasta {MAX_IMAGES} fotos (comprimidas en WebP sin GPS/EXIF) y 1 video corto
            (≤30s). Arrastra para ordenar; la primera es la portada.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-text-secondary">
          <span className="rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1 font-mono">
            {imageCount}/{MAX_IMAGES} fotos
          </span>
          <span className="rounded-lg border border-border-subtle bg-surface-base px-2.5 py-1 font-mono">
            {videoCount}/{MAX_VIDEOS} video
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mb-4 flex flex-wrap gap-2.5">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => void handleImageFiles(e.target.files)}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => handleVideoSelect(e.target.files)}
        />

        <button
          id="add-photos-btn"
          type="button"
          disabled={disabled || isCompressing || imageCount >= MAX_IMAGES}
          onClick={() => imageInputRef.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-apex-500 px-4 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isCompressing ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isCompressing ? 'Comprimiendo...' : 'Agregar fotos'}</span>
        </button>

        <button
          id="add-video-btn"
          type="button"
          disabled={disabled || isCompressing || videoCount >= MAX_VIDEOS}
          onClick={() => videoInputRef.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Video className="h-4 w-4 text-apex-400" aria-hidden="true" />
          <span>Agregar video (≤30s)</span>
        </button>
      </div>

      {zoneError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{zoneError}</span>
        </div>
      )}

      {/* Sortable Media Grid */}
      {items.length === 0 ? (
        <button
          type="button"
          disabled={disabled || isCompressing}
          onClick={() => imageInputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-strong bg-surface-base px-4 py-10 text-center transition-colors hover:border-apex-500/60 hover:bg-surface-muted/40"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-apex-500/15 text-apex-400">
            <ImagePlus className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-text-primary">
            Sube primero las fotos de tu artículo
          </span>
          <span className="max-w-xs text-xs text-text-muted">
            Las optimizamos automáticamente en tu navegador (máx. 1200px WebP y miniatura
            400px) antes de subirlas.
          </span>
        </button>
      ) : (
        <div ref={listRef} className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {items.map((item, idx) => (
            <div
              key={item.id}
              data-id={item.id}
              className="apex-media-tile group relative flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-base"
            >
              <div className="relative aspect-square w-full overflow-hidden bg-black">
                {item.previewUrl ? (
                  <img
                    src={item.previewUrl}
                    alt={
                      item.media_type === 'video'
                        ? 'Portada del video'
                        : `Foto ${idx + 1}`
                    }
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-text-muted">
                    <Film className="h-8 w-8" aria-hidden="true" />
                  </div>
                )}

                {/* Cover Badge on index 0 */}
                {idx === 0 && (
                  <span className="absolute top-2 left-2 rounded-full bg-apex-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-surface-base shadow">
                    Portada
                  </span>
                )}

                {/* Video Indicator */}
                {item.media_type === 'video' && (
                  <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                    <Film className="h-3 w-3 text-apex-400" aria-hidden="true" />
                    {item.durationSec ? `${Math.round(item.durationSec)}s` : 'Video'}
                  </span>
                )}

                {/* Drag Handle */}
                {!disabled && (
                  <button
                    type="button"
                    aria-label="Arrastrar para reordenar"
                    className="apex-drag-handle absolute top-2 right-10 flex h-7 w-7 cursor-grab items-center justify-center rounded-lg bg-black/70 text-white backdrop-blur-sm active:cursor-grabbing"
                  >
                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}

                {/* Remove button */}
                {!disabled && (
                  <button
                    type="button"
                    aria-label="Eliminar archivo"
                    onClick={() => onRemoveItem(item)}
                    className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-black/70 text-red-300 backdrop-blur-sm transition-colors hover:bg-red-600 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px] text-text-secondary">
                <span className="truncate font-medium">
                  {item.media_type === 'video' ? 'Video corto' : `Foto ${idx + 1}`}
                </span>
                <span className="shrink-0 font-mono text-text-muted">
                  {item.sizeBytes ? formatFileSize(item.sizeBytes) : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {pendingVideoFile && (
        <VideoTrimmerModal
          file={pendingVideoFile}
          onCancel={() => setPendingVideoFile(null)}
          onConfirm={handleTrimConfirmed}
        />
      )}
    </section>
  );
}
