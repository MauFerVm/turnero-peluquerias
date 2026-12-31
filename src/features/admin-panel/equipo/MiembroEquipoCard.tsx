import { useState } from 'react';
import {
  asignarServiciosMiembroSchema,
  type MiembroEquipoItem,
} from '../../../../shared/schemas/equipo';
import type { ServicioItem } from '../../../../shared/schemas/servicios';
import { formatearDuracionMinutos } from '../../../lib/moneda';
import { guardarEspecialidadesMiembroApi } from './equipoApi';
import { SelectorServiciosPeluquero } from './SelectorServiciosPeluquero';

export interface MiembroEquipoCardProps {
  miembro: MiembroEquipoItem;
  esCuentaActual: boolean;
  serviciosCatalogo: ServicioItem[];
  serviciosPorId: ReadonlyMap<string, ServicioItem>;
  procesando: boolean;
  pidiendoConfirmacion: boolean;
  editandoEspecialidades: boolean;
  onAbrirEditar: (miembro: MiembroEquipoItem) => void;
  onAbrirEspecialidades: (miembro: MiembroEquipoItem) => void;
  onCerrarEspecialidades: () => void;
  onEspecialidadesGuardadas: (miembroActualizado: MiembroEquipoItem) => void;
  onLimpiarAvisos?: () => void;
  onErrorOperacion: (mensaje: string) => void;
  onAlternarActivo: (miembro: MiembroEquipoItem) => void;
  onCambiarConfirmacionEliminar: (miembroId: string | null) => void;
  onConfirmarEliminar: (miembro: MiembroEquipoItem) => void;
}

