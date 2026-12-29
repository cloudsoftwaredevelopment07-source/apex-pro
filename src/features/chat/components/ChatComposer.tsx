import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertTriangle,
  ImagePlus,
  Loader2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { prepareChatImage } from '../services/chatMedia';
import { inspectMessageRisk } from '../services/safetyShield';

interface ChatComposerProps {
  disabled?: boolean;
  onSendText: (body: string) => Promise<void>;
  onSendImage: (
    blob: Blob,
    ext: 'webp' | 'jpg',
    width: number,
    height: number,
    sizeBytes: number,
    caption: string,
  ) => Promise<void>;
  onTyping: () => void;
}

export function ChatComposer({
  disabled = false,
  onSendText,
  onSendImage,
  onTyping,
}: ChatComposerProps) {
  const [text, setText] = useState('');
  const [riskWarning, setRiskWarning] = useState<string[] | null>(null);
  const [pendingBody, setPendingBody] = useState<string | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const supportsFieldSizing =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('field-sizing', 'content');

  // Fallback JS height auto-grow ONLY when browser lacks field-sizing: content
  useEffect(() => {
    if (supportsFieldSizing) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxPx = 144;
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`;
  }, [text, supportsFieldSizing]);

  async function commitTextSend(bodyToSend: string) {
    setRiskWarning(null);
    setPendingBody(null);
    setText('');
    await onSendText(bodyToSend);
  }

  function attemptSend() {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;

    const risk = inspectMessageRisk(trimmed);
    if (risk.hasRisk) {
      setRiskWarning(risk.reasons);
      setPendingBody(trimmed);
      return;
    }

    void commitTextSend(trimmed);
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    attemptSend();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter') return;
    const isFinePointer =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    if (isFinePointer && !e.shiftKey) {
      e.preventDefault();
      attemptSend();
    }
    // On touch devices, Enter always inserts newline; dedicated button sends
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setMediaError(null);
    setMediaBusy(true);
    try {
      const prepared = await prepareChatImage(file);
      const caption = text.trim();
      setText('');
      await onSendImage(
        prepared.blob,
        prepared.ext,
        prepared.width,
        prepared.height,
        prepared.sizeBytes,
        caption,
      );
    } catch (err: unknown) {
      setMediaError(
        err instanceof Error ? err.message : 'No se pudo preparar la imagen.',
      );
    } finally {
      setMediaBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="chat-composer shrink-0 border-t border-white/[0.06] bg-[#111920] px-2.5 pt-2 sm:px-3">
      {riskWarning && pendingBody && (
        <div
          role="alert"
          className="mb-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-semibold text-amber-300">
                Aviso de seguridad antes de enviar
              </p>
              <p className="text-amber-100/90">
                {riskWarning.join(' · ')}. Recuerda mantener tus pagos dentro de Pago
                Protegido APEX.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setRiskWarning(null);
                    setPendingBody(null);
                    textareaRef.current?.focus();
                  }}
                  className="rounded-lg border border-border-strong bg-surface-elevated px-2.5 py-1 font-semibold text-text-primary hover:bg-surface-hover"
                >
                  Editar mensaje
                </button>
                <button
                  type="button"
                  onClick={() => void commitTextSend(pendingBody)}
                  className="rounded-lg bg-amber-500 px-2.5 py-1 font-semibold text-black hover:bg-amber-400"
                >
                  Enviar de todas formas
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {mediaError && (
        <p
          role="alert"
          className="mb-2 flex items-center gap-1.5 text-xs text-red-400"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {mediaError}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2 pb-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          disabled={disabled || mediaBusy}
          onChange={(e) => void handleFileSelected(e.target.files?.[0])}
          className="hidden"
          id="chat-image-upload-input"
        />

        {/* Cápsula redondeada estilo WhatsApp */}
        <div className="flex min-w-0 flex-1 items-end gap-1 rounded-3xl border border-white/10 bg-[#18222B] px-1.5 py-1 transition-colors focus-within:border-apex-500/60">
          <button
            type="button"
            disabled={disabled || mediaBusy}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Adjuntar imagen"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-white/10 hover:text-apex-400 disabled:opacity-50"
          >
            {mediaBusy ? (
              <Loader2 className="h-4 w-4 animate-spin text-apex-400" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={2000}
            disabled={disabled}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (riskWarning) {
                setRiskWarning(null);
                setPendingBody(null);
              }
              onTyping();
            }}
            onKeyDown={handleKeyDown}
            placeholder="Escribe un mensaje..."
            aria-label="Escribe un mensaje"
            className="chat-textarea min-w-0 flex-1 overflow-y-auto bg-transparent px-1.5 py-1.5 text-sm leading-snug text-text-primary placeholder:text-text-muted focus:outline-none disabled:opacity-50"
          />
        </div>

        {/* Botón circular verde APEX */}
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          aria-label="Enviar mensaje"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-apex-500 text-surface-base shadow-md transition-colors hover:bg-apex-600 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
