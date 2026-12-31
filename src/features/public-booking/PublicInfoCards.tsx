import {
  type NegocioPublicoItem,
  normalizarCelularArgentina,
} from '../../../shared/schemas/negocio';

export { PublicHorariosCard, type PublicHorariosCardProps } from './PublicHorariosCard';

export function esUrlHttpSegura(raw?: string | null): string | null {
  const limpio = raw?.trim();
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

export function construirUrlWhatsappPublica(
  whatsappRaw: string | null | undefined,
  nombreLocal: string,
  mensajePersonalizado?: string,
): string | null {
  if (!whatsappRaw) return null;
  const digitos = normalizarCelularArgentina(whatsappRaw);
  if (digitos.length < 8) return null;
  const texto =
    mensajePersonalizado ??
    `Hola! Quisiera hacer una consulta para ${nombreLocal}.`;
  return `https://wa.me/549${digitos}?text=${encodeURIComponent(texto)}`;
}

export function construirUrlInstagramPublica(
  raw: string | null,
): { url: string; etiqueta: string } | null {
  const limpio = raw?.trim();
  if (!limpio) return null;
  const urlDirecta = esUrlHttpSegura(limpio);
  if (urlDirecta) return { url: urlDirecta, etiqueta: 'Instagram' };
  const handle = limpio.replace(/^@+/, '').replace(/\/+$/, '').trim();
  if (!handle) return null;
  return {
    url: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
    etiqueta: `@${handle}`,
  };
}

export function construirUrlFacebookPublica(
  raw: string | null,
): { url: string; etiqueta: string } | null {
  const limpio = raw?.trim();
  if (!limpio) return null;
  const urlDirecta = esUrlHttpSegura(limpio);
  if (urlDirecta) return { url: urlDirecta, etiqueta: 'Facebook' };
  const sinArroba = limpio.replace(/^@+/, '').trim();
  if (!sinArroba) return null;
  const url = /\s/.test(sinArroba)
    ? `https://www.facebook.com/search/top/?q=${encodeURIComponent(sinArroba)}`
    : `https://www.facebook.com/${encodeURIComponent(sinArroba)}`;
  return { url, etiqueta: sinArroba };
}

export interface PublicContactoCardProps {
  negocio: NegocioPublicoItem;
}

export function PublicContactoCard({ negocio }: PublicContactoCardProps) {
  const direccionLimpia = negocio.direccion?.trim() || null;
  const whatsappUrl = construirUrlWhatsappPublica(negocio.whatsapp, negocio.nombre_comercial);
  const instagram = construirUrlInstagramPublica(negocio.instagram);
  const facebook = construirUrlFacebookPublica(negocio.facebook);
  const correo = negocio.correo_contacto?.trim() || null;

  const embedMapSrc = direccionLimpia
    ? `https://maps.google.com/maps?q=${encodeURIComponent(direccionLimpia)}&t=&z=15&ie=UTF8&iwloc=&output=embed`
    : null;

  const tieneRedesOCanales = Boolean(whatsappUrl || instagram || facebook || correo);

  return (
    <section
      aria-label="Ubicación, mapa y redes de contacto"
      className="ui-card space-y-4 p-5 shadow-sm"
    >
      <div className="border-b pb-3" style={{ borderColor: 'var(--color-brand-border)' }}>
          <h2 className="text-base font-bold tracking-tight sm:text-lg">
            Ubicación y contacto
          </h2>
          {direccionLimpia ? (
            <p
              className="mt-1.5 flex items-start gap-1.5 text-sm font-medium"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: 'var(--color-brand-accent)' }}
              >
                <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
                <circle cx="12" cy="11" r="2.2" />
              </svg>
              <span>{direccionLimpia}</span>
            </p>
          ) : (
            <p className="mt-1 text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
              Encontranos en nuestros canales directos de atención
            </p>
          )}
        </div>

        {embedMapSrc && (
          <div
            className="overflow-hidden rounded-xl border"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <iframe
              title={`Mapa de ubicación de ${negocio.nombre_comercial}`}
              src={embedMapSrc}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-44 w-full border-0"
            />
          </div>
        )}

        {tieneRedesOCanales && (
          <div className="space-y-2 pt-0.5">
            <p className="ui-label">Redes y canales</p>
            <div className="flex flex-col gap-2">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold transition hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--status-success-bg)',
                    borderColor: 'var(--status-success-border)',
                    color: 'var(--status-success-text)',
                  }}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  >
                    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
                  </svg>
                  <span>WhatsApp ↗</span>
                </a>
              )}

              {instagram && (
                <a
                  href={instagram.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ui-btn-secondary inline-flex w-full items-center gap-2 whitespace-nowrap px-3.5 py-2 text-xs"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" />
                  </svg>
                  <span>Instagram · {instagram.etiqueta} ↗</span>
                </a>
              )}

              {facebook && (
                <a
                  href={facebook.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ui-btn-secondary inline-flex w-full items-center gap-2 whitespace-nowrap px-3.5 py-2 text-xs"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  >
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                  </svg>
                  <span>Facebook · {facebook.etiqueta} ↗</span>
                </a>
              )}

              {correo && (
                <a
                  href={`mailto:${correo}`}
                  className="ui-btn-secondary inline-flex w-full items-center gap-2 whitespace-nowrap px-3.5 py-2 text-xs"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0"
                  >
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <polyline points="3 7 12 13 21 7" />
                  </svg>
                  <span className="truncate">{correo}</span>
                </a>
              )}
            </div>
          </div>
        )}
    </section>
  );
}
