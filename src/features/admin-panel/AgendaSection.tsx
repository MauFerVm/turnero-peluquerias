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
import { AgendaTurnoCard } from './agenda/AgendaTurnoCard';
import { fetchAgendaAdmin } from './agenda/agendaApi';

export interface AgendaSectionProps {
  usuarioActual: UsuarioAutenticadoPublico;
  /** Cuando es `true` (ej. `/panel/mi-agenda` para admin mixto), fija la consulta al propio usuario. */
  soloAgendaPropia?: boolean;
}

interface GrupoDiaAgenda {
  fechaIso: string;
  turnos: TurnoAgendaAdminItem[];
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

export function AgendaSection({
  usuarioActual,
  soloAgendaPropia = false,
}: AgendaSectionProps) {
  const hoyInicial = useMemo(() => obtenerHoyCordobaFrontend(), []);
  const esAdminVistaEquipo =
    usuarioActual.rol === 'admin' && !soloAgendaPropia;

  const [vista, setVista] = useState<VistaAgenda>('dia');
  const [fechaPivote, setFechaPivote] = useState<string>(hoyInicial);
  const [peluqueroFiltroId, setPeluqueroFiltroId] = useState<string | null>(
    soloAgendaPropia ? usuarioActual.id : null,
  );
  const [refreshTick, setRefreshTick] = useState(0);

  const [agendaData, setAgendaData] = useState<AgendaAdminData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setCargando(true);
    setErrorCarga(null);

    const filtroEfectivo = esAdminVistaEquipo
      ? peluqueroFiltroId
      : usuarioActual.id;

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
  }, [
    esAdminVistaEquipo,
    fechaPivote,
    peluqueroFiltroId,
    refreshTick,
    usuarioActual.id,
    vista,
  ]);

  const hoyCordoba = agendaData?.hoy_cordoba ?? hoyInicial;
  const turnos = agendaData?.turnos ?? [];
  const gruposPorDia = useMemo(() => agruparTurnosPorDia(turnos), [turnos]);

  const mostrarProfesionalEnTarjeta =
    esAdminVistaEquipo && peluqueroFiltroId === null;

  function handleDesplazarPeriodo(direccion: -1 | 1) {
    const saltoDias = vista === 'semana' ? 7 * direccion : direccion;
    setFechaPivote((prev) => sumarDiasIso(prev, saltoDias));
  }

  return (
    <div className="space-y-5">
      <StatusNotice
        variant="error"
        title="No se pudo cargar la agenda"
        message={errorCarga}
        onClose={() => setErrorCarga(null)}
      />

      <AgendaToolbar
        vista={vista}
        fechaPivote={fechaPivote}
        fechaDesde={agendaData?.fecha_desde ?? fechaPivote}
        fechaHasta={agendaData?.fecha_hasta ?? fechaPivote}
        hoyCordoba={hoyCordoba}
        esAdminVistaEquipo={esAdminVistaEquipo}
        peluqueros={agendaData?.peluqueros ?? []}
        peluqueroFiltroId={peluqueroFiltroId}
        totalTurnos={turnos.length}
        cargando={cargando}
        onCambiarVista={setVista}
        onCambiarFecha={setFechaPivote}
        onDesplazarPeriodo={handleDesplazarPeriodo}
        onIrAHoy={() => setFechaPivote(hoyCordoba)}
        onCambiarPeluquero={setPeluqueroFiltroId}
        onRefrescar={() => setRefreshTick((prev) => prev + 1)}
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
        <div className="space-y-3">
          {turnos.map((turno) => (
            <AgendaTurnoCard
              key={turno.id}
              turno={turno}
              mostrarProfesional={mostrarProfesionalEnTarjeta}
            />
          ))}
        </div>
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
                  {grupo.turnos.map((turno) => (
                    <AgendaTurnoCard
                      key={turno.id}
                      turno={turno}
                      mostrarProfesional={mostrarProfesionalEnTarjeta}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
