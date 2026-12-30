import { resolverEstadoEfectivoTurno } from '../../../shared/estadoTurno';
import type {
  ConsultarEstadisticasAdminQuery,
  EstadisticasAdminData,
  EstadisticasPorPeluqueroItem,
  MetricasCajaPeriodo,
  PeluqueroEstadisticaResumen,
} from '../../../shared/schemas/estadisticas';
import {
  listarProfesionalesParaEstadisticasNegocio,
  listarTurnosEstadisticasEnRangoUtc,
  type ProfesionalEstadisticaRow,
  type TurnoEstadisticaRow,
} from '../repositories/estadisticasRepository';
import type { AuthContext, EnvBindings } from '../types';
import {
  cordobaLocalAIsoUtc,
  obtenerFechaHoraCordoba,
  obtenerHoyCordoba,
  sumarDiasCalendario,
} from '../utils/timezone';

export interface RangoUtcCordoba {
  fechaDesde: string;
  fechaHasta: string;
  rangoInicioUtcIso: string;
  rangoFinExclusivoUtcIso: string;
}

export function crearMetricasCajaVacias(): MetricasCajaPeriodo {
  return {
    total_recaudado: 0,
    cantidad_completados: 0,
    cantidad_reservas_completadas: 0,
    cantidad_pasadas_completadas: 0,
    cantidad_ausentes: 0,
    cantidad_cancelados_cliente: 0,
    cantidad_cancelados_peluquero: 0,
  };
}

/** Límites exactos `[00:00, 24:00)` en `America/Argentina/Cordoba` (`UTC-3`) para un día `YYYY-MM-DD`. */
export function calcularRangoDiaEstadisticasCordoba(
  fechaDia: string,
): RangoUtcCordoba {
  return {
    fechaDesde: fechaDia,
    fechaHasta: fechaDia,
    rangoInicioUtcIso: cordobaLocalAIsoUtc(fechaDia, '00:00'),
    rangoFinExclusivoUtcIso: cordobaLocalAIsoUtc(
      sumarDiasCalendario(fechaDia, 1),
      '00:00',
    ),
  };
}

/**
 * Límites exactos en `America/Argentina/Cordoba` (`UTC-3`) para un mes `YYYY-MM`.
 * Garantiza que un turno de las `22:30` hora Argentina del último día del mes
 * (`01:30Z` del día siguiente en UTC) compute en ese mismo mes y nunca salte al siguiente.
 */
export function calcularRangoMesEstadisticasCordoba(
  mesPeriodo: string,
): RangoUtcCordoba {
  const [anioStr, mesStr] = mesPeriodo.split('-');
  const anio = Number(anioStr);
  const mesNum = Number(mesStr);

  const fechaDesde = `${anioStr}-${mesStr}-01`;
  const sigAnio = mesNum === 12 ? anio + 1 : anio;
  const sigMes = mesNum === 12 ? 1 : mesNum + 1;
  const primerDiaMesSiguiente = `${String(sigAnio).padStart(4, '0')}-${String(sigMes).padStart(2, '0')}-01`;
  const fechaHasta = sumarDiasCalendario(primerDiaMesSiguiente, -1);

  return {
    fechaDesde,
    fechaHasta,
    rangoInicioUtcIso: cordobaLocalAIsoUtc(fechaDesde, '00:00'),
    rangoFinExclusivoUtcIso: cordobaLocalAIsoUtc(
      primerDiaMesSiguiente,
      '00:00',
    ),
  };
}

function sumarMontoSeguro(actual: number, incremento: number): number {
  return Math.round((actual + incremento) * 100) / 100;
}

/**
 * Criterio contable único sobre `turnos.precio_historico` y `resolverEstadoEfectivoTurno`:
 * - Suma en recaudación únicamente `estado_efectivo === 'completado'` (reservas web con
 *   `fecha_hora_fin <= ahora` + clientes de pasada activos en `'completado'`).
 * - Excluye de recaudación turnos futuros `'confirmado'`, `'ausente'`,
 *   `'cancelado_por_cliente'` y `'cancelado_por_peluquero'` (incluidas pasadas anuladas).
 */
