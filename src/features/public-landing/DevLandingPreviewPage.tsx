import { useEffect, useMemo, useRef, useState } from 'react';
import { PublicFooter } from '../../components/PublicFooter';
import { applySiteTheme, currentSiteConfig } from '../../config/siteConfig';
import { PublicLandingPage } from '../public-booking/PublicLandingPage';
import {
  DevPreviewToolbar,
  type ModoViewportPreview,
} from './DevPreviewToolbar';
import { LANDING_PREVIEW_PRESETS } from './landingPreviewPresets';

const PREVIEW_SYNC_MSG_TYPE = 'DEV_LANDING_PREVIEW_SET_PRESET';

interface PreviewSyncMessage {
  type: typeof PREVIEW_SYNC_MSG_TYPE;
  presetId: string;
}

function leerParamsIniciales(): { esIframeMovil: boolean; presetInicialId: string } {
  if (typeof window === 'undefined') {
    return {
      esIframeMovil: false,
      presetInicialId: LANDING_PREVIEW_PRESETS[0]!.id,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const presetParam = params.get('preset');
  const existe = LANDING_PREVIEW_PRESETS.some((p) => p.id === presetParam);
  return {
    esIframeMovil: params.get('frame') === '1',
    presetInicialId: existe ? presetParam! : LANDING_PREVIEW_PRESETS[0]!.id,
  };
}

export function DevLandingPreviewPage() {
  const { esIframeMovil, presetInicialId } = useMemo(leerParamsIniciales, []);
  const [presetId, setPresetId] = useState<string>(presetInicialId);
  const [modoViewport, setModoViewport] =
    useState<ModoViewportPreview>('completo');
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const presetActivo = useMemo(
    () =>
      LANDING_PREVIEW_PRESETS.find((p) => p.id === presetId) ??
      LANDING_PREVIEW_PRESETS[0]!,
    [presetId],
  );

  // Aplica en vivo el tema real del preset activo y restaura el tema original del tenant al salir
  useEffect(() => {
    applySiteTheme(presetActivo.siteConfig);
  }, [presetActivo]);

  useEffect(() => {
    return () => {
      applySiteTheme(currentSiteConfig);
    };
  }, []);

  // Sincronización 0 ms cuando esta vista corre dentro del marco móvil (375px)
  useEffect(() => {
    if (!esIframeMovil) return;
    function handleMessage(event: MessageEvent<unknown>) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as Partial<PreviewSyncMessage> | null;
      if (data?.type === PREVIEW_SYNC_MSG_TYPE && typeof data.presetId === 'string') {
        setPresetId(data.presetId);
      }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [esIframeMovil]);

  function handleSeleccionarPreset(nuevoId: string) {
    setPresetId(nuevoId);
    const frameWin = iframeRef.current?.contentWindow;
    if (frameWin) {
      const msg: PreviewSyncMessage = {
        type: PREVIEW_SYNC_MSG_TYPE,
        presetId: nuevoId,
      };
      frameWin.postMessage(msg, window.location.origin);
    }
  }

  // Modo embebido dentro del marco de 375px: renderiza únicamente la landing real + footer real
  if (esIframeMovil) {
    return (
      <div className="flex min-h-screen flex-col">
        <PublicLandingPage
          negocio={presetActivo.perfil.negocio}
          horarios={presetActivo.perfil.horarios}
          galeria={presetActivo.perfil.galeria}
          servicios={presetActivo.perfil.servicios}
          loading={false}
          error={null}
          onReintentar={() => {}}
          siteConfigOverride={presetActivo.siteConfig}
        />
        <PublicFooter
          nombreLocal={presetActivo.perfil.negocio.nombre_comercial}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <DevPreviewToolbar
        presets={LANDING_PREVIEW_PRESETS}
        presetActivo={presetActivo}
        modoViewport={modoViewport}
        onSeleccionarPreset={handleSeleccionarPreset}
        onCambiarModoViewport={setModoViewport}
      />

      {modoViewport === 'movil-375' ? (
        <div className="flex flex-1 flex-col items-center px-3 py-6">
          <div
            className="overflow-hidden rounded-[2rem] border-4 shadow-2xl"
            style={{
              width: '383px',
              backgroundColor: 'var(--color-brand-surface)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-4 py-1.5 font-mono text-[11px]"
              style={{
                backgroundColor: 'var(--color-brand-surface)',
                borderColor: 'var(--color-brand-border)',
                color: 'var(--color-brand-text-muted)',
              }}
            >
              <span>375 × 780 px</span>
              <span>{presetActivo.perfil.negocio.nombre_comercial}</span>
            </div>
            <iframe
              ref={iframeRef}
              title="Previsualización móvil 375px de la landing pública"
              src={`/dev/preview-landing?frame=1&preset=${encodeURIComponent(presetId)}`}
              onLoad={() => handleSeleccionarPreset(presetId)}
              className="block h-[780px] w-[375px] border-0"
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          <PublicLandingPage
            negocio={presetActivo.perfil.negocio}
            horarios={presetActivo.perfil.horarios}
            galeria={presetActivo.perfil.galeria}
            servicios={presetActivo.perfil.servicios}
            loading={false}
            error={null}
            onReintentar={() => {}}
            siteConfigOverride={presetActivo.siteConfig}
          />
          <PublicFooter
            nombreLocal={presetActivo.perfil.negocio.nombre_comercial}
          />
        </div>
      )}
    </div>
  );
}
