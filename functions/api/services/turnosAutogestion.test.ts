import { describe, expect, it } from 'vitest';
import {
  MAX_REPROGRAMACIONES_POR_TURNO,
  tokenAutogestionParamSchema,
} from '../../../shared/schemas/turnosAutogestion';
import { evaluarAccesoPorEstadoNegocio } from '../middlewares/tenantStatusGuard';
import type { EstadoSuscripcion } from '../types';
import { cordobaLocalAIsoUtc } from '../utils/timezone';
import {
  AHORA,
  crearStore,
  crearTenant,
  ENV,
  FECHA_TURNO,
  INPUT_MISMO_DIA,
  TOKEN_NUEVO,
  TOKEN_VIEJO,
  TURNO_ID,
} from './turnosAutogestion.fixtures';
import {
  AutogestionRestriccionError,
  TokenInvalidoOExpiradoError,
} from './turnosAutogestionReglas';
import {
  cancelarTurnoAutogestion,
  consultarTurnoAutogestion,
} from './turnosAutogestionService';

describe('Esquemas y matriz de acceso por estado del negocio', () => {
  it('valida :token como UUID v4 y normaliza peluquero_id "cualquiera" a null', () => {
    expect(tokenAutogestionParamSchema.safeParse({ token: TOKEN_VIEJO }).success).toBe(true);
    expect(
      tokenAutogestionParamSchema.safeParse({
        token: '11111111-1111-1111-8111-111111111111', // UUID v1
      }).success,
    ).toBe(false);
    expect(tokenAutogestionParamSchema.safeParse({ token: 'no-es-uuid' }).success).toBe(false);
    expect(INPUT_MISMO_DIA.peluquero_id).toBeNull();
  });

  it('activo: todo permitido; pausado: consulta y cancelación sí, reprogramar con código claro; baja: todo bloqueado', () => {
    const rutas = {
      get: ['GET', '/api/public/turnos/abc'],
      cancelar: ['POST', '/api/public/turnos/abc/cancelar'],
      reprogramar: ['POST', '/api/public/turnos/abc/reprogramar'],
      nuevaReserva: ['POST', '/api/public/turnos'],
    } as const;
    const acceso = (estado: EstadoSuscripcion, k: keyof typeof rutas) =>
      evaluarAccesoPorEstadoNegocio(estado, rutas[k][0], rutas[k][1]);

    expect(acceso('activo', 'reprogramar')).toBe('permitido');
    expect(acceso('pausado', 'get')).toBe('permitido');
    expect(acceso('pausado', 'cancelar')).toBe('permitido');
    expect(acceso('pausado', 'reprogramar')).toBe('reprogramacion_no_disponible');
    expect(acceso('pausado', 'nuevaReserva')).toBe('bloqueado');
    expect(acceso('baja', 'get')).toBe('bloqueado');
    expect(acceso('baja', 'cancelar')).toBe('bloqueado');
    expect(acceso('baja', 'reprogramar')).toBe('bloqueado');
  });
});

