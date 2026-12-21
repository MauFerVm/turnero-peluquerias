import { useEffect, useRef, useState } from 'react';
import { currentSiteConfig } from '../config/siteConfig';

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'light' | 'dark' | 'auto';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    __onTurnstileApiLoad?: () => void;
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__onTurnstileApiLoad';
const CLOUDFLARE_DEV_TEST_SITE_KEY = '1x00000000000000000000AA';

let turnstileScriptPromise: Promise<TurnstileApi> | null = null;

function resolveTurnstileSiteKey(): string {
  const configured = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim();
  if (configured) {
    return configured;
  }

  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    const esHostLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '[::1]' ||
      host.endsWith('.localhost') ||
      host.endsWith('.turnero.local');

    if (esHostLocal) {
      return CLOUDFLARE_DEV_TEST_SITE_KEY;
    }
  }

  return '';
}

function loadTurnstileScript(): Promise<TurnstileApi> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Turnstile requiere entorno de navegador.'));
  }

  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  if (turnstileScriptPromise) {
    return turnstileScriptPromise;
  }

  turnstileScriptPromise = new Promise<TurnstileApi>((resolve, reject) => {
    window.__onTurnstileApiLoad = () => {
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        turnstileScriptPromise = null;
        reject(new Error('No se pudo inicializar Cloudflare Turnstile.'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-turnstile-script="true"]',
    );

    if (existingScript) {
      existingScript.addEventListener('error', () => {
        turnstileScriptPromise = null;
        reject(new Error('Error al cargar el script de Cloudflare Turnstile.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.dataset.turnstileScript = 'true';
    script.onerror = () => {
      turnstileScriptPromise = null;
      reject(new Error('Error al cargar el script de Cloudflare Turnstile.'));
    };
    document.head.appendChild(script);
  });

  return turnstileScriptPromise;
}

export interface TurnstileWidgetProps {
  onTokenChange: (token: string) => void;
  resetCounter?: number;
}

export function TurnstileWidget({
  onTokenChange,
  resetCounter = 0,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  const [loadError, setLoadError] = useState<string | null>(null);

  onTokenChangeRef.current = onTokenChange;

  useEffect(() => {
    const siteKey = resolveTurnstileSiteKey();
    if (!siteKey) {
      setLoadError('Falta configurar VITE_TURNSTILE_SITE_KEY.');
      return;
    }

    let cancelled = false;
    setLoadError(null);

    loadTurnstileScript()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) {
          return;
        }

        containerRef.current.innerHTML = '';
        const widgetId = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme: currentSiteConfig.colorScheme,
          callback: (token: string) => {
            if (!cancelled) {
              onTokenChangeRef.current(token);
            }
          },
          'expired-callback': () => {
            if (!cancelled) {
              onTokenChangeRef.current('');
            }
          },
          'error-callback': () => {
            if (!cancelled) {
              onTokenChangeRef.current('');
            }
          },
        });

        widgetIdRef.current = widgetId;
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la verificación anti-bots.',
          );
        }
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignorar errores al desmontar contenedor ya limpio
        }
        widgetIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (resetCounter === 0) {
      return;
    }

    onTokenChangeRef.current('');
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Ignorar si aún no terminó de montar
      }
    }
  }, [resetCounter]);

  return (
    <div className="flex flex-col items-center">
      <div ref={containerRef} className="min-h-[65px]" />
      {loadError && (
        <p
          className="mt-2 text-xs font-medium"
          style={{ color: 'var(--status-error-text)' }}
          role="alert"
        >
          {loadError}
        </p>
      )}
    </div>
  );
}
