import { useState } from 'react';
import { normalizarCelularArgentina } from '../../../shared/schemas/negocio';
import type {
  MotivoRestriccionAutogestion,
  TurnoAutogestionItem,
} from '../../../shared/schemas/turnosAutogestion';
import { formatearFechaHumanaArgentina } from '../../lib/fechasCordoba';

export function construirUrlWhatsappAutogestion(
  whatsappRaw: string | null | undefined,
  mensaje: string,
): string | null {
  if (!whatsappRaw) return null;
  const digitos = normalizarCelularArgentina(whatsappRaw);
  if (digitos.length < 8) return null;
  return `https://wa.me/549${digitos}?text=${encodeURIComponent(mensaje.trim())}`;
}

export function describirMotivoRestriccion(
  motivo: MotivoRestriccionAutogestion,
  margenHoras: number,
): string {
  switch (motivo) {
    case 'MARGEN_CANCELACION_VENCIDO':
      return `Ya pasó el plazo permitido de ${margenHoras} h de anticipación para gestionar este turno online.`;
    case 'TURNO_YA_INICIADO':
      return 'El horario de este turno ya comenzó o finalizó, por lo que no admite cambios online.';
    case 'MAX_REPROGRAMACIONES_ALCANZADO':
      return 'Alcanzaste el límite máximo de reprogramaciones online para este turno.';
    case 'NEGOCIO_PAUSADO':
      return 'Las reprogramaciones online están temporalmente pausadas.';
  }
}

export interface AutogestionEnlaceExpiradoCardProps {
  nombreLocal: string;
  whatsappNegocio: string | null;
  onVolverInicio: () => void;
}

export function AutogestionEnlaceExpiradoCard({
  nombreLocal,
  whatsappNegocio,
  onVolverInicio,
}: AutogestionEnlaceExpiradoCardProps) {
  const whatsappUrl = construirUrlWhatsappAutogestion(
    whatsappNegocio,
    `Hola! Intenté abrir el enlace de mi turno en ${nombreLocal} y figura expirado. ¿Podrían ayudarme a verificarlo?`,
  );

  return (
    <section className="ui-card space-y-4 p-6 text-center shadow-sm sm:p-8">
      <div
        aria-hidden="true"
        className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full border text-lg font-bold"
        style={{
          backgroundColor: 'var(--status-warning-bg)',
          borderColor: 'var(--status-warning-border)',
          color: 'var(--status-warning-text)',
        }}
      >
        !
      </div>

      <div className="space-y-2">
        <h2 className="text-lg font-bold tracking-tight sm:text-xl">
          Enlace expirado o no vigente
        </h2>
        <p
          className="mx-auto max-w-lg text-sm leading-relaxed"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Este enlace de autogestión ya no está activo. Es posible que el turno
          haya sido cancelado, que lo hayas reprogramado —revisá el último
          correo recibido, ya que cada reprogramación genera un enlace nuevo— o
          que la fecha y hora de la cita ya hayan pasado.
        </p>
      </div>

      <div className="flex flex-col items-center justify-center gap-2.5 pt-2 sm:flex-row">
        <button
          type="button"
          onClick={onVolverInicio}
          className="ui-btn-primary w-full sm:w-auto"
        >
          Volver al inicio
        </button>

        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-90 sm:w-auto"
            style={{
              backgroundColor: 'var(--status-success-bg)',
              borderColor: 'var(--status-success-border)',
              color: 'var(--status-success-text)',
            }}
          >
            Consultar por WhatsApp ↗
          </a>
        )}
      </div>
    </section>
  );
}

export interface AutogestionTurnoCanceladoCardProps {
  turno: TurnoAutogestionItem;
  nombreLocal: string;
  negocioPausado: boolean;
  onSacarNuevoTurno: () => void;
  onVolverInicio: () => void;
}

