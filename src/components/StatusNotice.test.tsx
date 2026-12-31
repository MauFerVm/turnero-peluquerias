import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ejecutarAutoScrollSiFueraDeViewport,
  programarAutocierreStatusNotice,
  resolverAutoCloseMsStatusNotice,
  STATUS_NOTICE_AUTO_CLOSE_MS,
  StatusNotice,
} from './StatusNotice';

afterEach(() => {
  vi.useRealTimers();
});

describe('StatusNotice — formato inline único', () => {
  it('renderiza únicamente el banner inline con botón Cerrar (sin modo flotante fixed)', () => {
    const htmlSuccess = renderToStaticMarkup(
      <StatusNotice
        variant="success"
        title="Guardado"
        message="Horarios actualizados."
        onClose={() => undefined}
      />,
    );
    expect(htmlSuccess).toContain('ui-alert-success');
    expect(htmlSuccess).toContain('role="status"');
    expect(htmlSuccess).toContain('aria-label="Cerrar aviso"');
    expect(htmlSuccess).not.toContain('fixed');
    expect(htmlSuccess).not.toContain('<aside');

    const htmlInfo = renderToStaticMarkup(
      <StatusNotice
        variant="info"
        message="Se copió el horario del local."
        onClose={() => undefined}
      />,
    );
    expect(htmlInfo).toContain('ui-alert-info');
    expect(htmlInfo).toContain('Cerrar');

    const htmlError = renderToStaticMarkup(
      <StatusNotice
        variant="error"
        message="Credenciales inválidas."
        onClose={() => undefined}
      />,
    );
    expect(htmlError).toContain('ui-alert-error');
    expect(htmlError).toContain('role="alert"');
    expect(htmlError).toContain('Cerrar');

    expect(
      renderToStaticMarkup(<StatusNotice variant="success" message="   " />),
    ).toBe('');
  });
});

describe('StatusNotice — reglas de autocierre parejo por variante', () => {
  it('programa 4.5 s en success e info con onClose, y persiste en error y warning', () => {
    expect(STATUS_NOTICE_AUTO_CLOSE_MS).toBe(4500);
    expect(resolverAutoCloseMsStatusNotice('success', true)).toBe(4500);
    expect(resolverAutoCloseMsStatusNotice('info', true)).toBe(4500);
    expect(resolverAutoCloseMsStatusNotice('success', false)).toBeNull();
    expect(resolverAutoCloseMsStatusNotice('info', false)).toBeNull();
    expect(resolverAutoCloseMsStatusNotice('error', true)).toBeNull();
    expect(resolverAutoCloseMsStatusNotice('warning', true)).toBeNull();
  });

  it('dispara el autocierre exactamente a los 4500 ms y limpia el timer al cambiar o desmontar', () => {
    vi.useFakeTimers();

    const onCloseSuccess = vi.fn();
    const limpiarSuccess = programarAutocierreStatusNotice(
      resolverAutoCloseMsStatusNotice('success', true),
      onCloseSuccess,
    );
    vi.advanceTimersByTime(4499);
    expect(onCloseSuccess).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onCloseSuccess).toHaveBeenCalledTimes(1);
    limpiarSuccess?.();

    const onCloseCancelado = vi.fn();
    const limpiarInfo = programarAutocierreStatusNotice(
      resolverAutoCloseMsStatusNotice('info', true),
      onCloseCancelado,
    );
    vi.advanceTimersByTime(2000);
    limpiarInfo?.();
    vi.advanceTimersByTime(5000);
    expect(onCloseCancelado).not.toHaveBeenCalled();

    const onCloseError = vi.fn();
    const limpiarError = programarAutocierreStatusNotice(
      resolverAutoCloseMsStatusNotice('error', true),
      onCloseError,
    );
    expect(limpiarError).toBeUndefined();
    vi.advanceTimersByTime(10000);
    expect(onCloseError).not.toHaveBeenCalled();
  });
});

describe('StatusNotice — scroll automático inteligente', () => {
  it('no mueve el scroll si el banner ya está completamente visible en el viewport', () => {
    const scrollIntoView = vi.fn();
    const movio = ejecutarAutoScrollSiFueraDeViewport(
      {
        getBoundingClientRect: () =>
          ({ top: 40, bottom: 110, left: 16, right: 620 }) as DOMRect,
        scrollIntoView,
      },
      { innerHeight: 800, innerWidth: 1280 },
    );

    expect(movio).toBe(false);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('ejecuta scrollIntoView centrado cuando el banner queda fuera de vista y respeta prefers-reduced-motion', () => {
    const scrollSmooth = vi.fn();
    const movioArriba = ejecutarAutoScrollSiFueraDeViewport(
      {
        getBoundingClientRect: () =>
          ({ top: -24, bottom: 36, left: 16, right: 620 }) as DOMRect,
        scrollIntoView: scrollSmooth,
      },
      {
        innerHeight: 800,
        innerWidth: 1280,
        matchMedia: () => ({ matches: false }),
      },
    );
    expect(movioArriba).toBe(true);
    expect(scrollSmooth).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'center',
    });

    const scrollReduced = vi.fn();
    const movioAbajo = ejecutarAutoScrollSiFueraDeViewport(
      {
        getBoundingClientRect: () =>
          ({ top: 760, bottom: 830, left: 16, right: 620 }) as DOMRect,
        scrollIntoView: scrollReduced,
      },
      {
        innerHeight: 800,
        innerWidth: 1280,
        matchMedia: () => ({ matches: true }),
      },
    );
    expect(movioAbajo).toBe(true);
    expect(scrollReduced).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'center',
    });
  });
});
