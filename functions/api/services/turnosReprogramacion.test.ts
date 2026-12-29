import { describe, expect, it, vi } from 'vitest';
import {
  MAX_REPROGRAMACIONES_POR_TURNO,
  reprogramarTurnoPublicoSchema,
} from '../../../shared/schemas/turnosAutogestion';
import { TurnoConcurrencia23P01Error } from '../repositories/turnosPublicosRepository';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  AHORA,
  crearDepsReprogramar,
  crearInsumos,
  crearStore,
  crearTenant,
  ENV,
  FECHA_TURNO,
  INPUT_MISMO_DIA,
  PELUQUERO_ID,
  TOKEN_NUEVO,
  TOKEN_VIEJO,
  TURNO_ID,
} from './turnosAutogestion.fixtures';
import {
  NegocioNoActivoError,
  TokenInvalidoOExpiradoError,
} from './turnosAutogestionReglas';
import { consultarTurnoAutogestion } from './turnosAutogestionService';
import { ReservaConflictoHorarioError } from './turnosPublicosService';
import { reprogramarTurnoAutogestion } from './turnosReprogramacionService';

describe('POST /api/public/turnos/:token/reprogramar — reprogramarTurnoAutogestion', () => {
  it('reprograma el mismo día excluyendo el propio turno, rota el token, incrementa el contador, conserva precio/duración y reenvía la Plantilla A (esReprogramacion)', async () => {
    const store = crearStore();
    const { deps, enviarCorreo } = crearDepsReprogramar(store);

    const res = await reprogramarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, INPUT_MISMO_DIA, deps);

    expect(res.token_autogestion).toBe(TOKEN_NUEVO);
    expect(res.ruta_autogestion).toBe(`/turno/${TOKEN_NUEVO}`);
    expect(res.turno.hora_inicio).toBe('10:15');
    expect(res.turno.hora_fin).toBe('11:00');
    expect(res.turno.cantidad_reprogramaciones).toBe(1);
    expect(res.turno.precio_historico).toBe(12500); // no toma el precio_actual (15000)
    expect(res.turno.duracion_minutos_historica).toBe(45);
    expect(res.correo_enviado).toBe(true);

    expect(store.reprogramar).toHaveBeenCalledWith(
      ENV,
      expect.objectContaining({
        turnoId: TURNO_ID,
        tokenActual: TOKEN_VIEJO,
        nuevoToken: TOKEN_NUEVO,
        cantidadReprogramacionesActual: 0,
        fechaHoraInicioIso: cordobaLocalAIsoUtc(FECHA_TURNO, '10:15'),
        fechaHoraFinIso: cordobaLocalAIsoUtc(FECHA_TURNO, '11:00'),
      }),
    );

    const mensaje = enviarCorreo.mock.calls[0]![1];
    expect(mensaje.subject).toContain('Turno reprogramado');
    expect(mensaje.enlaceAccion).toBe(`https://turnos.peluqueriademo.com.ar/turno/${TOKEN_NUEVO}`);
    expect(mensaje.to).toBe('juan@ejemplo.com');
  });

  it('tras reprogramar, el token viejo deja de responder y el nuevo sí', async () => {
    const store = crearStore();
    const { deps } = crearDepsReprogramar(store);
    await reprogramarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, INPUT_MISMO_DIA, deps);

    const lectura = { ahora: AHORA, buscarTurnoAutogestionPorToken: store.buscar };
    await expect(
      consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, lectura),
    ).rejects.toMatchObject({ codigo: 'TOKEN_INVALIDO_O_EXPIRADO' });
    await expect(
      reprogramarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, INPUT_MISMO_DIA, deps),
    ).rejects.toBeInstanceOf(TokenInvalidoOExpiradoError);

    const vigente = await consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_NUEVO, lectura);
    expect(vigente.turno.hora_inicio).toBe('10:15');
    expect(vigente.turno.cantidad_reprogramaciones).toBe(1);
  });

  it('no falla ni revierte la reprogramación si el envío del correo falla o lanza', async () => {
    const store = crearStore();
    const { deps } = crearDepsReprogramar(store, {
      enviarCorreo: vi.fn(async () => {
        throw new Error('Resend caído');
      }),
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await reprogramarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, INPUT_MISMO_DIA, deps);
    expect(res.correo_enviado).toBe(false);
    expect(store.fila.token_autogestion).toBe(TOKEN_NUEVO);
  });

  it('rechaza con negocio pausado (REPROGRAMACION_NO_DISPONIBLE) y de baja (SITIO_SUSPENDIDO) sin tocar la BD', async () => {
    const store = crearStore();
    const { deps } = crearDepsReprogramar(store);

    const pausado = reprogramarTurnoAutogestion(
      ENV,
      crearTenant({ estado_suscripcion: 'pausado' }),
      TOKEN_VIEJO,
      INPUT_MISMO_DIA,
      deps,
    );
    await expect(pausado).rejects.toBeInstanceOf(NegocioNoActivoError);
    await expect(pausado).rejects.toMatchObject({ codigo: 'REPROGRAMACION_NO_DISPONIBLE' });

    await expect(
      reprogramarTurnoAutogestion(
        ENV,
        crearTenant({ estado_suscripcion: 'baja' }),
        TOKEN_VIEJO,
        INPUT_MISMO_DIA,
        deps,
      ),
    ).rejects.toMatchObject({ codigo: 'SITIO_SUSPENDIDO' });
    expect(store.reprogramar).not.toHaveBeenCalled();
  });

  it('rechaza fuera del margen de cancelación y al alcanzar el máximo de reprogramaciones', async () => {
    const fueraMargen = crearStore({
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-28', '12:00'),
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-28', '12:45'),
    });
    await expect(
      reprogramarTurnoAutogestion(
        ENV,
        crearTenant(),
        TOKEN_VIEJO,
        INPUT_MISMO_DIA,
        crearDepsReprogramar(fueraMargen).deps,
      ),
    ).rejects.toMatchObject({ codigo: 'MARGEN_CANCELACION_VENCIDO' });

    const alTope = crearStore({ cantidad_reprogramaciones: MAX_REPROGRAMACIONES_POR_TURNO });
    await expect(
      reprogramarTurnoAutogestion(
        ENV,
        crearTenant(),
        TOKEN_VIEJO,
        INPUT_MISMO_DIA,
        crearDepsReprogramar(alTope).deps,
      ),
    ).rejects.toMatchObject({ codigo: 'MAX_REPROGRAMACIONES_ALCANZADO' });
    expect(fueraMargen.reprogramar).not.toHaveBeenCalled();
    expect(alTope.reprogramar).not.toHaveBeenCalled();
  });

  it('responde 409 (ReservaConflictoHorarioError) cuando PostgreSQL devuelve 23P01 y deja el turno y el token intactos', async () => {
    const store = crearStore();
    const { deps, enviarCorreo } = crearDepsReprogramar(store, {
      reprogramarTurnoAtomico: vi.fn(async () => {
        throw new TurnoConcurrencia23P01Error();
      }),
    });
    await expect(
      reprogramarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, INPUT_MISMO_DIA, deps),
    ).rejects.toBeInstanceOf(ReservaConflictoHorarioError);
    expect(store.fila.token_autogestion).toBe(TOKEN_VIEJO);
    expect(enviarCorreo).not.toHaveBeenCalled();

    const { deps: depsRaw } = crearDepsReprogramar(store, {
      reprogramarTurnoAtomico: vi.fn(async () => {
        throw { code: '23P01', message: 'excl_turnos_solapados_peluquero' };
      }),
    });
    await expect(
      reprogramarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, INPUT_MISMO_DIA, depsRaw),
    ).rejects.toBeInstanceOf(ReservaConflictoHorarioError);
  });

  it('rechaza (409) un horario que choca con el turno de otro cliente y no ofrece fechas pasadas', async () => {
    const store = crearStore();
    const insumos = crearInsumos();
    insumos.turnosConfirmadosRango.push({
      id: '77777777-7777-4777-8777-777777777777',
      peluquero_id: PELUQUERO_ID,
      fecha_hora_inicio: cordobaLocalAIsoUtc(FECHA_TURNO, '11:00'),
      fecha_hora_fin: cordobaLocalAIsoUtc(FECHA_TURNO, '11:45'),
      estado: 'confirmado',
    });
    const { deps } = crearDepsReprogramar(store, {
      obtenerInsumosDisponibilidadNegocio: vi.fn(async () => insumos),
    });

    await expect(
      reprogramarTurnoAutogestion(
        ENV,
        crearTenant(),
        TOKEN_VIEJO,
        reprogramarTurnoPublicoSchema.parse({ fecha: FECHA_TURNO, hora_inicio: '10:45' }),
        deps,
      ),
    ).rejects.toBeInstanceOf(ReservaConflictoHorarioError);

    await expect(
      reprogramarTurnoAutogestion(
        ENV,
        crearTenant(),
        TOKEN_VIEJO,
        reprogramarTurnoPublicoSchema.parse({ fecha: '2026-12-27', hora_inicio: '10:00' }),
        deps,
      ),
    ).rejects.toMatchObject({ codigo: 'FECHA_PASADA' });
  });
});
