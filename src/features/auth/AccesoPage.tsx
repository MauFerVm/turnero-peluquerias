import { type FormEvent, useEffect, useState } from 'react';
import {
  loginRequestSchema,
  type UsuarioAutenticadoPublico,
} from '../../../shared/schemas/auth';
import { StatusNotice } from '../../components/StatusNotice';
import { TurnstileWidget } from '../../components/TurnstileWidget';
import { currentSiteConfig } from '../../config/siteConfig';
import { navigate } from '../../lib/router';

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
  const [verificandoSesion, setVerificandoSesion] = useState(true);

  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [mostrarContrasena, setMostrarContrasena] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);

  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState(0);

  function mostrarError(mensaje: string) {
    setErrorForm(mensaje);
    setErrorSeq((prev) => prev + 1);
  }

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
          return;
        }

        const data = (await response.json()) as AuthMeResponse;
        if (data.ok && data.usuario) {
          navigate('/panel', { replace: true });
          return;
        }
      } catch {
        // Sin sesión previa activa; permanecer en formulario /acceso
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
      mostrarError(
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
        mostrarError(data.error ?? 'No se pudo iniciar sesión.');
        // Los tokens de Turnstile son de un solo uso; regeneramos ante cualquier fallo.
        setTurnstileResetCounter((prev) => prev + 1);
        return;
      }

      setContrasena('');
      navigate('/panel', { replace: true });
    } catch {
      mostrarError('No se pudo conectar con el servidor. Intentá nuevamente.');
      setTurnstileResetCounter((prev) => prev + 1);
    } finally {
      setEnviando(false);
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
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
              <StatusNotice
                variant="error"
                message={errorForm}
                triggerKey={errorSeq}
                onClose={() => setErrorForm(null)}
              />

              <div>
                <label htmlFor="acceso-correo" className="ui-label">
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
                  onChange={(e) => {
                    if (errorForm) setErrorForm(null);
                    setCorreo(e.target.value);
                  }}
                  disabled={enviando}
                  placeholder="nombre@tupeluqueria.com.ar"
                  className="ui-input mt-1.5"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="acceso-contrasena" className="ui-label">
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
                  onChange={(e) => {
                    if (errorForm) setErrorForm(null);
                    setContrasena(e.target.value);
                  }}
                  disabled={enviando}
                  placeholder="••••••••"
                  className="ui-input mt-1.5"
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
