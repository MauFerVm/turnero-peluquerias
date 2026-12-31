import {
  type CSSProperties,
  type FormEvent,
  type RefObject,
  useState,
} from 'react';
import {
  actualizarServicioSchema,
  crearServicioSchema,
  type ServicioItem,
} from '../../../../shared/schemas/servicios';
import { StatusNotice } from '../../../components/StatusNotice';
import { actualizarServicioApi, crearServicioApi } from './serviciosApi';

const DURACIONES_RAPIDAS = [15, 30, 45, 60, 90, 120] as const;

const INPUT_BRAND_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-surface)',
  borderColor: 'var(--color-brand-border)',
  color: 'var(--color-brand-text)',
  ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
};

export interface ServicioFormCardProps {
  cardRef: RefObject<HTMLDivElement | null>;
  editandoServicio: ServicioItem | null;
  onGuardado: (
    servicio: ServicioItem,
    esEdicion: boolean,
    mensajeExito: string,
  ) => void;
  onCancelar: () => void;
}

export function ServicioFormCard({
  cardRef,
  editandoServicio,
  onGuardado,
  onCancelar,
}: ServicioFormCardProps) {
  const [nombre, setNombre] = useState(editandoServicio?.nombre ?? '');
  const [descripcion, setDescripcion] = useState(
    editandoServicio?.descripcion ?? '',
  );
  const [duracionTexto, setDuracionTexto] = useState(
    editandoServicio ? String(editandoServicio.duracion_minutos) : '30',
  );
  const [precioTexto, setPrecioTexto] = useState(
    editandoServicio ? String(editandoServicio.precio_actual) : '',
  );

  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);

  function mostrarErrorFormulario(mensaje: string) {
    setErrorFormulario(mensaje);
    setErrorSeq((prev) => prev + 1);
  }

  async function handleGuardarServicio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFormulario(null);

    const duracionNumero =
      duracionTexto.trim() === '' ? Number.NaN : Number(duracionTexto);
    const precioNumero =
      precioTexto.trim() === ''
        ? Number.NaN
        : Number(precioTexto.replace(',', '.'));

    if (editandoServicio) {
      const validacion = actualizarServicioSchema.safeParse({
        nombre,
        descripcion,
        duracion_minutos: duracionNumero,
        precio_actual: precioNumero,
      });

      if (!validacion.success) {
        mostrarErrorFormulario(
          validacion.error.issues[0]?.message ??
            'Revisá los datos del servicio.',
        );
        return;
      }

      setGuardando(true);
      const resultado = await actualizarServicioApi(
        editandoServicio.id,
        validacion.data,
      );
      setGuardando(false);

      if (!resultado.ok) {
        mostrarErrorFormulario(resultado.error);
        return;
      }

      onGuardado(
        resultado.data,
        true,
        `Servicio "${resultado.data.nombre}" actualizado correctamente.`,
      );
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
      mostrarErrorFormulario(
        validacion.error.issues[0]?.message ?? 'Revisá los datos del servicio.',
      );
      return;
    }

    setGuardando(true);
    const resultado = await crearServicioApi(validacion.data);
    setGuardando(false);

    if (!resultado.ok) {
      mostrarErrorFormulario(resultado.error);
      return;
    }

    const { servicio, vinculadoAutomaticamente } = resultado.data;
    onGuardado(
      servicio,
      false,
      vinculadoAutomaticamente
        ? `Servicio "${servicio.nombre}" creado y vinculado automáticamente al peluquero activo del local.`
        : `Servicio "${servicio.nombre}" creado correctamente.`,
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
        <h2 className="text-base font-semibold">
          {editandoServicio ? 'Editar servicio' : 'Nuevo servicio'}
        </h2>
        <button
          type="button"
          onClick={onCancelar}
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
        <StatusNotice
          variant="error"
          message={errorFormulario}
          triggerKey={errorSeq}
          onClose={() => setErrorFormulario(null)}
        />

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
            onChange={(e) => {
              if (errorFormulario) setErrorFormulario(null);
              setNombre(e.target.value);
            }}
            disabled={guardando}
            placeholder="Ej. Corte clásico, Corte + Barba, Coloración..."
            className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
            style={INPUT_BRAND_STYLE}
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
            onChange={(e) => {
              if (errorFormulario) setErrorFormulario(null);
              setDescripcion(e.target.value);
            }}
            disabled={guardando}
            placeholder="Detalle opcional que verá el cliente al elegir el servicio."
            className="mt-1.5 w-full resize-none rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
            style={INPUT_BRAND_STYLE}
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
              onChange={(e) => {
                if (errorFormulario) setErrorFormulario(null);
                setDuracionTexto(e.target.value);
              }}
              disabled={guardando}
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DURACIONES_RAPIDAS.map((min) => {
                const seleccionada = Number(duracionTexto) === min;
                return (
                  <button
                    key={min}
                    type="button"
                    onClick={() => {
                      if (errorFormulario) setErrorFormulario(null);
                      setDuracionTexto(String(min));
                    }}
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
              onChange={(e) => {
                if (errorFormulario) setErrorFormulario(null);
                setPrecioTexto(e.target.value);
              }}
              disabled={guardando}
              placeholder="Ej. 12000"
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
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
            onClick={onCancelar}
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
              : editandoServicio
                ? 'Guardar cambios'
                : 'Crear servicio'}
          </button>
        </div>
      </form>
    </div>
  );
}
