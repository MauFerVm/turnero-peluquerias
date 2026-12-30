import { useState } from 'react';
import { navigate } from '../../lib/router';
import type { LandingPreviewPreset } from './landingPreviewPresets';

export type ModoViewportPreview = 'completo' | 'movil-375';

export interface DevPreviewToolbarProps {
  presets: readonly LandingPreviewPreset[];
  presetActivo: LandingPreviewPreset;
  modoViewport: ModoViewportPreview;
  onSeleccionarPreset: (presetId: string) => void;
  onCambiarModoViewport: (modo: ModoViewportPreview) => void;
}

interface BloqueOpcionalEstado {
  etiqueta: string;
  activo: boolean;
}

export function DevPreviewToolbar({
  presets,
  presetActivo,
  modoViewport,
  onSeleccionarPreset,
  onCambiarModoViewport,
}: DevPreviewToolbarProps) {
  const [expandido, setExpandido] = useState(true);
  const { siteConfig, perfil } = presetActivo;
  const { negocio } = perfil;

  const bloquesOpcionales: BloqueOpcionalEstado[] = [
    { etiqueta: 'Portada', activo: Boolean(negocio.foto_portada_url) },
    { etiqueta: 'Nosotros', activo: Boolean(negocio.sobre_nosotros?.trim()) },
    {
      etiqueta: `Galería (${perfil.galeria.length})`,
      activo: perfil.galeria.length > 0,
    },
    { etiqueta: 'WhatsApp', activo: Boolean(negocio.whatsapp) },
    { etiqueta: 'Instagram', activo: Boolean(negocio.instagram) },
    { etiqueta: 'Facebook', activo: Boolean(negocio.facebook) },
    { etiqueta: 'Correo', activo: Boolean(negocio.correo_contacto) },
  ];

  return (
    <aside
      aria-label="Laboratorio DEV de personalización de Landing"
      className="sticky top-0 z-40 border-b px-3 py-2.5 shadow-md sm:px-4"
      style={{
        backgroundColor:
          'color-mix(in srgb, var(--color-brand-surface) 94%, transparent)',
        borderColor: 'var(--color-brand-border)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div className="mx-auto max-w-5xl space-y-2.5">
        {/* Fila principal: etiqueta DEV + presets 1 clic + toggle 375px + salir */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-md px-2 py-0.5 font-mono text-[11px] font-bold uppercase"
              style={{
                backgroundColor: 'var(--color-brand-accent)',
                color: 'var(--color-brand-accent-fg)',
              }}
            >
              DEV LAB
            </span>

            {presets.map((preset) => {
              const esActivo = preset.id === presetActivo.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={esActivo}
                  onClick={() => onSeleccionarPreset(preset.id)}
                  className={
                    esActivo
                      ? 'ui-btn-primary px-2.5 py-1 text-xs'
                      : 'ui-btn-secondary px-2.5 py-1 text-xs'
                  }
                >
                  {preset.etiquetaCorta}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={modoViewport === 'completo'}
              onClick={() => onCambiarModoViewport('completo')}
              className={
                modoViewport === 'completo'
                  ? 'ui-btn-primary px-2.5 py-1 text-xs'
                  : 'ui-btn-secondary px-2.5 py-1 text-xs'
              }
            >
              Vista completa
            </button>
            <button
              type="button"
              aria-pressed={modoViewport === 'movil-375'}
              onClick={() => onCambiarModoViewport('movil-375')}
              className={
                modoViewport === 'movil-375'
                  ? 'ui-btn-primary px-2.5 py-1 text-xs'
                  : 'ui-btn-secondary px-2.5 py-1 text-xs'
              }
            >
              Móvil 375px
            </button>
            <button
              type="button"
              onClick={() => setExpandido((prev) => !prev)}
              className="ui-btn-secondary px-2 py-1 text-xs"
            >
              {expandido ? 'Ocultar ficha' : 'Ver ficha'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="ui-btn-secondary px-2.5 py-1 text-xs"
            >
              ← Salir a /
            </button>
          </div>
        </div>

        {/* Mini resumen técnico del preset activo */}
        {expandido && (
          <div
            className="flex flex-col gap-2 rounded-xl border px-3 py-2 text-xs lg:flex-row lg:items-center lg:justify-between"
            style={{
              backgroundColor: 'var(--color-brand-bg)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <strong className="font-semibold">
                {presetActivo.tituloPerfil}
              </strong>
              <span style={{ color: 'var(--color-brand-text-muted)' }}>
                Base:{' '}
                <code className="font-mono font-semibold">
                  {siteConfig.colorScheme === 'dark'
                    ? 'BASE_OSCURA'
                    : 'BASE_CLARA'}
                </code>
              </span>
              <span style={{ color: 'var(--color-brand-text-muted)' }}>
                Fuente:{' '}
                <code className="font-mono font-semibold">
                  {siteConfig.fontPreset ?? 'moderna'}
                </code>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full border"
                  style={{
                    backgroundColor: siteConfig.colores.primary,
                    borderColor: 'var(--color-brand-border)',
                  }}
                />
                <span>primary {siteConfig.colores.primary}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <span
                  aria-hidden="true"
                  className="inline-block h-3 w-3 rounded-full border"
                  style={{
                    backgroundColor: siteConfig.colores.accent,
                    borderColor: 'var(--color-brand-border)',
                  }}
                />
                <span>accent {siteConfig.colores.accent}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {bloquesOpcionales.map((b) => (
                <span
                  key={b.etiqueta}
                  className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                  style={
                    b.activo
                      ? {
                          backgroundColor: 'var(--status-success-bg)',
                          borderColor: 'var(--status-success-border)',
                          color: 'var(--status-success-text)',
                        }
                      : {
                          backgroundColor: 'var(--color-brand-surface)',
                          borderColor: 'var(--color-brand-border)',
                          color: 'var(--color-brand-text-muted)',
                        }
                  }
                >
                  {b.activo ? '●' : '○'} {b.etiqueta}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
