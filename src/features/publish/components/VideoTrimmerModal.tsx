import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Pause,
  Play,
  Scissors,
  X,
} from 'lucide-react';
import { MAX_VIDEO_BYTES } from '../services/media.service';
import { formatFileSize } from '../services/imagePipeline';

export interface TrimmedVideoResult {
  videoBlob: Blob;
  videoExt: 'mp4' | 'webm';
  posterBlob: Blob;
  posterExt: 'webp' | 'jpg';
  durationSec: number;
  sizeBytes: number;
}

interface VideoTrimmerModalProps {
  file: File;
  onCancel: () => void;
  onConfirm: (result: TrimmedVideoResult) => void;
}

const MIN_DURATION_SEC = 5;
const MAX_DURATION_SEC = 30;
const TARGET_BITRATE_BPS = 850_000;
const MAX_EXPORT_SIDE = 720;

const CODEC_PRIORITY: readonly string[] = [
  'video/mp4; codecs="avc1.42E01E,mp4a.40.2"',
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

function selectSupportedMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    for (const candidate of CODEC_PRIORITY) {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return {
          mimeType: candidate,
          ext: candidate.startsWith('video/mp4') ? 'mp4' : 'webm',
        };
      }
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

function formatSeconds(sec: number): string {
  const safe = Math.max(0, sec);
  const whole = Math.floor(safe);
  const mins = Math.floor(whole / 60);
  const rem = whole % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function canvasToPosterBlob(canvas: HTMLCanvasElement): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob && webpBlob.type === 'image/webp') {
          resolve({ blob: webpBlob, ext: 'webp' });
          return;
        }
        canvas.toBlob(
          (jpgBlob) => {
            if (jpgBlob) resolve({ blob: jpgBlob, ext: 'jpg' });
            else reject(new Error('No se pudo generar la portada del video.'));
          },
          'image/jpeg',
          0.8,
        );
      },
      'image/webp',
      0.8,
    );
  });
}

