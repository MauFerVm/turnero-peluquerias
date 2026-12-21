import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { UsuarioAutenticadoPublico } from '../../../shared/schemas/auth';
import type { MiembroEquipoItem } from '../../../shared/schemas/equipo';
import type { ServicioItem } from '../../../shared/schemas/servicios';
import { EquipoFormCard } from './equipo/EquipoFormCard';
import {
  actualizarMiembroEquipoApi,
  eliminarMiembroEquipoApi,
  obtenerEquipoYCatalogoApi,
} from './equipo/equipoApi';
import { MiembroEquipoCard } from './equipo/MiembroEquipoCard';

export interface EquipoSectionProps {
  usuarioActual: UsuarioAutenticadoPublico;
  onUsuarioActualizado?: (usuario: UsuarioAutenticadoPublico) => void;
}

export function EquipoSection({
  usuarioActual,
  onUsuarioActualizado,
}: EquipoSectionProps) {
  const [miembros, setMiembros] = useState<MiembroEquipoItem[]>([]);
  const [serviciosCatalogo, setServiciosCatalogo] = useState<ServicioItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [editandoMiembro, setEditandoMiembro] =
    useState<MiembroEquipoItem | null>(null);
  const [formMountSeq, setFormMountSeq] = useState(0);

  const [editandoServiciosMiembroId, setEditandoServiciosMiembroId] = useState<
    string | null
  >(null);
  const [accionEnCursoId, setAccionEnCursoId] = useState<string | null>(null);
  const [confirmandoEliminarId, setConfirmandoEliminarId] = useState<
    string | null
  >(null);

  const formCardRef = useRef<HTMLDivElement | null>(null);

  const serviciosPorId = useMemo(() => {
    const map = new Map<string, ServicioItem>();
    for (const s of serviciosCatalogo) {
      map.set(s.id, s);
    }
    return map;
  }, [serviciosCatalogo]);

  const cargarEquipo = useCallback(async (signal?: AbortSignal) => {
    try {
      setCargando(true);
      setErrorCarga(null);
      const data = await obtenerEquipoYCatalogoApi(signal);
      setMiembros(data.miembros);
      setServiciosCatalogo(data.servicios_catalogo);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setErrorCarga(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el listado del equipo.',
      );
    } finally {
      if (!signal?.aborted) {
        setCargando(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void cargarEquipo(controller.signal);
    return () => {
      controller.abort();
    };
  }, [cargarEquipo]);

  function abrirCrearPeluquero() {
    setEditandoMiembro(null);
    setFormMountSeq((prev) => prev + 1);
    setMensajeExito(null);
    setEditandoServiciosMiembroId(null);
    setConfirmandoEliminarId(null);
    setFormularioAbierto(true);
  }

  function abrirEditarMiembro(miembro: MiembroEquipoItem) {
    setEditandoMiembro(miembro);
    setFormMountSeq((prev) => prev + 1);
    setMensajeExito(null);
    setEditandoServiciosMiembroId(null);
    setConfirmandoEliminarId(null);
    setFormularioAbierto(true);

    setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  }

  function cerrarFormulario() {
    setFormularioAbierto(false);
    setEditandoMiembro(null);
  }

  function handleMiembroGuardado(
    miembro: MiembroEquipoItem,
    esEdicion: boolean,
    mensaje: string,
  ) {
    if (esEdicion) {
      setMiembros((prev) =>
        prev.map((m) => (m.id === miembro.id ? miembro : m)),
      );
      if (miembro.id === usuarioActual.id && onUsuarioActualizado) {
        onUsuarioActualizado({
          id: miembro.id,
          nombre: miembro.nombre,
          apellido: miembro.apellido,
          correo: miembro.correo,
          rol: miembro.rol,
          es_peluquero: miembro.es_peluquero,
        });
      }
    } else {
      setMiembros((prev) => [...prev, miembro]);
    }

    cerrarFormulario();
    setMensajeExito(mensaje);
  }

  function handleAbrirEspecialidades(miembro: MiembroEquipoItem) {
    setEditandoServiciosMiembroId(miembro.id);
    setConfirmandoEliminarId(null);
    setMensajeExito(null);
    setErrorCarga(null);
  }

  function handleEspecialidadesGuardadas(actualizado: MiembroEquipoItem) {
    setMiembros((prev) =>
      prev.map((m) => (m.id === actualizado.id ? actualizado : m)),
    );
    setEditandoServiciosMiembroId(null);
    setErrorCarga(null);
    setMensajeExito(
      `Especialidades de ${actualizado.nombre} ${actualizado.apellido} actualizadas.`,
    );
  }

  async function handleAlternarActivo(miembro: MiembroEquipoItem) {
    setAccionEnCursoId(miembro.id);
    setErrorCarga(null);
    setMensajeExito(null);

    const nuevoEstado = !miembro.activo;
    const resultado = await actualizarMiembroEquipoApi(
      miembro.id,
      { activo: nuevoEstado },
      'No se pudo cambiar el estado del usuario.',
      'Error de conexión al actualizar el estado del integrante.',
    );
    setAccionEnCursoId(null);

    if (!resultado.ok) {
      setErrorCarga(resultado.error);
      return;
    }

    setMiembros((prev) =>
      prev.map((m) => (m.id === resultado.data.id ? resultado.data : m)),
    );
    setMensajeExito(
      nuevoEstado
        ? `${resultado.data.nombre} ${resultado.data.apellido} fue reactivado.`
        : `${resultado.data.nombre} ${resultado.data.apellido} fue desactivado (no podrá iniciar sesión ni recibir reservas nuevas).`,
    );
  }

  async function handleConfirmarEliminar(miembro: MiembroEquipoItem) {
    setAccionEnCursoId(miembro.id);
    setErrorCarga(null);
    setMensajeExito(null);

    const resultado = await eliminarMiembroEquipoApi(miembro.id);
    setAccionEnCursoId(null);

    if (!resultado.ok) {
      setErrorCarga(resultado.error);
      return;
    }

    setMiembros((prev) => prev.filter((m) => m.id !== miembro.id));
    setConfirmandoEliminarId(null);
    if (editandoMiembro?.id === miembro.id) {
      cerrarFormulario();
    }
    if (editandoServiciosMiembroId === miembro.id) {
      setEditandoServiciosMiembroId(null);
    }
    setMensajeExito(
      `Integrante "${miembro.nombre} ${miembro.apellido}" eliminado del equipo.`,
    );
  }

  const peluquerosActivosCount = miembros.filter(
    (m) => m.es_peluquero && m.activo,
  ).length;

  const formInstanceKey = editandoMiembro
    ? `edit-${editandoMiembro.id}-${formMountSeq}`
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
            {miembros.length === 0
              ? 'Equipo del local'
              : `${miembros.length} ${miembros.length === 1 ? 'integrante' : 'integrantes'} en el local`}
          </p>
          {miembros.length > 0 && (
            <p
              className="mt-0.5 text-xs"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              {peluquerosActivosCount}{' '}
              {peluquerosActivosCount === 1
                ? 'profesional activo atendiendo turnos'
                : 'profesionales activos atendiendo turnos'}
            </p>
          )}
        </div>

        {!formularioAbierto && (
          <button
            type="button"
            onClick={abrirCrearPeluquero}
            className="w-full cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:opacity-95 sm:w-auto"
            style={{
              backgroundColor: 'var(--color-brand-primary)',
              color: 'var(--color-brand-primary-fg)',
            }}
          >
            + Nuevo peluquero
          </button>
        )}
      </div>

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

      {formularioAbierto && (
        <EquipoFormCard
          key={formInstanceKey}
          cardRef={formCardRef}
          editandoMiembro={editandoMiembro}
          serviciosCatalogo={serviciosCatalogo}
          onGuardado={handleMiembroGuardado}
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
            Cargando equipo...
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {miembros.map((miembro) => (
            <MiembroEquipoCard
              key={miembro.id}
              miembro={miembro}
              esCuentaActual={miembro.id === usuarioActual.id}
              serviciosCatalogo={serviciosCatalogo}
              serviciosPorId={serviciosPorId}
              procesando={accionEnCursoId === miembro.id}
              pidiendoConfirmacion={confirmandoEliminarId === miembro.id}
              editandoEspecialidades={
                editandoServiciosMiembroId === miembro.id
              }
              onAbrirEditar={abrirEditarMiembro}
              onAbrirEspecialidades={handleAbrirEspecialidades}
              onCerrarEspecialidades={() => setEditandoServiciosMiembroId(null)}
              onEspecialidadesGuardadas={handleEspecialidadesGuardadas}
              onErrorOperacion={(msg) => {
                setMensajeExito(null);
                setErrorCarga(msg);
              }}
              onAlternarActivo={(m) => void handleAlternarActivo(m)}
              onCambiarConfirmacionEliminar={setConfirmandoEliminarId}
              onConfirmarEliminar={(m) => void handleConfirmarEliminar(m)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
