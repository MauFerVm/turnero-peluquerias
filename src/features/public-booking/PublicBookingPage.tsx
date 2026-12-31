import { useEffect, useRef } from 'react';
import type {
  HorarioPublicoNegocioItem,
  NegocioPublicoItem,
  PlantillaLanding,
  ServicioPublicoItem,
} from '../../../shared/schemas/negocio';
import { StatusNotice } from '../../components/StatusNotice';
import { currentSiteConfig } from '../../config/siteConfig';
import {
  construirRutaPublica,
  PARAM_SERVICIO_RESERVA,
} from '../../lib/plantillaLanding';
import { navigate } from '../../lib/router';
import { ReservaBandasHeader } from '../public-landing/bandas/ReservaBandasHeader';
import { PasoComprobanteReserva } from './PasoComprobanteReserva';
import { PasoDatosCliente } from './PasoDatosCliente';
import { PasoFechaHorario } from './PasoFechaHorario';
import {
  PasoProfesional,
  PasoServicio,
} from './PasoServicioProfesional';
import { ReservaStepperBar } from './ReservaStepperBar';
import { usePublicBookingWizard } from './usePublicBookingWizard';

export interface PublicBookingPageProps {
  plantilla?: PlantillaLanding;
  negocio: NegocioPublicoItem | null;
  horarios: readonly HorarioPublicoNegocioItem[];
  servicios: readonly ServicioPublicoItem[];
  totalPeluquerosActivos: number;
  loading: boolean;
  error: string | null;
  onReintentar: () => void;
}