export function acumularTurnoEnMetricas(
  metricas: MetricasCajaPeriodo,
  turno: Pick<
    TurnoEstadisticaRow,
    'estado' | 'fecha_hora_fin' | 'es_sin_reserva' | 'precio_historico'
  >,
  ahora: Date,
): void {
  const estadoEfectivo = resolverEstadoEfectivoTurno(
    { estado: turno.estado, fecha_hora_fin: turno.fecha_hora_fin },
    ahora,
  );

  switch (estadoEfectivo) {
    case 'completado': {
      metricas.total_recaudado = sumarMontoSeguro(
        metricas.total_recaudado,
        Number(turno.precio_historico),
      );
      metricas.cantidad_completados += 1;
      if (turno.es_sin_reserva) {
        metricas.cantidad_pasadas_completadas += 1;
      } else {
        metricas.cantidad_reservas_completadas += 1;
      }
      break;
    }
    case 'ausente':
      metricas.cantidad_ausentes += 1;
      break;
    case 'cancelado_por_cliente':
      metricas.cantidad_cancelados_cliente += 1;
      break;
    case 'cancelado_por_peluquero':
      metricas.cantidad_cancelados_peluquero += 1;
      break;
    case 'confirmado':
      // Turno futuro todavía pendiente: no computa en caja ni en bajas.
      break;
  }
}

export function calcularMetricasCajaLista(
  turnos: readonly TurnoEstadisticaRow[],
  ahora: Date,
): MetricasCajaPeriodo {
  const total = crearMetricasCajaVacias();
  for (const turno of turnos) {
    acumularTurnoEnMetricas(total, turno, ahora);
  }
  return total;
}

function construirDesglosePorPeluquero(params: {
  turnosDia: readonly TurnoEstadisticaRow[];
  turnosMes: readonly TurnoEstadisticaRow[];
  profesionales: readonly ProfesionalEstadisticaRow[];
  ahora: Date;
}): EstadisticasPorPeluqueroItem[] {
  const { turnosDia, turnosMes, profesionales, ahora } = params;

  const mapaProfesionales = new Map<string, PeluqueroEstadisticaResumen>();
  const mapaAcumulado = new Map<
    string,
    { dia: MetricasCajaPeriodo; mes: MetricasCajaPeriodo }
  >();

  function asegurarEntrada(peluquero: PeluqueroEstadisticaResumen) {
    if (!mapaProfesionales.has(peluquero.id)) {
      mapaProfesionales.set(peluquero.id, peluquero);
    }
    let bucket = mapaAcumulado.get(peluquero.id);
    if (!bucket) {
      bucket = {
        dia: crearMetricasCajaVacias(),
        mes: crearMetricasCajaVacias(),
      };
      mapaAcumulado.set(peluquero.id, bucket);
    }
    return bucket;
  }

  const porIdCatalogo = new Map(profesionales.map((p) => [p.id, p]));

  // 1) Incluir siempre a todos los peluqueros activos actuales del local
  for (const prof of profesionales) {
    if (prof.es_peluquero && prof.activo && prof.eliminado_el === null) {
      asegurarEntrada({
        id: prof.id,
        nombre: prof.nombre,
        apellido: prof.apellido,
        activo: true,
      });
    }
  }

  // 2) Acumular día (preservando profesionales inactivos si tuvieron turnos en el día)
  for (const turno of turnosDia) {
    const ref = porIdCatalogo.get(turno.peluquero_id);
    const bucket = asegurarEntrada({
      id: turno.peluquero_id,
      nombre: ref?.nombre ?? 'Profesional',
      apellido: ref?.apellido ?? '',
      activo: Boolean(ref?.es_peluquero && ref?.activo && ref.eliminado_el === null),
    });
    acumularTurnoEnMetricas(bucket.dia, turno, ahora);
  }

  // 3) Acumular mes (preservando profesionales inactivos si tuvieron turnos en el mes)
  for (const turno of turnosMes) {
    const ref = porIdCatalogo.get(turno.peluquero_id);
    const bucket = asegurarEntrada({
      id: turno.peluquero_id,
      nombre: ref?.nombre ?? 'Profesional',
      apellido: ref?.apellido ?? '',
      activo: Boolean(ref?.es_peluquero && ref?.activo && ref.eliminado_el === null),
    });
    acumularTurnoEnMetricas(bucket.mes, turno, ahora);
  }

  return [...mapaAcumulado.entries()]
    .map(([id, metricas]) => ({
      peluquero: mapaProfesionales.get(id)!,
      dia: metricas.dia,
      mes: metricas.mes,
    }))
    .sort((a, b) => {
      if (b.mes.total_recaudado !== a.mes.total_recaudado) {
        return b.mes.total_recaudado - a.mes.total_recaudado;
      }
      if (b.dia.total_recaudado !== a.dia.total_recaudado) {
        return b.dia.total_recaudado - a.dia.total_recaudado;
      }
      if (b.mes.cantidad_completados !== a.mes.cantidad_completados) {
        return b.mes.cantidad_completados - a.mes.cantidad_completados;
      }
      return `${a.peluquero.nombre} ${a.peluquero.apellido}`.localeCompare(
        `${b.peluquero.nombre} ${b.peluquero.apellido}`,
        'es-AR',
      );
    });
}

