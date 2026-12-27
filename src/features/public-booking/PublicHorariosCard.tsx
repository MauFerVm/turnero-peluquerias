import { useMemo } from 'react';
import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  NOMBRES_DIA_SEMANA,
} from '../../../shared/schemas/horarios';
import type { HorarioPublicoNegocioItem } from '../../../shared/schemas/negocio';

function obtenerDiaSemanaHoyCordoba(): DiaSemana {
  try {
    const fechaIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Cordoba',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const [y, m, d] = fechaIso.split('-').map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!, 12, 0, 0)).getUTCDay() as DiaSemana;
  } catch {
    return new Date().getDay() as DiaSemana;
  }
}

interface GrupoHorarioConsecutivo {
  firma: string;
  dias: DiaSemana[];
  abierto: boolean;
  franjasTexto: string[];
}

function agruparDiasConsecutivos(
  horarios: readonly HorarioPublicoNegocioItem[],
): GrupoHorarioConsecutivo[] {
  const porDia: Record<DiaSemana, HorarioPublicoNegocioItem[]> = {
    0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [],
  };
  for (const h of horarios) {
    porDia[h.dia_semana]?.push(h);
  }

  const grupos: GrupoHorarioConsecutivo[] = [];
  for (const dia of DIAS_SEMANA_ORDEN_UI) {
    const ordenadas = [...porDia[dia]].sort((a, b) =>
      a.hora_inicio.localeCompare(b.hora_inicio),
    );
    const franjasTexto = ordenadas.map((f) => `${f.hora_inicio}–${f.hora_fin}`);
    const firma = franjasTexto.length > 0 ? franjasTexto.join('|') : 'CERRADO';

    const anterior = grupos[grupos.length - 1];
    if (anterior && anterior.firma === firma) {
      anterior.dias.push(dia);
    } else {
      grupos.push({
        firma,
        dias: [dia],
        abierto: franjasTexto.length > 0,
        franjasTexto,
      });
    }
  }
  return grupos;
}

export interface PublicHorariosCardProps {
  horarios: readonly HorarioPublicoNegocioItem[];
  margenCancelacionHoras?: number;
}

export function PublicHorariosCard({
  horarios,
  margenCancelacionHoras = 0,
}: PublicHorariosCardProps) {
  const diaHoy = useMemo(() => obtenerDiaSemanaHoyCordoba(), []);
  const grupos = useMemo(() => agruparDiasConsecutivos(horarios), [horarios]);

  return (
    <section
      aria-label="Horarios de atención"
      className="ui-card flex flex-col justify-between gap-4 p-5 shadow-sm"
    >
      <div>
        <div
          className="flex items-center justify-between gap-2 border-b pb-3"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
        <h2 className="text-base font-bold tracking-tight sm:text-lg">
          Horarios de atención
        </h2>
        <span
          className="text-[11px] font-semibold uppercase tracking-wide"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Hora Argentina
        </span>
      </div>

      {horarios.length === 0 ? (
        <p className="py-5 text-sm" style={{ color: 'var(--color-brand-text-muted)' }}>
          Consultanos por nuestros canales de contacto los horarios disponibles de
          esta semana.
        </p>
      ) : (
        <div className="mt-3.5 space-y-2">
          {grupos.map((grupo) => {
            const incluyeHoy = grupo.dias.includes(diaHoy);
            const esGrupoMultiple = grupo.dias.length > 1;

            return (
              <div
                key={grupo.dias.join('-')}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-3 rounded-xl border px-3.5 py-2.5"
                style={{
                  backgroundColor: incluyeHoy ? 'var(--color-brand-bg)' : 'transparent',
                  borderColor: incluyeHoy
                    ? 'var(--color-brand-accent)'
                    : 'var(--color-brand-border)',
                }}
              >
                <div className="flex flex-col justify-center space-y-1.5">
                  {grupo.dias.map((dia) => {
                    const esHoy = dia === diaHoy;
                    return (
                      <div key={dia} className="flex items-center gap-2 text-sm">
                        <span className={esHoy ? 'font-bold' : 'font-semibold'}>
                          {NOMBRES_DIA_SEMANA[dia]}
                        </span>
                        {esHoy && (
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
                    );
                  })}
                </div>

                <div
                  className={`flex items-center justify-end text-right ${
                    esGrupoMultiple ? 'border-l pl-3.5' : 'pl-2'
                  }`}
                  style={
                    esGrupoMultiple
                      ? { borderColor: 'var(--color-brand-border)' }
                      : undefined
                  }
                >
                  {grupo.abierto ? (
                    <div className="flex flex-col items-end gap-0.5 font-mono text-sm font-bold sm:text-base">
                      {grupo.franjasTexto.map((tramo) => (
                        <span key={tramo}>{tramo}</span>
                      ))}
                    </div>
                  ) : (
                    <span
                      className="text-sm font-semibold sm:text-base"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      Cerrado
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      {margenCancelacionHoras > 0 && (
        <p
          className="border-t pt-3 text-xs leading-relaxed"
          style={{
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text-muted)',
          }}
        >
          ¿Te surgió un imprevisto? Podés cancelar o reprogramar tu turno hasta{' '}
          <strong>{margenCancelacionHoras} h</strong> antes.
        </p>
      )}
    </section>
  );
}
