import { useCallback, useEffect, useState } from 'react';
import type { NegocioConfigAdminItem } from '../../../shared/schemas/negocio';
import {
  StatusNotice,
  type StatusNoticeVariant,
} from '../../components/StatusNotice';
import { NegocioFormCard } from './negocio/NegocioFormCard';
import { obtenerNegocioAdminApi } from './negocio/negocioApi';

export function DatosNegocioSection() {
  const [negocioBase, setNegocioBase] = useState<NegocioConfigAdminItem | null>(null);
  const [syncSeq, setSyncSeq] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{
    variant: StatusNoticeVariant;
    message: string;
    seq: number;
  } | null>(null);

  function mostrarAviso(variant: StatusNoticeVariant, message: string) {
    setAviso((prev) => ({ variant, message, seq: (prev?.seq ?? 0) + 1 }));
  }

  const cargarNegocio = useCallback(async (signal?: AbortSignal) => {
    try {
      setCargando(true);
      setErrorCarga(null);
      const datos = await obtenerNegocioAdminApi(signal);
      setNegocioBase(datos);
      setSyncSeq((prev) => prev + 1);
    } catch (err) {
      if (signal?.aborted) return;
      setErrorCarga(
        err instanceof Error ? err.message : 'No se pudieron cargar los datos del local.',
      );
    } finally {
      if (!signal?.aborted) setCargando(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void cargarNegocio(controller.signal);
    return () => controller.abort();
  }, [cargarNegocio]);

  function handleNegocioGuardado(actualizado: NegocioConfigAdminItem) {
    setNegocioBase(actualizado);
    setSyncSeq((prev) => prev + 1);
    mostrarAviso('success', 'Datos del local guardados correctamente.');
  }

  if (cargando) {
    return (
      <div className="ui-card p-8 text-center">
        <p className="text-sm font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
          Cargando configuración del local...
        </p>
      </div>
    );
  }

  if (errorCarga || !negocioBase) {
    return (
      <div role="alert" className="ui-alert-error">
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
    <div className="space-y-4">
      <div>
        <div className="ui-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">{negocioBase.nombre_comercial}</p>
            <p className="mt-0.5 font-mono text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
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

        <StatusNotice
          variant={aviso?.variant ?? 'success'}
          message={aviso?.message ?? null}
          triggerKey={aviso?.seq}
          className="mt-4"
          onClose={() => setAviso(null)}
        />
      </div>

      <NegocioFormCard
        key={`negocio-form-${syncSeq}`}
        negocio={negocioBase}
        onGuardado={handleNegocioGuardado}
        onError={(msg) => mostrarAviso('error', msg)}
        onLimpiarAvisos={() => setAviso(null)}
      />
    </div>
  );
}
