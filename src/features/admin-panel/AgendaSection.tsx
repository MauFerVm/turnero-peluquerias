import { useEffect, useMemo, useState } from 'react';
import type {
  AgendaAdminData,
  TurnoAgendaAdminItem,
  VistaAgenda,
} from '../../../shared/schemas/agenda';
import type { UsuarioAutenticadoPublico } from '../../../shared/schemas/auth';
import { StatusNotice } from '../../components/StatusNotice';
import {
  formatearFechaHumanaArgentina,
  obtenerHoyCordobaFrontend,
  sumarDiasIso,
} from '../../lib/fechasCordoba';
import { AgendaToolbar } from './agenda/AgendaToolbar';
import { AgendaTurnoAcciones } from './agenda/AgendaTurnoAcciones';
import { AgendaTurnoCard } from './agenda/AgendaTurnoCard';
import {
  cambiarAusenciaTurnoApi,
  cancelarTurnoAgendaApi,
  fetchAgendaAdmin,
} from './agenda/agendaApi';
import { ClientePasadaModal } from './agenda/ClientePasadaModal';

export interface AgendaSectionProps {
  usuarioActual: UsuarioAutenticadoPublico;
}

interface GrupoDiaAgenda {
  fechaIso: string;
  turnos: TurnoAgendaAdminItem[];
}

interface AvisoOperacionAgenda {
  variant: 'error' | 'success';
  title?: string;
  message: string;
  seq: number;
}

function agruparTurnosPorDia(
  turnos: readonly TurnoAgendaAdminItem[],
): GrupoDiaAgenda[] {
  const mapa = new Map<string, TurnoAgendaAdminItem[]>();
  for (const turno of turnos) {
    const lista = mapa.get(turno.fecha_cordoba) ?? [];
    lista.push(turno);
    mapa.set(turno.fecha_cordoba, lista);
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fechaIso, items]) => ({ fechaIso, turnos: items }));
}

