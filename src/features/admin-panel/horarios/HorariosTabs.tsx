import type { PeluqueroActivoResumen } from '../../../../shared/schemas/horarios';

export const PESTANA_LOCAL = 'local' as const;
export type PestanaHorarios = typeof PESTANA_LOCAL | string;

export interface HorariosTabsProps {
  peluqueros: readonly PeluqueroActivoResumen[];
  activa: PestanaHorarios;
  onSeleccionar: (pestana: PestanaHorarios) => void;
}

export function HorariosTabs({ peluqueros, activa, onSeleccionar }: HorariosTabsProps) {
  const pestanas: Array<{ id: PestanaHorarios; label: string }> = [
    { id: PESTANA_LOCAL, label: 'Horario del local' },
    ...peluqueros.map((p) => ({
      id: p.id,
      label: `${p.nombre} ${p.apellido}`.trim(),
    })),
  ];

  return (
    <div
      role="tablist"
      aria-label="Horarios por local y por profesional"
      className="flex gap-1.5 overflow-x-auto pb-1"
    >
      {pestanas.map((pestana) => {
        const esActiva = pestana.id === activa;
        return (
          <button
            key={pestana.id}
            type="button"
            role="tab"
            aria-selected={esActiva}
            onClick={() => onSeleccionar(pestana.id)}
            className="shrink-0 cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:opacity-90 sm:text-sm"
            style={
              esActiva
                ? {
                    backgroundColor: 'var(--color-brand-primary)',
                    borderColor: 'var(--color-brand-primary)',
                    color: 'var(--color-brand-primary-fg)',
                  }
                : {
                    backgroundColor: 'var(--color-brand-surface)',
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text)',
                  }
            }
          >
            {pestana.label}
          </button>
        );
      })}
    </div>
  );
}
