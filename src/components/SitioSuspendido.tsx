interface SitioSuspendidoProps {
  mensaje?: string;
}

/**
 * Pantalla neutra mostrada cuando el negocio está en estado `pausado` o `baja`.
 * No menciona motivos administrativos ni deuda, y mantiene un diseño limpio
 * y discreto.
 */
export function SitioSuspendido({
  mensaje = 'Sitio temporalmente suspendido',
}: SitioSuspendidoProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 py-12 text-center">
      <section className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div
          aria-hidden="true"
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </div>

        <h1 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">
          {mensaje}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          En este momento no es posible realizar nuevas reservas ni iniciar sesión.
          Por favor, intentá nuevamente más tarde.
        </p>
      </section>
    </main>
  );
}
