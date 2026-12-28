import { type FormEvent, useState } from 'react';
import type { SlotPublicoDisponible } from '../../../shared/schemas/disponibilidad';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import type { ServicioPublicoItem } from '../../../shared/schemas/negocio';
import {
  type CrearTurnoPublicoInput,
  crearTurnoPublicoSchema,
} from '../../../shared/schemas/turnosPublicos';
import { TurnstileWidget } from '../../components/TurnstileWidget';
import { formatearFechaHumanaArgentina } from '../../lib/fechasCordoba';
import {
  formatearDuracionMinutos,
  formatearMonedaARS,
} from '../../lib/moneda';
import type { PreferenciaProfesional } from './reservaPublicaApi';

export interface DatosClienteDraft {
  nombre: string;
  apellido: string;
  correo: string;
  celular: string;
}

type CampoCliente = keyof DatosClienteDraft;

export interface PasoDatosClienteProps {
  servicio: ServicioPublicoItem;
  preferenciaProfesional: PreferenciaProfesional;
  peluquerosHabilitados: readonly PeluqueroActivoResumen[];
  fechaSeleccionada: string;
  slot: SlotPublicoDisponible;
  datosCliente: DatosClienteDraft;
  enviando: boolean;
  turnstileResetCounter: number;
  onCambiarDatoCliente: (campo: CampoCliente, valor: string) => void;
  onConfirmarReserva: (
    payloadValidado: CrearTurnoPublicoInput & { turnstileToken: string },
  ) => Promise<void>;
  onErrorValidacion: (mensaje: string) => void;
  onVolverPasoAnterior: () => void;
}

