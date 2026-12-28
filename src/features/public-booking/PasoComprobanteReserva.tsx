import { type MouseEvent, useState } from 'react';
import type { NegocioPublicoItem } from '../../../shared/schemas/negocio';
import type { TurnoPublicoConfirmadoItem } from '../../../shared/schemas/turnosPublicos';
import { formatearFechaHumanaArgentina } from '../../lib/fechasCordoba';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../lib/moneda';
import { navigate } from '../../lib/router';
import { esUrlHttpSegura } from './PublicInfoCards';

export interface PasoComprobanteReservaProps {
  turno: TurnoPublicoConfirmadoItem;
  negocio: NegocioPublicoItem;
  onVolverInicio: () => void;
  onReservarOtroTurno: () => void;
}

export function PasoComprobanteReserva({
  turno,
  negocio,
  onVolverInicio,
  onReservarOtroTurno,
}: PasoComprobanteReservaProps) {
  const [copiado, setCopiado] = useState(false);

  const urlAutogestionCompleta =
    typeof window !== 'undefined'
      ? `${window.location.origin}${turno.ruta_autogestion}`
      : turno.ruta_autogestion;

  const mapsUrl = esUrlHttpSegura(negocio.url_google_maps);
  const direccionTexto = negocio.direccion?.trim() || null;

  async function handleCopiarEnlace() {
    try {
      await navigator.clipboard.writeText(urlAutogestionCompleta);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 3000);
    } catch {
      setCopiado(false);
    }
  }

  function handleAbrirAutogestion(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    navigate(turno.ruta_autogestion);
  }

  return (
    <section className="ui-card space-y-5 p-5 shadow-sm sm:p-7">
      {/* Encabezado de confirmación */}
      <div
        role="status"
        className="ui-alert-success flex flex-col items-center p-5 text-center"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border text-lg font-bold"
          style={{ borderColor: 'var(--status-success-border)' }}
        >
          ✓
        </span>
        <h2 className="mt-2.5 text-lg font-bold tracking-tight sm:text-xl">
          ¡Tu reserva está confirmada!
        </h2>
        <p className="mt-1 text-xs sm:text-sm">
          Te esperamos en <strong>{negocio.nombre_comercial}</strong>. Guardá
          los datos y el enlace de autogestión de tu turno.
        </p>
      </div>

      {/* Detalle completo del turno */}
      <div
        className="grid grid-cols-1 gap-4 rounded-2xl border p-4 sm:grid-cols-2 sm:p-5"
        style={{
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div>
          <span className="ui-label">Servicio</span>
          <p className="mt-0.5 text-sm font-bold sm:text-base">
            {turno.servicio.nombre}
          </p>
          <p
            className="text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Duración:{' '}
            {formatearDuracionMinutos(turno.duracion_minutos_historica)}
          </p>
        </div>

        <div>
          <span className="ui-label">Profesional asignado</span>
          <p className="mt-0.5 text-sm font-bold sm:text-base">
            {turno.peluquero.nombre} {turno.peluquero.apellido}
          </p>
        </div>

        <div>
          <span className="ui-label">Fecha y horario</span>
          <p className="mt-0.5 text-sm font-bold sm:text-base">
            {formatearFechaHumanaArgentina(turno.fecha)}
          </p>
          <p
            className="font-mono text-xs font-semibold sm:text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {turno.hora_inicio} a {turno.hora_fin} hs (Hora Argentina)
          </p>
        </div>

        <div>
          <span className="ui-label">Precio congelado</span>
          <p className="mt-0.5 font-mono text-base font-bold sm:text-lg">
            {formatearMonedaARS(turno.precio_historico)}
          </p>
        </div>

        <div>
          <span className="ui-label">Cliente</span>
          <p className="mt-0.5 text-sm font-semibold">
            {turno.cliente.nombre} {turno.cliente.apellido}
          </p>
          <p
            className="break-all text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {turno.cliente.correo} · {turno.cliente.celular}
          </p>
        </div>

        {(direccionTexto || mapsUrl) && (
          <div>
            <span className="ui-label">Dirección del local</span>
            {direccionTexto && (
              <p className="mt-0.5 text-sm font-semibold">{direccionTexto}</p>
            )}
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-xs font-semibold underline underline-offset-2"
                style={{ color: 'var(--color-brand-accent)' }}
              >
                Ver ubicación en Google Maps ↗
              </a>
            )}
          </div>
        )}
      </div>

      {/* Bloque de enlace de autogestión por token */}
      <div
        className="space-y-2.5 rounded-2xl border p-4"
        style={{
          backgroundColor: 'var(--color-brand-surface)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="ui-label">Enlace personal de autogestión</span>
          <span
            className="font-mono text-[11px]"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Código: {turno.token_autogestion.slice(0, 8)}
          </span>
        </div>

        <p
          className="text-xs leading-relaxed"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Con este enlace único podés consultar, reprogramar o cancelar tu
          reserva sin crear usuario ni contraseña:
        </p>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <a
            href={turno.ruta_autogestion}
            onClick={handleAbrirAutogestion}
            className="min-w-0 flex-1 truncate rounded-xl border px-3 py-2 font-mono text-xs underline underline-offset-2"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
              color: 'var(--color-brand-text)',
            }}
          >
            {urlAutogestionCompleta}
          </a>

          <button
            type="button"
            onClick={() => void handleCopiarEnlace()}
            className="ui-btn-secondary shrink-0 py-2 text-xs"
          >
            {copiado ? '¡Enlace copiado!' : 'Copiar enlace'}
          </button>
        </div>

        <p
          className="border-t pt-2.5 text-xs leading-relaxed"
          style={{
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text-muted)',
          }}
        >
          {turno.margen_cancelacion_horas > 0 ? (
            <>
              ¿Te surgió un imprevisto? Podés cancelar o reprogramar tu turno
              hasta <strong>{turno.margen_cancelacion_horas} h</strong> antes
              del horario reservado.
            </>
          ) : (
            <>
              ¿Te surgió un imprevisto? Podés cancelar o reprogramar tu turno
              desde tu enlace personal de autogestión.
            </>
          )}
        </p>
      </div>

      {/* Acciones finales */}
      <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={onReservarOtroTurno}
          className="ui-btn-secondary w-full sm:w-auto"
        >
          Reservar otro turno
        </button>

        <button
          type="button"
          onClick={onVolverInicio}
          className="ui-btn-primary w-full py-3 text-sm font-bold sm:w-auto sm:px-8"
        >
          Volver al inicio
        </button>
      </div>
    </section>
  );
}
