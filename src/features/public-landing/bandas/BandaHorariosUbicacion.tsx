import { type ReactNode, useMemo } from 'react';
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

interface GrupoHorarioCompacto {
  clave: string;
  etiquetaDias: string;
  abierto: boolean;
  horarioTexto: string;
}

function agruparHorariosCompactos(
  horarios: readonly HorarioPublicoNegocioItem[],
): GrupoHorarioCompacto[] {
  const porDia: Record<DiaSemana, HorarioPublicoNegocioItem[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
  };
  for (const h of horarios) {
    porDia[h.dia_semana]?.push(h);
  }

  const crudos: Array<{
    dias: DiaSemana[];
    abierto: boolean;
    horarioTexto: string;
  }> = [];

  for (const dia of DIAS_SEMANA_ORDEN_UI) {
    const tramos = [...porDia[dia]]
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
      .map((f) => `${f.hora_inicio}–${f.hora_fin}`);
    const abierto = tramos.length > 0;
    const horarioTexto = abierto ? tramos.join(' · ') : 'Cerrado';

    const previo = crudos[crudos.length - 1];
    if (previo && previo.horarioTexto === horarioTexto) {
      previo.dias.push(dia);
    } else {
      crudos.push({ dias: [dia], abierto, horarioTexto });
    }
  }

  return crudos.map((g) => {
    const primero = g.dias[0]!;
    const ultimo = g.dias[g.dias.length - 1]!;
    const etiquetaDias =
      g.dias.length === 1
        ? NOMBRES_DIA_SEMANA[primero]
        : `${NOMBRES_DIA_SEMANA[primero]} a ${NOMBRES_DIA_SEMANA[ultimo]}`;

    return {
      clave: g.dias.join('-'),
      etiquetaDias,
      abierto: g.abierto,
      horarioTexto: g.horarioTexto,
    };
  });
}

