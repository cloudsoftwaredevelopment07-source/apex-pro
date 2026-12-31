import { useState } from 'react';
import { ImageOff, Loader2, Maximize2, X } from 'lucide-react';
import { useDisputeEvidenceSignedUrlQuery } from './queries';

interface DisputeEvidenceThumbProps {
  storagePath: string;
  alt: string;
  className?: string;
}

export function DisputeEvidenceThumb({
  storagePath,
  alt,
  className = 'h-28 w-full rounded-xl object-cover',
}: DisputeEvidenceThumbProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const urlQuery = useDisputeEvidenceSignedUrlQuery(storagePath, true);
  const signedUrl = urlQuery.data;

  if (urlQuery.isLoading) {
    return (
      <div className="flex h-28 w-full items-center justify-center rounded-xl border border-border-subtle bg-surface-muted text-text-muted">
        <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
      </div>
    );
  }

  if (urlQuery.isError || !signedUrl) {
    return (
      <div className="flex h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border border-border-subtle bg-surface-muted px-2 text-center text-[11px] text-text-muted">
        <ImageOff className="h-4 w-4" aria-hidden="true" />
        <span>Foto no disponible</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setLightboxOpen(true)}
        className="group relative block w-full overflow-hidden rounded-xl border border-border-subtle bg-black text-left focus-visible:outline-2 focus-visible:outline-apex-500"
        aria-label={`Ampliar ${alt}`}
      >
        <img src={signedUrl} alt={alt} loading="lazy" className={className} />
        <span className="pointer-events-none absolute right-2 bottom-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white opacity-80 transition-opacity group-hover:opacity-100">
          <Maximize2 className="h-3 w-3" aria-hidden="true" />
        </span>
      </button>

      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Cerrar imagen"
            className="absolute top-4 right-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <img
            src={signedUrl}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}
