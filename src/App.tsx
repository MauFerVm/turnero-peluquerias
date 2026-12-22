import { useEffect, useState } from 'react';
import { PublicFooter } from './components/PublicFooter';
import { SitioSuspendido } from './components/SitioSuspendido';
import { currentSiteConfig } from './config/siteConfig';
import { PanelLayout } from './features/admin-panel/PanelLayout';
import { AccesoPage } from './features/auth/AccesoPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { usePathname } from './lib/router';

interface NegocioPublico {
  nombre_comercial: string;
  subdominio_prueba: string;
  dominio_personalizado: string | null;
  clave_config_estatica: string;
  direccion: string | null;
  url_google_maps: string | null;
  whatsapp: string | null;
  instagram: string | null;
  facebook: string | null;
  correo_contacto: string | null;
  margen_cancelacion_horas: number;
  max_fotos_galeria: number;
  max_turnos_activos_cliente: number | null;
  estado_suscripcion: 'prueba' | 'activo' | 'moroso' | 'pausado' | 'baja';
}

interface NegocioApiResponse {
  ok: boolean;
  suspendido?: boolean;
  mensaje?: string;
  negocio?: NegocioPublico;
  error?: string;
}

function esRutaAutogestionTurno(pathname: string): boolean {
  return /^\/turno\/[^/]+$/.test(pathname);
}

function esRutaAccesoOculto(pathname: string): boolean {
  return pathname === '/acceso';
}

function esRutaPanelInterno(pathname: string): boolean {
  return pathname === '/panel' || pathname.startsWith('/panel/');
}

