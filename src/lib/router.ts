import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let popstateRegistered = false;

function ensurePopstateListener(): void {
  if (popstateRegistered || typeof window === 'undefined') {
    return;
  }
  window.addEventListener('popstate', notifyRouteChange);
  popstateRegistered = true;
}

function notifyRouteChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  ensurePopstateListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getPathnameSnapshot(): string {
  if (typeof window === 'undefined') {
    return '/';
  }
  const raw = window.location.pathname;
  return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

/**
 * Devuelve el `pathname` actual normalizado (sin barra final redundante)
 * y re-renderiza automáticamente ante navegaciones SPA o botones Atrás/Adelante.
 */
export function usePathname(): string {
  return useSyncExternalStore(subscribe, getPathnameSnapshot, () => '/');
}

/**
 * Navega dentro de la SPA actualizando el historial del navegador sin recargar la página.
 */
export function navigate(to: string, options?: { replace?: boolean }): void {
  if (typeof window === 'undefined') {
    return;
  }

  ensurePopstateListener();
  const normalizedTarget =
    to.length > 1 && to.endsWith('/') ? to.slice(0, -1) : to;

  if (getPathnameSnapshot() === normalizedTarget) {
    return;
  }

  if (options?.replace) {
    window.history.replaceState(null, '', normalizedTarget);
  } else {
    window.history.pushState(null, '', normalizedTarget);
  }

  notifyRouteChange();
}