describe('GET /api/public/turnos/:token — consultarTurnoAutogestion', () => {
  it('devuelve el turno con banderas para el frontend (margen, puede_cancelar, puede_reprogramar, dirección y whatsapp)', async () => {
    const store = crearStore();
    const data = await consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, {
      ahora: AHORA,
      buscarTurnoAutogestionPorToken: store.buscar,
    });

    expect(data.turno.fecha).toBe(FECHA_TURNO);
    expect(data.turno.hora_inicio).toBe('10:00');
    expect(data.turno.hora_fin).toBe('10:45');
    expect(data.turno.precio_historico).toBe(12500);
    expect(data.negocio.direccion).toBe('Av. Colón 1234');
    expect(data.negocio.whatsapp).toBe('3515550100');
    expect(data.negocio_pausado).toBe(false);
    expect(data.margen_cancelacion_horas).toBe(3);
    expect(data.puede_cancelar).toBe(true);
    expect(data.puede_reprogramar).toBe(true);
    expect(data.motivo_restriccion_cancelacion).toBeNull();
    expect(data.reprogramaciones_restantes).toBe(MAX_REPROGRAMACIONES_POR_TURNO);
    expect(JSON.stringify(data)).not.toContain(TURNO_ID);
  });

  it('con negocio pausado permite consultar pero marca puede_reprogramar=false (NEGOCIO_PAUSADO)', async () => {
    const store = crearStore();
    const data = await consultarTurnoAutogestion(
      ENV,
      crearTenant({ estado_suscripcion: 'pausado' }),
      TOKEN_VIEJO,
      { ahora: AHORA, buscarTurnoAutogestionPorToken: store.buscar },
    );
    expect(data.negocio_pausado).toBe(true);
    expect(data.puede_cancelar).toBe(true);
    expect(data.puede_reprogramar).toBe(false);
    expect(data.motivo_restriccion_reprogramacion).toBe('NEGOCIO_PAUSADO');
  });

  it('informa motivos cuando venció el margen o se alcanzó el tope de reprogramaciones', async () => {
    const fueraMargen = crearStore({
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-28', '12:00'),
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-28', '12:45'),
    });
    const a = await consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, {
      ahora: AHORA,
      buscarTurnoAutogestionPorToken: fueraMargen.buscar,
    });
    expect(a.puede_cancelar).toBe(false);
    expect(a.motivo_restriccion_cancelacion).toBe('MARGEN_CANCELACION_VENCIDO');

    const tope = crearStore({ cantidad_reprogramaciones: MAX_REPROGRAMACIONES_POR_TURNO });
    const b = await consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, {
      ahora: AHORA,
      buscarTurnoAutogestionPorToken: tope.buscar,
    });
    expect(b.puede_cancelar).toBe(true);
    expect(b.motivo_restriccion_reprogramacion).toBe('MAX_REPROGRAMACIONES_ALCANZADO');
  });

  it('token inexistente => 404, token de turno cancelado => 410 y negocio de baja => SITIO_SUSPENDIDO (todos TOKEN_INVALIDO_O_EXPIRADO salvo baja)', async () => {
    const store = crearStore();
    const deps = { ahora: AHORA, buscarTurnoAutogestionPorToken: store.buscar };

    const inexistente = consultarTurnoAutogestion(
      ENV,
      crearTenant(),
      '99999999-9999-4999-8999-999999999999',
      deps,
    );
    await expect(inexistente).rejects.toBeInstanceOf(TokenInvalidoOExpiradoError);
    await expect(inexistente).rejects.toMatchObject({
      status: 404,
      codigo: 'TOKEN_INVALIDO_O_EXPIRADO',
    });

    const cancelado = crearStore({ estado: 'cancelado_por_peluquero', token_invalidado_el: AHORA.toISOString() });
    await expect(
      consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, {
        ahora: AHORA,
        buscarTurnoAutogestionPorToken: cancelado.buscar,
      }),
    ).rejects.toMatchObject({ status: 410, codigo: 'TOKEN_INVALIDO_O_EXPIRADO' });

    await expect(
      consultarTurnoAutogestion(ENV, crearTenant({ estado_suscripcion: 'baja' }), TOKEN_VIEJO, deps),
    ).rejects.toMatchObject({ codigo: 'SITIO_SUSPENDIDO' });
  });

  it('aísla por negocio_id: un token válido de otro negocio no resuelve', async () => {
    const store = crearStore({ negocio_id: '00000000-0000-4000-8000-000000000000' });
    await expect(
      consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, {
        ahora: AHORA,
        buscarTurnoAutogestionPorToken: store.buscar,
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('POST /api/public/turnos/:token/cancelar — cancelarTurnoAutogestion', () => {
  it('cancela, rota el token y el enlace viejo deja de responder', async () => {
    const store = crearStore();
    const deps = {
      ahora: AHORA,
      generarToken: () => TOKEN_NUEVO,
      buscarTurnoAutogestionPorToken: store.buscar,
      cancelarTurnoPorCliente: store.cancelar,
    };

    const res = await cancelarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, deps);
    expect(res.estado).toBe('cancelado_por_cliente');
    expect(store.fila.estado).toBe('cancelado_por_cliente');
    expect(store.fila.token_autogestion).toBe(TOKEN_NUEVO);
    expect(store.fila.token_invalidado_el).toBe(AHORA.toISOString());

    await expect(
      consultarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, deps),
    ).rejects.toMatchObject({ codigo: 'TOKEN_INVALIDO_O_EXPIRADO', status: 404 });
    await expect(
      cancelarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, deps),
    ).rejects.toBeInstanceOf(TokenInvalidoOExpiradoError);
  });

  it('rechaza (422 MARGEN_CANCELACION_VENCIDO) fuera del margen de cancelación y no modifica el turno', async () => {
    const store = crearStore({
      fecha_hora_inicio: cordobaLocalAIsoUtc('2026-12-28', '12:00'),
      fecha_hora_fin: cordobaLocalAIsoUtc('2026-12-28', '12:45'),
    });
    const intento = cancelarTurnoAutogestion(ENV, crearTenant(), TOKEN_VIEJO, {
      ahora: AHORA,
      buscarTurnoAutogestionPorToken: store.buscar,
      cancelarTurnoPorCliente: store.cancelar,
    });
    await expect(intento).rejects.toBeInstanceOf(AutogestionRestriccionError);
    await expect(intento).rejects.toMatchObject({ codigo: 'MARGEN_CANCELACION_VENCIDO' });
    expect(store.cancelar).not.toHaveBeenCalled();
    expect(store.fila.estado).toBe('confirmado');
  });

  it('permite cancelar aunque el negocio esté pausado', async () => {
    const store = crearStore();
    const res = await cancelarTurnoAutogestion(
      ENV,
      crearTenant({ estado_suscripcion: 'pausado' }),
      TOKEN_VIEJO,
      {
        ahora: AHORA,
        generarToken: () => TOKEN_NUEVO,
        buscarTurnoAutogestionPorToken: store.buscar,
        cancelarTurnoPorCliente: store.cancelar,
      },
    );
    expect(res.estado).toBe('cancelado_por_cliente');
  });
});

