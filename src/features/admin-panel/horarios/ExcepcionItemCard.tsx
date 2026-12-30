import type { CSSProperties } from 'react';
import type { ExcepcionAgendaItem } from '../../../../shared/schemas/excepciones';
import { describirRangoFechasAr } from './excepcionesApi';

const BADGE_GLOBAL_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-accent)',
  borderColor: 'var(--color-brand-accent)',
  color: 'var(--color-brand-accent-fg)',
};

const BADGE_NEUTRO_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-surface)',
  borderColor: 'var(--color-brand-border)',
  color: 'var(--color-brand-text)',
};

const BADGE_DIA_COMPLETO_STYLE: CSSProperties = {
  backgroundColor: 'var(--status-warning-bg)',
  borderColor: 'var(--status-warning-border)',
  color: 'var(--status-warning-text)',
};

export interface ExcepcionItemCardProps {
  item: ExcepcionAgendaItem;
  esSoloInformativa: boolean;
  pidiendoConfirmar: boolean;
  eliminandoEsta: boolean;
  bloqueoEliminacion: boolean;
  onPedirConfirmar: (id: string | null) => void;
  onConfirmarLevantar: (id: string) => void;
}

export function ExcepcionItemCard({
  item,
  esSoloInformativa,
  pidiendoConfirmar,
  eliminandoEsta,
  bloqueoEliminacion,
  onPedirConfirmar,
  onConfirmarLevantar,
}: ExcepcionItemCardProps) {
  const etiquetaAlcance = item.es_global
    ? 'Todo el local'
    : item.peluquero
      ? `${item.peluquero.nombre} ${item.peluquero.apellido}`.trim()
      : 'Profesional';

  return (
    <article
      className="flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
      style={{
        backgroundColor: 'var(--color-brand-bg)',
        borderColor: 'var(--color-brand-border)',
      }}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
            style={item.es_global ? BADGE_GLOBAL_STYLE : BADGE_NEUTRO_STYLE}
          >
            {etiquetaAlcance}
          </span>

          <span className="text-sm font-bold">
            {describirRangoFechasAr(item.fecha_inicio, item.fecha_fin)}
          </span>

          <span
            className="inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={
              item.es_dia_completo
                ? BADGE_DIA_COMPLETO_STYLE
                : BADGE_NEUTRO_STYLE
            }
          >
            {item.es_dia_completo
              ? 'Día completo'
              : `${item.hora_inicio}–${item.hora_fin}`}
          </span>
        </div>

        {item.motivo && (
          <p
            className="text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Motivo: {item.motivo}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {esSoloInformativa ? (
          <span
            className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: 'var(--color-brand-surface)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text-muted)',
            }}
          >
            Cierre general
          </span>
        ) : pidiendoConfirmar ? (
          <>
            <button
              type="button"
              disabled={eliminandoEsta}
              onClick={() => onConfirmarLevantar(item.id)}
              className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-90 disabled:opacity-60"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                borderColor: 'var(--status-error-border)',
                color: 'var(--status-error-text)',
              }}
            >
              {eliminandoEsta ? 'Levantando...' : 'Confirmar baja'}
            </button>
            <button
              type="button"
              disabled={eliminandoEsta}
              onClick={() => onPedirConfirmar(null)}
              className="ui-btn-secondary px-2.5 py-1.5 text-xs"
            >
              Cancelar
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={bloqueoEliminacion}
            onClick={() => onPedirConfirmar(item.id)}
            className="ui-btn-secondary px-3 py-1.5 text-xs"
          >
            Levantar
          </button>
        )}
      </div>
    </article>
  );
}
