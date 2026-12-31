import { describe, expect, it, vi } from 'vitest';
import type { TurnoComprometidoItem } from '../../../shared/schemas/excepciones';
import type { InsumosDisponibilidadNegocio } from '../repositories/disponibilidadRepository';
import {
  crearReservaPublica,
  type CrearReservaPublicaDeps,
} from '../services/turnosPublicosService';
import type { EnvBindings, NegocioTenant } from '../types';
import {
  enviarCorreo,
  enviarCorreosEnLote,
  formatearRemitenteEmail,
  resolverProveedorEmail,
} from './email';
import {
  construirCorreoCancelacionPorExcepcion,
  construirCorreoConfirmacionTurno,
  construirCorreosLoteCancelacionTurnos,
  extraerOrigenPeticion,
} from './emailTemplates';
import { cordobaLocalAIsoUtc } from './timezone';

const TOKEN_DEMO = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function crearLoggerSilencioso() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

describe('Plantillas HTML/texto y URL dinámica (Sub-paso 7.1)', () => {
  it('construye la URL dinámica ${origin}/turno/${token} en Plantilla A (confirmación y reprogramación) sin hardcodear localhost', () => {
    const origin = extraerOrigenPeticion(
      'https://turnos.peluqueriademo.com.ar/api/public/turnos?foo=1',
    );
    expect(origin).toBe('https://turnos.peluqueriademo.com.ar');

    const correoConfirmacion = construirCorreoConfirmacionTurno({
      origin,
      esReprogramacion: false,
      nombreNegocio: 'Peluquería Demo',
      direccionNegocio: 'Av. Colón 1234, Córdoba',
      replyToCorreo: 'contacto@peluqueriademo.com.ar',
      margenCancelacionHoras: 3,
      destinatarioCorreo: '  Cliente@Ejemplo.com.ar ',
      nombreCliente: 'Juan Pérez',
      servicioNombre: 'Corte Clásico',
      duracionMinutos: 45,
      profesionalNombre: 'Bruno Díaz',
      fecha: '2026-12-29',
      horaInicio: '10:45',
      horaFin: '11:30',
      precioHistorico: 12500,
      tokenAutogestion: TOKEN_DEMO,
    });

    const urlEsperada = `https://turnos.peluqueriademo.com.ar/turno/${TOKEN_DEMO}`;
    expect(correoConfirmacion.to).toBe('cliente@ejemplo.com.ar');
    expect(correoConfirmacion.subject).toContain('Turno confirmado en Peluquería Demo');
    expect(correoConfirmacion.enlaceAccion).toBe(urlEsperada);
    expect(correoConfirmacion.html).toContain(urlEsperada);
    expect(correoConfirmacion.text).toContain(urlEsperada);
    expect(correoConfirmacion.html).toContain('$ 12.500');
    expect(correoConfirmacion.html).toContain('3 h antes');
    expect(correoConfirmacion.html).not.toContain('localhost');
    expect(correoConfirmacion.text).not.toContain('localhost');

    const correoReprogramado = construirCorreoConfirmacionTurno({
      origin,
      esReprogramacion: true,
      nombreNegocio: 'Peluquería Demo',
      margenCancelacionHoras: 3,
      destinatarioCorreo: 'cliente@ejemplo.com.ar',
      nombreCliente: 'Juan Pérez',
      servicioNombre: 'Corte Clásico',
      duracionMinutos: 45,
      profesionalNombre: 'Bruno Díaz',
      fecha: '2026-12-30',
      horaInicio: '16:00',
      horaFin: '16:45',
      precioHistorico: 12500,
      tokenAutogestion: TOKEN_DEMO,
    });

    expect(correoReprogramado.subject).toContain('Turno reprogramado');
    expect(correoReprogramado.html).toContain('¡Tu turno fue reprogramado!');
  });

  it('Plantilla B genera enlace a ${origin}/reservar + WhatsApp opcional y jamás expone el motivo interno de la excepción', () => {
    const motivoInternoSensible = 'Consulta médica privada de urgencia del peluquero';
    const turnosCancelados: TurnoComprometidoItem[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        fecha_hora_inicio: '2026-12-29T13:00:00.000Z',
        fecha_hora_fin: '2026-12-29T13:45:00.000Z',
        fecha_cordoba: '2026-12-29',
        hora_inicio_cordoba: '10:00',
        hora_fin_cordoba: '10:45',
        peluquero: { id: 'p1', nombre: 'Ana', apellido: 'Gómez' },
        servicio: { id: 's1', nombre: 'Corte Clásico' },
        cliente: {
          id: 'c1',
          nombre: 'Lucía',
          apellido: 'Fernández',
          celular: '3515550199',
          correo: 'lucia@ejemplo.com.ar',
        },
        // El whatsapp_url interno del panel sí tenía el motivo para uso del peluquero,
        // pero el lote de correos jamás debe leerlo ni exponerlo.
        whatsapp_url: `https://wa.me/5493515550199?text=${encodeURIComponent(motivoInternoSensible)}`,
      },
    ];

    const lote = construirCorreosLoteCancelacionTurnos({
      origin: 'https://reservas.midominio.com.ar',
      nombreNegocio: 'Peluquería Demo',
      whatsappNegocio: '+54 9 351 555-0100',
      turnosCancelados,
    });

    expect(lote).toHaveLength(1);
    const mail = lote[0]!;
    expect(mail.to).toBe('lucia@ejemplo.com.ar');
    expect(mail.html).toContain('https://reservas.midominio.com.ar/reservar');
    expect(mail.html).toContain('https://wa.me/5493515550100');
    expect(mail.subject).not.toContain(motivoInternoSensible);
    expect(mail.html).not.toContain(motivoInternoSensible);
    expect(mail.text).not.toContain(motivoInternoSensible);
    expect(mail.html).not.toContain('médica');
    expect(mail.text).not.toContain('médica');

    const sinWhatsapp = construirCorreoCancelacionPorExcepcion({
      origin: 'https://reservas.midominio.com.ar',
      nombreNegocio: 'Peluquería Demo',
      whatsappNegocio: null,
      destinatarioCorreo: 'lucia@ejemplo.com.ar',
      nombreCliente: 'Lucía Fernández',
      servicioNombre: 'Corte Clásico',
      profesionalNombre: 'Ana Gómez',
      fecha: '2026-12-29',
      horaInicio: '10:00',
      horaFin: '10:45',
    });
    expect(sinWhatsapp.html).not.toContain('wa.me');
  });
});