export interface ObtenerEstadisticasAdminDeps {
  ahora?: Date;
  listarTurnosEstadisticasEnRangoUtc: typeof listarTurnosEstadisticasEnRangoUtc;
  listarProfesionalesParaEstadisticasNegocio: typeof listarProfesionalesParaEstadisticasNegocio;
}

const DEFAULT_DEPS: ObtenerEstadisticasAdminDeps = {
  listarTurnosEstadisticasEnRangoUtc,
  listarProfesionalesParaEstadisticasNegocio,
};

export async function obtenerEstadisticasAdmin(
  env: EnvBindings,
  auth: AuthContext,
  query: ConsultarEstadisticasAdminQuery,
  depsOverride: Partial<ObtenerEstadisticasAdminDeps> = {},
): Promise<EstadisticasAdminData> {
  const deps: ObtenerEstadisticasAdminDeps = {
    ...DEFAULT_DEPS,
    ...depsOverride,
  };
  const ahora = deps.ahora ? new Date(deps.ahora) : new Date();
  const hoyCordoba = obtenerHoyCordoba(ahora);
  const mesActualCordoba = hoyCordoba.slice(0, 7);

  const fechaDia = query.fecha ?? hoyCordoba;
  const mesPeriodo = query.mes ?? mesActualCordoba;

  const rangoMes = calcularRangoMesEstadisticasCordoba(mesPeriodo);
  const rangoDia = calcularRangoDiaEstadisticasCordoba(fechaDia);
  const diaDentroDelMes = fechaDia.slice(0, 7) === mesPeriodo;

  // RBAC en servidor: un `peluquero` (no-admin) solo puede consultar sus propios turnos.
  const peluqueroFiltroId = auth.rol === 'admin' ? null : auth.usuarioId;

  const [turnosMesRaw, turnosDiaExtraRaw, profesionales] = await Promise.all([
    deps.listarTurnosEstadisticasEnRangoUtc(env, {
      negocioId: auth.negocioId,
      rangoInicioUtcIso: rangoMes.rangoInicioUtcIso,
      rangoFinExclusivoUtcIso: rangoMes.rangoFinExclusivoUtcIso,
      peluqueroId: peluqueroFiltroId,
    }),
    diaDentroDelMes
      ? Promise.resolve<TurnoEstadisticaRow[]>([])
      : deps.listarTurnosEstadisticasEnRangoUtc(env, {
          negocioId: auth.negocioId,
          rangoInicioUtcIso: rangoDia.rangoInicioUtcIso,
          rangoFinExclusivoUtcIso: rangoDia.rangoFinExclusivoUtcIso,
          peluqueroId: peluqueroFiltroId,
        }),
    auth.rol === 'admin'
      ? deps.listarProfesionalesParaEstadisticasNegocio(env, auth.negocioId)
      : Promise.resolve<ProfesionalEstadisticaRow[]>([]),
  ]);

  const turnosMes = turnosMesRaw.filter((t) => {
    const fechaLocal = obtenerFechaHoraCordoba(t.fecha_hora_inicio).fecha;
    return fechaLocal >= rangoMes.fechaDesde && fechaLocal <= rangoMes.fechaHasta;
  });

  const fuenteDia = diaDentroDelMes ? turnosMes : turnosDiaExtraRaw;
  const turnosDia = fuenteDia.filter(
    (t) => obtenerFechaHoraCordoba(t.fecha_hora_inicio).fecha === fechaDia,
  );

  const dia = calcularMetricasCajaLista(turnosDia, ahora);
  const mes = calcularMetricasCajaLista(turnosMes, ahora);

  const porPeluquero =
    auth.rol === 'admin'
      ? construirDesglosePorPeluquero({
          turnosDia,
          turnosMes,
          profesionales,
          ahora,
        })
      : [];

  return {
    alcance: auth.rol === 'admin' ? 'negocio' : 'personal',
    fecha_dia: fechaDia,
    mes_periodo: mesPeriodo,
    mes_fecha_desde: rangoMes.fechaDesde,
    mes_fecha_hasta: rangoMes.fechaHasta,
    hoy_cordoba: hoyCordoba,
    mes_actual_cordoba: mesActualCordoba,
    ahora_iso: ahora.toISOString(),
    dia,
    mes,
    por_peluquero: porPeluquero,
  };
}
