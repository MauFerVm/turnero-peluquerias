import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  actualizarServicioSchema,
  crearServicioSchema,
  type ServicioItem,
} from '../../../shared/schemas/servicios';
import { formatearDuracionMinutos, formatearMonedaARS } from '../../lib/moneda';

interface ListarServiciosResponse {
  ok: boolean;
  servicios?: ServicioItem[];
  error?: string;
}

interface MutarServicioResponse {
  ok: boolean;
  servicio?: ServicioItem;
  vinculado_automaticamente?: boolean;
  mensaje?: string;
  error?: string;
}

const DURACIONES_RAPIDAS = [15, 30, 45, 60, 90, 120] as const;

export function ServiciosSection() {
  const [servicios, setServicios] = useState<ServicioItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);

  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [duracionTexto, setDuracionTexto] = useState('30');
  const [precioTexto, setPrecioTexto] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [accionEnCursoId, setAccionEnCursoId] = useState<string | null>(null);
  const [confirmandoEliminarId, setConfirmandoEliminarId] = useState<string | null>(null);

  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const formCardRef = useRef<HTMLDivElement | null>(null);

  const cargarServicios = useCallback(async (signal?: AbortSignal) => {
    try {
      setCargando(true);
      setErrorCarga(null);

      const response = await fetch('/api/admin/servicios', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        signal,
      });

      const data = (await response.json()) as ListarServiciosResponse;
      if (!response.ok || !data.ok || !data.servicios) {
        throw new Error(data.error ?? `Error HTTP ${response.status}`);
      }

      setServicios(data.servicios);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setErrorCarga(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el catálogo de servicios.',
      );
    } finally {
      if (!signal?.aborted) {
        setCargando(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void cargarServicios(controller.signal);
    return () => {
      controller.abort();
    };
  }, [cargarServicios]);

  function limpiarFormulario() {
    setEditandoId(null);
    setNombre('');
    setDescripcion('');
    setDuracionTexto('30');
    setPrecioTexto('');
    setErrorFormulario(null);
  }

  function abrirCrearServicio() {
    limpiarFormulario();
    setMensajeExito(null);
    setFormularioAbierto(true);
  }

  function abrirEditarServicio(servicio: ServicioItem) {
    setEditandoId(servicio.id);
    setNombre(servicio.nombre);
    setDescripcion(servicio.descripcion ?? '');
    setDuracionTexto(String(servicio.duracion_minutos));
    setPrecioTexto(String(servicio.precio_actual));
    setErrorFormulario(null);
    setMensajeExito(null);
    setConfirmandoEliminarId(null);
    setFormularioAbierto(true);

    setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  }

  function cerrarFormulario() {
    setFormularioAbierto(false);
    limpiarFormulario();
  }

  async function handleGuardarServicio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFormulario(null);
    setMensajeExito(null);

    const duracionNumero =
      duracionTexto.trim() === '' ? Number.NaN : Number(duracionTexto);
    const precioNumero =
      precioTexto.trim() === '' ? Number.NaN : Number(precioTexto.replace(',', '.'));

    if (editandoId) {
      const validacion = actualizarServicioSchema.safeParse({
        nombre,
        descripcion,
        duracion_minutos: duracionNumero,
        precio_actual: precioNumero,
      });

      if (!validacion.success) {
        setErrorFormulario(
          validacion.error.issues[0]?.message ?? 'Revisá los datos del servicio.',
        );
        return;
      }

      try {
        setGuardando(true);
        const response = await fetch(`/api/admin/servicios/${editandoId}`, {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(validacion.data),
        });

        const data = (await response.json()) as MutarServicioResponse;
        if (!response.ok || !data.ok || !data.servicio) {
          setErrorFormulario(data.error ?? 'No se pudo actualizar el servicio.');
          return;
        }

        setServicios((prev) =>
          prev.map((item) => (item.id === data.servicio!.id ? data.servicio! : item)),
        );
        cerrarFormulario();
        setMensajeExito(`Servicio "${data.servicio.nombre}" actualizado correctamente.`);
      } catch {
        setErrorFormulario('No se pudo conectar con el servidor. Intentá nuevamente.');
      } finally {
        setGuardando(false);
      }
      return;
    }

    const validacion = crearServicioSchema.safeParse({
      nombre,
      descripcion,
      duracion_minutos: duracionNumero,
      precio_actual: precioNumero,
      activo: true,
    });

    if (!validacion.success) {
      setErrorFormulario(
        validacion.error.issues[0]?.message ?? 'Revisá los datos del servicio.',
      );
      return;
    }

    try {
      setGuardando(true);
      const response = await fetch('/api/admin/servicios', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(validacion.data),
      });

      const data = (await response.json()) as MutarServicioResponse;
      if (!response.ok || !data.ok || !data.servicio) {
        setErrorFormulario(data.error ?? 'No se pudo crear el servicio.');
        return;
      }

      setServicios((prev) => [data.servicio!, ...prev]);
      cerrarFormulario();
      setMensajeExito(
        data.vinculado_automaticamente
          ? `Servicio "${data.servicio.nombre}" creado y vinculado automáticamente al peluquero activo del local.`
          : `Servicio "${data.servicio.nombre}" creado correctamente.`,
      );
    } catch {
      setErrorFormulario('No se pudo conectar con el servidor. Intentá nuevamente.');
    } finally {
      setGuardando(false);
    }
  }

  async function handleAlternarActivo(servicio: ServicioItem) {
    try {
      setAccionEnCursoId(servicio.id);
      setMensajeExito(null);
      setErrorCarga(null);

      const nuevoEstado = !servicio.activo;
      const response = await fetch(`/api/admin/servicios/${servicio.id}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ activo: nuevoEstado }),
      });

      const data = (await response.json()) as MutarServicioResponse;
      if (!response.ok || !data.ok || !data.servicio) {
        setErrorCarga(data.error ?? 'No se pudo cambiar el estado del servicio.');
        return;
      }

      setServicios((prev) =>
        prev.map((item) => (item.id === data.servicio!.id ? data.servicio! : item)),
      );
      setMensajeExito(
        nuevoEstado
          ? `Servicio "${data.servicio.nombre}" reactivado.`
          : `Servicio "${data.servicio.nombre}" pausado (no se ofrecerá en reservas nuevas).`,
      );
    } catch {
      setErrorCarga('Error de conexión al cambiar el estado del servicio.');
    } finally {
      setAccionEnCursoId(null);
    }
  }

  async function handleConfirmarEliminar(servicio: ServicioItem) {
    try {
      setAccionEnCursoId(servicio.id);
      setMensajeExito(null);
      setErrorCarga(null);

      const response = await fetch(`/api/admin/servicios/${servicio.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });

      const data = (await response.json()) as MutarServicioResponse;
      if (!response.ok || !data.ok) {
        setErrorCarga(data.error ?? 'No se pudo eliminar el servicio.');
        return;
      }

      setServicios((prev) => prev.filter((item) => item.id !== servicio.id));
      setConfirmandoEliminarId(null);
      if (editandoId === servicio.id) {
        cerrarFormulario();
      }
      setMensajeExito(`Servicio "${servicio.nombre}" eliminado del catálogo.`);
    } catch {
      setErrorCarga('Error de conexión al eliminar el servicio.');
    } finally {
      setAccionEnCursoId(null);
    }
  }

  const totalActivos = servicios.filter((s) => s.activo).length;
  const totalPausados = servicios.length - totalActivos;

  return (
    <div className="space-y-5">
      {/* Barra de resumen y botón principal */}
      <div
        className="flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
        style={{
          backgroundColor: 'var(--color-brand-surface)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div>
          <p className="text-sm font-semibold">
            {servicios.length === 0
              ? 'Sin servicios cargados todavía'
              : `${servicios.length} ${servicios.length === 1 ? 'servicio' : 'servicios'} en catálogo`}
          </p>
          {servicios.length > 0 && (
            <p
              className="mt-0.5 text-xs"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {totalActivos} {totalActivos === 1 ? 'activo' : 'activos'}
              {totalPausados > 0 ? ` · ${totalPausados} ${totalPausados === 1 ? 'pausado' : 'pausados'}` : ''}
            </p>
          )}
        </div>

        {!formularioAbierto && (
          <button
            type="button"
            onClick={abrirCrearServicio}
            className="w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:opacity-95 sm:w-auto"
            style={{
              backgroundColor: 'var(--color-brand-primary)',
              color: 'var(--color-brand-primary-fg)',
            }}
          >
            + Nuevo servicio
          </button>
        )}
      </div>

      {/* Mensajes de éxito y error general */}
      {mensajeExito && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-success-bg)',
            borderColor: 'var(--status-success-border)',
            color: 'var(--status-success-text)',
          }}
        >
          <span>{mensajeExito}</span>
          <button
            type="button"
            onClick={() => setMensajeExito(null)}
            className="cursor-pointer text-xs font-semibold underline underline-offset-2"
          >
            Cerrar
          </button>
        </div>
      )}

      {errorCarga && (
        <div
          role="alert"
          className="rounded-xl border px-4 py-3 text-sm"
          style={{
            backgroundColor: 'var(--status-error-bg)',
            borderColor: 'var(--status-error-border)',
            color: 'var(--status-error-text)',
          }}
        >
          {errorCarga}
        </div>
      )}

      {/* Formulario de alta / edición */}
      {formularioAbierto && (
        <div
          ref={formCardRef}
          className="rounded-2xl border p-5 shadow-sm sm:p-6"
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <div className="flex items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--color-brand-border)' }}>
            <h2 className="text-base font-semibold">
              {editandoId ? 'Editar servicio' : 'Nuevo servicio'}
            </h2>
            <button
              type="button"
              onClick={cerrarFormulario}
              disabled={guardando}
              className="cursor-pointer text-xs font-semibold underline underline-offset-2"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Cancelar
            </button>
          </div>

          <form
            onSubmit={(e) => void handleGuardarServicio(e)}
            className="mt-4 space-y-4"
            noValidate
          >
            {errorFormulario && (
              <div
                role="alert"
                className="rounded-xl border px-4 py-3 text-sm"
                style={{
                  backgroundColor: 'var(--status-error-bg)',
                  borderColor: 'var(--status-error-border)',
                  color: 'var(--status-error-text)',
                }}
              >
                {errorFormulario}
              </div>
            )}

            <div>
              <label
                htmlFor="servicio-nombre"
                className="block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Nombre del servicio *
              </label>
              <input
                id="servicio-nombre"
                type="text"
                maxLength={100}
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                disabled={guardando}
                placeholder="Ej. Corte clásico, Corte + Barba, Coloración..."
                className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
                style={{
                  backgroundColor: 'var(--color-brand-surface)',
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                  ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="servicio-descripcion"
                className="block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Descripción breve (opcional)
              </label>
              <textarea
                id="servicio-descripcion"
                rows={2}
                maxLength={255}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                disabled={guardando}
                placeholder="Detalle opcional que verá el cliente al elegir el servicio."
                className="mt-1.5 w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
                style={{
                  backgroundColor: 'var(--color-brand-surface)',
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                  ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="servicio-duracion"
                  className="block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--color-brand-text-muted)' }}
                >
                  Duración en minutos (múltiplo de 15) *
                </label>
                <input
                  id="servicio-duracion"
                  type="number"
                  inputMode="numeric"
                  min={15}
                  max={720}
                  step={15}
                  required
                  value={duracionTexto}
                  onChange={(e) => setDuracionTexto(e.target.value)}
                  disabled={guardando}
                  className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
                  style={{
                    backgroundColor: 'var(--color-brand-surface)',
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text)',
                    ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
                  }}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DURACIONES_RAPIDAS.map((min) => {
                    const seleccionada = Number(duracionTexto) === min;
                    return (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setDuracionTexto(String(min))}
                        disabled={guardando}
                        className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition"
                        style={
                          seleccionada
                            ? {
                                backgroundColor: 'var(--color-brand-accent)',
                                borderColor: 'var(--color-brand-accent)',
                                color: 'var(--color-brand-accent-fg)',
                              }
                            : {
                                backgroundColor: 'var(--color-brand-bg)',
                                borderColor: 'var(--color-brand-border)',
                                color: 'var(--color-brand-text-muted)',
                              }
                        }
                      >
                        {min} min
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="servicio-precio"
                  className="block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--color-brand-text-muted)' }}
                >
                  Precio actual (ARS) *
                </label>
                <input
                  id="servicio-precio"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  required
                  value={precioTexto}
                  onChange={(e) => setPrecioTexto(e.target.value)}
                  disabled={guardando}
                  placeholder="Ej. 12000"
                  className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
                  style={{
                    backgroundColor: 'var(--color-brand-surface)',
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text)',
                    ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
                  }}
                />
                <p
                  className="mt-2 text-xs"
                  style={{ color: 'var(--color-brand-text-muted)' }}
                >
                  Los turnos ya reservados conservan su precio histórico.
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={cerrarFormulario}
                disabled={guardando}
                className="cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-85 disabled:opacity-60"
                style={{
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardando}
                className="cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--color-brand-primary)',
                  color: 'var(--color-brand-primary-fg)',
                }}
              >
                {guardando
                  ? 'Guardando...'
                  : editandoId
                    ? 'Guardar cambios'
                    : 'Crear servicio'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Listado de servicios */}
      {cargando ? (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Cargando servicios...
          </p>
        </div>
      ) : servicios.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <p className="text-base font-semibold">Todavía no cargaste servicios</p>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Agregá tu primer servicio (por ejemplo, Corte de 30 o 45 minutos) para empezar a armar tu catálogo.
          </p>
          {!formularioAbierto && (
            <button
              type="button"
              onClick={abrirCrearServicio}
              className="mt-4 cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:opacity-95"
              style={{
                backgroundColor: 'var(--color-brand-primary)',
                color: 'var(--color-brand-primary-fg)',
              }}
            >
              + Crear primer servicio
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {servicios.map((servicio) => {
            const procesando = accionEnCursoId === servicio.id;
            const pidiendoConfirmacion = confirmandoEliminarId === servicio.id;

            return (
              <article
                key={servicio.id}
                className="rounded-2xl border p-4 shadow-sm transition sm:p-5"
                style={{
                  backgroundColor: 'var(--color-brand-surface)',
                  borderColor: 'var(--color-brand-border)',
                  opacity: servicio.activo ? 1 : 0.82,
                }}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold tracking-tight">
                        {servicio.nombre}
                      </h3>
                      <span
                        className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                        style={
                          servicio.activo
                            ? {
                                backgroundColor: 'var(--status-success-bg)',
                                borderColor: 'var(--status-success-border)',
                                color: 'var(--status-success-text)',
                              }
                            : {
                                backgroundColor: 'var(--status-warning-bg)',
                                borderColor: 'var(--status-warning-border)',
                                color: 'var(--status-warning-text)',
                              }
                        }
                      >
                        {servicio.activo ? 'Activo' : 'Pausado'}
                      </span>
                    </div>

                    {servicio.descripcion && (
                      <p
                        className="text-sm"
                        style={{ color: 'var(--color-brand-text-muted)' }}
                      >
                        {servicio.descripcion}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold">
                      <span
                        className="inline-flex items-center rounded-lg border px-2.5 py-1"
                        style={{
                          backgroundColor: 'var(--color-brand-bg)',
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text)',
                        }}
                      >
                        Duración: {formatearDuracionMinutos(servicio.duracion_minutos)}
                      </span>
                      <span
                        className="inline-flex items-center rounded-lg px-2.5 py-1"
                        style={{
                          backgroundColor: 'var(--color-brand-accent)',
                          color: 'var(--color-brand-accent-fg)',
                        }}
                      >
                        {formatearMonedaARS(servicio.precio_actual)}
                      </span>
                    </div>
                  </div>

                  {/* Botonera de acciones */}
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    {pidiendoConfirmacion ? (
                      <div
                        className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2"
                        style={{
                          backgroundColor: 'var(--status-error-bg)',
                          borderColor: 'var(--status-error-border)',
                          color: 'var(--status-error-text)',
                        }}
                      >
                        <span className="text-xs font-semibold">
                          ¿Eliminar servicio?
                        </span>
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() => void handleConfirmarEliminar(servicio)}
                          className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:opacity-85 disabled:opacity-50"
                          style={{
                            borderColor: 'var(--status-error-border)',
                            color: 'var(--status-error-text)',
                          }}
                        >
                          {procesando ? 'Eliminando...' : 'Sí, eliminar'}
                        </button>
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() => setConfirmandoEliminarId(null)}
                          className="cursor-pointer text-xs font-medium underline underline-offset-2"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() => abrirEditarServicio(servicio)}
                          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                          style={{
                            borderColor: 'var(--color-brand-border)',
                            color: 'var(--color-brand-text)',
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() => void handleAlternarActivo(servicio)}
                          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                          style={{
                            borderColor: 'var(--color-brand-border)',
                            color: 'var(--color-brand-text)',
                          }}
                        >
                          {procesando
                            ? 'Procesando...'
                            : servicio.activo
                              ? 'Pausar'
                              : 'Reactivar'}
                        </button>
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() => setConfirmandoEliminarId(servicio.id)}
                          className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                          style={{
                            backgroundColor: 'var(--status-error-bg)',
                            borderColor: 'var(--status-error-border)',
                            color: 'var(--status-error-text)',
                          }}
                        >
                          Eliminar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
