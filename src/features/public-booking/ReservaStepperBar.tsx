export type PasoReservaActivo = 1 | 2 | 3 | 4 | 5;

export interface ReservaStepperBarProps {
  pasoActual: Exclude<PasoReservaActivo, 5>;
  /**
   * `true` cuando el local tiene a lo sumo 1 peluquero activo (`total_peluqueros_activos <= 1`),
   * manteniendo siempre el stepper en 3 pasos (`1 Servicio`, `2 Fecha y hora`, `3 Tus datos`).
   * Cuando hay 2+ peluqueros activos en el local, se mantienen siempre los 4 pasos
   * (marcando `✓ Profesional` como resuelto automáticamente si solo 1 profesional hace ese servicio).
   */
  esLocalUnipersonal: boolean;
}

const DEFINICION_PASOS: ReadonlyArray<{
  numero: Exclude<PasoReservaActivo, 5>;
  etiqueta: string;
}> = [
  { numero: 1, etiqueta: 'Servicio' },
  { numero: 2, etiqueta: 'Profesional' },
  { numero: 3, etiqueta: 'Fecha y hora' },
  { numero: 4, etiqueta: 'Tus datos' },
];

export function ReservaStepperBar({
  pasoActual,
  esLocalUnipersonal,
}: ReservaStepperBarProps) {
  const pasosVisibles = esLocalUnipersonal
    ? DEFINICION_PASOS.filter((p) => p.numero !== 2)
    : DEFINICION_PASOS;

  return (
    <nav aria-label="Progreso de la reserva" className="ui-card p-3 sm:p-4">
      <ol
        className={`grid gap-2 sm:flex sm:items-center sm:justify-between ${
          esLocalUnipersonal ? 'grid-cols-3' : 'grid-cols-2'
        }`}
      >
        {pasosVisibles.map((paso, idx) => {
          const ordenVisible = idx + 1;
          const esActual = paso.numero === pasoActual;
          const esCompletado = paso.numero < pasoActual;

          return (
            <li
              key={paso.numero}
              aria-current={esActual ? 'step' : undefined}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold"
              style={
                esActual
                  ? {
                      backgroundColor:
                        'color-mix(in srgb, var(--color-brand-accent) 14%, var(--color-brand-surface))',
                      borderColor: 'var(--color-brand-accent)',
                      color: 'var(--color-brand-text)',
                    }
                  : esCompletado
                    ? {
                        backgroundColor: 'var(--color-brand-bg)',
                        borderColor: 'var(--color-brand-border)',
                        color: 'var(--color-brand-text)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        borderColor: 'var(--color-brand-border)',
                        color: 'var(--color-brand-text-muted)',
                      }
              }
            >
              <span
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                style={
                  esActual
                    ? {
                        backgroundColor: 'var(--color-brand-accent)',
                        color: 'var(--color-brand-accent-fg)',
                      }
                    : esCompletado
                      ? {
                          backgroundColor: 'var(--color-brand-primary)',
                          color: 'var(--color-brand-primary-fg)',
                        }
                      : {
                          backgroundColor: 'var(--color-brand-bg)',
                          color: 'var(--color-brand-text-muted)',
                        }
                }
              >
                {esCompletado ? '✓' : ordenVisible}
              </span>
              <span className="truncate">{paso.etiqueta}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