export function PublicBookingPage({
  plantilla = 'clasica',
  negocio,
  horarios,
  servicios,
  totalPeluquerosActivos,
  loading,
  error,
  onReintentar,
}: PublicBookingPageProps) {
  const nombreVisible =
    negocio?.nombre_comercial?.trim() || currentSiteConfig.nombreComercial;

  const wizard = usePublicBookingWizard({
    horarios,
    onReintentarNegocio: onReintentar,
  });

  const esBandas = plantilla === 'bandas';
  const irAInicio = () => navigate(construirRutaPublica('/'));

  // Preselección desde la landing (`/reservar?servicio=<id>`): se consume una sola vez.
  const preseleccionConsumidaRef = useRef(false);
  useEffect(() => {
    if (loading || servicios.length === 0 || preseleccionConsumidaRef.current) {
      return;
    }
    preseleccionConsumidaRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const servicioId = params.get(PARAM_SERVICIO_RESERVA);
    if (!servicioId) return;

    params.delete(PARAM_SERVICIO_RESERVA);
    const resto = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${resto ? `?${resto}` : ''}`,
    );
    const servicio = servicios.find((s) => s.id === servicioId);
    if (servicio) void wizard.seleccionarServicio(servicio);
  }, [loading, servicios, wizard]);

  return (
    <>
    {esBandas && (
      <ReservaBandasHeader nombreVisible={nombreVisible} onVolver={irAInicio} />
    )}
    <main
      className={`mx-auto w-full max-w-3xl flex-1 space-y-4 px-4 py-6 sm:px-6 sm:py-9 ${
        esBandas ? 'ui-reserva-bandas' : ''
      }`}
    >
      {/* Barra superior del asistente (plantilla clásica) */}
      {!esBandas && (
      <header className="ui-card flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 shadow-sm sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={currentSiteConfig.logoUrl}
            alt={nombreVisible}
            className="h-10 w-10 shrink-0 rounded-xl border p-0.5"
            style={{
              backgroundColor: 'var(--color-brand-surface)',
              borderColor: 'var(--color-brand-border)',
            }}
          />
          <div className="min-w-0">
            <span
              className="text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-accent)' }}
            >
              Reserva online
            </span>
            <h1 className="truncate text-base font-bold tracking-tight sm:text-lg">
              {nombreVisible}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => irAInicio()}
          className="ui-btn-secondary py-1.5 text-xs sm:text-sm"
        >
          ← Volver al inicio
        </button>
      </header>
      )}

      <StatusNotice
        variant={wizard.notice?.variant ?? 'error'}
        title={wizard.notice?.title}
        message={wizard.notice?.message ?? null}
        triggerKey={wizard.notice?.triggerKey}
        onClose={wizard.limpiarAviso}
      />

      {loading ? (
        <section className="ui-card p-6 text-center shadow-sm">
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Cargando servicios e información del local...
          </p>
        </section>
      ) : error || !negocio ? (
        <section role="alert" className="ui-alert-error">
          <p className="font-semibold">
            No se pudo cargar el asistente de reservas
          </p>
          <p className="mt-1">
            {error ?? 'No se recibieron los datos del negocio.'}
          </p>
          <button
            type="button"
            onClick={onReintentar}
            className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--status-error-border)' }}
          >
            Reintentar
          </button>
        </section>
      ) : (
        <>
          {wizard.pasoActual !== 5 && (
            <ReservaStepperBar
              pasoActual={wizard.pasoActual}
              esLocalUnipersonal={totalPeluquerosActivos <= 1}
            />
          )}

          {wizard.pasoActual === 1 && (
            <PasoServicio
              servicios={servicios}
              servicioSeleccionadoId={wizard.servicioSeleccionado?.id ?? null}
              servicioCargandoId={wizard.servicioCargandoId}
              onSeleccionarServicio={(srv) =>
                void wizard.seleccionarServicio(srv)
              }
              onVolverInicio={() => irAInicio()}
            />
          )}

          {wizard.pasoActual === 2 && wizard.servicioSeleccionado && (
            <PasoProfesional
              servicio={wizard.servicioSeleccionado}
              peluqueros={wizard.peluquerosHabilitados}
              seleccionActual={wizard.preferenciaProfesional}
              onSeleccionarProfesional={wizard.seleccionarProfesional}
              onVolverPasoAnterior={() => {
                wizard.limpiarAviso();
                wizard.setPasoActual(1);
              }}
            />
          )}

          {wizard.pasoActual === 3 && wizard.servicioSeleccionado && (
            <PasoFechaHorario
              servicio={wizard.servicioSeleccionado}
              totalPeluquerosActivos={totalPeluquerosActivos}
              preferenciaProfesional={wizard.preferenciaProfesional}
              peluquerosHabilitados={wizard.peluquerosHabilitados}
              horariosNegocio={horarios}
              hoyCordoba={wizard.hoyCordoba}
              fechaSeleccionada={wizard.fechaSeleccionada}
              horaSeleccionada={wizard.slotSeleccionado?.hora_inicio ?? null}
              slots={wizard.slotsVisibles}
              motivoSinDisponibilidad={wizard.motivoSinDisponibilidad}
              cargandoSlots={wizard.cargandoSlots}
              errorSlots={wizard.errorSlots}
              onCambiarFecha={wizard.cambiarFecha}
              onSeleccionarSlot={wizard.seleccionarSlot}
              onCambiarACualquiera={wizard.cambiarACualquiera}
              onReintentarSlots={wizard.reintentarSlots}
              onVolverPasoAnterior={() => {
                wizard.limpiarAviso();
                wizard.setPasoActual(wizard.profesionalOmitido ? 1 : 2);
              }}
            />
          )}

          {wizard.pasoActual === 4 &&
            wizard.servicioSeleccionado &&
            wizard.slotSeleccionado && (
              <PasoDatosCliente
                servicio={wizard.servicioSeleccionado}
                preferenciaProfesional={wizard.preferenciaProfesional}
                peluquerosHabilitados={wizard.peluquerosHabilitados}
                fechaSeleccionada={wizard.fechaSeleccionada}
                slot={wizard.slotSeleccionado}
                datosCliente={wizard.datosCliente}
                enviando={wizard.enviandoReserva}
                turnstileResetCounter={wizard.turnstileResetCounter}
                onCambiarDatoCliente={(campo, valor) => {
                  if (wizard.notice?.variant === 'error') {
                    wizard.limpiarAviso();
                  }
                  wizard.setDatosCliente((prev) => ({
                    ...prev,
                    [campo]: valor,
                  }));
                }}
                onConfirmarReserva={wizard.confirmarReserva}
                onErrorValidacion={(msg) =>
                  wizard.mostrarAviso(
                    'error',
                    msg,
                    'Revisá los datos del formulario',
                  )
                }
                onVolverPasoAnterior={() => {
                  wizard.limpiarAviso();
                  wizard.setPasoActual(3);
                }}
              />
            )}

          {wizard.pasoActual === 5 && wizard.turnoConfirmado && (
            <PasoComprobanteReserva
              turno={wizard.turnoConfirmado}
              negocio={negocio}
              onVolverInicio={() => irAInicio()}
              onReservarOtroTurno={wizard.reiniciarNuevaReserva}
            />
          )}
        </>
      )}
    </main>
    </>
  );
}
