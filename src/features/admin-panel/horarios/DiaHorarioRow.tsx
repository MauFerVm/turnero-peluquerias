import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  horaAMinutos,
  NOMBRES_DIA_SEMANA,
} from '../../../../shared/schemas/horarios';
import { TimePopover24h } from './TimePopover24h';

export interface FranjaEditableDraft {
  uid: string;
  hora_inicio: string;
  hora_fin: string;
}

const NOMBRES_CORTOS_DIA: Record<DiaSemana, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  0: 'Dom',
};

export function serializarFranjasDia(
  franjas: ReadonlyArray<{ hora_inicio: string; hora_fin: string }>,
): string {
  return franjas.map((f) => `${f.hora_inicio}-${f.hora_fin}`).join(',');
}

export function validarConflictoDia(
  dia: DiaSemana,
  franjas: readonly FranjaEditableDraft[],
): string | null {
  for (const f of franjas) {
    if (horaAMinutos(f.hora_fin) <= horaAMinutos(f.hora_inicio)) {
      return `En ${NOMBRES_DIA_SEMANA[dia]}, la hora de cierre (${f.hora_fin}) debe ser posterior a la de apertura (${f.hora_inicio}).`;
    }
  }
  const ordenadas = [...franjas].sort(
    (a, b) => horaAMinutos(a.hora_inicio) - horaAMinutos(b.hora_inicio),
  );
  for (let i = 1; i < ordenadas.length; i += 1) {
    const previa = ordenadas[i - 1]!;
    const actual = ordenadas[i]!;
    if (horaAMinutos(actual.hora_inicio) < horaAMinutos(previa.hora_fin)) {
      return `Las franjas del ${NOMBRES_DIA_SEMANA[dia]} se solapan entre sí (${previa.hora_inicio}–${previa.hora_fin} y ${actual.hora_inicio}–${actual.hora_fin}).`;
    }
  }
  return null;
}

function resumirFranjasDia(franjas: readonly FranjaEditableDraft[]): string {
  if (franjas.length === 0) {
    return 'Cerrado';
  }
  return franjas.map((f) => `${f.hora_inicio}–${f.hora_fin}`).join(' · ');
}

function esFranjaConConflicto(
  franja: FranjaEditableDraft,
  todasDelDia: readonly FranjaEditableDraft[],
): boolean {
  const inicio = horaAMinutos(franja.hora_inicio);
  const fin = horaAMinutos(franja.hora_fin);
  if (fin <= inicio) {
    return true;
  }

  return todasDelDia.some((otra) => {
    if (otra.uid === franja.uid) {
      return false;
    }
    const otraInicio = horaAMinutos(otra.hora_inicio);
    const otraFin = horaAMinutos(otra.hora_fin);
    if (otraFin <= otraInicio) {
      return false;
    }
    return inicio < otraFin && otraInicio < fin;
  });
}

export interface DiaHorarioRowProps {
  dia: DiaSemana;
  franjas: FranjaEditableDraft[];
  expandido: boolean;
  tieneConflicto: boolean;
  diasCoincidentes: ReadonlySet<DiaSemana>;
  disabled?: boolean;
  onExpandir: (dia: DiaSemana) => void;
  onContraer: () => void;
  onAbrirDia: (dia: DiaSemana) => void;
  onCerrarDia: (dia: DiaSemana) => void;
  onAgregarFranja: (dia: DiaSemana) => void;
  onQuitarFranja: (dia: DiaSemana, uid: string) => void;
  onCambiarHora: (
    dia: DiaSemana,
    uid: string,
    campo: 'hora_inicio' | 'hora_fin',
    valor: string,
  ) => void;
  onCopiarADia: (diaOrigen: DiaSemana, diaDestino: DiaSemana) => void;
}

