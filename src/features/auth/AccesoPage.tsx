import { type FormEvent, useEffect, useState } from 'react';
import {
  loginRequestSchema,
  type UsuarioAutenticadoPublico,
} from '../../../shared/schemas/auth';
import { TurnstileWidget } from '../../components/TurnstileWidget';
import { currentSiteConfig } from '../../config/siteConfig';

interface AuthMeResponse {
  ok: boolean;
  usuario?: UsuarioAutenticadoPublico;
  error?: string;
}

interface AuthLoginResponse {
  ok: boolean;
  usuario?: UsuarioAutenticadoPublico;
  error?: string;
}

export function AccesoPage() {
  const [usuarioSesion, setUsuarioSesion] =
    useState<UsuarioAutenticadoPublico | null>(null);
  const [verificandoSesion, setVerificandoSesion] = useState(true);

  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [mostrarContrasena, setMostrarContrasena] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);

  const [enviando, setEnviando] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function verificarSesionActiva() {
      try {
        setVerificandoSesion(true);
        const response = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });

        if (!response.ok) {
          setUsuarioSesion(null);
          return;
        }

        const data = (await response.json()) as AuthMeResponse;
        if (data.ok && data.usuario) {
          setUsuarioSesion(data.usuario);
        } else {
          setUsuarioSesion(null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setUsuarioSesion(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setVerificandoSesion(false);
        }
      }
    }

    void verificarSesionActiva();

    return () => {
      controller.abort();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorForm(null);

    const validacion = loginRequestSchema.safeParse({
      correo,
      contrasena,
      turnstileToken,
    });

    if (!validacion.success) {
      setErrorForm(
        validacion.error.issues[0]?.message ?? 'Revisá los datos ingresados.',
      );
      return;
    }

    try {
      setEnviando(true);
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(validacion.data),
      });

      const data = (await response.json()) as AuthLoginResponse;

      if (!response.ok || !data.ok || !data.usuario) {
        setErrorForm(data.error ?? 'No se pudo iniciar sesión.');
        // Los tokens de Turnstile son de un solo uso; regeneramos ante cualquier fallo.
        setTurnstileResetCounter((prev) => prev + 1);
        return;
      }

      setContrasena('');
      setUsuarioSesion(data.usuario);
    } catch {
      setErrorForm('No se pudo conectar con el servidor. Intentá nuevamente.');
      setTurnstileResetCounter((prev) => prev + 1);
    } finally {
      setEnviando(false);
    }
  }

  async function handleLogout() {
    try {
      setCerrandoSesion(true);
      setErrorForm(null);

      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });

      setUsuarioSesion(null);
      setContrasena('');
      setTurnstileToken('');
      setTurnstileResetCounter((prev) => prev + 1);
    } catch {
      setErrorForm('Error al cerrar la sesión. Intentá nuevamente.');
    } finally {
      setCerrandoSesion(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <section
        className="overflow-hidden rounded-2xl border shadow-sm"
        style={{
          backgroundColor: 'var(--color-brand-surface)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <header
          className="flex flex-col items-center px-6 py-7 text-center"
          style={{
            backgroundColor: 'var(--color-brand-primary)',
            color: 'var(--color-brand-primary-fg)',
          }}
        >
          <img
            src={currentSiteConfig.logoUrl}
            alt={currentSiteConfig.nombreComercial}
            className="h-16 w-16 rounded-2xl shadow-md"
          />
          <h1 className="mt-3 text-xl font-bold tracking-tight">
            {currentSiteConfig.nombreComercial}
          </h1>
          <p className="mt-1 text-xs opacity-85">Acceso interno del equipo</p>
        </header>

        <div className="p-6">
          {verificandoSesion ? (
            <div className="py-8 text-center">
              <p
                className="text-sm font-medium"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                Verificando sesión...
              </p>
            </div>
          ) : usuarioSesion ? (
            <div className="space-y-5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                <p className="font-semibold">Sesión activa verificada</p>
                <p className="mt-1 text-xs text-emerald-800">
                  Autenticado mediante cookie segura <code>HttpOnly</code>.
                </p>
              </div>

              <dl className="space-y-3 text-sm">
                <div
                  className="rounded-xl border p-3"
                  style={{ borderColor: 'var(--color-brand-border)' }}
                >
                  <dt
                    className="text-xs font-medium"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    Usuario
                  </dt>
                  <dd className="mt-0.5 font-semibold">
                    {usuarioSesion.nombre} {usuarioSesion.apellido}
                  </dd>
                  <dd
                    className="text-xs"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    {usuarioSesion.correo}
                  </dd>
                </div>

                <div
                  className="flex items-center justify-between rounded-xl border p-3"
                  style={{ borderColor: 'var(--color-brand-border)' }}
                >
                  <div>
                    <dt
                      className="text-xs font-medium"
                      style={{ color: 'var(--color-brand-text-muted)' }}
                    >
                      Rol asignado
                    </dt>
                    <dd className="mt-0.5 font-semibold capitalize">
                      {usuarioSesion.rol}
                    </dd>
                  </div>
                  {usuarioSesion.es_peluquero && (
                    <span
                      className="rounded-full px-2.5 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--color-brand-accent)',
                        color: 'var(--color-brand-accent-fg)',
                      }}
                    >
                      Peluquero activo
                    </span>
                  )}
                </div>
              </dl>

              {errorForm && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {errorForm}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={cerrandoSesion}
                className="w-full cursor-pointer rounded-xl border px-4 py-3 text-sm font-semibold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                style={{
                  borderColor: 'var(--color-brand-border)',
                  color: 'var(--color-brand-text)',
                }}
              >
                {cerrandoSesion ? 'Cerrando sesión...' : 'Cerrar sesión'}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
              {errorForm && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {errorForm}
                </div>
              )}

              <div>
                <label
                  htmlFor="acceso-correo"
                  className="block text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--color-brand-text-muted)' }}
                >
                  Correo electrónico
                </label>
                <input
                  id="acceso-correo"
                  name="correo"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  disabled={enviando}
                  placeholder="nombre@tupeluqueria.com.ar"
                  className="mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
                  style={{
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text)',
                  }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="acceso-contrasena"
                    className="block text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--color-brand-text-muted)' }}
                  >
                    Contraseña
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
                  id="acceso-contrasena"
                  name="contrasena"
                  type={mostrarContrasena ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={contrasena}
                  onChange={(e) => setContrasena(e.target.value)}
                  disabled={enviando}
                  placeholder="••••••••"
                  className="mt-1.5 w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm outline-none transition focus:ring-2"
                  style={{
                    borderColor: 'var(--color-brand-border)',
                    color: 'var(--color-brand-text)',
                  }}
                />
              </div>

              <div className="pt-1">
                <TurnstileWidget
                  onTokenChange={setTurnstileToken}
                  resetCounter={turnstileResetCounter}
                />
              </div>

              <button
                type="submit"
                disabled={enviando || !turnstileToken}
                className="w-full cursor-pointer rounded-xl px-4 py-3 text-sm font-semibold shadow-sm transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55"
                style={{
                  backgroundColor: 'var(--color-brand-primary)',
                  color: 'var(--color-brand-primary-fg)',
                }}
              >
                {enviando ? 'Ingresando...' : 'Ingresar'}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
