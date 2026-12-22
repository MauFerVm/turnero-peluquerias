import { useCallback, useEffect, useState } from 'react';
import type { NegocioConfigAdminItem } from '../../../shared/schemas/negocio';
import { NegocioFormCard } from './negocio/NegocioFormCard';
import { obtenerNegocioAdminApi } from './negocio/negocioApi';

export function DatosNegocioSection() {
  const [negocioBase, setNegocioBase] = useState<NegocioConfigAdminItem | null>(
    null,
  );
  const [syncSeq, setSyncSeq] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const cargarNegocio = useCallback(async (signal?: AbortSignal) => {
    try {
      setCargando(true);
      setErrorCarga(null);
      const datos = await obtenerNegocioAdminApi(signal);
      setNegocioBase(datos);
      setSyncSeq((prev) => prev + 1);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setErrorCarga(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los datos del local.',
      );
    } finally {
      if (!signal?.aborted) {
        setCargando(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void cargarNegocio(controller.signal);
    return () => {
      controller.abort();
    };
  }, [cargarNegocio]);

  function handleNegocioGuardado(actualizado: NegocioConfigAdminItem) {
    setNegocioBase(actualizado);
    setSyncSeq((prev) => prev + 1);
    setMensajeExito(
      'Datos de contacto y reglas del local guardados correctamente.',
    );
  }

  if (cargando) {
    return (
      <div
        className="rounded-2xl border p-8 text-center"
        style={{
          backgroundColor: 'var(--color-brand-surface)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <p
          className="text-sm font-medium"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Cargando configuración del local...
        </p>
      </div>
    );
  }

  if (errorCarga || !negocioBase) {
    return (
      <div
        role="alert"
        className="rounded-2xl border p-5 text-sm"
        style={{
          backgroundColor: 'var(--status-error-bg)',
          borderColor: 'var(--status-error-border)',
          color: 'var(--status-error-text)',
        }}
      >
        <p className="font-semibold">No se pudieron obtener los datos</p>
        <p className="mt-1">{errorCarga ?? 'Sin respuesta del servidor.'}</p>
        <button
          type="button"
          onClick={() => void cargarNegocio()}
          className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
          style={{ borderColor: 'var(--status-error-border)' }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div
        className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
        style={{
          backgroundColor: 'var(--color-brand-surface)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div>
          <p className="text-sm font-semibold">{negocioBase.nombre_comercial}</p>
          <p
            className="mt-0.5 font-mono text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {negocioBase.dominio_personalizado ?? negocioBase.subdominio_prueba}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          <span
            className="rounded-lg border px-2.5 py-1"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text-muted)',
            }}
          >
            Galería: hasta {negocioBase.max_fotos_galeria} fotos
          </span>
          <span
            className="rounded-lg border px-2.5 py-1"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text-muted)',
            }}
          >
            Tope cliente:{' '}
            {negocioBase.max_turnos_activos_cliente === null
              ? 'Sin límite'
              : `${negocioBase.max_turnos_activos_cliente} turnos activos`}
          </span>
        </div>
      </div>

      {mensajeExito && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-success-bg)',
            borderColor: 'var(--status-success-border)',
            color: 'var(--status-success-text)',
          }}
        >
          <span>{mensajeExito}</span>
          <button
            type="button"
            onClick={() => setMensajeExito(null)}
            className="cursor-pointer text-xs font-semibold underline underline-offset-2"
          >
            Cerrar
          </button>
        </div>
      )}

      <NegocioFormCard
        key={`negocio-form-${syncSeq}`}
        negocio={negocioBase}
        onGuardado={handleNegocioGuardado}
        onCambioCampo={() => setMensajeExito(null)}
      />
    </div>
  );
}
