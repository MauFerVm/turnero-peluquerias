import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  DisponibilidadPublicaData,
  SlotPublicoDisponible,
} from '../../../shared/schemas/disponibilidad';
import type { PeluqueroActivoResumen } from '../../../shared/schemas/horarios';
import type {
  HorarioPublicoNegocioItem,
  ServicioPublicoItem,
} from '../../../shared/schemas/negocio';
import type {
  CrearTurnoPublicoInput,
  TurnoPublicoConfirmadoItem,
} from '../../../shared/schemas/turnosPublicos';
import type { StatusNoticeVariant } from '../../components/StatusNotice';
import {
  obtenerHoyCordobaFrontend,
  obtenerPrimeraFechaAbiertaSugerida,
} from '../../lib/fechasCordoba';
import type { DatosClienteDraft } from './PasoDatosCliente';
import type { PasoReservaActivo } from './ReservaStepperBar';
import {
  crearTurnoPublicoApi,
  fetchDisponibilidadPublica,
  type PreferenciaProfesional,
} from './reservaPublicaApi';

export interface ReservaNoticeState {
  variant: StatusNoticeVariant;
  title?: string;
  message: string;
  triggerKey: number;
}

interface DisponibilidadCacheItem {
  clave: string;
  data: DisponibilidadPublicaData;
}

function construirClaveDisponibilidad(params: {
  servicioId: string;
  preferenciaProfesional: PreferenciaProfesional;
  fecha: string;
  refreshTick: number;
}): string {
  return `${params.servicioId}::${params.preferenciaProfesional}::${params.fecha}::${params.refreshTick}`;
}

