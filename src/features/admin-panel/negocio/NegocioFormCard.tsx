import { type CSSProperties, type FormEvent, useState } from 'react';
import {
  actualizarNegocioSchema,
  type NegocioConfigAdminItem,
} from '../../../../shared/schemas/negocio';
import { StatusNotice } from '../../../components/StatusNotice';
import { actualizarNegocioAdminApi } from './negocioApi';

const MARGENES_RAPIDOS_HORAS = [0, 1, 2, 4, 12, 24] as const;

const SECONDARY_PILL_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-bg)',
  borderColor: 'var(--color-brand-border)',
  color: 'var(--color-brand-text)',
};

const ACTIVE_PILL_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-accent)',
  borderColor: 'var(--color-brand-accent)',
  color: 'var(--color-brand-accent-fg)',
};

const INACTIVE_PILL_STYLE: CSSProperties = {
  backgroundColor: 'var(--color-brand-bg)',
  borderColor: 'var(--color-brand-border)',
  color: 'var(--color-brand-text-muted)',
};

interface NegocioFormDraft {
  fotoPortadaUrl: string;
  sobreNosotros: string;
  direccion: string;
  urlGoogleMaps: string;
  whatsapp: string;
  correoContacto: string;
  instagram: string;
  facebook: string;
  margenTexto: string;
}

function crearDraftDesdeNegocio(negocio: NegocioConfigAdminItem): NegocioFormDraft {
  return {
    fotoPortadaUrl: negocio.foto_portada_url ?? '',
    sobreNosotros: negocio.sobre_nosotros ?? '',
    direccion: negocio.direccion ?? '',
    urlGoogleMaps: negocio.url_google_maps ?? '',
    whatsapp: negocio.whatsapp ?? '',
    correoContacto: negocio.correo_contacto ?? '',
    instagram: negocio.instagram ?? '',
    facebook: negocio.facebook ?? '',
    margenTexto: String(negocio.margen_cancelacion_horas),
  };
}

