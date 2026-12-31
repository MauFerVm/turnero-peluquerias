import { useEffect, useState } from 'react';
import type {
  AdvertenciaPasadaItem,
  ServicioPasadaAgendaItem,
  TurnoAgendaAdminItem,
} from '../../../../shared/schemas/agenda';
import type { PeluqueroActivoResumen } from '../../../../shared/schemas/horarios';
import { StatusNotice } from '../../../components/StatusNotice';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../../lib/moneda';
import { crearClientePasadaApi } from './agendaApi';
import { ClientePasadaAdvertenciaBox } from './ClientePasadaAdvertenciaBox';

export interface ClientePasadaModalProps {
  abierto: boolean;
  esAdmin: boolean;
  usuarioActualId: string;
  peluqueroFiltroId: string | null;
  peluquerosActivos: readonly PeluqueroActivoResumen[];
  serviciosPasada: readonly ServicioPasadaAgendaItem[];
  onCerrar: () => void;
  onRegistrado: (turno: TurnoAgendaAdminItem) => void;
}

interface AdvertenciasPendientesState {
  servicioId: string;
  servicioNombre: string;
  advertencias: AdvertenciaPasadaItem[];
}

function resolverPeluqueroInicial(params: {
  esAdmin: boolean;
  usuarioActualId: string;
  peluqueroFiltroId: string | null;
  peluquerosActivos: readonly PeluqueroActivoResumen[];
}): string {
  const { esAdmin, usuarioActualId, peluqueroFiltroId, peluquerosActivos } =
    params;

  if (!esAdmin) {
    return usuarioActualId;
  }
  if (
    peluqueroFiltroId &&
    peluquerosActivos.some((p) => p.id === peluqueroFiltroId)
  ) {
    return peluqueroFiltroId;
  }
  if (peluquerosActivos.some((p) => p.id === usuarioActualId)) {
    return usuarioActualId;
  }
  return peluquerosActivos[0]?.id ?? '';
}