describe('Adaptador de correo (modo console, Resend individual, lote y resiliencia)', () => {
  it('selecciona modo console por defecto si falta RESEND_API_KEY y loguea destinatario, asunto y enlace sin lanzar error', async () => {
    expect(resolverProveedorEmail({})).toBe('console');
    expect(resolverProveedorEmail({ RESEND_API_KEY: 're_123' })).toBe('resend');
    expect(
      resolverProveedorEmail({ EMAIL_PROVIDER: 'console', RESEND_API_KEY: 're_123' }),
    ).toBe('console');

    const logger = crearLoggerSilencioso();
    const fetchSpy = vi.fn();

    const mensaje = construirCorreoConfirmacionTurno({
      origin: 'https://demo.turnero.ar',
      nombreNegocio: 'Peluquería Demo',
      margenCancelacionHoras: 2,
      destinatarioCorreo: 'juan@ejemplo.com',
      nombreCliente: 'Juan Pérez',
      servicioNombre: 'Corte',
      duracionMinutos: 30,
      profesionalNombre: 'Ana Gómez',
      fecha: '2026-12-29',
      horaInicio: '09:00',
      horaFin: '09:30',
      precioHistorico: 10000,
      tokenAutogestion: TOKEN_DEMO,
    });

    const res = await enviarCorreo({}, mensaje, {
      fetchFn: fetchSpy as unknown as typeof fetch,
      logger,
    });

    expect(res).toEqual({ ok: true, proveedor: 'console', id: 'console-local' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      expect.stringContaining('[email:console]'),
      expect.objectContaining({
        to: 'juan@ejemplo.com',
        subject: expect.stringContaining('Peluquería Demo'),
        enlace: `https://demo.turnero.ar/turno/${TOKEN_DEMO}`,
      }),
    );
  });

  it('envía correo individual contra POST https://api.resend.com/emails con AbortSignal y es resiliente ante HTTP 500 o error de red', async () => {
    expect(
      formatearRemitenteEmail('turnos@midominio.com.ar', 'Peluquería Demo'),
    ).toBe('"Peluquería Demo" <turnos@midominio.com.ar>');

    const logger = crearLoggerSilencioso();
    const fetchOk = vi.fn(async () =>
      new Response(JSON.stringify({ id: 're_msg_001' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const mensaje = construirCorreoConfirmacionTurno({
      origin: 'https://demo.turnero.ar',
      nombreNegocio: 'Peluquería Demo',
      margenCancelacionHoras: 2,
      destinatarioCorreo: 'juan@ejemplo.com',
      nombreCliente: 'Juan Pérez',
      servicioNombre: 'Corte',
      duracionMinutos: 30,
      profesionalNombre: 'Ana Gómez',
      fecha: '2026-12-29',
      horaInicio: '09:00',
      horaFin: '09:30',
      precioHistorico: 10000,
      tokenAutogestion: TOKEN_DEMO,
    });

    const envResend = {
      EMAIL_PROVIDER: 'resend' as const,
      RESEND_API_KEY: 're_test_secret',
      EMAIL_FROM: 'turnos@midominio.com.ar',
    };

    const okRes = await enviarCorreo(envResend, mensaje, {
      fetchFn: fetchOk as unknown as typeof fetch,
      logger,
    });

    expect(okRes).toEqual({ ok: true, proveedor: 'resend', id: 're_msg_001' });
    expect(fetchOk).toHaveBeenCalledTimes(1);
    const [urlLlamada, initLlamada] = fetchOk.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(urlLlamada).toBe('https://api.resend.com/emails');
    expect(initLlamada.method).toBe('POST');
    expect(initLlamada.signal).toBeInstanceOf(AbortSignal);

    // Simulación de cuota agotada / HTTP 429 en Resend: devuelve ok: false sin lanzar excepción
    const fetch429 = vi.fn(async () =>
      new Response(JSON.stringify({ message: 'Daily quota exceeded' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const failRes = await enviarCorreo(envResend, mensaje, {
      fetchFn: fetch429 as unknown as typeof fetch,
      logger,
    });

    expect(failRes.ok).toBe(false);
    expect(failRes.error).toContain('Daily quota exceeded');
  });

  it('envía avisos del Paso 4.3 en lote contra POST https://api.resend.com/emails/batch sin romper si falla Resend', async () => {
    const logger = crearLoggerSilencioso();
    const fetchBatchOk = vi.fn(async () =>
      new Response(
        JSON.stringify({ data: [{ id: 'batch_1' }, { id: 'batch_2' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const mensajes = ['uno@ejemplo.com', 'dos@ejemplo.com'].map((correo, idx) =>
      construirCorreoCancelacionPorExcepcion({
        origin: 'https://demo.turnero.ar',
        nombreNegocio: 'Peluquería Demo',
        destinatarioCorreo: correo,
        nombreCliente: `Cliente ${idx + 1}`,
        servicioNombre: idx === 0 ? 'Corte' : 'Barba',
        profesionalNombre: 'Ana Gómez',
        fecha: '2026-12-29',
        horaInicio: idx === 0 ? '09:00' : '09:30',
        horaFin: idx === 0 ? '09:30' : '10:00',
      }),
    );

    const envResend = { RESEND_API_KEY: 're_test_secret', EMAIL_FROM: 'turnos@midominio.com.ar' };
    const resBatch = await enviarCorreosEnLote(envResend, mensajes, {
      fetchFn: fetchBatchOk as unknown as typeof fetch,
      logger,
    });

    expect(resBatch).toEqual({ ok: true, proveedor: 'resend', enviados: 2, ids: ['batch_1', 'batch_2'] });
    const [batchUrl, batchInit] = fetchBatchOk.mock.calls[0] as unknown as [string, RequestInit];
    expect(batchUrl).toBe('https://api.resend.com/emails/batch');
    expect(JSON.parse(String(batchInit.body))).toHaveLength(2);

    const fetchNetworkErr = vi.fn(async () => {
      throw new Error('Timeout 5000ms');
    });
    const resErr = await enviarCorreosEnLote(envResend, mensajes, {
      fetchFn: fetchNetworkErr as unknown as typeof fetch,
      logger,
    });
    expect(resErr.ok).toBe(false);
    expect(resErr.enviados).toBe(0);
  });

  it('crearReservaPublica (Paso 6.2) completa la reserva (201) con correo_enviado=false aunque falle Resend', async () => {
    const negocioId = '11111111-1111-4111-8111-111111111111';
    const servicioId = '22222222-2222-4222-8222-222222222222';
    const peluqueroId = '33333333-3333-4333-8333-333333333333';

    const tenant: NegocioTenant = {
      id: negocioId,
      nombre_comercial: 'Peluquería Demo',
      subdominio_prueba: 'demo.turnero.local',
      dominio_personalizado: null,
      plantilla_landing: 'clasica',
      clave_config_estatica: 'peluqueria-demo',
      direccion: 'Av. Colón 1234',
      url_google_maps: null,
      whatsapp: '3515550100',
      instagram: null,
      facebook: null,
      correo_contacto: null,
      foto_portada_url: null,
      sobre_nosotros: null,
      margen_cancelacion_horas: 3,
      max_fotos_galeria: 10,
      max_turnos_activos_cliente: 2,
      estado_suscripcion: 'activo',
    };

    const insumos: InsumosDisponibilidadNegocio = {
      serviciosActivos: [{ id: servicioId, nombre: 'Corte', duracion_minutos: 30, precio_actual: 9000 }],
      peluquerosActivos: [{ id: peluqueroId, nombre: 'Ana', apellido: 'Gómez' }],
      peluqueroIdsDelServicio: new Set([peluqueroId]),
      duracionesServiciosPorPeluquero: { [peluqueroId]: [30] },
      localAbiertoHabitualmenteDia: true,
      horariosPeluqueroDia: [{ peluquero_id: peluqueroId, dia_semana: 2, hora_inicio: '09:00', hora_fin: '13:00' }],
      excepcionesFecha: [],
      turnosConfirmadosRango: [],
    };

    const envMock: EnvBindings = {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'test',
      RESEND_API_KEY: 're_bad_key',
    };

    const depsConFalloResend: Partial<CrearReservaPublicaDeps> = {
      ahora: new Date(cordobaLocalAIsoUtc('2026-12-28', '10:00')),
      origin: 'https://turnos.peluqueriademo.com.ar',
      generarTokenAutogestion: () => TOKEN_DEMO,
      obtenerInsumosDisponibilidadNegocio: vi.fn(async () => insumos),
      buscarClientesActivosPorCorreoOCelular: vi.fn(async () => []),
      contarTurnosActivosDeClientes: vi.fn(async () => 0),
      insertarClienteNegocio: vi.fn(async (_e, p) => ({
        id: '44444444-4444-4444-8444-444444444444',
        negocio_id: p.negocioId,
        nombre: p.nombre,
        apellido: p.apellido,
        correo: p.correo,
        celular: p.celular,
        actualizado_el: '2026-12-28T13:00:00.000Z',
      })),
      insertarTurnoPublicoConfirmado: vi.fn(async (_e, p) => ({
        id: '55555555-5555-4555-8555-555555555555',
        negocio_id: p.negocioId,
        peluquero_id: p.peluqueroId,
        servicio_id: p.servicioId,
        cliente_id: p.clienteId,
        fecha_hora_inicio: p.fechaHoraInicioIso,
        fecha_hora_fin: p.fechaHoraFinIso,
        precio_historico: p.precioHistorico,
        duracion_minutos_historica: p.duracionMinutosHistorica,
        estado: 'confirmado' as const,
        token_autogestion: p.tokenAutogestion,
        creado_el: '2026-12-28T13:00:00.000Z',
      })),
      enviarCorreo: vi.fn(async () => ({ ok: false, proveedor: 'resend' as const, error: 'HTTP 500 Resend Down' })),
    };

    const payload = {
      servicio_id: servicioId,
      peluquero_id: null,
      fecha: '2026-12-29',
      hora_inicio: '09:00',
      nombre: 'Juan',
      apellido: 'Pérez',
      correo: 'juan@ejemplo.com',
      celular: '3515550199',
    };

    const resultado = await crearReservaPublica(envMock, tenant, payload, depsConFalloResend);
    expect(resultado.turno.id).toBe('55555555-5555-4555-8555-555555555555');
    expect(resultado.correo_enviado).toBe(false);
  });
});