export function AutogestionTurnoCanceladoCard({
  turno,
  nombreLocal,
  negocioPausado,
  onSacarNuevoTurno,
  onVolverInicio,
}: AutogestionTurnoCanceladoCardProps) {
  return (
    <section className="ui-card space-y-5 p-6 text-center shadow-sm sm:p-8">
      <div
        role="status"
        className="ui-alert-success flex flex-col items-center p-5"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border text-lg font-bold"
          style={{ borderColor: 'var(--status-success-border)' }}
        >
          ✓
        </span>
        <h2 className="mt-2.5 text-lg font-bold tracking-tight sm:text-xl">
          Turno cancelado
        </h2>
        <p className="mt-1 text-xs sm:text-sm">
          Liberamos tu horario en <strong>{nombreLocal}</strong>. Este enlace de
          autogestión quedó cerrado.
        </p>
      </div>

      <div
        className="rounded-2xl border p-4 text-left text-sm"
        style={{
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <span className="ui-label">Cita cancelada</span>
        <p className="mt-1 font-bold">{turno.servicio.nombre}</p>
        <p
          className="mt-0.5 text-xs sm:text-sm"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          {formatearFechaHumanaArgentina(turno.fecha)} · {turno.hora_inicio} a{' '}
          {turno.hora_fin} hs · {turno.peluquero.nombre}{' '}
          {turno.peluquero.apellido}
        </p>
      </div>

      <div className="flex flex-col-reverse items-center justify-center gap-2.5 pt-1 sm:flex-row">
        <button
          type="button"
          onClick={onVolverInicio}
          className={
            negocioPausado
              ? 'ui-btn-primary w-full sm:w-auto'
              : 'ui-btn-secondary w-full sm:w-auto'
          }
        >
          Volver al inicio
        </button>

        {!negocioPausado && (
          <button
            type="button"
            onClick={onSacarNuevoTurno}
            className="ui-btn-primary w-full sm:w-auto"
          >
            Sacar un nuevo turno
          </button>
        )}
      </div>
    </section>
  );
}

export interface BannerTurnoReprogramadoProps {
  rutaAutogestion: string;
  correoEnviado: boolean;
}

export function BannerTurnoReprogramado({
  rutaAutogestion,
  correoEnviado,
}: BannerTurnoReprogramadoProps) {
  const [copiado, setCopiado] = useState(false);

  const urlCompleta =
    typeof window !== 'undefined'
      ? `${window.location.origin}${rutaAutogestion}`
      : rutaAutogestion;

  async function handleCopiar() {
    try {
      await navigator.clipboard.writeText(urlCompleta);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 3000);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <section
      role="status"
      className={
        correoEnviado
          ? 'ui-alert-success space-y-3 p-4 sm:p-5'
          : 'ui-alert-warning space-y-3 p-4 sm:p-5'
      }
    >
      <div>
        <p className="text-sm font-bold sm:text-base">
          ¡Tu turno fue reprogramado con éxito!
        </p>
        <p className="mt-1 text-xs leading-relaxed sm:text-sm">
          {correoEnviado
            ? 'Te enviamos el nuevo comprobante por correo electrónico. El enlace anterior quedó desactivado; a partir de ahora usá este nuevo enlace:'
            : 'El turno ya quedó reprogramado, pero no pudimos enviarte el correo automático en este momento. Copiá y guardá ahora tu nuevo enlace de gestión:'}
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          readOnly
          aria-label="Nuevo enlace de autogestión"
          value={urlCompleta}
          onFocus={(e) => e.currentTarget.select()}
          className="ui-input min-w-0 flex-1 py-2 font-mono text-xs"
        />
        <button
          type="button"
          onClick={() => void handleCopiar()}
          className={
            correoEnviado
              ? 'ui-btn-secondary shrink-0 py-2 text-xs'
              : 'ui-btn-primary shrink-0 py-2 text-xs'
          }
        >
          {copiado ? '¡Enlace copiado!' : 'Copiar nuevo enlace'}
        </button>
      </div>
    </section>
  );
}
