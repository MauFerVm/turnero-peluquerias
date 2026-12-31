import { useEffect, useRef, useState } from 'react';

export type StatusNoticeVariant = 'error' | 'warning' | 'success' | 'info';

export const STATUS_NOTICE_AUTO_CLOSE_MS = 4500;

export interface StatusNoticeProps {
  variant: StatusNoticeVariant;
  message: string | null;
  title?: string;
  onClose?: () => void;
  /**
   * Clave opcional para volver a disparar el aviso (y su verificación de scroll)
   * aunque el texto del mensaje coincida con el intento anterior.
   */
  triggerKey?: string | number;
  /**
   * Desplaza suavemente el aviso al centro de la pantalla si al mostrarse o cambiar
   * quedó fuera del área visible (`true` por defecto; usar `false` en modales compactos).
   */
  autoScroll?: boolean;
  /** Clases adicionales de espaciado cuando el banner está visible. */
  className?: string;
}

interface VariantVisualConfig {
  inlineClass: string;
  borderVar: string;
  role: 'alert' | 'status';
  ariaLive: 'assertive' | 'polite';
}

const VARIANT_CONFIG: Record<StatusNoticeVariant, VariantVisualConfig> = {
  error: {
    inlineClass: 'ui-alert-error',
    borderVar: 'var(--status-error-border)',
    role: 'alert',
    ariaLive: 'assertive',
  },
  warning: {
    inlineClass: 'ui-alert-warning',
    borderVar: 'var(--status-warning-border)',
    role: 'alert',
    ariaLive: 'polite',
  },
  success: {
    inlineClass: 'ui-alert-success',
    borderVar: 'var(--status-success-border)',
    role: 'status',
    ariaLive: 'polite',
  },
  info: {
    inlineClass: 'ui-alert-info',
    borderVar: 'var(--status-info-border)',
    role: 'status',
    ariaLive: 'polite',
  },
};

/**
 * Regla centralizada de autocierre:
 * - `success` e `info` se cierran solos a los 4.5 s únicamente si reciben `onClose`.
 * - `error` y `warning` nunca se cierran solos.
 */
export function resolverAutoCloseMsStatusNotice(
  variant: StatusNoticeVariant,
  tieneOnClose: boolean,
): number | null {
  if (!tieneOnClose) {
    return null;
  }
  return variant === 'success' || variant === 'info'
    ? STATUS_NOTICE_AUTO_CLOSE_MS
    : null;
}

export function programarAutocierreStatusNotice(
  autoCloseMs: number | null,
  onAutoClose: () => void,
): (() => void) | undefined {
  if (!autoCloseMs || autoCloseMs <= 0) {
    return undefined;
  }
  const timerId = setTimeout(onAutoClose, autoCloseMs);
  return () => {
    clearTimeout(timerId);
  };
}

export function estaBannerVisibleEnViewport(
  rect: Pick<DOMRect, 'top' | 'bottom' | 'left' | 'right'>,
  viewportHeight: number,
  viewportWidth: number,
): boolean {
  if (viewportHeight <= 0 || viewportWidth <= 0) {
    return true;
  }
  return (
    rect.top >= 0 &&
    rect.bottom <= viewportHeight &&
    rect.left >= 0 &&
    rect.right <= viewportWidth
  );
}

export interface ViewportScrollEnvironment {
  innerHeight: number;
  innerWidth: number;
  clientHeight?: number;
  clientWidth?: number;
  matchMedia?: (query: string) => { matches: boolean };
}

export function ejecutarAutoScrollSiFueraDeViewport(
  element: Pick<HTMLElement, 'getBoundingClientRect' | 'scrollIntoView'>,
  env: ViewportScrollEnvironment,
): boolean {
  if (typeof element.scrollIntoView !== 'function') {
    return false;
  }

  const viewportHeight = env.innerHeight || env.clientHeight || 0;
  const viewportWidth = env.innerWidth || env.clientWidth || 0;
  const rect = element.getBoundingClientRect();

  if (estaBannerVisibleEnViewport(rect, viewportHeight, viewportWidth)) {
    return false;
  }

  const prefersReducedMotion =
    typeof env.matchMedia === 'function' &&
    env.matchMedia('(prefers-reduced-motion: reduce)').matches;

  element.scrollIntoView({
    behavior: prefersReducedMotion ? 'auto' : 'smooth',
    block: 'center',
  });
  return true;
}

export function StatusNotice({
  variant,
  message,
  title,
  onClose,
  triggerKey,
  autoScroll = true,
  className = '',
}: StatusNoticeProps) {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [dismissedSignature, setDismissedSignature] = useState<string | null>(
    null,
  );

  const trimmedMessage = message?.trim() ? message.trim() : null;
  const noticeSignature = trimmedMessage
    ? `${variant}::${title ?? ''}::${trimmedMessage}::${triggerKey ?? ''}`
    : null;

  useEffect(() => {
    if (noticeSignature === null) {
      setDismissedSignature(null);
    }
  }, [noticeSignature]);

  const isActive =
    noticeSignature !== null && dismissedSignature !== noticeSignature;

  const tieneOnClose = typeof onClose === 'function';
  const autoCloseMs = resolverAutoCloseMsStatusNotice(variant, tieneOnClose);

  useEffect(() => {
    if (!isActive || !noticeSignature) {
      return;
    }

    return programarAutocierreStatusNotice(autoCloseMs, () => {
      setDismissedSignature(noticeSignature);
      onCloseRef.current?.();
    });
  }, [isActive, noticeSignature, autoCloseMs]);

  useEffect(() => {
    if (!isActive || !noticeSignature || !autoScroll) {
      return;
    }
    const el = bannerRef.current;
    if (!el || typeof window === 'undefined') {
      return;
    }

    ejecutarAutoScrollSiFueraDeViewport(el, {
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
      clientHeight: document.documentElement?.clientHeight,
      clientWidth: document.documentElement?.clientWidth,
      matchMedia:
        typeof window.matchMedia === 'function'
          ? window.matchMedia.bind(window)
          : undefined,
    });
  }, [isActive, noticeSignature, autoScroll]);

  function handleClose() {
    if (noticeSignature) {
      setDismissedSignature(noticeSignature);
    }
    onClose?.();
  }

  if (!isActive || !trimmedMessage) {
    return null;
  }

  const cfg = VARIANT_CONFIG[variant];

  return (
    <div ref={bannerRef} className={className || undefined}>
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
    </div>
  );
}
