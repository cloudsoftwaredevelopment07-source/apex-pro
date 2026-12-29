import { useEffect, useState, type ReactNode } from 'react';
import { Loader2, Maximize2, X } from 'lucide-react';
import { getSignedChatImageUrl } from '../services/chatMedia';

interface ChatImageBubbleProps {
  storagePath?: string;
  localBlob?: Blob;
  alt: string;
  metaOverlay?: ReactNode;
}

export function ChatImageBubble({
  storagePath,
  localBlob,
  alt,
  metaOverlay,
}: ChatImageBubbleProps) {
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    if (localBlob) {
      objectUrl = URL.createObjectURL(localBlob);
      setSrcUrl(objectUrl);
      setLoading(false);
    } else if (storagePath) {
      setLoading(true);
      void getSignedChatImageUrl(storagePath).then((url) => {
        if (!cancelled) {
          setSrcUrl(url);
          setLoading(false);
        }
      });
    } else {
      setSrcUrl(null);
      setLoading(false);
    }

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [storagePath, localBlob]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  if (loading) {
    return (
      <div className="flex h-44 w-full max-w-[min(280px,72vw)] items-center justify-center rounded-xl bg-black/30 text-text-muted sm:max-w-[320px]">
        <Loader2 className="h-5 w-5 animate-spin text-apex-400" aria-hidden="true" />
      </div>
    );
  }

  if (!srcUrl) {
    return (
      <div className="flex h-24 w-full max-w-[min(280px,72vw)] items-center justify-center rounded-xl bg-black/30 px-3 text-center text-xs text-text-muted sm:max-w-[320px]">
        No se pudo cargar la imagen privada.
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setLightboxOpen(true)}
        className="group relative block w-full max-w-[min(280px,72vw)] overflow-hidden rounded-xl bg-black sm:max-w-[320px]"
        aria-label="Ampliar imagen"
      >
        <img
          src={srcUrl}
          alt={alt}
          loading="lazy"
          className="max-h-[280px] w-full rounded-xl object-cover transition-transform group-hover:scale-[1.015]"
        />

        {metaOverlay && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 pt-5 pb-1.5 text-[10px] leading-none text-white/95">
            <span className="inline-flex items-center gap-1 drop-shadow">
              {metaOverlay}
            </span>
          </div>
        )}

        <span
          className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 ${
            metaOverlay ? '' : ''
          }`}
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </button>

      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de imagen"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Cerrar imagen"
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={srcUrl}
            alt={alt}
            className="max-h-[90vh] max-w-[94vw] rounded-xl object-contain"
          />
        </div>
      )}
    </>
  );
}