function scrollAlTopeSuave() {
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

export function usePublicBookingWizard(params: {
  horarios: readonly HorarioPublicoNegocioItem[];
  onReintentarNegocio: () => void;
}) {
  const { horarios, onReintentarNegocio } = params;
  const hoyCordoba = useMemo(() => obtenerHoyCordobaFrontend(), []);

  const [pasoActual, setPasoActual] = useState<PasoReservaActivo>(1);
  const [servicioSeleccionado, setServicioSeleccionado] =
    useState<ServicioPublicoItem | null>(null);
  const [servicioCargandoId, setServicioCargandoId] = useState<string | null>(
    null,
  );
  const [peluquerosHabilitados, setPeluquerosHabilitados] = useState<
    PeluqueroActivoResumen[]
  >([]);
  const [preferenciaProfesional, setPreferenciaProfesional] =
    useState<PreferenciaProfesional>('cualquiera');
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>('');
  const [slotSeleccionado, setSlotSeleccionado] =
    useState<SlotPublicoDisponible | null>(null);

  const [disponibilidadCache, setDisponibilidadCache] =
    useState<DisponibilidadCacheItem | null>(null);
  const [cargandoSlots, setCargandoSlots] = useState(false);
  const [errorSlots, setErrorSlots] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [datosCliente, setDatosCliente] = useState<DatosClienteDraft>({
    nombre: '',
    apellido: '',
    correo: '',
    celular: '',
  });
  const [enviandoReserva, setEnviandoReserva] = useState(false);
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);
  const [turnoConfirmado, setTurnoConfirmado] =
    useState<TurnoPublicoConfirmadoItem | null>(null);
  const [notice, setNotice] = useState<ReservaNoticeState | null>(null);

  const mostrarAviso = useCallback(
    (variant: StatusNoticeVariant, message: string, title?: string) => {
      setNotice((prev) => ({
        variant,
        title,
        message,
        triggerKey: (prev?.triggerKey ?? 0) + 1,
      }));
    },
    [],
  );

  const limpiarAviso = useCallback(() => {
    setNotice(null);
  }, []);

  const profesionalOmitido = peluquerosHabilitados.length <= 1;

  useEffect(() => {
    if (pasoActual !== 3 || !servicioSeleccionado || !fechaSeleccionada) {
      return;
    }

    const claveEsperada = construirClaveDisponibilidad({
      servicioId: servicioSeleccionado.id,
      preferenciaProfesional,
      fecha: fechaSeleccionada,
      refreshTick,
    });

    if (disponibilidadCache?.clave === claveEsperada) {
      setCargandoSlots(false);
      setErrorSlots(null);
      return;
    }

    const controller = new AbortController();
    setCargandoSlots(true);
    setErrorSlots(null);

    fetchDisponibilidadPublica({
      fecha: fechaSeleccionada,
      servicioId: servicioSeleccionado.id,
      peluqueroId: preferenciaProfesional,
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return;
        setPeluquerosHabilitados(data.peluqueros_habilitados);
        setDisponibilidadCache({ clave: claveEsperada, data });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setErrorSlots(
          err instanceof Error
            ? err.message
            : 'No se pudo consultar la disponibilidad.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCargandoSlots(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    disponibilidadCache?.clave,
    fechaSeleccionada,
    pasoActual,
    preferenciaProfesional,
    refreshTick,
    servicioSeleccionado,
  ]);

  async function seleccionarServicio(servicio: ServicioPublicoItem) {
    limpiarAviso();
    setServicioCargandoId(servicio.id);
    const fechaBase =
      fechaSeleccionada && fechaSeleccionada >= hoyCordoba
        ? fechaSeleccionada
        : obtenerPrimeraFechaAbiertaSugerida(hoyCordoba, horarios);

    try {
      const data = await fetchDisponibilidadPublica({
        fecha: fechaBase,
        servicioId: servicio.id,
        peluqueroId: 'cualquiera',
      });

      setServicioSeleccionado(servicio);
      setFechaSeleccionada(fechaBase);
      setSlotSeleccionado(null);
      setPeluquerosHabilitados(data.peluqueros_habilitados);
      setErrorSlots(null);

      const prefInicial: PreferenciaProfesional =
        data.peluqueros_habilitados.length <= 1
          ? (data.peluqueros_habilitados[0]?.id ?? 'cualquiera')
          : 'cualquiera';

      setPreferenciaProfesional(prefInicial);
      setDisponibilidadCache({
        clave: construirClaveDisponibilidad({
          servicioId: servicio.id,
          preferenciaProfesional: prefInicial,
          fecha: fechaBase,
          refreshTick,
        }),
        data,
      });
      setPasoActual(data.peluqueros_habilitados.length <= 1 ? 3 : 2);
      scrollAlTopeSuave();
    } catch (err) {
      mostrarAviso(
        'error',
        err instanceof Error
          ? err.message
          : 'No pudimos consultar la disponibilidad de este servicio.',
        'Error al iniciar la reserva',
      );
    } finally {
      setServicioCargandoId(null);
    }
  }

  function seleccionarProfesional(preferencia: PreferenciaProfesional) {
    limpiarAviso();
    setPreferenciaProfesional(preferencia);
    setSlotSeleccionado(null);
    setPasoActual(3);
    scrollAlTopeSuave();
  }

  function cambiarFecha(nuevaFechaIso: string) {
    if (nuevaFechaIso < hoyCordoba) return;
    limpiarAviso();
    setFechaSeleccionada(nuevaFechaIso);
    setSlotSeleccionado(null);
  }

  function seleccionarSlot(slot: SlotPublicoDisponible) {
    limpiarAviso();
    setSlotSeleccionado(slot);
    setPasoActual(4);
    scrollAlTopeSuave();
  }

  async function confirmarReserva(
    payloadValidado: CrearTurnoPublicoInput & { turnstileToken: string },
  ) {
    limpiarAviso();
    setEnviandoReserva(true);

    try {
      const res = await crearTurnoPublicoApi(payloadValidado);

      if (res.ok) {
        setTurnoConfirmado(res.data);
        setPasoActual(5);
        scrollAlTopeSuave();
        return;
      }

      if (res.status === 503 && res.raw?.suspendido) {
        onReintentarNegocio();
        return;
      }

      if (res.status === 409 || res.raw?.codigo === 'HORARIO_NO_DISPONIBLE') {
        setSlotSeleccionado(null);
        setRefreshTick((prev) => prev + 1);
        setPasoActual(3);
        mostrarAviso(
          'warning',
          `${res.error} Actualizamos los horarios libres de la fecha; tus datos personales quedaron guardados.`,
          'Horario recién ocupado',
        );
        return;
      }

      setTurnstileResetCounter((prev) => prev + 1);
      mostrarAviso('error', res.error, 'No se pudo confirmar la reserva');
    } finally {
      setEnviandoReserva(false);
    }
  }

  function reiniciarNuevaReserva() {
    limpiarAviso();
    setTurnoConfirmado(null);
    setServicioSeleccionado(null);
    setSlotSeleccionado(null);
    setDisponibilidadCache(null);
    setTurnstileResetCounter((prev) => prev + 1);
    setPasoActual(1);
    scrollAlTopeSuave();
  }

  const consultaCoincide =
    servicioSeleccionado !== null &&
    disponibilidadCache?.clave ===
      construirClaveDisponibilidad({
        servicioId: servicioSeleccionado.id,
        preferenciaProfesional,
        fecha: fechaSeleccionada,
        refreshTick,
      });

  const slotsVisibles = consultaCoincide ? disponibilidadCache.data.slots : [];
  const motivoSinDisponibilidad = consultaCoincide
    ? disponibilidadCache.data.motivo_sin_disponibilidad
    : null;

  return {
    hoyCordoba,
    pasoActual,
    setPasoActual,
    servicioSeleccionado,
    servicioCargandoId,
    peluquerosHabilitados,
    preferenciaProfesional,
    profesionalOmitido,
    fechaSeleccionada,
    slotSeleccionado,
    slotsVisibles,
    motivoSinDisponibilidad,
    cargandoSlots,
    errorSlots,
    datosCliente,
    setDatosCliente,
    enviandoReserva,
    turnstileResetCounter,
    turnoConfirmado,
    notice,
    mostrarAviso,
    limpiarAviso,
    seleccionarServicio,
    seleccionarProfesional,
    cambiarFecha,
    seleccionarSlot,
    cambiarACualquiera: () => {
      limpiarAviso();
      setPreferenciaProfesional('cualquiera');
      setSlotSeleccionado(null);
    },
    reintentarSlots: () => {
      limpiarAviso();
      setRefreshTick((prev) => prev + 1);
    },
    confirmarReserva,
    reiniciarNuevaReserva,
  };
}