export function AgendaSection({ usuarioActual }: AgendaSectionProps) {
  const hoyInicial = useMemo(() => obtenerHoyCordobaFrontend(), []);
  const esAdmin = usuarioActual.rol === 'admin';

  const [vista, setVista] = useState<VistaAgenda>('dia');
  const [fechaPivote, setFechaPivote] = useState<string>(hoyInicial);
  const [peluqueroFiltroId, setPeluqueroFiltroId] = useState<string | null>(
    null,
  );
  const [refreshTick, setRefreshTick] = useState(0);

  const [agendaData, setAgendaData] = useState<AgendaAdminData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [avisoOperacion, setAvisoOperacion] =
    useState<AvisoOperacionAgenda | null>(null);
  const [procesandoTurnoId, setProcesandoTurnoId] = useState<string | null>(
    null,
  );
  const [modalPasadaAbierto, setModalPasadaAbierto] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true);
    setErrorCarga(null);

    const filtroEfectivo = esAdmin ? peluqueroFiltroId : usuarioActual.id;

    fetchAgendaAdmin({
      vista,
      fecha: fechaPivote,
      peluqueroId: filtroEfectivo,
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        setAgendaData(data);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setErrorCarga(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar la agenda de turnos.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCargando(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [esAdmin, fechaPivote, peluqueroFiltroId, refreshTick, usuarioActual.id, vista]);

  const hoyCordoba = agendaData?.hoy_cordoba ?? hoyInicial;
  const ahoraIso = agendaData?.ahora_iso ?? new Date().toISOString();
  const turnos = agendaData?.turnos ?? [];
  const gruposPorDia = useMemo(() => agruparTurnosPorDia(turnos), [turnos]);

  const mostrarProfesionalEnTarjeta = esAdmin && peluqueroFiltroId === null;

  function mostrarAvisoAgenda(
    variant: 'error' | 'success',
    message: string,
    title?: string,
  ) {
    setAvisoOperacion((prev) => ({
      variant,
      title,
      message,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }

  function handleDesplazarPeriodo(direccion: -1 | 1) {
    setAvisoOperacion(null);
    const saltoDias = vista === 'semana' ? 7 * direccion : direccion;
    setFechaPivote((prev) => sumarDiasIso(prev, saltoDias));
  }

  function handleIrAHoyVistaDia() {
    setAvisoOperacion(null);
    setVista('dia');
    setFechaPivote(hoyCordoba);
  }

  async function handleCambiarAusencia(
    turno: TurnoAgendaAdminItem,
    ausente: boolean,
  ): Promise<boolean> {
    setProcesandoTurnoId(turno.id);
    setAvisoOperacion(null);
    const res = await cambiarAusenciaTurnoApi(turno.id, ausente);
    setProcesandoTurnoId(null);

    if (!res.ok) {
      mostrarAvisoAgenda(
        'error',
        res.error,
        'No se pudo actualizar la asistencia',
      );
      return false;
    }

    mostrarAvisoAgenda(
      'success',
      ausente
        ? 'Turno marcado como ausente.'
        : 'Ausencia revertida a turno confirmado.',
    );
    setRefreshTick((prev) => prev + 1);
    return true;
  }

  async function handleCancelarTurno(
    turno: TurnoAgendaAdminItem,
    motivo: string | null,
  ): Promise<boolean> {
    setProcesandoTurnoId(turno.id);
    setAvisoOperacion(null);
    const res = await cancelarTurnoAgendaApi(turno.id, motivo);
    setProcesandoTurnoId(null);

    if (!res.ok) {
      mostrarAvisoAgenda(
        'error',
        res.error,
        turno.es_sin_reserva
          ? 'No se pudo anular el registro'
          : 'No se pudo cancelar el turno',
      );
      return false;
    }

    mostrarAvisoAgenda(
      'success',
      turno.es_sin_reserva
        ? 'Carga de cliente de pasada anulada.'
        : 'Turno cancelado por el local.',
    );
    setRefreshTick((prev) => prev + 1);
    return true;
  }

  function handlePasadaRegistrado(nuevoTurno: TurnoAgendaAdminItem) {
    setModalPasadaAbierto(false);
    mostrarAvisoAgenda(
      'success',
      `Cliente de pasada registrado: ${nuevoTurno.servicio.nombre} (${nuevoTurno.hora_inicio_cordoba}–${nuevoTurno.hora_fin_cordoba}).`,
    );
    setRefreshTick((prev) => prev + 1);
  }

  function renderTarjetaTurno(turno: TurnoAgendaAdminItem) {
    return (
      <AgendaTurnoCard
        key={turno.id}
        turno={turno}
        mostrarProfesional={mostrarProfesionalEnTarjeta}
        accionesSlot={
          <AgendaTurnoAcciones
            turno={turno}
            ahoraIso={ahoraIso}
            procesando={procesandoTurnoId === turno.id}
            onCambiarAusencia={handleCambiarAusencia}
            onCancelarTurno={handleCancelarTurno}
          />
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <StatusNotice
        variant={errorCarga ? 'error' : (avisoOperacion?.variant ?? 'error')}
        title={
          errorCarga ? 'No se pudo cargar la agenda' : avisoOperacion?.title
        }
        message={errorCarga ?? avisoOperacion?.message ?? null}
        triggerKey={avisoOperacion?.seq}
        onClose={() => {
          setErrorCarga(null);
          setAvisoOperacion(null);
        }}
      />

      <AgendaToolbar
        vista={vista}
        fechaPivote={fechaPivote}
        fechaDesde={agendaData?.fecha_desde ?? fechaPivote}
        fechaHasta={agendaData?.fecha_hasta ?? fechaPivote}
        hoyCordoba={hoyCordoba}
        esAdminVistaEquipo={esAdmin}
        peluqueros={agendaData?.peluqueros ?? []}
        peluqueroFiltroId={peluqueroFiltroId}
        totalTurnos={turnos.length}
        cargando={cargando}
        onCambiarVista={(nuevaVista) => {
          setAvisoOperacion(null);
          setVista(nuevaVista);
        }}
        onCambiarFecha={(nuevaFecha) => {
          setAvisoOperacion(null);
          setFechaPivote(nuevaFecha);
        }}
        onDesplazarPeriodo={handleDesplazarPeriodo}
        onIrAHoy={() => {
          setAvisoOperacion(null);
          setFechaPivote(hoyCordoba);
        }}
        onCambiarPeluquero={(nuevoId) => {
          setAvisoOperacion(null);
          setPeluqueroFiltroId(nuevoId);
        }}
        onRefrescar={() => {
          setAvisoOperacion(null);
          setRefreshTick((prev) => prev + 1);
        }}
        onAbrirModalPasada={() => {
          setAvisoOperacion(null);
          setModalPasadaAbierto(true);
        }}
        onIrAHoyVistaDia={handleIrAHoyVistaDia}
        deshabilitarPasada={!agendaData}
      />

      {cargando && !agendaData ? (
        <section className="ui-card p-8 text-center shadow-sm">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Consultando agenda de turnos...
          </p>
        </section>
      ) : !cargando && turnos.length === 0 && !errorCarga ? (
        <section className="ui-card p-8 text-center shadow-sm">
          <h2 className="text-base font-bold">
            Sin turnos registrados en este período
          </h2>
          <p
            className="mt-1.5 text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {vista === 'dia'
              ? 'No hay citas agendadas para la fecha seleccionada.'
              : 'No hay citas agendadas en esta semana.'}
          </p>
        </section>
      ) : vista === 'dia' ? (
        <div className="space-y-3">{turnos.map(renderTarjetaTurno)}</div>
      ) : (
        <div className="space-y-6">
          {gruposPorDia.map((grupo) => {
            const esHoyGrupo = grupo.fechaIso === hoyCordoba;
            return (
              <section key={grupo.fechaIso} className="space-y-3">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
                  style={{ borderColor: 'var(--color-brand-border)' }}
                >
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold sm:text-base">
                      {formatearFechaHumanaArgentina(grupo.fechaIso)}
                    </h2>
                    {esHoyGrupo && (
                      <span
                        className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                        style={{
                          backgroundColor: 'var(--color-brand-accent)',
                          color: 'var(--color-brand-accent-fg)',
                        }}
                      >
                        HOY
                      </span>
                    )}
                  </div>
                  <span
                    className="text-xs font-semibold"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    {grupo.turnos.length}{' '}
                    {grupo.turnos.length === 1 ? 'turno' : 'turnos'}
                  </span>
                </div>

                <div className="space-y-3">
                  {grupo.turnos.map(renderTarjetaTurno)}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <ClientePasadaModal
        abierto={modalPasadaAbierto}
        esAdmin={esAdmin}
        usuarioActualId={usuarioActual.id}
        peluqueroFiltroId={peluqueroFiltroId}
        peluquerosActivos={agendaData?.peluqueros_activos ?? []}
        serviciosPasada={agendaData?.servicios_pasada ?? []}
        onCerrar={() => setModalPasadaAbierto(false)}
        onRegistrado={handlePasadaRegistrado}
      />
    </div>
  );
}
