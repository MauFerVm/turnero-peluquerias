import { useCallback, useEffect, useRef, useState } from 'react';
import type { ServicioItem } from '../../../shared/schemas/servicios';
import {
  StatusNotice,
  type StatusNoticeVariant,
} from '../../components/StatusNotice';
import { ServicioFormCard } from './servicios/ServicioFormCard';
import { ServicioItemCard } from './servicios/ServicioItemCard';
import {
  actualizarServicioApi,
  eliminarServicioApi,
  listarServiciosApi,
} from './servicios/serviciosApi';

export function ServiciosSection() {
  const [servicios, setServicios] = useState<ServicioItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCargaInicial, setErrorCargaInicial] = useState<string | null>(
    null,
  );
  const [aviso, setAviso] = useState<{
    variant: StatusNoticeVariant;
    message: string;
    seq: number;
  } | null>(null);

  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [editandoServicio, setEditandoServicio] = useState<ServicioItem | null>(
    null,
  );
  const [formMountSeq, setFormMountSeq] = useState(0);

  const [accionEnCursoId, setAccionEnCursoId] = useState<string | null>(null);
  const [confirmandoEliminarId, setConfirmandoEliminarId] = useState<
    string | null
  >(null);

  const formCardRef = useRef<HTMLDivElement | null>(null);

  function mostrarAviso(variant: StatusNoticeVariant, message: string) {
    setAviso((prev) => ({ variant, message, seq: (prev?.seq ?? 0) + 1 }));
  }

  const cargarServicios = useCallback(async (signal?: AbortSignal) => {
    try {
      setCargando(true);
      setErrorCargaInicial(null);
      const lista = await listarServiciosApi(signal);
      setServicios(lista);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setErrorCargaInicial(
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

  function abrirCrearServicio() {
    setEditandoServicio(null);
    setFormMountSeq((prev) => prev + 1);
    setAviso(null);
    setConfirmandoEliminarId(null);
    setFormularioAbierto(true);
  }

  function abrirEditarServicio(servicio: ServicioItem) {
    setEditandoServicio(servicio);
    setFormMountSeq((prev) => prev + 1);
    setAviso(null);
    setConfirmandoEliminarId(null);
    setFormularioAbierto(true);

    requestAnimationFrame(() => {
      formCardRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    });
  }

  function cerrarFormulario() {
    setFormularioAbierto(false);
    setEditandoServicio(null);
  }

  function handleServicioGuardado(
    servicio: ServicioItem,
    esEdicion: boolean,
    mensaje: string,
  ) {
    if (esEdicion) {
      setServicios((prev) =>
        prev.map((item) => (item.id === servicio.id ? servicio : item)),
      );
    } else {
      setServicios((prev) => [servicio, ...prev]);
    }

    cerrarFormulario();
    mostrarAviso('success', mensaje);
  }

  async function handleAlternarActivo(servicio: ServicioItem) {
    setAccionEnCursoId(servicio.id);
    setAviso(null);

    const nuevoEstado = !servicio.activo;
    const resultado = await actualizarServicioApi(
      servicio.id,
      { activo: nuevoEstado },
      'No se pudo cambiar el estado del servicio.',
      'Error de conexión al cambiar el estado del servicio.',
    );
    setAccionEnCursoId(null);

    if (!resultado.ok) {
      mostrarAviso('error', resultado.error);
      return;
    }

    setServicios((prev) =>
      prev.map((item) =>
        item.id === resultado.data.id ? resultado.data : item,
      ),
    );
    mostrarAviso(
      'success',
      nuevoEstado
        ? `Servicio "${resultado.data.nombre}" reactivado.`
        : `Servicio "${resultado.data.nombre}" pausado (no se ofrecerá en reservas nuevas).`,
    );
  }

  async function handleConfirmarEliminar(servicio: ServicioItem) {
    setAccionEnCursoId(servicio.id);
    setAviso(null);

    const resultado = await eliminarServicioApi(servicio.id);
    setAccionEnCursoId(null);

    if (!resultado.ok) {
      mostrarAviso('error', resultado.error);
      return;
    }

    setServicios((prev) => prev.filter((item) => item.id !== servicio.id));
    setConfirmandoEliminarId(null);
    if (editandoServicio?.id === servicio.id) {
      cerrarFormulario();
    }
    mostrarAviso('success', `Servicio "${servicio.nombre}" eliminado del catálogo.`);
  }

  const totalActivos = servicios.filter((s) => s.activo).length;
  const totalPausados = servicios.length - totalActivos;

  const formInstanceKey = editandoServicio
    ? `edit-${editandoServicio.id}-${formMountSeq}`
    : `create-new-${formMountSeq}`;

  return (
    <div className="space-y-5">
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
              {totalPausados > 0
                ? ` · ${totalPausados} ${totalPausados === 1 ? 'pausado' : 'pausados'}`
                : ''}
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

      <StatusNotice
        variant={aviso?.variant ?? 'success'}
        message={aviso?.message ?? null}
        triggerKey={aviso?.seq}
        onClose={() => setAviso(null)}
      />

      {errorCargaInicial && (
        <div role="alert" className="ui-alert-error">
          <p className="font-semibold">No se pudieron cargar los servicios</p>
          <p className="mt-1">{errorCargaInicial}</p>
          <button
            type="button"
            onClick={() => void cargarServicios()}
            className="mt-3 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: 'var(--status-error-border)' }}
          >
            Reintentar
          </button>
        </div>
      )}

      {formularioAbierto && (
        <ServicioFormCard
          key={formInstanceKey}
          cardRef={formCardRef}
          editandoServicio={editandoServicio}
          onGuardado={handleServicioGuardado}
          onCancelar={cerrarFormulario}
        />
      )}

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
      ) : errorCargaInicial ? null : servicios.length === 0 ? (
        <div
          className="rounded-2xl border p-8 text-center"
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <p className="text-base font-semibold">
            Todavía no cargaste servicios
          </p>
          <p
            className="mt-1 text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Agregá tu primer servicio (por ejemplo, Corte de 30 o 45 minutos)
            para empezar a armar tu catálogo.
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
          {servicios.map((servicio) => (
            <ServicioItemCard
              key={servicio.id}
              servicio={servicio}
              procesando={accionEnCursoId === servicio.id}
              pidiendoConfirmacion={confirmandoEliminarId === servicio.id}
              onAbrirEditar={abrirEditarServicio}
              onAlternarActivo={(s) => void handleAlternarActivo(s)}
              onCambiarConfirmacionEliminar={setConfirmandoEliminarId}
              onConfirmarEliminar={(s) => void handleConfirmarEliminar(s)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
