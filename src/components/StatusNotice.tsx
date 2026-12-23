import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type StatusNoticeVariant = 'error' | 'success' | 'warning';

export interface StatusNoticeProps {
  variant: StatusNoticeVariant;
  message: string | null;
  title?: string;
  onClose?: () => void;
  /**
   * Clave opcional para volver a mostrar el aviso aunque el texto del mensaje
   * no haya cambiado (por ejemplo, al reintentar enviar un formulario con conflicto).
   */
  triggerKey?: string | number;
  /**
   * Milisegundos para autocierre. Por defecto: 4000 ms en `success` y `null`
   * (permanece abierto) en `error` y `warning`.
   */
  autoHideMs?: number | null;
  /**
   * Clases de espaciado aplicadas únicamente cuando el aviso se renderiza inline.
   */
  className?: string;
}

interface VariantVisualConfig {
  inlineClass: string;
  bgVar: string;
  borderVar: string;
  textVar: string;
  role: 'alert' | 'status';
  ariaLive: 'assertive' | 'polite';
}

const VARIANT_CONFIG: Record<StatusNoticeVariant, VariantVisualConfig> = {
  error: {
    inlineClass: 'ui-alert-error',
    bgVar: 'var(--status-error-bg)',
    borderVar: 'var(--status-error-border)',
    textVar: 'var(--status-error-text)',
    role: 'alert',
    ariaLive: 'assertive',
  },
  warning: {
    inlineClass: 'ui-alert-warning',
    bgVar: 'var(--status-warning-bg)',
    borderVar: 'var(--status-warning-border)',
    textVar: 'var(--status-warning-text)',
    role: 'alert',
    ariaLive: 'polite',
  },
  success: {
    inlineClass: 'ui-alert-success',
    bgVar: 'var(--status-success-bg)',
    borderVar: 'var(--status-success-border)',
    textVar: 'var(--status-success-text)',
    role: 'status',
    ariaLive: 'polite',
  },
};

export function StatusNotice({
  variant,
  message,
  title,
  onClose,
  triggerKey,
  autoHideMs,
  className = '',
}: StatusNoticeProps) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const isAnchorInViewRef = useRef(true);
  const hasObserverReportedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [dismissedSignature, setDismissedSignature] = useState<string | null>(
    null,
  );
  const [lockedNotice, setLockedNotice] = useState<{
    signature: string;
    mode: 'inline' | 'floating';
  } | null>(null);

  const trimmedMessage = message?.trim() ? message.trim() : null;
  const noticeSignature = trimmedMessage
    ? `${variant}::${title ?? ''}::${trimmedMessage}::${triggerKey ?? ''}`
    : null;

  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          isAnchorInViewRef.current = entry.isIntersecting;
          hasObserverReportedRef.current = true;
        }
      },
      { threshold: 0 },
    );

    observer.observe(anchor);
    return () => {
      observer.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    if (!noticeSignature) {
      setLockedNotice(null);
      return;
    }

    setLockedNotice((prev) => {
      if (prev && prev.signature === noticeSignature) {
        return prev;
      }

      let visible = isAnchorInViewRef.current;
      if (
        !hasObserverReportedRef.current &&
        anchorRef.current &&
        typeof window !== 'undefined'
      ) {
        const rect = anchorRef.current.getBoundingClientRect();
        visible = rect.bottom >= 0 && rect.top <= window.innerHeight;
      }

      return {
        signature: noticeSignature,
        mode: visible ? 'inline' : 'floating',
      };
    });
  }, [noticeSignature]);

  const isActive =
    noticeSignature !== null &&
    dismissedSignature !== noticeSignature &&
    lockedNotice?.signature === noticeSignature;

  const effectiveAutoHideMs =
    autoHideMs !== undefined
      ? autoHideMs
      : variant === 'success'
        ? 4000
        : null;

  useEffect(() => {
    if (
      !isActive ||
      !noticeSignature ||
      !effectiveAutoHideMs ||
      effectiveAutoHideMs <= 0
    ) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setDismissedSignature(noticeSignature);
      onCloseRef.current?.();
    }, effectiveAutoHideMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [isActive, noticeSignature, effectiveAutoHideMs]);

  function handleClose() {
    if (noticeSignature) {
      setDismissedSignature(noticeSignature);
    }
    onClose?.();
  }

  const cfg = VARIANT_CONFIG[variant];
  const renderInline = isActive && lockedNotice?.mode === 'inline';
  const renderFloating = isActive && lockedNotice?.mode === 'floating';

  return (
    <div
      ref={anchorRef}
      className={
        renderInline
          ? className
          : isActive
            ? '-mt-px h-px w-full'
            : 'pointer-events-none -mt-px h-px w-full'
      }
    >
      {renderInline && trimmedMessage && (
        <div
          role={cfg.role}
          aria-live={cfg.ariaLive}
          className={`${cfg.inlineClass} flex items-start justify-between gap-3`}
        >
          <div className="min-w-0 flex-1">
            {title && <p className="font-semibold">{title}</p>}
            <p className={title ? 'mt-0.5' : undefined}>{trimmedMessage}</p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar aviso"
            className="shrink-0 cursor-pointer rounded-lg border px-2.5 py-0.5 text-xs font-semibold transition hover:opacity-85"
            style={{ borderColor: cfg.borderVar }}
          >
            Cerrar
          </button>
        </div>
      )}

      {renderFloating && trimmedMessage && (
        <aside
          role={cfg.role}
          aria-live={cfg.ariaLive}
          className="pointer-events-auto fixed right-4 bottom-4 left-4 z-40 rounded-2xl border p-4 shadow-xl sm:left-auto sm:w-96"
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            backgroundImage: `linear-gradient(${cfg.bgVar}, ${cfg.bgVar})`,
            borderColor: cfg.borderVar,
            color: cfg.textVar,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              {title && (
                <p className="text-xs font-bold uppercase tracking-wide">
                  {title}
                </p>
              )}
              <p
                className={`${
                  title ? 'mt-1' : ''
                } text-xs leading-relaxed sm:text-sm`}
              >
                {trimmedMessage}
              </p>
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label="Cerrar aviso"
              className="shrink-0 cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-85"
              style={{ borderColor: cfg.borderVar }}
            >
              Cerrar
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