function stopStreamTracks(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function VideoTrimmerModal({
  file,
  onCancel,
  onConfirm,
}: VideoTrimmerModalProps) {
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const activeDragRef = useRef<'start' | 'end' | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const activeRafRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number>(0);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cleanupExportHandles = useCallback(() => {
    if (activeRafRef.current !== null) {
      cancelAnimationFrame(activeRafRef.current);
      activeRafRef.current = null;
    }
    if (activeRecorderRef.current && activeRecorderRef.current.state !== 'inactive') {
      try {
        activeRecorderRef.current.stop();
      } catch {
        // Ignore already-stopped recorder
      }
    }
    activeRecorderRef.current = null;
    stopStreamTracks(activeStreamRef.current);
    activeStreamRef.current = null;
  }, []);

  useEffect(() => {
    cancelledRef.current = false;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setErrorMessage(null);

    return () => {
      cancelledRef.current = true;
      cleanupExportHandles();
      URL.revokeObjectURL(url);
    };
  }, [file, cleanupExportHandles]);

  const handleLoadedMetadata = () => {
    const vid = previewVideoRef.current;
    if (!vid || !Number.isFinite(vid.duration)) return;

    const total = vid.duration;
    setDuration(total);
    setStartSec(0);
    setEndSec(Math.min(total, MAX_DURATION_SEC));
    setCurrentTime(0);

    if (total < MIN_DURATION_SEC) {
      setErrorMessage(
        `El video dura ${total.toFixed(1)}s. La duración mínima permitida es de ${MIN_DURATION_SEC} segundos.`,
      );
    }
  };

  const handleTimeUpdate = () => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    setCurrentTime(vid.currentTime);
    if (endSec > startSec && vid.currentTime >= endSec) {
      vid.pause();
      vid.currentTime = startSec;
      setIsPlaying(false);
    }
  };

  const togglePlayPreview = async () => {
    const vid = previewVideoRef.current;
    if (!vid || isProcessing) return;

    if (isPlaying) {
      vid.pause();
      setIsPlaying(false);
      return;
    }

    if (vid.currentTime < startSec || vid.currentTime >= endSec - 0.1) {
      vid.currentTime = startSec;
    }
    try {
      await vid.play();
      setIsPlaying(true);
    } catch {
      setErrorMessage('No se pudo reproducir la vista previa del video.');
    }
  };

  const updateRangeFromPointer = useCallback(
    (clientX: number, handle: 'start' | 'end') => {
      const timeline = timelineRef.current;
      const vid = previewVideoRef.current;
      if (!timeline || duration <= 0) return;

      const rect = timeline.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const t = ratio * duration;

      if (handle === 'start') {
        let nextStart = Math.max(0, Math.min(t, endSec - MIN_DURATION_SEC));
        if (endSec - nextStart > MAX_DURATION_SEC) {
          nextStart = endSec - MAX_DURATION_SEC;
        }
        setStartSec(nextStart);
        if (vid && vid.readyState >= 1) {
          vid.currentTime = nextStart;
          setCurrentTime(nextStart);
        }
      } else {
        let nextEnd = Math.min(duration, Math.max(t, startSec + MIN_DURATION_SEC));
        if (nextEnd - startSec > MAX_DURATION_SEC) {
          nextEnd = startSec + MAX_DURATION_SEC;
        }
        setEndSec(nextEnd);
        if (vid && vid.readyState >= 1) {
          vid.currentTime = nextEnd;
          setCurrentTime(nextEnd);
        }
      }
    },
    [duration, startSec, endSec],
  );

  const handlePointerDown =
    (handle: 'start' | 'end') => (event: React.PointerEvent<HTMLDivElement>) => {
      if (isProcessing || duration < MIN_DURATION_SEC) return;
      event.preventDefault();
      activeDragRef.current = handle;
      event.currentTarget.setPointerCapture(event.pointerId);
    };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDragRef.current) return;
    updateRangeFromPointer(event.clientX, activeDragRef.current);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (activeDragRef.current) {
      activeDragRef.current = null;
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
  };

  const handleConfirmTrim = async () => {
    if (!previewUrl || isProcessing) return;
    if (duration < MIN_DURATION_SEC) return;

    const selectedDuration = Math.min(
      MAX_DURATION_SEC,
      Math.max(MIN_DURATION_SEC, Number((endSec - startSec).toFixed(1))),
    );

    if (previewVideoRef.current) {
      previewVideoRef.current.pause();
      setIsPlaying(false);
    }

    setErrorMessage(null);
    setProgressPct(2);
    setIsProcessing(true);

    const exportVideo = document.createElement('video');
    exportVideo.src = previewUrl;
    exportVideo.muted = true;
    exportVideo.playsInline = true;
    exportVideo.preload = 'auto';

    try {
      await new Promise<void>((resolve, reject) => {
        exportVideo.onloadedmetadata = () => resolve();
        exportVideo.onerror = () =>
          reject(new Error('No se pudo leer el video para recortarlo.'));
      });

      const srcW = exportVideo.videoWidth || 640;
      const srcH = exportVideo.videoHeight || 360;
      const scale =
        srcW > MAX_EXPORT_SIDE || srcH > MAX_EXPORT_SIDE
          ? MAX_EXPORT_SIDE / Math.max(srcW, srcH)
          : 1;

      const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
      const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo crear el lienzo para procesar el video.');
      }

      // Seek to start and extract poster.webp frame
      exportVideo.currentTime = startSec;
      await new Promise<void>((resolve) => {
        exportVideo.onseeked = () => resolve();
      });

      if (cancelledRef.current) return;
      ctx.drawImage(exportVideo, 0, 0, outW, outH);

      const posterCanvas = document.createElement('canvas');
      const posterScale = Math.max(outW, outH) > 600 ? 600 / Math.max(outW, outH) : 1;
      posterCanvas.width = Math.max(2, Math.round(outW * posterScale));
      posterCanvas.height = Math.max(2, Math.round(outH * posterScale));
      const posterCtx = posterCanvas.getContext('2d');
      if (!posterCtx) {
        throw new Error('No se pudo generar la imagen de portada del video.');
      }
      posterCtx.drawImage(exportVideo, 0, 0, posterCanvas.width, posterCanvas.height);
      const poster = await canvasToPosterBlob(posterCanvas);

      if (cancelledRef.current) return;

      const canvasStream = canvas.captureStream(24);
      activeStreamRef.current = canvasStream;

      const { mimeType, ext } = selectSupportedMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(canvasStream, {
          mimeType,
          videoBitsPerSecond: TARGET_BITRATE_BPS,
        });
      } catch {
        recorder = new MediaRecorder(canvasStream, {
          videoBitsPerSecond: TARGET_BITRATE_BPS,
        });
      }
      activeRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const recordingDone = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => {
          const finalType = recorder.mimeType || mimeType;
          resolve(new Blob(chunks, { type: finalType }));
        };
        recorder.onerror = () => {
          reject(new Error('Ocurrió un error al codificar el video recortado.'));
        };
      });

      recorder.start(250);
      await exportVideo.play();

      const drawLoop = () => {
        if (cancelledRef.current) {
          cleanupExportHandles();
          return;
        }
        ctx.drawImage(exportVideo, 0, 0, outW, outH);
        const elapsed = Math.max(0, exportVideo.currentTime - startSec);
        const pct = Math.min(99, Math.round((elapsed / selectedDuration) * 100));
        setProgressPct(pct);

        if (exportVideo.currentTime >= endSec || exportVideo.ended) {
          exportVideo.pause();
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
          activeRafRef.current = null;
          return;
        }
        activeRafRef.current = requestAnimationFrame(drawLoop);
      };

      activeRafRef.current = requestAnimationFrame(drawLoop);
      const videoBlob = await recordingDone;

      stopStreamTracks(canvasStream);
      activeStreamRef.current = null;
      activeRecorderRef.current = null;

      if (cancelledRef.current) return;

      if (videoBlob.size > MAX_VIDEO_BYTES) {
        throw new Error(
          `El video recortado pesa ${formatFileSize(videoBlob.size)} y supera el máximo permitido de 6 MB. Recorta algunos segundos menos.`,
        );
      }

      const finalExt: 'mp4' | 'webm' = videoBlob.type.includes('mp4') ? 'mp4' : ext;
      setProgressPct(100);

      onConfirm({
        videoBlob,
        videoExt: finalExt,
        posterBlob: poster.blob,
        posterExt: poster.ext,
        durationSec: selectedDuration,
        sizeBytes: videoBlob.size,
      });
    } catch (err: unknown) {
      cleanupExportHandles();
      if (!cancelledRef.current) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo procesar el video seleccionado.',
        );
        setIsProcessing(false);
        setProgressPct(0);
      }
    } finally {
      exportVideo.pause();
      exportVideo.removeAttribute('src');
      exportVideo.load();
    }
  };

  const selectedDuration = Math.max(0, endSec - startSec);
  const startPct = duration > 0 ? (startSec / duration) * 100 : 0;
  const endPct = duration > 0 ? (endSec / duration) * 100 : 100;
  const playheadPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-trimmer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-elevated shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-apex-500/15 text-apex-400">
              <Scissors className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="video-trimmer-title"
                className="font-display text-base font-bold text-text-primary"
              >
                Recortar video
              </h2>
              <p className="text-[11px] text-text-secondary">
                Entre {MIN_DURATION_SEC}s y {MAX_DURATION_SEC}s · Máx. 6 MB
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              cleanupExportHandles();
              onCancel();
            }}
            aria-label="Cerrar recortador"
            className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Preview Video */}
          <div className="relative overflow-hidden rounded-xl border border-border-subtle bg-black">
            {previewUrl && (
              <video
                ref={previewVideoRef}
                src={previewUrl}
                playsInline
                onLoadedMetadata={handleLoadedMetadata}
                onTimeUpdate={handleTimeUpdate}
                onEnded={() => setIsPlaying(false)}
                className="mx-auto max-h-64 w-full object-contain"
              />
            )}

            <button
              type="button"
              onClick={() => void togglePlayPreview()}
              disabled={isProcessing || duration < MIN_DURATION_SEC}
              aria-label={isPlaying ? 'Pausar vista previa' : 'Reproducir vista previa'}
              className="absolute bottom-3 left-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-black/75 px-3.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black disabled:opacity-50"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pausar
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Vista previa
                </>
              )}
            </button>

            <span className="absolute right-3 bottom-3 rounded-full bg-black/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-apex-400">
              {selectedDuration.toFixed(1)}s
            </span>
          </div>

          {/* WhatsApp-style draggable timeline */}
          <div className="space-y-2">
            <div
              ref={timelineRef}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative h-14 touch-none select-none overflow-hidden rounded-xl border border-border-strong bg-surface-base"
            >
              {/* Filmstrip background segments */}
              <div className="flex h-full w-full">
                {Array.from({ length: 12 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex-1 border-r border-border-subtle/50 bg-surface-muted/60 last:border-r-0"
                  />
                ))}
              </div>

              {/* Dimmed outside regions */}
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-black/65"
                style={{ width: `${startPct}%` }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 bg-black/65"
                style={{ width: `${Math.max(0, 100 - endPct)}%` }}
              />

              {/* Active window */}
              <div
                className="pointer-events-none absolute inset-y-0 border-y-2 border-apex-500 bg-apex-500/15"
                style={{ left: `${startPct}%`, right: `${Math.max(0, 100 - endPct)}%` }}
              />

              {/* Playhead */}
              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90"
                style={{ left: `${Math.max(0, Math.min(100, playheadPct))}%` }}
              />

              {/* Start handle */}
              <div
                role="slider"
                aria-label="Inicio del recorte"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(startSec)}
                onPointerDown={handlePointerDown('start')}
                style={{ left: `calc(${startPct}% - 2px)` }}
                className="absolute inset-y-0 z-10 flex w-4 cursor-ew-resize items-center justify-center rounded-l-md bg-apex-500"
              >
                <span className="h-5 w-0.5 rounded-full bg-surface-base" />
              </div>

              {/* End handle */}
              <div
                role="slider"
                aria-label="Fin del recorte"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(endSec)}
                onPointerDown={handlePointerDown('end')}
                style={{ left: `calc(${endPct}% - 14px)` }}
                className="absolute inset-y-0 z-10 flex w-4 cursor-ew-resize items-center justify-center rounded-r-md bg-apex-500"
              >
                <span className="h-5 w-0.5 rounded-full bg-surface-base" />
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span className="font-mono">
                {formatSeconds(startSec)} – {formatSeconds(endSec)}
              </span>
              <span>
                Duración original:{' '}
                <strong className="font-mono text-text-primary">
                  {formatSeconds(duration)}
                </strong>
              </span>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {isProcessing && (
            <div className="space-y-1.5 rounded-xl border border-border-subtle bg-surface-base p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-text-primary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-apex-400" aria-hidden="true" />
                  Comprimiendo video y generando portada...
                </span>
                <span className="font-mono font-semibold text-apex-400">
                  {progressPct}%
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-apex-500 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-border-subtle px-5 py-4">
          <button
            type="button"
            onClick={() => {
              cleanupExportHandles();
              onCancel();
            }}
            className="inline-flex h-10 items-center rounded-xl border border-border-strong bg-surface-muted px-4 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isProcessing || duration < MIN_DURATION_SEC}
            onClick={() => void handleConfirmTrim()}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-apex-500 px-5 text-sm font-semibold text-surface-base transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Scissors className="h-4 w-4" aria-hidden="true" />
            Usar clip ({selectedDuration.toFixed(0)}s)
          </button>
        </div>
      </div>
    </div>
  );
}