export function ClientePasadaModal({
  abierto,
  esAdmin,
  usuarioActualId,
  peluqueroFiltroId,
  peluquerosActivos,
  serviciosPasada,
  onCerrar,
  onRegistrado,
}: ClientePasadaModalProps) {
  const [peluqueroSeleccionadoId, setPeluqueroSeleccionadoId] =
    useState<string>(() =>
      resolverPeluqueroInicial({
        esAdmin,
        usuarioActualId,
        peluqueroFiltroId,
        peluquerosActivos,
      }),
    );
  const [enviandoServicioId, setEnviandoServicioId] = useState<string | null>(
    null,
  );
  const [errorModal, setErrorModal] = useState<string | null>(null);
  const [pendienteConfirmar, setPendienteConfirmar] =
    useState<AdvertenciasPendientesState | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setPeluqueroSeleccionadoId(
      resolverPeluqueroInicial({
        esAdmin,
        usuarioActualId,
        peluqueroFiltroId,
        peluquerosActivos,
      }),
    );
    setEnviandoServicioId(null);
    setErrorModal(null);
    setPendienteConfirmar(null);
  }, [
    abierto,
    esAdmin,
    peluqueroFiltroId,
    peluquerosActivos,
    usuarioActualId,
  ]);

  useEffect(() => {
    if (!abierto) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !enviandoServicioId) {
        onCerrar();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, enviandoServicioId, onCerrar]);

  if (!abierto) {
    return null;
  }

  const serviciosDelProfesional = serviciosPasada.filter((s) =>
    s.peluqueros_habilitados_ids.includes(peluqueroSeleccionadoId),
  );

  const profesionalSeleccionado = peluquerosActivos.find(
    (p) => p.id === peluqueroSeleccionadoId,
  );

  async function handleRegistrarServicio(
    servicioId: string,
    servicioNombre: string,
    confirmarAdvertencias: boolean,
  ) {
    if (!peluqueroSeleccionadoId) {
      setErrorModal('Seleccioná un profesional activo para registrar el turno.');
      return;
    }

    setEnviandoServicioId(servicioId);
    setErrorModal(null);

    const res = await crearClientePasadaApi({
      servicio_id: servicioId,
      peluquero_id: peluqueroSeleccionadoId,
      confirmar_solapamiento: confirmarAdvertencias,
      confirmar_advertencias: confirmarAdvertencias,
    });

    setEnviandoServicioId(null);

    if (res.ok) {
      setPendienteConfirmar(null);
      onRegistrado(res.data);
      return;
    }

    if (res.status === 409 && res.raw?.requiere_confirmacion) {
      const listaAdvertencias =
        res.raw.advertencias && res.raw.advertencias.length > 0
          ? res.raw.advertencias
          : res.raw.proximo_turno_hora &&
              typeof res.raw.minutos_excedidos === 'number'
            ? [
                {
                  tipo: 'SOLAPAMIENTO_TURNO_CONFIRMADO' as const,
                  mensaje: `Tenés un turno a las ${res.raw.proximo_turno_hora} y te pasás ${res.raw.minutos_excedidos} min.`,
                },
              ]
            : [];

      if (listaAdvertencias.length > 0) {
        setPendienteConfirmar({
          servicioId,
          servicioNombre,
          advertencias: listaAdvertencias,
        });
        return;
      }
    }

    setErrorModal(res.error);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-cliente-pasada-titulo"
      onClick={() => {
        if (!enviandoServicioId) onCerrar();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-4"
      style={{
        backgroundColor:
          'color-mix(in srgb, var(--color-brand-text) 48%, transparent)',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ui-card max-h-[88vh] w-full max-w-lg overflow-y-auto p-4 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="modal-cliente-pasada-titulo"
              className="text-base font-bold sm:text-lg"
            >
              + Cliente de pasada
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Tocá el servicio para registrarlo ahora mismo como completado.
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(enviandoServicioId)}
            onClick={onCerrar}
            className="ui-btn-secondary px-2.5 py-1 text-xs"
          >
            Cerrar
          </button>
        </div>

        {esAdmin && peluquerosActivos.length >= 2 ? (
          <div className="mt-4">
            <label htmlFor="pasada-peluquero-select" className="ui-label mb-1">
              Profesional que atiende
            </label>
            <select
              id="pasada-peluquero-select"
              value={peluqueroSeleccionadoId}
              disabled={Boolean(enviandoServicioId)}
              onChange={(e) => {
                setPeluqueroSeleccionadoId(e.target.value);
                setPendienteConfirmar(null);
                setErrorModal(null);
              }}
              className="ui-input py-2 text-xs sm:text-sm"
            >
              {peluquerosActivos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} {p.apellido}
                </option>
              ))}
            </select>
          </div>
        ) : profesionalSeleccionado ? (
          <p
            className="mt-3 text-xs font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Profesional:{' '}
            <strong style={{ color: 'var(--color-brand-text)' }}>
              {profesionalSeleccionado.nombre}{' '}
              {profesionalSeleccionado.apellido}
            </strong>
          </p>
        ) : null}

        <StatusNotice
          variant="error"
          message={errorModal}
          autoScroll={false}
          className="mt-4"
          onClose={() => setErrorModal(null)}
        />

        {pendienteConfirmar ? (
          <ClientePasadaAdvertenciaBox
            servicioNombre={pendienteConfirmar.servicioNombre}
            advertencias={pendienteConfirmar.advertencias}
            enviando={Boolean(enviandoServicioId)}
            onCancelar={() => setPendienteConfirmar(null)}
            onConfirmar={() =>
              void handleRegistrarServicio(
                pendienteConfirmar.servicioId,
                pendienteConfirmar.servicioNombre,
                true,
              )
            }
          />
        ) : serviciosDelProfesional.length === 0 ? (
          <div
            className="mt-4 rounded-xl border p-4 text-center text-xs"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text-muted)',
            }}
          >
            No hay servicios activos asignados a este profesional.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5">
            {serviciosDelProfesional.map((servicio) => {
              const cargandoEste = enviandoServicioId === servicio.id;
              return (
                <button
                  key={servicio.id}
                  type="button"
                  disabled={Boolean(enviandoServicioId)}
                  onClick={() =>
                    void handleRegistrarServicio(
                      servicio.id,
                      servicio.nombre,
                      false,
                    )
                  }
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition hover:opacity-90 disabled:opacity-55"
                  style={{
                    backgroundColor: 'var(--color-brand-bg)',
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text)',
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {servicio.nombre}
                    </p>
                    <p
                      className="text-xs font-medium"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      {cargandoEste
                        ? 'Registrando...'
                        : formatearDuracionMinutos(servicio.duracion_minutos)}
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--color-brand-surface)',
                      borderColor: 'var(--color-brand-border)',
                    }}
                  >
                    {formatearMonedaARS(servicio.precio_actual)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