export function DiaHorarioRow({
  dia,
  franjas,
  expandido,
  tieneConflicto,
  diasCoincidentes,
  disabled = false,
  onExpandir,
  onContraer,
  onAbrirDia,
  onCerrarDia,
  onAgregarFranja,
  onQuitarFranja,
  onCambiarHora,
  onCopiarADia,
}: DiaHorarioRowProps) {
  const abierto = franjas.length > 0;
  const mostrarExpandido = abierto && expandido;
  const nombreDia = NOMBRES_DIA_SEMANA[dia];
  const otrosDias = DIAS_SEMANA_ORDEN_UI.filter((d) => d !== dia);

  if (!mostrarExpandido) {
    return (
      <article
        onClick={abierto && !disabled ? () => onExpandir(dia) : undefined}
        className={`ui-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-sm transition ${
          abierto && !disabled ? 'cursor-pointer hover:opacity-95' : ''
        }`}
        style={
          tieneConflicto
            ? { borderColor: 'var(--status-error-border)' }
            : undefined
        }
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="w-24 text-sm font-bold tracking-tight sm:text-base">
            {nombreDia}
          </h3>
          <span
            className={`text-xs sm:text-sm ${
              abierto ? 'font-mono font-medium' : 'font-medium'
            }`}
            style={{
              color: abierto
                ? 'var(--color-brand-text)'
                : 'var(--color-brand-text-muted)',
            }}
          >
            {resumirFranjasDia(franjas)}
          </span>

          {tieneConflicto && (
            <span
              className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                borderColor: 'var(--status-error-border)',
                color: 'var(--status-error-text)',
              }}
            >
              Conflicto
            </span>
          )}
        </div>

        <div>
          {abierto ? (
            <button
              type="button"
              disabled={disabled}
              onClick={(event) => {
                event.stopPropagation();
                onExpandir(dia);
              }}
              className="ui-btn-secondary px-3 py-1.5 text-xs"
            >
              Editar
            </button>
          ) : (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onAbrirDia(dia)}
              className="ui-btn-secondary px-3 py-1.5 text-xs"
            >
              + Abrir {nombreDia.toLowerCase()}
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <article
      className="ui-card p-4 shadow-sm sm:p-5"
      style={
        tieneConflicto
          ? { borderColor: 'var(--status-error-border)' }
          : undefined
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base font-bold tracking-tight">{nombreDia}</h3>
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--status-success-bg)',
              borderColor: 'var(--status-success-border)',
              color: 'var(--status-success-text)',
            }}
          >
            {franjas.length === 1
              ? 'Horario corrido'
              : `${franjas.length} franjas`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex flex-wrap items-center gap-1">
            <span
              className="mr-0.5 text-[11px] font-semibold"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Copiar a:
            </span>
            {otrosDias.map((destino) => {
              const coincide = diasCoincidentes.has(destino);
              return (
                <button
                  key={destino}
                  type="button"
                  disabled={disabled}
                  title={`Copiar horario de ${nombreDia} a ${NOMBRES_DIA_SEMANA[destino]}`}
                  onClick={() => onCopiarADia(dia, destino)}
                  className="cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-semibold transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
                  style={
                    coincide
                      ? {
                          backgroundColor: 'var(--color-brand-bg)',
                          borderColor: 'var(--color-brand-accent)',
                          color: 'var(--color-brand-text)',
                        }
                      : {
                          backgroundColor: 'var(--color-brand-bg)',
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text)',
                        }
                  }
                >
                  {NOMBRES_CORTOS_DIA[destino]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={disabled || franjas.length >= 4}
              onClick={() => onAgregarFranja(dia)}
              className="ui-btn-secondary px-2.5 py-1 text-xs"
            >
              + Agregar franja
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onCerrarDia(dia)}
              className="ui-btn-secondary px-2.5 py-1 text-xs"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Marcar cerrado
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={onContraer}
              className="ui-btn-secondary px-2.5 py-1 text-xs"
            >
              Contraer
            </button>
          </div>
        </div>
      </div>

      <div
        className="mt-3.5 space-y-2.5 border-t pt-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        {franjas.map((franja, idx) => {
          const conflicto = esFranjaConConflicto(franja, franjas);

          return (
            <div
              key={franja.uid}
              className="flex flex-wrap items-center gap-2 sm:gap-2.5"
            >
              <label
                htmlFor={`inicio-${franja.uid}`}
                className="text-xs font-semibold"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                De
              </label>
              <div className="-mt-1 w-[6.5rem] sm:w-28">
                <TimePopover24h
                  id={`inicio-${franja.uid}`}
                  value={franja.hora_inicio}
                  disabled={disabled}
                  alignMobile="left"
                  onChange={(nuevoValor) =>
                    onCambiarHora(dia, franja.uid, 'hora_inicio', nuevoValor)
                  }
                />
              </div>

              <label
                htmlFor={`fin-${franja.uid}`}
                className="text-xs font-semibold"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                a
              </label>
              <div className="-mt-1 w-[6.5rem] sm:w-28">
                <TimePopover24h
                  id={`fin-${franja.uid}`}
                  value={franja.hora_fin}
                  disabled={disabled}
                  alignMobile="right"
                  onChange={(nuevoValor) =>
                    onCambiarHora(dia, franja.uid, 'hora_fin', nuevoValor)
                  }
                />
              </div>

              <button
                type="button"
                disabled={disabled}
                onClick={() => onQuitarFranja(dia, franja.uid)}
                className="ui-btn-secondary px-2.5 py-1.5 text-xs"
                aria-label={`Quitar franja ${idx + 1} del ${nombreDia}`}
              >
                Quitar
              </button>

              {conflicto && (
                <span
                  className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--status-error-bg)',
                    borderColor: 'var(--status-error-border)',
                    color: 'var(--status-error-text)',
                  }}
                >
                  Horario en conflicto
                </span>
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}
