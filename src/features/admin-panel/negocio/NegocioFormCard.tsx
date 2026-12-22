import { type CSSProperties, type FormEvent, useState } from 'react';
import {
  actualizarNegocioSchema,
  type NegocioConfigAdminItem,
} from '../../../../shared/schemas/negocio';
import { actualizarNegocioAdminApi } from './negocioApi';

const MARGENES_RAPIDOS_HORAS = [0, 1, 2, 4, 12, 24] as const;

const INPUT_BRAND_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-surface)',
  borderColor: 'var(--color-brand-border)',
  color: 'var(--color-brand-text)',
  ['--tw-ring-color' as string]: 'var(--color-brand-accent)',
};

const SECONDARY_ACTION_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-bg)',
  borderColor: 'var(--color-brand-border)',
  color: 'var(--color-brand-text)',
};

function obtenerUrlHttpValida(raw: string): string | null {
  const limpio = raw.trim();
  if (!limpio) {
    return null;
  }
  try {
    const parsed = new URL(limpio);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export interface NegocioFormCardProps {
  negocio: NegocioConfigAdminItem;
  onGuardado: (negocioActualizado: NegocioConfigAdminItem) => void;
  onCambioCampo: () => void;
}

export function NegocioFormCard({
  negocio,
  onGuardado,
  onCambioCampo,
}: NegocioFormCardProps) {
  const [direccion, setDireccion] = useState(negocio.direccion ?? '');
  const [urlGoogleMaps, setUrlGoogleMaps] = useState(
    negocio.url_google_maps ?? '',
  );
  const [whatsapp, setWhatsapp] = useState(negocio.whatsapp ?? '');
  const [correoContacto, setCorreoContacto] = useState(
    negocio.correo_contacto ?? '',
  );
  const [instagram, setInstagram] = useState(negocio.instagram ?? '');
  const [facebook, setFacebook] = useState(negocio.facebook ?? '');
  const [margenTexto, setMargenTexto] = useState(
    String(negocio.margen_cancelacion_horas),
  );

  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);

  const direccionLimpia = direccion.trim();
  const urlMapsValida = obtenerUrlHttpValida(urlGoogleMaps);

  function handleGenerarUrlDesdeDireccion() {
    if (!direccionLimpia) {
      return;
    }
    const generada = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccionLimpia)}`;
    setUrlGoogleMaps(generada);
    setErrorFormulario(null);
    onCambioCampo();
  }

  function handleRestablecer() {
    setDireccion(negocio.direccion ?? '');
    setUrlGoogleMaps(negocio.url_google_maps ?? '');
    setWhatsapp(negocio.whatsapp ?? '');
    setCorreoContacto(negocio.correo_contacto ?? '');
    setInstagram(negocio.instagram ?? '');
    setFacebook(negocio.facebook ?? '');
    setMargenTexto(String(negocio.margen_cancelacion_horas));
    setErrorFormulario(null);
    onCambioCampo();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFormulario(null);
    onCambioCampo();

    const margenNumero =
      margenTexto.trim() === '' ? Number.NaN : Number(margenTexto);

    const validacion = actualizarNegocioSchema.safeParse({
      direccion,
      url_google_maps: urlGoogleMaps,
      whatsapp,
      correo_contacto: correoContacto,
      instagram,
      facebook,
      margen_cancelacion_horas: margenNumero,
    });

    if (!validacion.success) {
      setErrorFormulario(
        validacion.error.issues[0]?.message ?? 'Revisá los datos ingresados.',
      );
      return;
    }

    setGuardando(true);
    const resultado = await actualizarNegocioAdminApi(validacion.data);
    setGuardando(false);

    if (!resultado.ok) {
      setErrorFormulario(resultado.error);
      return;
    }

    onGuardado(resultado.data);
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-5 rounded-2xl border p-5 shadow-sm sm:p-6"
      style={{
        backgroundColor: 'var(--color-brand-surface)',
        borderColor: 'var(--color-brand-border)',
      }}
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

      <div className="space-y-4">
        <div
          className="border-b pb-2"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
          <h2 className="text-base font-semibold">
            Ubicación, contacto y redes
          </h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Todos estos campos son opcionales; podés dejarlos vacíos si no querés mostrarlos en la web pública.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="negocio-direccion"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Dirección del local
            </label>
            <input
              id="negocio-direccion"
              type="text"
              maxLength={255}
              value={direccion}
              onChange={(e) => setDireccion(e.target.value)}
              disabled={guardando}
              placeholder="Ej. Av. Principal 1234, Córdoba Capital"
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="negocio-maps"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Enlace de Google Maps
            </label>
            <input
              id="negocio-maps"
              type="url"
              value={urlGoogleMaps}
              onChange={(e) => {
                setUrlGoogleMaps(e.target.value);
                if (errorFormulario) {
                  setErrorFormulario(null);
                }
              }}
              disabled={guardando}
              placeholder="https://maps.google.com/?q=..."
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={guardando || !direccionLimpia}
                onClick={handleGenerarUrlDesdeDireccion}
                className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
                style={SECONDARY_ACTION_STYLE}
              >
                Generar desde dirección
              </button>

              {urlMapsValida ? (
                <a
                  href={urlMapsValida}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-85"
                  style={SECONDARY_ACTION_STYLE}
                >
                  Probar en Maps ↗
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                  style={SECONDARY_ACTION_STYLE}
                >
                  Probar en Maps ↗
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="negocio-whatsapp"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              WhatsApp del local
            </label>
            <input
              id="negocio-whatsapp"
              type="tel"
              inputMode="tel"
              maxLength={30}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              disabled={guardando}
              placeholder="Ej. 3515550199 o +54 9 351..."
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
            />
            <p
              className="mt-1 text-[11px]"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Se guarda normalizado sin +54, 9, 0 ni 15.
            </p>
          </div>

          <div>
            <label
              htmlFor="negocio-correo"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Correo público de contacto
            </label>
            <input
              id="negocio-correo"
              type="email"
              inputMode="email"
              maxLength={150}
              value={correoContacto}
              onChange={(e) => setCorreoContacto(e.target.value)}
              disabled={guardando}
              placeholder="contacto@tupeluqueria.com.ar"
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
            />
          </div>

          <div>
            <label
              htmlFor="negocio-instagram"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Instagram
            </label>
            <input
              id="negocio-instagram"
              type="text"
              maxLength={120}
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              disabled={guardando}
              placeholder="Ej. @peluqueriademo"
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
            />
          </div>

          <div>
            <label
              htmlFor="negocio-facebook"
              className="block text-xs font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Facebook
            </label>
            <input
              id="negocio-facebook"
              type="text"
              maxLength={120}
              value={facebook}
              onChange={(e) => setFacebook(e.target.value)}
              disabled={guardando}
              placeholder="Ej. Peluquería Demo"
              className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
              style={INPUT_BRAND_STYLE}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 pt-2">
        <div
          className="border-b pb-2"
          style={{ borderColor: 'var(--color-brand-border)' }}
        >
          <h2 className="text-base font-semibold">Reglas de autogestión</h2>
          <p
            className="mt-0.5 text-xs"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Tiempo mínimo de anticipación para que un cliente cancele o reprograme desde su enlace.
          </p>
        </div>

        <div className="max-w-sm">
          <label
            htmlFor="negocio-margen"
            className="block text-xs font-semibold uppercase tracking-wide"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Margen de cancelación (horas) *
          </label>
          <input
            id="negocio-margen"
            type="number"
            inputMode="numeric"
            min={0}
            max={168}
            step={1}
            required
            value={margenTexto}
            onChange={(e) => setMargenTexto(e.target.value)}
            disabled={guardando}
            className="mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
            style={INPUT_BRAND_STYLE}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MARGENES_RAPIDOS_HORAS.map((horas) => {
              const activo =
                Number(margenTexto) === horas && margenTexto.trim() !== '';
              return (
                <button
                  key={horas}
                  type="button"
                  disabled={guardando}
                  onClick={() => setMargenTexto(String(horas))}
                  className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition"
                  style={
                    activo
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
                  {horas} h
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={handleRestablecer}
          disabled={guardando}
          className="cursor-pointer rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-85 disabled:opacity-60"
          style={{
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text)',
          }}
        >
          Restablecer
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
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );
}