export function PasoDatosCliente({
  servicio,
  preferenciaProfesional,
  peluquerosHabilitados,
  fechaSeleccionada,
  slot,
  datosCliente,
  enviando,
  turnstileResetCounter,
  onCambiarDatoCliente,
  onConfirmarReserva,
  onErrorValidacion,
  onVolverPasoAnterior,
}: PasoDatosClienteProps) {
  const [turnstileToken, setTurnstileToken] = useState('');
  const [erroresCampo, setErroresCampo] = useState<
    Partial<Record<CampoCliente, string>>
  >({});

  const profesionalElegido =
    preferenciaProfesional === 'cualquiera'
      ? null
      : (peluquerosHabilitados.find((p) => p.id === preferenciaProfesional) ??
        null);

  const etiquetaProfesional = profesionalElegido
    ? `${profesionalElegido.nombre} ${profesionalElegido.apellido}`
    : 'Cualquiera disponible (asignación automática)';

  function handleInputChange(campo: CampoCliente, valor: string) {
    onCambiarDatoCliente(campo, valor);
    if (erroresCampo[campo]) {
      setErroresCampo((prev) => ({ ...prev, [campo]: undefined }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) {
      return;
    }

    const parsed = crearTurnoPublicoSchema.safeParse({
      servicio_id: servicio.id,
      peluquero_id:
        preferenciaProfesional === 'cualquiera'
          ? 'cualquiera'
          : preferenciaProfesional,
      fecha: fechaSeleccionada,
      hora_inicio: slot.hora_inicio,
      nombre: datosCliente.nombre,
      apellido: datosCliente.apellido,
      correo: datosCliente.correo,
      celular: datosCliente.celular,
      turnstileToken: turnstileToken.trim() || undefined,
    });

    if (!parsed.success) {
      const nuevosErrores: Partial<Record<CampoCliente, string>> = {};
      for (const issue of parsed.error.issues) {
        const campo = issue.path[0];
        if (
          (campo === 'nombre' ||
            campo === 'apellido' ||
            campo === 'correo' ||
            campo === 'celular') &&
          !nuevosErrores[campo]
        ) {
          nuevosErrores[campo] = issue.message;
        }
      }
      setErroresCampo(nuevosErrores);
      onErrorValidacion(
        parsed.error.issues[0]?.message ??
          'Revisá los datos ingresados para continuar.',
      );
      return;
    }

    setErroresCampo({});

    if (!turnstileToken.trim()) {
      onErrorValidacion(
        'Completá la verificación anti-bots antes de confirmar tu reserva.',
      );
      return;
    }

    await onConfirmarReserva({
      ...parsed.data,
      turnstileToken: turnstileToken.trim(),
    });
  }

  return (
    <section className="ui-card space-y-5 p-5 shadow-sm sm:p-6">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b pb-3.5"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-base font-bold tracking-tight sm:text-lg">
            Completá tus datos y confirmá
          </h2>
          <p
            className="mt-0.5 text-xs sm:text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Revisá el resumen del turno e ingresá tus datos de contacto.
          </p>
        </div>

        <button
          type="button"
          disabled={enviando}
          onClick={onVolverPasoAnterior}
          className="ui-btn-secondary py-1.5 text-xs"
        >
          ← Cambiar horario
        </button>
      </div>

      {/* Resumen de la reserva elegida */}
      <div
        className="grid grid-cols-1 gap-3 rounded-2xl border p-4 sm:grid-cols-2"
        style={{
          backgroundColor: 'var(--color-brand-bg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div>
          <span className="ui-label">Servicio</span>
          <p className="mt-0.5 text-sm font-bold">{servicio.nombre}</p>
          <p
            className="text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Duración: {formatearDuracionMinutos(servicio.duracion_minutos)}
          </p>
        </div>

        <div>
          <span className="ui-label">Valor</span>
          <p className="mt-0.5 font-mono text-sm font-bold sm:text-base">
            {formatearMonedaARS(servicio.precio_actual)}
          </p>
          <p
            className="text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Se congela al confirmar tu turno
          </p>
        </div>

        <div>
          <span className="ui-label">Fecha y horario</span>
          <p className="mt-0.5 text-sm font-bold">
            {formatearFechaHumanaArgentina(fechaSeleccionada)}
          </p>
          <p
            className="font-mono text-xs font-semibold"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {slot.hora_inicio} a {slot.hora_fin} hs (Hora Argentina)
          </p>
        </div>

        <div>
          <span className="ui-label">Profesional</span>
          <p className="mt-0.5 text-sm font-bold">{etiquetaProfesional}</p>
        </div>
      </div>

      {/* Formulario de datos personales */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reserva-nombre" className="ui-label mb-1.5">
              Nombre *
            </label>
            <input
              id="reserva-nombre"
              name="nombre"
              type="text"
              autoComplete="given-name"
              required
              maxLength={80}
              disabled={enviando}
              value={datosCliente.nombre}
              onChange={(e) => handleInputChange('nombre', e.target.value)}
              placeholder="Ej. Juan"
              className="ui-input"
              style={
                erroresCampo.nombre
                  ? { borderColor: 'var(--status-error-border)' }
                  : undefined
              }
            />
            {erroresCampo.nombre && (
              <p
                className="mt-1 text-xs font-medium"
                style={{ color: 'var(--status-error-text)' }}
              >
                {erroresCampo.nombre}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reserva-apellido" className="ui-label mb-1.5">
              Apellido *
            </label>
            <input
              id="reserva-apellido"
              name="apellido"
              type="text"
              autoComplete="family-name"
              required
              maxLength={80}
              disabled={enviando}
              value={datosCliente.apellido}
              onChange={(e) => handleInputChange('apellido', e.target.value)}
              placeholder="Ej. Pérez"
              className="ui-input"
              style={
                erroresCampo.apellido
                  ? { borderColor: 'var(--status-error-border)' }
                  : undefined
              }
            />
            {erroresCampo.apellido && (
              <p
                className="mt-1 text-xs font-medium"
                style={{ color: 'var(--status-error-text)' }}
              >
                {erroresCampo.apellido}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reserva-correo" className="ui-label mb-1.5">
              Correo electrónico *
            </label>
            <input
              id="reserva-correo"
              name="correo"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              maxLength={150}
              disabled={enviando}
              value={datosCliente.correo}
              onChange={(e) => handleInputChange('correo', e.target.value)}
              placeholder="tu.correo@ejemplo.com"
              className="ui-input"
              style={
                erroresCampo.correo
                  ? { borderColor: 'var(--status-error-border)' }
                  : undefined
              }
            />
            {erroresCampo.correo && (
              <p
                className="mt-1 text-xs font-medium"
                style={{ color: 'var(--status-error-text)' }}
              >
                {erroresCampo.correo}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reserva-celular" className="ui-label mb-1.5">
              Celular / WhatsApp *
            </label>
            <input
              id="reserva-celular"
              name="celular"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              maxLength={25}
              disabled={enviando}
              value={datosCliente.celular}
              onChange={(e) => handleInputChange('celular', e.target.value)}
              placeholder="Ej. 351 555-0199"
              className="ui-input"
              style={
                erroresCampo.celular
                  ? { borderColor: 'var(--status-error-border)' }
                  : undefined
              }
            />
            {erroresCampo.celular ? (
              <p
                className="mt-1 text-xs font-medium"
                style={{ color: 'var(--status-error-text)' }}
              >
                {erroresCampo.celular}
              </p>
            ) : (
              <p
                className="mt-1 text-[11px]"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Con código de área argentino (ej. 3515550199).
              </p>
            )}
          </div>
        </div>

        <div className="pt-1">
          <TurnstileWidget
            onTokenChange={setTurnstileToken}
            resetCounter={turnstileResetCounter}
          />
        </div>

        <div
          className="flex flex-col-reverse gap-2.5 border-t pt-4 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
          <button
            type="button"
            disabled={enviando}
            onClick={onVolverPasoAnterior}
            className="ui-btn-secondary w-full sm:w-auto"
          >
            ← Volver a horarios
          </button>

          <button
            type="submit"
            disabled={enviando}
            className="ui-btn-primary w-full py-3 text-sm font-bold sm:w-auto sm:px-8"
          >
            {enviando ? 'Confirmando reserva...' : 'Confirmar reserva'}
          </button>
        </div>
      </form>
    </section>
  );
}
