import { useMemo } from 'react';
import type { ReactNode } from 'react';
import {
  DIAS_SEMANA_ORDEN_UI,
  type DiaSemana,
  NOMBRES_DIA_SEMANA,
} from '../../../../shared/schemas/horarios';
import {
  type HorarioPublicoNegocioItem,
  type NegocioPublicoItem,
  normalizarCelularArgentina,
} from '../../../../shared/schemas/negocio';
import {
  obtenerDiaSemanaDeFechaIso,
  obtenerHoyCordobaFrontend,
} from '../../../lib/fechasCordoba';
import {
  construirUrlFacebookPublica,
  construirUrlInstagramPublica,
  construirUrlWhatsappPublica,
  esUrlHttpSegura,
} from '../../public-booking/PublicInfoCards';
import { Banda } from './Banda';
import type { TonoBanda } from './bandasTonos';

export interface BandaHorariosUbicacionProps {
  tono: TonoBanda;
  negocio: NegocioPublicoItem;
  horarios: readonly HorarioPublicoNegocioItem[];
}

function franjasDelDia(
  horarios: readonly HorarioPublicoNegocioItem[],
  dia: DiaSemana,
): string[] {
  return horarios
    .filter((h) => h.dia_semana === dia)
    .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
    .map((h) => `${h.hora_inicio}–${h.hora_fin}`);
}

function FilaContacto({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="py-3.5">
      <p className="ui-banda-muted text-[11px] font-semibold uppercase tracking-wide">
        {etiqueta}
      </p>
      <div className="mt-1 text-sm font-medium sm:text-base">{children}</div>
    </div>
  );
}

/** Horarios y ubicación: 2 columnas en escritorio (apiladas en móvil), solo canales cargados. */
export function BandaHorariosUbicacion({
  tono,
  negocio,
  horarios,
}: BandaHorariosUbicacionProps) {
  const diaHoy = useMemo(
    () => obtenerDiaSemanaDeFechaIso(obtenerHoyCordobaFrontend()),
    [],
  );

  const direccion = negocio.direccion?.trim() || null;
  const mapsUrl =
    esUrlHttpSegura(negocio.url_google_maps) ??
    (direccion
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(direccion)}`
      : null);
  const whatsappUrl = construirUrlWhatsappPublica(negocio.whatsapp, negocio.nombre_comercial);
  const digitosWhatsapp = negocio.whatsapp ? normalizarCelularArgentina(negocio.whatsapp) : '';
  const instagram = construirUrlInstagramPublica(negocio.instagram);
  const facebook = construirUrlFacebookPublica(negocio.facebook);
  const correo = negocio.correo_contacto?.trim() || null;

  const hayContacto = Boolean(direccion || whatsappUrl || instagram || facebook || correo || mapsUrl);
  const margen = negocio.margen_cancelacion_horas;

  return (
    <Banda tono={tono} ariaLabel="Horarios y ubicación" titulo="Horarios y ubicación">
      <div className={`grid grid-cols-1 gap-10 ${hayContacto ? 'lg:grid-cols-2 lg:gap-14' : ''}`}>
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="text-lg font-bold">Horarios de atención</h3>
            <span className="ui-banda-muted text-[11px] font-semibold uppercase tracking-wide">
              Hora Argentina
            </span>
          </div>

          {horarios.length === 0 ? (
            <p className="ui-banda-muted py-4 text-sm">
              Consultanos por nuestros canales de contacto los horarios disponibles.
            </p>
          ) : (
            <ul className="ui-banda-divide border-y ui-banda-line">
              {DIAS_SEMANA_ORDEN_UI.map((dia) => {
                const franjas = franjasDelDia(horarios, dia);
                const esHoy = dia === diaHoy;
                return (
                  <li key={dia} className="flex items-start justify-between gap-4 py-3">
                    <span className="flex items-center gap-2 text-sm font-semibold sm:text-base">
                      {NOMBRES_DIA_SEMANA[dia]}
                      {esHoy && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                          style={{
                            backgroundColor: 'var(--color-brand-accent)',
                            color: 'var(--color-brand-accent-fg)',
                          }}
                        >
                          Hoy
                        </span>
                      )}
                    </span>
                    {franjas.length === 0 ? (
                      <span className="ui-banda-muted text-sm sm:text-base">Cerrado</span>
                    ) : (
                      <span className="flex flex-col items-end font-mono text-sm font-bold sm:text-base">
                        {franjas.map((f) => (
                          <span key={f}>{f}</span>
                        ))}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {margen > 0 && (
            <p className="ui-banda-muted mt-4 text-xs leading-relaxed">
              ¿Te surgió un imprevisto? Podés cancelar o reprogramar tu turno hasta{' '}
              <strong>{margen} h</strong> antes.
            </p>
          )}
        </div>

        {hayContacto && (
          <div>
            <h3 className="mb-2 text-lg font-bold">Dónde encontrarnos</h3>
            <div className="ui-banda-divide border-y ui-banda-line">
              {direccion && <FilaContacto etiqueta="Dirección">{direccion}</FilaContacto>}

              {whatsappUrl && (
                <FilaContacto etiqueta="Teléfono / WhatsApp">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4"
                  >
                    {digitosWhatsapp ? `${digitosWhatsapp} · WhatsApp ↗` : 'WhatsApp ↗'}
                  </a>
                </FilaContacto>
              )}

              {instagram && (
                <FilaContacto etiqueta="Instagram">
                  <a
                    href={instagram.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4"
                  >
                    {instagram.etiqueta} ↗
                  </a>
                </FilaContacto>
              )}

              {facebook && (
                <FilaContacto etiqueta="Facebook">
                  <a
                    href={facebook.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4"
                  >
                    {facebook.etiqueta} ↗
                  </a>
                </FilaContacto>
              )}

              {correo && (
                <FilaContacto etiqueta="Correo">
                  <a href={`mailto:${correo}`} className="break-all underline underline-offset-4">
                    {correo}
                  </a>
                </FilaContacto>
              )}
            </div>

            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ui-banda-btn mt-5"
              >
                Ver en Google Maps ↗
              </a>
            )}
          </div>
        )}
      </div>
    </Banda>
  );
}
