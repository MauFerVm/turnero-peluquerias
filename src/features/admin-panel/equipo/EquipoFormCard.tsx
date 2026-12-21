import { type FormEvent, type RefObject, useState } from 'react';
import {
  actualizarMiembroEquipoSchema,
  crearPeluqueroSchema,
  type MiembroEquipoItem,
} from '../../../../shared/schemas/equipo';
import type { ServicioItem } from '../../../../shared/schemas/servicios';
import { actualizarMiembroEquipoApi, crearPeluqueroApi } from './equipoApi';
import { SelectorServiciosPeluquero } from './SelectorServiciosPeluquero';

export interface EquipoFormCardProps {
  cardRef: RefObject<HTMLDivElement | null>;
  editandoMiembro: MiembroEquipoItem | null;
  serviciosCatalogo: ServicioItem[];
  onGuardado: (
    miembro: MiembroEquipoItem,
    esEdicion: boolean,
    mensajeExito: string,
  ) => void;
  onCancelar: () => void;
}

export function EquipoFormCard({
  cardRef,
  editandoMiembro,
  serviciosCatalogo,
  onGuardado,
  onCancelar,
}: EquipoFormCardProps) {
  const [nombre, setNombre] = useState(editandoMiembro?.nombre ?? '');
  const [apellido, setApellido] = useState(editandoMiembro?.apellido ?? '');
  const [correo, setCorreo] = useState(editandoMiembro?.correo ?? '');
  const [contrasena, setContrasena] = useState('');
  const [mostrarContrasena, setMostrarContrasena] = useState(false);
  const [esPeluqueroAdmin, setEsPeluqueroAdmin] = useState(
    editandoMiembro?.es_peluquero ?? true,
  );
  const [serviciosAltaIds, setServiciosAltaIds] = useState<string[]>([]);
  const [guardandoForm, setGuardandoForm] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);

  async function handleSubmitFormulario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFormulario(null);

    if (editandoMiembro) {
      const payloadRaw: Record<string, unknown> = {
        nombre,
        apellido,
        correo,
      };

      if (contrasena.trim() !== '') {
        payloadRaw.contrasena = contrasena;
      }

      if (editandoMiembro.rol === 'admin') {
        payloadRaw.es_peluquero = esPeluqueroAdmin;
      }

      const validacion = actualizarMiembroEquipoSchema.safeParse(payloadRaw);
      if (!validacion.success) {
        setErrorFormulario(
          validacion.error.issues[0]?.message ?? 'Revisá los datos ingresados.',
        );
        return;
      }

      setGuardandoForm(true);
      const resultado = await actualizarMiembroEquipoApi(
        editandoMiembro.id,
        validacion.data,
      );
      setGuardandoForm(false);

      if (!resultado.ok) {
        setErrorFormulario(resultado.error);
        return;
      }

      onGuardado(
        resultado.data,
        true,
        `Datos de ${resultado.data.nombre} ${resultado.data.apellido} actualizados correctamente.`,
      );
      return;
    }

    const validacion = crearPeluqueroSchema.safeParse({
      nombre,
      apellido,
      correo,
      contrasena,
      activo: true,
      servicio_ids: serviciosAltaIds,
    });

    if (!validacion.success) {
      setErrorFormulario(
        validacion.error.issues[0]?.message ??
          'Revisá los datos del nuevo peluquero.',
      );
      return;
    }

    setGuardandoForm(true);
    const resultado = await crearPeluqueroApi(validacion.data);
    setGuardandoForm(false);

    if (!resultado.ok) {
      setErrorFormulario(resultado.error);
      return;
    }

    onGuardado(
      resultado.data,
      false,
      `Peluquero "${resultado.data.nombre} ${resultado.data.apellido}" dado de alta correctamente.`,
    );
  }

  return (
    <div
      ref={cardRef}
      className="rounded-2xl border p-5 shadow-sm sm:p-6"
      style={{
        backgroundColor: 'var(--color-brand-surface)',
        borderColor: 'var(--color-brand-border)',
      }}
    >
      <div
        className="flex items-center justify-between gap-3 border-b pb-3"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <div>
          <h2 className="text-base font-semibold">
            {editandoMiembro
              ? `Editar integrante: ${editandoMiembro.nombre} ${editandoMiembro.apellido}`
              : 'Dar de alta nuevo peluquero'}
          </h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            {editandoMiembro
              ? editandoMiembro.rol === 'admin'
                ? 'Cuenta de Administrador principal del local'
                : 'Cuenta con rol Peluquero'
              : 'Se creará con rol Peluquero (acceso exclusivo a su agenda, horarios y excepciones).'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCancelar}
          disabled={guardandoForm}
          className="cursor-pointer text-xs font-semibold underline underline-offset-2"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          Cancelar
        </button>
      </div>

      <form
        onSubmit={(e) => void handleSubmitFormulario(e)}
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="equipo-nombre"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Nombre *
            </label>
            <input
              id="equipo-nombre"
              type="text"
              maxLength={80}
              required
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              disabled={guardandoForm}
              placeholder="Ej. Martín"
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
              htmlFor="equipo-apellido"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Apellido *
            </label>
            <input
              id="equipo-apellido"
              type="text"
              maxLength={80}
              required
              value={apellido}
              onChange={(e) => setApellido(e.target.value)}
              disabled={guardandoForm}
              placeholder="Ej. Gómez"
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={{
                backgroundColor: 'var(--color-brand-surface)',
                borderColor: 'var(--color-brand-border)',
                color: 'var(--color-brand-text)',
                ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="equipo-correo"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Correo de acceso *
            </label>
            <input
              id="equipo-correo"
              type="email"
              inputMode="email"
              maxLength={150}
              required
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              disabled={guardandoForm}
              placeholder="martin@tupeluqueria.com.ar"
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
            <div className="flex items-center justify-between">
              <label
                htmlFor="equipo-contrasena"
                className="block text-xs font-semibold uppercase tracking-wide"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {editandoMiembro
                  ? 'Nueva contraseña (opcional)'
                  : 'Contraseña inicial *'}
              </label>
              <button
                type="button"
                onClick={() => setMostrarContrasena((prev) => !prev)}
                className="cursor-pointer text-xs font-medium underline underline-offset-2"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {mostrarContrasena ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            <input
              id="equipo-contrasena"
              type={mostrarContrasena ? 'text' : 'password'}
              autoComplete="new-password"
              maxLength={128}
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              disabled={guardandoForm}
              placeholder={
                editandoMiembro
                  ? 'Dejar vacío para mantener la actual'
                  : 'Mínimo 8 caracteres'
              }
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={{
                backgroundColor: 'var(--color-brand-surface)',
                borderColor: 'var(--color-brand-border)',
                color: 'var(--color-brand-text)',
                ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
              }}
            />
          </div>
        </div>

        {editandoMiembro?.rol === 'admin' && (
          <label
            className="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <input
              type="checkbox"
              checked={esPeluqueroAdmin}
              onChange={(e) => setEsPeluqueroAdmin(e.target.checked)}
              disabled={guardandoForm}
              className="mt-0.5 h-4 w-4 cursor-pointer accent-[var(--color-brand-accent)]"
            />
            <div>
              <span className="font-semibold">
                También atiendo turnos como peluquero
              </span>
              <p
                className="mt-0.5 text-xs"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Habilita tu propia agenda personal y permite asignarte servicios del catálogo.
              </p>
            </div>
          </label>
        )}

        {!editandoMiembro && (
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <SelectorServiciosPeluquero
              titulo={`Servicios que realiza (${serviciosAltaIds.length} de ${serviciosCatalogo.length})`}
              subtitulo="Elegí qué servicios del catálogo podrá atender este profesional."
              textoTodos="Todos"
              textoLimpiar="Ninguno"
              textoCatalogoVacio="Todavía no hay servicios creados en el catálogo. Podés crear al peluquero ahora y asignarle servicios luego."
              serviciosCatalogo={serviciosCatalogo}
              seleccionadosIds={serviciosAltaIds}
              disabled={guardandoForm}
              onChange={setServiciosAltaIds}
            />
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancelar}
            disabled={guardandoForm}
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
            disabled={guardandoForm}
            className="cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
            style={{
              backgroundColor: 'var(--color-brand-primary)',
              color: 'var(--color-brand-primary-fg)',
            }}
          >
            {guardandoForm
              ? 'Guardando...'
              : editandoMiembro
                ? 'Guardar cambios'
                : 'Crear peluquero'}
          </button>
        </div>
      </form>
    </div>
  );
}