function resolverEmbedMapaSrc(negocio: NegocioPublicoItem): string | null {
  const direccion = negocio.direccion?.trim() || null;
  const nombre = negocio.nombre_comercial.trim();

  if (direccion) {
    const query = nombre ? `${nombre}, ${direccion}` : direccion;
    return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  }

  const urlSegura = esUrlHttpSegura(negocio.url_google_maps);
  if (!urlSegura) return null;

  try {
    const parsed = new URL(urlSegura);
    const q = parsed.searchParams.get('query') ?? parsed.searchParams.get('q');
    if (q?.trim()) {
      return `https://maps.google.com/maps?q=${encodeURIComponent(q.trim())}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
    }
  } catch {
    return null;
  }

  return null;
}

function LineaDatoContacto({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: ReactNode;
}) {
  return (
    <li className="text-xs leading-relaxed sm:text-[13px]">
      <span className="ui-banda-muted text-[11px] font-semibold uppercase tracking-wide">
        {etiqueta}:
      </span>{' '}
      <span className="font-medium">{children}</span>
    </li>
  );
}

/**
 * Banda 5 — Horarios y ubicación (3 columnas en escritorio):
 * Col 1: Horarios compactos agrupando días consecutivos (sin HOY) + aviso de cancelación.
 * Col 2: Dónde encontrarnos (Dirección, Teléfono/WhatsApp, Instagram, Facebook, Correo).
 * Col 3: Mapa interactivo embebido en caja rectangular.
 */
export function BandaHorariosUbicacion({
  tono,
  negocio,
  horarios,
}: BandaHorariosUbicacionProps) {
  const gruposHorario = useMemo(
    () => agruparHorariosCompactos(horarios),
    [horarios],
  );

  const direccion = negocio.direccion?.trim() || null;
  const whatsappUrl = construirUrlWhatsappPublica(
    negocio.whatsapp,
    negocio.nombre_comercial,
    'Hola! Quería hacer una consulta.',
  );
  const digitosWhatsapp = negocio.whatsapp
    ? normalizarCelularArgentina(negocio.whatsapp)
    : '';
  const instagram = construirUrlInstagramPublica(negocio.instagram);
  const facebook = construirUrlFacebookPublica(negocio.facebook);
  const correo = negocio.correo_contacto?.trim() || null;
  const embedMapSrc = resolverEmbedMapaSrc(negocio);

  const hayContacto = Boolean(
    direccion || whatsappUrl || instagram || facebook || correo,
  );
  const margen = negocio.margen_cancelacion_horas;

  const columnasGridClass =
    hayContacto && embedMapSrc
      ? 'md:grid-cols-2 lg:grid-cols-[1fr_1.05fr_1.15fr]'
      : hayContacto || embedMapSrc
        ? 'md:grid-cols-2'
        : '';

  return (
    <Banda
      tono={tono}
      ariaLabel="Horarios y ubicación"
      titulo="Horarios y ubicación"
      subtitulo="CUÁNDO Y DÓNDE ENCONTRARNOS"
    >
      <div
        className={`grid grid-cols-1 gap-8 lg:items-start lg:gap-10 ${columnasGridClass}`}
      >
        {/* Columna 1: Horarios de atención */}
        <div>
          <h3 className="text-sm font-bold sm:text-base">
            Horarios de atención
          </h3>

          {horarios.length === 0 ? (
            <p className="ui-banda-muted mt-3 text-xs leading-relaxed sm:text-[13px]">
              Consultanos por nuestros canales de contacto los horarios
              disponibles.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs leading-relaxed sm:text-[13px]">
              {gruposHorario.map((grupo) => (
                <li key={grupo.clave}>
                  <span className="ui-banda-muted">{grupo.etiquetaDias}:</span>{' '}
                  <span
                    className={
                      grupo.abierto
                        ? 'font-medium tabular-nums'
                        : 'ui-banda-muted'
                    }
                  >
                    {grupo.horarioTexto}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {margen > 0 && (
            <p className="ui-banda-muted mt-4 max-w-xs text-[11px] leading-relaxed">
              ¿Te surgió un imprevisto? Podés cancelar o reprogramar tu turno
              hasta <strong>{margen} h</strong> antes.
            </p>
          )}
        </div>

        {/* Columna 2: Dónde encontrarnos (sin botón extra de Google Maps) */}
        {hayContacto && (
          <div>
            <h3 className="text-sm font-bold sm:text-base">
              Dónde encontrarnos
            </h3>

            <ul className="mt-3 space-y-2">
              {direccion && (
                <LineaDatoContacto etiqueta="Dirección">
                  {direccion}
                </LineaDatoContacto>
              )}

              {whatsappUrl && (
                <LineaDatoContacto etiqueta="Teléfono / WhatsApp">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition hover:opacity-80"
                  >
                    {digitosWhatsapp ? `${digitosWhatsapp} ↗` : 'WhatsApp ↗'}
                  </a>
                </LineaDatoContacto>
              )}

              {instagram && (
                <LineaDatoContacto etiqueta="Instagram">
                  <a
                    href={instagram.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition hover:opacity-80"
                  >
                    {instagram.etiqueta} ↗
                  </a>
                </LineaDatoContacto>
              )}

              {facebook && (
                <LineaDatoContacto etiqueta="Facebook">
                  <a
                    href={facebook.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="transition hover:opacity-80"
                  >
                    {facebook.etiqueta} ↗
                  </a>
                </LineaDatoContacto>
              )}

              {correo && (
                <LineaDatoContacto etiqueta="Correo">
                  <a
                    href={`mailto:${correo}`}
                    className="break-all transition hover:opacity-80"
                  >
                    {correo}
                  </a>
                </LineaDatoContacto>
              )}
            </ul>
          </div>
        )}

        {/* Columna 3: Mapa interactivo embebido */}
        {embedMapSrc && (
          <div
            className={`overflow-hidden rounded-xl border ui-banda-line ${
              hayContacto ? 'md:col-span-2 lg:col-span-1' : ''
            }`}
          >
            <iframe
              title={`Mapa de ubicación de ${negocio.nombre_comercial}`}
              src={embedMapSrc}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="block aspect-[16/10] w-full border-0 lg:aspect-auto lg:h-[215px]"
            />
          </div>
        )}
      </div>
    </Banda>
  );
}