export function App() {
  const pathname = usePathname();
  const [negocio, setNegocio] = useState<NegocioPublico | null>(null);
  const [suspendido, setSuspendido] = useState(false);
  const [mensajeSuspension, setMensajeSuspension] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function cargarNegocio() {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch('/api/public/negocio', {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });

        const data = (await response.json()) as NegocioApiResponse;

        if (!response.ok || !data.ok) {
          throw new Error(data.error ?? `Error HTTP ${response.status}`);
        }

        if (data.suspendido) {
          setSuspendido(true);
          setMensajeSuspension(data.mensaje);
          setNegocio(null);
          return;
        }

        if (!data.negocio) {
          throw new Error('No se recibieron datos del negocio.');
        }

        setSuspendido(false);
        setNegocio(data.negocio);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(err instanceof Error ? err.message : 'No se pudo cargar la información del local.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void cargarNegocio();

    return () => {
      controller.abort();
    };
  }, []);

  // Cuando el negocio está en estado `pausado` o `baja`, bloqueamos toda la web
  // pública, `/acceso` y `/panel` con la pantalla neutra, dejando libre únicamente
  // `/turno/:token` (consulta y cancelación, que se completará en el Paso 7).
  if (!loading && suspendido && !esRutaAutogestionTurno(pathname)) {
    return <SitioSuspendido mensaje={mensajeSuspension} />;
  }

  // Vista oculta `/acceso` (sin enlaces visibles desde el sitio público)
  if (!loading && !error && !suspendido && esRutaAccesoOculto(pathname)) {
    return <AccesoPage />;
  }

  // Panel interno protegido `/panel` y sub-rutas `/panel/*`
  if (!loading && !error && !suspendido && esRutaPanelInterno(pathname)) {
    return (
      <ProtectedRoute>
        {(usuario, onLogout) => <PanelLayout usuario={usuario} onLogout={onLogout} />}
      </ProtectedRoute>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-12">
        <section
        className="overflow-hidden rounded-2xl border shadow-sm"
        style={{
          backgroundColor: 'var(--color-brand-surface)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <header
          className="flex flex-col items-center px-6 py-8 text-center"
          style={{
            backgroundColor: 'var(--color-brand-primary)',
            color: 'var(--color-brand-primary-fg)',
          }}
        >
          <img
            src={currentSiteConfig.logoUrl}
            alt={currentSiteConfig.nombreComercial}
            className="h-20 w-20 rounded-2xl shadow-md"
          />
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {currentSiteConfig.nombreComercial}
          </h1>
          <p className="mt-1 text-sm opacity-90">{currentSiteConfig.eslogan}</p>
          <span
            className="mt-4 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--color-brand-accent)',
              color: 'var(--color-brand-accent-fg)',
            }}
          >
            Identidad estática (0 ms): {currentSiteConfig.clave}
          </span>
        </header>

        <div className="space-y-4 p-6">
          <div
            className="flex items-center justify-between border-b pb-3"
            style={{ borderColor: 'var(--color-brand-border)' }}
          >
            <h2
              className="text-sm font-semibold uppercase tracking-wide"
              style={{ color: 'var(--color-brand-text-muted)' }}
            >
              Datos desde /api/public/negocio
            </h2>
            <span className="text-xs" style={{ color: 'var(--color-brand-text-muted)' }}>
              Host: {typeof window !== 'undefined' ? window.location.host : 'localhost'}
            </span>
          </div>

          {loading && (
            <p className="text-sm" style={{ color: 'var(--color-brand-text-muted)' }}>
              Consultando negocio en el backend...
            </p>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="rounded-xl border p-4 text-sm"
              style={{
                backgroundColor: 'var(--status-error-bg)',
                borderColor: 'var(--status-error-border)',
                color: 'var(--status-error-text)',
              }}
            >
              <p className="font-semibold">Error al resolver el negocio</p>
              <p className="mt-1">{error}</p>
              <p className="mt-2 text-xs opacity-90">
                Verificá haber ejecutado <code>docs/seed_dev.sql</code> en el SQL Editor de Supabase.
              </p>
            </div>
          )}

          {!loading && suspendido && esRutaAutogestionTurno(pathname) && (
            <div
              className="rounded-xl border p-4 text-sm"
              style={{ borderColor: 'var(--color-brand-border)' }}
            >
              <p className="font-semibold">Autogestión de turno habilitada</p>
              <p className="mt-1" style={{ color: 'var(--color-brand-text-muted)' }}>
                Aunque el sitio esté temporalmente suspendido, la consulta y cancelación de turnos
                existentes mediante <code>/turno/:token</code> permanece disponible.
              </p>
            </div>
          )}

          {!loading && negocio && (
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--color-brand-border)' }}>
                <dt className="text-xs font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
                  Nombre comercial (BD)
                </dt>
                <dd className="mt-0.5 font-semibold">{negocio.nombre_comercial}</dd>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--color-brand-border)' }}>
                <dt className="text-xs font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
                  Estado de suscripción
                </dt>
                <dd className="mt-0.5 font-semibold capitalize">{negocio.estado_suscripcion}</dd>
              </div>

              <div className="rounded-xl border p-3 sm:col-span-2" style={{ borderColor: 'var(--color-brand-border)' }}>
                <dt className="text-xs font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
                  Dirección
                </dt>
                <dd className="mt-0.5 font-medium">{negocio.direccion ?? 'Sin especificar'}</dd>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--color-brand-border)' }}>
                <dt className="text-xs font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
                  WhatsApp
                </dt>
                <dd className="mt-0.5 font-medium">{negocio.whatsapp ?? '—'}</dd>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--color-brand-border)' }}>
                <dt className="text-xs font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
                  Instagram
                </dt>
                <dd className="mt-0.5 font-medium">{negocio.instagram ?? '—'}</dd>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--color-brand-border)' }}>
                <dt className="text-xs font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
                  Subdominio prueba
                </dt>
                <dd className="mt-0.5 font-mono text-xs">{negocio.subdominio_prueba}</dd>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--color-brand-border)' }}>
                <dt className="text-xs font-medium" style={{ color: 'var(--color-brand-text-muted)' }}>
                  Margen cancelación
                </dt>
                <dd className="mt-0.5 font-medium">{negocio.margen_cancelacion_horas} h</dd>
              </div>
            </dl>
          )}
          </div>
        </section>
      </main>

      {!esRutaAutogestionTurno(pathname) && (
        <PublicFooter nombreLocal={negocio?.nombre_comercial} />
      )}
    </div>
  );
}
