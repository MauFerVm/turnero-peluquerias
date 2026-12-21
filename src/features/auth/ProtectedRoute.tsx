import { type ReactNode, useEffect, useState } from 'react';
import type { UsuarioAutenticadoPublico } from '../../../shared/schemas/auth';
import { navigate } from '../../lib/router';

type TenantRol = UsuarioAutenticadoPublico['rol'];

interface AuthMeResponse {
  ok: boolean;
  usuario?: UsuarioAutenticadoPublico;
  error?: string;
}

export interface ProtectedRouteProps {
  allowedRoles?: TenantRol[];
  children: (
    usuario: UsuarioAutenticadoPublico,
    onLogout: () => Promise<void>,
  ) => ReactNode;
}

/**
 * Protege rutas internas verificando sesión activa contra `GET /api/auth/me`.
 * - Si no hay sesión válida, redirige inmediatamente a `/acceso`.
 * - Si `allowedRoles` está definido y el rol del usuario no coincide, redirige a `/panel`.
 */
export function ProtectedRoute({
  allowedRoles,
  children,
}: ProtectedRouteProps) {
  const [usuario, setUsuario] = useState<UsuarioAutenticadoPublico | null>(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function comprobarSesion() {
      try {
        setVerificando(true);
        const response = await fetch('/api/auth/me', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });

        if (!response.ok) {
          setUsuario(null);
          navigate('/acceso', { replace: true });
          return;
        }

        const data = (await response.json()) as AuthMeResponse;
        if (!data.ok || !data.usuario) {
          setUsuario(null);
          navigate('/acceso', { replace: true });
          return;
        }

        setUsuario(data.usuario);
      } catch {
        if (!controller.signal.aborted) {
          setUsuario(null);
          navigate('/acceso', { replace: true });
        }
      } finally {
        if (!controller.signal.aborted) {
          setVerificando(false);
        }
      }
    }

    void comprobarSesion();

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!verificando && usuario && allowedRoles && !allowedRoles.includes(usuario.rol)) {
      navigate('/panel', { replace: true });
    }
  }, [verificando, usuario, allowedRoles]);

  async function handleLogout(): Promise<void> {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
    } finally {
      setUsuario(null);
      navigate('/acceso', { replace: true });
    }
  }

  if (verificando) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <div
          className="rounded-2xl border px-6 py-5 text-center shadow-sm"
          style={{
            backgroundColor: 'var(--color-brand-surface)',
            borderColor: 'var(--color-brand-border)',
          }}
        >
          <p
            className="text-sm font-medium"
            style={{ color: 'var(--color-brand-text-muted)' }}
          >
            Verificando sesión...
          </p>
        </div>
      </main>
    );
  }

  if (!usuario) {
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(usuario.rol)) {
    return null;
  }

  return <>{children(usuario, handleLogout)}</>;
}
