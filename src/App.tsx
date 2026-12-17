export function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        Turnero SaaS
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Base inicializada (Sub-paso 1.1). Verificá el estado del backend en{' '}
        <a
          href="/api/health"
          className="font-medium text-slate-900 underline underline-offset-4"
        >
          /api/health
        </a>
        .
      </p>
    </main>
  );
}