function obtenerUrlHttpValida(raw: string): string | null {
  const limpio = raw.trim();
  if (!limpio) return null;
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
  const [draft, setDraft] = useState<NegocioFormDraft>(() =>
    crearDraftDesdeNegocio(negocio),
  );
  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);

  const direccionLimpia = draft.direccion.trim();
  const urlMapsValida = obtenerUrlHttpValida(draft.urlGoogleMaps);
  const urlPortadaValida = obtenerUrlHttpValida(draft.fotoPortadaUrl);

  function actualizarCampo<K extends keyof NegocioFormDraft>(
    campo: K,
    valor: NegocioFormDraft[K],
  ) {
    setDraft((prev) => ({ ...prev, [campo]: valor }));
    if (errorFormulario) setErrorFormulario(null);
    onCambioCampo();
  }

  function handleGenerarUrlDesdeDireccion() {
    if (!direccionLimpia) return;
    actualizarCampo(
      'urlGoogleMaps',
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccionLimpia)}`,
    );
  }

  function handleRestablecer() {
    setDraft(crearDraftDesdeNegocio(negocio));
    if (errorFormulario) setErrorFormulario(null);
    onCambioCampo();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorFormulario(null);
    onCambioCampo();

    const margenNumero =
      draft.margenTexto.trim() === '' ? Number.NaN : Number(draft.margenTexto);

    const validacion = actualizarNegocioSchema.safeParse({
      foto_portada_url: draft.fotoPortadaUrl,
      sobre_nosotros: draft.sobreNosotros,
      direccion: draft.direccion,
      url_google_maps: draft.urlGoogleMaps,
      whatsapp: draft.whatsapp,
      correo_contacto: draft.correoContacto,
      instagram: draft.instagram,
      facebook: draft.facebook,
      margen_cancelacion_horas: margenNumero,
    });

    if (!validacion.success) {
      setErrorFormulario(
        validacion.error.issues[0]?.message ?? 'Revisá los datos ingresados.',
      );
      setErrorSeq((s) => s + 1);
      return;
    }

    setGuardando(true);
    const resultado = await actualizarNegocioAdminApi(validacion.data);
    setGuardando(false);

    if (!resultado.ok) {
      setErrorFormulario(resultado.error);
      setErrorSeq((s) => s + 1);
      return;
    }

    onGuardado(resultado.data);
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="ui-card space-y-6 p-5 shadow-sm sm:p-6"
      noValidate
    >
      <StatusNotice
        variant="error"
        message={errorFormulario}
        triggerKey={errorSeq}
        onClose={() => setErrorFormulario(null)}
      />

      {/* Presentación en la portada pública */}
      <div className="space-y-4">
        <div className="border-b pb-2" style={{ borderColor: 'var(--color-brand-border)' }}>
          <h2 className="text-base font-semibold">Portada y presentación pública</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
            Personalizá el fondo de la cabecera principal y la reseña del salón (ambos opcionales).
          </p>
        </div>

        <div>
          <label htmlFor="negocio-portada" className="ui-label">URL de foto de portada (opcional)</label>
          <input
            id="negocio-portada"
            type="url"
            value={draft.fotoPortadaUrl}
            onChange={(e) => actualizarCampo('fotoPortadaUrl', e.target.value)}
            disabled={guardando}
            placeholder="https://..."
            className="ui-input mt-1.5"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px]" style={{ color: 'var(--color-brand-text-muted)' }}>
              Si se deja vacía, la cabecera mantiene el fondo limpio del tema.
            </p>
            {urlPortadaValida && (
              <a
                href={urlPortadaValida}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-85"
                style={SECONDARY_PILL_STYLE}
              >
                Probar imagen ↗
              </a>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="negocio-sobre-nosotros" className="ui-label">Sobre nosotros (opcional)</label>
            <span className="text-[11px]" style={{ color: 'var(--color-brand-text-muted)' }}>
              {draft.sobreNosotros.length}/1200
            </span>
          </div>
          <textarea
            id="negocio-sobre-nosotros"
            rows={4}
            maxLength={1200}
            value={draft.sobreNosotros}
            onChange={(e) => actualizarCampo('sobreNosotros', e.target.value)}
            disabled={guardando}
            placeholder="Contá brevemente la historia, el estilo o la propuesta de tu peluquería..."
            className="ui-input mt-1.5 resize-y"
          />
        </div>
      </div>

      {/* Ubicación, contacto y redes */}
      <div className="space-y-4">
        <div className="border-b pb-2" style={{ borderColor: 'var(--color-brand-border)' }}>
          <h2 className="text-base font-semibold">Ubicación, contacto y redes</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
            Todos estos campos son opcionales; dejá vacíos los que no quieras publicar.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="negocio-direccion" className="ui-label">Dirección del local</label>
            <input
              id="negocio-direccion"
              type="text"
              maxLength={255}
              value={draft.direccion}
              onChange={(e) => actualizarCampo('direccion', e.target.value)}
              disabled={guardando}
              placeholder="Ej. Av. Principal 1234, Córdoba Capital"
              className="ui-input mt-1.5"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="negocio-maps" className="ui-label">Enlace de Google Maps</label>
            <input
              id="negocio-maps"
              type="url"
              value={draft.urlGoogleMaps}
              onChange={(e) => actualizarCampo('urlGoogleMaps', e.target.value)}
              disabled={guardando}
              placeholder="https://maps.google.com/?q=..."
              className="ui-input mt-1.5"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={guardando || !direccionLimpia}
                onClick={handleGenerarUrlDesdeDireccion}
                className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-50"
                style={SECONDARY_PILL_STYLE}
              >
                Generar desde dirección
              </button>
              {urlMapsValida ? (
                <a
                  href={urlMapsValida}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-85"
                  style={SECONDARY_PILL_STYLE}
                >
                  Probar en Maps ↗
                </a>
              ) : (
                <button type="button" disabled className="rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50" style={SECONDARY_PILL_STYLE}>
                  Probar en Maps ↗
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="negocio-whatsapp" className="ui-label">WhatsApp del local</label>
            <input
              id="negocio-whatsapp"
              type="tel"
              inputMode="tel"
              maxLength={30}
              value={draft.whatsapp}
              onChange={(e) => actualizarCampo('whatsapp', e.target.value)}
              disabled={guardando}
              placeholder="Ej. 3515550199 o +54 9 351..."
              className="ui-input mt-1.5"
            />
            <p className="mt-1 text-[11px]" style={{ color: 'var(--color-brand-text-muted)' }}>
              Se guarda normalizado sin +54, 9, 0 ni 15.
            </p>
          </div>

          <div>
            <label htmlFor="negocio-correo" className="ui-label">Correo público de contacto</label>
            <input
              id="negocio-correo"
              type="email"
              inputMode="email"
              maxLength={150}
              value={draft.correoContacto}
              onChange={(e) => actualizarCampo('correoContacto', e.target.value)}
              disabled={guardando}
              placeholder="contacto@tupeluqueria.com.ar"
              className="ui-input mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="negocio-instagram" className="ui-label">Instagram</label>
            <input
              id="negocio-instagram"
              type="text"
              maxLength={120}
              value={draft.instagram}
              onChange={(e) => actualizarCampo('instagram', e.target.value)}
              disabled={guardando}
              placeholder="Ej. @peluqueriademo"
              className="ui-input mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="negocio-facebook" className="ui-label">Facebook</label>
            <input
              id="negocio-facebook"
              type="text"
              maxLength={120}
              value={draft.facebook}
              onChange={(e) => actualizarCampo('facebook', e.target.value)}
              disabled={guardando}
              placeholder="Ej. Peluquería Demo"
              className="ui-input mt-1.5"
            />
          </div>
        </div>
      </div>

      {/* Reglas de autogestión */}
      <div className="space-y-3">
        <div className="border-b pb-2" style={{ borderColor: 'var(--color-brand-border)' }}>
          <h2 className="text-base font-semibold">Reglas de autogestión</h2>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
            Tiempo mínimo de anticipación para que un cliente cancele o reprograme desde su enlace.
          </p>
        </div>

        <div className="max-w-sm">
          <label htmlFor="negocio-margen" className="ui-label">Margen de cancelación (horas) *</label>
          <input
            id="negocio-margen"
            type="number"
            inputMode="numeric"
            min={0}
            max={168}
            step={1}
            required
            value={draft.margenTexto}
            onChange={(e) => actualizarCampo('margenTexto', e.target.value)}
            disabled={guardando}
            className="ui-input mt-1.5"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {MARGENES_RAPIDOS_HORAS.map((horas) => {
              const activo =
                Number(draft.margenTexto) === horas && draft.margenTexto.trim() !== '';
              return (
                <button
                  key={horas}
                  type="button"
                  disabled={guardando}
                  onClick={() => actualizarCampo('margenTexto', String(horas))}
                  className="cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition"
                  style={activo ? ACTIVE_PILL_STYLE : INACTIVE_PILL_STYLE}
                >
                  {horas} h
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={handleRestablecer} disabled={guardando} className="ui-btn-secondary">
          Restablecer
        </button>
        <button type="submit" disabled={guardando} className="ui-btn-primary">
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );
}