export function MiembroEquipoCard({
  miembro,
  esCuentaActual,
  serviciosCatalogo,
  serviciosPorId,
  procesando,
  pidiendoConfirmacion,
  editandoEspecialidades,
  onAbrirEditar,
  onAbrirEspecialidades,
  onCerrarEspecialidades,
  onEspecialidadesGuardadas,
  onLimpiarAvisos,
  onErrorOperacion,
  onAlternarActivo,
  onCambiarConfirmacionEliminar,
  onConfirmarEliminar,
}: MiembroEquipoCardProps) {
  const [seleccionServiciosIds, setSeleccionServiciosIds] = useState<string[]>(
    miembro.servicio_ids,
  );
  const [guardandoServicios, setGuardandoServicios] = useState(false);

  const esAdminPropioOPrincipal = esCuentaActual || miembro.rol === 'admin';

  function handleTogglePanelEspecialidades() {
    if (editandoEspecialidades) {
      onCerrarEspecialidades();
      return;
    }
    setSeleccionServiciosIds(miembro.servicio_ids);
    onAbrirEspecialidades(miembro);
  }

  async function handleGuardarEspecialidades() {
    onLimpiarAvisos?.();
    const validacion = asignarServiciosMiembroSchema.safeParse({
      servicio_ids: seleccionServiciosIds,
    });

    if (!validacion.success) {
      onErrorOperacion(
        validacion.error.issues[0]?.message ??
          'Selección de servicios inválida.',
      );
      return;
    }

    setGuardandoServicios(true);
    const resultado = await guardarEspecialidadesMiembroApi(
      miembro.id,
      validacion.data,
    );
    setGuardandoServicios(false);

    if (!resultado.ok) {
      onErrorOperacion(resultado.error);
      return;
    }

    onEspecialidadesGuardadas(resultado.data);
  }

  return (
    <article
      className="rounded-2xl border p-4 shadow-sm transition sm:p-5"
      style={{
        backgroundColor: 'var(--color-brand-surface)',
        borderColor: 'var(--color-brand-border)',
        opacity: miembro.activo ? 1 : 0.82,
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold tracking-tight">
              {miembro.nombre} {miembro.apellido}
            </h3>

            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
              style={{
                backgroundColor: 'var(--color-brand-primary)',
                color: 'var(--color-brand-primary-fg)',
              }}
            >
              {miembro.rol === 'admin' ? 'Admin' : 'Peluquero'}
            </span>

            {esCuentaActual && (
              <span
                className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--color-brand-bg)',
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text-muted)',
                }}
              >
                Tu cuenta
              </span>
            )}

            {miembro.rol === 'admin' && miembro.es_peluquero && (
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--color-brand-accent)',
                  color: 'var(--color-brand-accent-fg)',
                }}
              >
                Atiende turnos
              </span>
            )}

            <span
              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold"
              style={
                miembro.activo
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
              {miembro.activo ? 'Activo' : 'Inactivo'}
            </span>
          </div>

          <p
            className="text-sm"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {miembro.correo}
          </p>

          {miembro.es_peluquero ? (
            <div className="pt-1">
              <p
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Servicios asignados ({miembro.servicio_ids.length})
              </p>

              {miembro.servicio_ids.length === 0 ? (
                <p
                  className="mt-1.5 inline-block rounded-lg border px-2.5 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--status-warning-bg)',
                    borderColor: 'var(--status-warning-border)',
                    color: 'var(--status-warning-text)',
                  }}
                >
                  Sin servicios asignados todavía
                </p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {miembro.servicio_ids.map((servicioId) => {
                    const srv = serviciosPorId.get(servicioId);
                    if (!srv) {
                      return null;
                    }
                    return (
                      <span
                        key={servicioId}
                        className="inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-medium"
                        style={{
                          backgroundColor: 'var(--color-brand-bg)',
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text)',
                        }}
                      >
                        {srv.nombre} (
                        {formatearDuracionMinutos(srv.duracion_minutos)})
                        {!srv.activo ? ' · pausado' : ''}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <p
              className="pt-1 text-xs"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Rol exclusivamente administrativo (no recibe turnos de clientes).
            </p>
          )}
        </div>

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
                ¿Eliminar peluquero?
              </span>
              <button
                type="button"
                disabled={procesando}
                onClick={() => onConfirmarEliminar(miembro)}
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
                onClick={() => onCambiarConfirmacionEliminar(null)}
                className="cursor-pointer text-xs font-medium underline underline-offset-2"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <>
              {miembro.es_peluquero && (
                <button
                  type="button"
                  disabled={procesando}
                  onClick={handleTogglePanelEspecialidades}
                  className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-90 disabled:opacity-50"
                  style={
                    editandoEspecialidades
                      ? {
                          backgroundColor: 'var(--color-brand-accent)',
                          borderColor: 'var(--color-brand-accent)',
                          color: 'var(--color-brand-accent-fg)',
                        }
                      : {
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text)',
                        }
                  }
                >
                  {editandoEspecialidades
                    ? 'Cerrando servicios'
                    : 'Gestionar servicios'}
                </button>
              )}

              <button
                type="button"
                disabled={procesando}
                onClick={() => onAbrirEditar(miembro)}
                className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                style={{
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                }}
              >
                Editar
              </button>

              {!esAdminPropioOPrincipal && (
                <>
                  <button
                    type="button"
                    disabled={procesando}
                    onClick={() => onAlternarActivo(miembro)}
                    className="cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:opacity-85 disabled:opacity-50"
                    style={{
                      borderColor: 'var(--color-brand-border)',
                      color: 'var(--color-brand-text)',
                    }}
                  >
                    {procesando
                      ? 'Procesando...'
                      : miembro.activo
                        ? 'Desactivar'
                        : 'Activar'}
                  </button>

                  <button
                    type="button"
                    disabled={procesando}
                    onClick={() => onCambiarConfirmacionEliminar(miembro.id)}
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
            </>
          )}
        </div>
      </div>

      {editandoEspecialidades && miembro.es_peluquero && (
        <div
          className="mt-4 rounded-xl border p-4"
          style={{
            backgroundColor: 'var(--color-brand-bg)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <SelectorServiciosPeluquero
            titulo={`Especialidades de ${miembro.nombre} ${miembro.apellido}`}
            tituloEsEncabezado
            subtitulo={`Seleccioná los servicios que realiza este profesional (${seleccionServiciosIds.length} seleccionados).`}
            textoTodos="Seleccionar todos"
            textoLimpiar="Limpiar"
            textoCatalogoVacio="No hay servicios creados en la sección Servicios todavía."
            serviciosCatalogo={serviciosCatalogo}
            seleccionadosIds={seleccionServiciosIds}
            disabled={guardandoServicios}
            onChange={setSeleccionServiciosIds}
          />

          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={guardandoServicios}
              onClick={onCerrarEspecialidades}
              className="cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:opacity-85 disabled:opacity-60"
              style={{
                borderColor: 'var(--color-brand-border)',
                color: 'var(--color-brand-text)',
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={guardandoServicios}
              onClick={() => void handleGuardarEspecialidades()}
              className="cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              style={{
                backgroundColor: 'var(--color-brand-primary)',
                color: 'var(--color-brand-primary-fg)',
              }}
            >
              {guardandoServicios ? 'Guardando...' : 'Guardar especialidades'}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
