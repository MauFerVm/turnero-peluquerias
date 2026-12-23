import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  NOMBRES_DIA_SEMANA,
} from '../../../../shared/schemas/horarios';
import {
  esFranjaConConflicto,
  type FranjaEditableDraft,
  resumirFranjasDia,
} from './horariosDraft';
import { TimePopover24h } from './TimePopover24h';

const NOMBRES_CORTOS_DIA: Record<DiaSemana, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  0: 'Dom',
};
export interface DiaHorarioRowProps {
  dia: DiaSemana;
  franjas: FranjaEditableDraft[];
  expandido: boolean;
  tieneConflicto: boolean;
  diasCoincidentes: ReadonlySet<DiaSemana>;
  /** Rango permitido del local para este día (solo en la vista por profesional). */
  rangoLocalTexto?: string | null;
  /** Si el local está cerrado ese día no se puede abrir el día del profesional. */
  localCerrado?: boolean;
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
  rangoLocalTexto = null,
  localCerrado = false,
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

          {rangoLocalTexto && (
            <span
              className="basis-full text-[11px] sm:basis-auto"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Local: {rangoLocalTexto}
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
              disabled={disabled || localCerrado}
              title={localCerrado ? 'El local está cerrado este día' : undefined}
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
        {rangoLocalTexto && (
          <p
            className="text-[11px] font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Horario permitido del local: {rangoLocalTexto}
          </p>
        )}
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
