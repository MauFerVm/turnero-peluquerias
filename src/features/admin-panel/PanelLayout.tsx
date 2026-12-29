import { useEffect, useMemo, useState } from 'react';
import type { UsuarioAutenticadoPublico } from '../../../shared/schemas/auth';
import { currentSiteConfig } from '../../config/siteConfig';
import { navigate, usePathname } from '../../lib/router';
import { AgendaSection } from './AgendaSection';
import { DatosNegocioSection } from './DatosNegocioSection';
import { EquipoSection } from './EquipoSection';
import { ExcepcionesPanel } from './horarios/ExcepcionesPanel';
import { HorariosSection } from './HorariosSection';
import { ServiciosSection } from './ServiciosSection';

interface PanelMenuItem {
  id: string;
  label: string;
  path: string;
  description: string;
  stepHint: string;
}

export interface PanelLayoutProps {
  usuario: UsuarioAutenticadoPublico;
  onLogout: () => Promise<void>;
}

function construirMenuPorRol(usuario: UsuarioAutenticadoPublico): PanelMenuItem[] {
  if (usuario.rol === 'peluquero') {
    return [
      {
        id: 'mi-agenda',
        label: 'Mi agenda',
        path: '/panel/agenda',
        description: 'Consulta diaria y semanal de tus turnos asignados y acciones rápidas.',
        stepHint: 'Módulo operativo — Paso 8',
      },
      {
        id: 'mis-horarios',
        label: 'Mis horarios',
        path: '/panel/horarios',
        description: 'Configuración de tus franjas habituales dentro del horario del local.',
        stepHint: 'Módulo de horarios — Paso 4',
      },
      {
        id: 'mis-excepciones',
        label: 'Mis excepciones',
        path: '/panel/excepciones',
        description: 'Ausencias programadas, vacaciones o recortes puntuales de tu jornada.',
        stepHint: 'Módulo de excepciones — Paso 4.3',
      },
    ];
  }

  // Menú completo para rol === 'admin' (agregando "Mi agenda" únicamente si es_peluquero === true)
  const items: PanelMenuItem[] = [
    {
      id: 'agenda-local',
      label: 'Agenda del local',
      path: '/panel/agenda',
      description: 'Agenda diaria y semanal de todo el equipo con filtro por profesional.',
      stepHint: 'Módulo operativo — Paso 8.1 / 8.2',
    },
  ];

  if (usuario.es_peluquero) {
    items.push({
      id: 'mi-agenda',
      label: 'Mi agenda',
      path: '/panel/mi-agenda',
      description: 'Vista directa de tus propios turnos como profesional activo del local.',
      stepHint: 'Módulo operativo personal — Paso 8.1',
    });
  }

  items.push(
    {
      id: 'horarios',
      label: 'Horarios',
      path: '/panel/horarios',
      description: 'Franjas de apertura del local y horarios individuales del equipo.',
      stepHint: 'Módulo de horarios — Paso 4.1 / 4.2',
    },
    {
      id: 'excepciones',
      label: 'Excepciones',
      path: '/panel/excepciones',
      description: 'Feriados globales del local, cierres temporales y bloqueos individuales.',
      stepHint: 'Módulo de excepciones — Paso 4.3',
    },
    {
      id: 'servicios',
      label: 'Servicios',
      path: '/panel/servicios',
      description: 'Catálogo de servicios, duraciones en múltiplos de 15 min y precios.',
      stepHint: 'Administración del local — Paso 3.1',
    },
    {
      id: 'equipo',
      label: 'Equipo',
      path: '/panel/equipo',
      description: 'Gestión de peluqueros del local y asignación de especialidades.',
      stepHint: 'Administración del local — Paso 3.2',
    },
    {
      id: 'estadisticas',
      label: 'Estadísticas y Caja',
      path: '/panel/estadisticas',
      description: 'Resumen diario y mensual sobre precios históricos y métricas de asistencia.',
      stepHint: 'Caja y métricas — Paso 8.3',
    },
    {
      id: 'galeria',
      label: 'Galería',
      path: '/panel/galeria',
      description: 'Fotos de trabajos del local optimizadas para el carrusel público.',
      stepHint: 'Galería multimedia — Paso 9',
    },
    {
      id: 'negocio',
      label: 'Datos del local',
      path: '/panel/negocio',
      description: 'Dirección, Google Maps, WhatsApp, redes sociales y margen de cancelación.',
      stepHint: 'Configuración del local — Paso 3.3',
    },
  );

  return items;
}

export function PanelLayout({ usuario, onLogout }: PanelLayoutProps) {
  const pathname = usePathname();
  const [usuarioPerfil, setUsuarioPerfil] =
    useState<UsuarioAutenticadoPublico>(usuario);
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);

  useEffect(() => {
    setUsuarioPerfil(usuario);
  }, [usuario]);

  const menuItems = useMemo(
    () => construirMenuPorRol(usuarioPerfil),
    [usuarioPerfil],
  );

  const itemActivo = useMemo(() => {
    if (pathname === '/panel') {
      return menuItems[0]!;
    }
    return menuItems.find((item) => item.path === pathname) ?? null;
  }, [pathname, menuItems]);

  // Si un usuario escribe manualmente una sub-ruta de /panel no habilitada para su rol,
  // lo redirigimos a la sección inicial permitida de su menú.
  useEffect(() => {
    if (pathname !== '/panel' && !itemActivo) {
      navigate(menuItems[0]!.path, { replace: true });
    }
  }, [pathname, itemActivo, menuItems]);

  function handleSelectSection(path: string) {
    setMenuMovilAbierto(false);
    navigate(path);
  }

  async function handleConfirmLogout() {
    if (cerrandoSesion) {
      return;
    }
    setCerrandoSesion(true);
    try {
      await onLogout();
    } finally {
      setCerrandoSesion(false);
    }
  }

  const seccionActual = itemActivo ?? menuItems[0]!;

  const contenidoMenu = (
    <div className="flex h-full flex-col">
      <div
        className="flex items-center gap-3 border-b px-5 py-5"
        style={{
          backgroundColor: 'var(--color-brand-primary)',
          color: 'var(--color-brand-primary-fg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <img
          src={currentSiteConfig.logoUrl}
          alt={currentSiteConfig.nombreComercial}
          className="h-11 w-11 shrink-0 rounded-xl shadow-sm"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight">
            {currentSiteConfig.nombreComercial}
          </p>
          <p className="text-xs opacity-80">Panel interno</p>
        </div>
      </div>

      <div
        className="border-b px-5 py-4"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <p className="truncate text-sm font-semibold">
          {usuarioPerfil.nombre} {usuarioPerfil.apellido}
        </p>
        <p
          className="truncate text-xs"
          style={{ color: 'var(--color-brand-text-muted)' }}
        >
          {usuarioPerfil.correo}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span
            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
            style={{
              backgroundColor: 'var(--color-brand-primary)',
              color: 'var(--color-brand-primary-fg)',
            }}
          >
            {usuarioPerfil.rol === 'admin' ? 'Admin' : 'Peluquero'}
          </span>
          {usuarioPerfil.rol === 'admin' && usuarioPerfil.es_peluquero && (
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--color-brand-accent)',
                color: 'var(--color-brand-accent-fg)',
              }}
            >
              Atiende turnos
            </span>
          )}
        </div>
      </div>

      <nav aria-label="Navegación del panel" className="flex-1 space-y-1 overflow-y-auto p-3">
        {menuItems.map((item, index) => {
          const activo =
            pathname === item.path || (pathname === '/panel' && index === 0);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectSection(item.path)}
              aria-current={activo ? 'page' : undefined}
              className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition"
              style={
                activo
                  ? {
                      backgroundColor: 'var(--color-brand-primary)',
                      color: 'var(--color-brand-primary-fg)',
                    }
                  : {
                      color: 'var(--color-brand-text)',
                    }
              }
            >
              <span className="truncate">{item.label}</span>
              {activo && (
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: 'var(--color-brand-accent)' }}
                />
              )}
            </button>
          );
        })}
      </nav>

      <div
        className="border-t p-3"
        style={{ borderColor: 'var(--color-brand-border)' }}
      >
        <button
          type="button"
          onClick={() => void handleConfirmLogout()}
          disabled={cerrandoSesion}
          className="w-full cursor-pointer rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-60"
          style={{
            borderColor: 'var(--color-brand-border)',
            color: 'var(--color-brand-text)',
          }}
        >
          {cerrandoSesion ? 'Cerrando sesión...' : 'Cerrar sesión'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Barra superior mobile-first */}
      <header
        className="sticky top-0 z-30 flex items-center justify-between border-b px-4 py-3 lg:hidden"
        style={{
          backgroundColor: 'var(--color-brand-primary)',
          color: 'var(--color-brand-primary-fg)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src={currentSiteConfig.logoUrl}
            alt={currentSiteConfig.nombreComercial}
            className="h-9 w-9 shrink-0 rounded-lg"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">
              {currentSiteConfig.nombreComercial}
            </p>
            <p className="truncate text-xs opacity-80">{seccionActual.label}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMenuMovilAbierto((prev) => !prev)}
          aria-expanded={menuMovilAbierto}
          aria-label={menuMovilAbierto ? 'Cerrar menú' : 'Abrir menú'}
          className="cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold"
          style={{
            borderColor:
              'color-mix(in srgb, var(--color-brand-primary-fg) 25%, transparent)',
          }}
        >
          {menuMovilAbierto ? 'Cerrar' : 'Menú'}
        </button>
      </header>

      {/* Drawer móvil */}
      {menuMovilAbierto && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMenuMovilAbierto(false)}
            aria-hidden="true"
          />
          <aside
            className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r shadow-xl"
            style={{
              backgroundColor: 'var(--color-brand-surface)',
              borderColor: 'var(--color-brand-border)',
            }}
          >
            {contenidoMenu}
          </aside>
        </div>
      )}

      {/* Sidebar fija en escritorio */}
      <aside
        className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r"
        style={{
          backgroundColor: 'var(--color-brand-surface)',
          borderColor: 'var(--color-brand-border)',
        }}
      >
        {contenidoMenu}
      </aside>

      {/* Área principal de trabajo */}
      <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <header
            className="flex flex-col gap-2 border-b pb-4 sm:flex-row sm:items-center sm:justify-between"
            style={{ borderColor: 'var(--color-brand-border)' }}
          >
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                {seccionActual.label}
              </h1>
              <p
                className="mt-1 text-sm"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                {seccionActual.description}
              </p>
            </div>
            <span
              className="inline-flex w-fit items-center rounded-full border px-3 py-1 text-xs font-medium"
              style={{
                borderColor: 'var(--color-brand-border)',
                color: 'var(--color-brand-text-muted)',
                backgroundColor: 'var(--color-brand-surface)',
              }}
            >
              {seccionActual.path}
            </span>
          </header>

          {seccionActual.id === 'agenda-local' ||
          seccionActual.id === 'mi-agenda' ? (
            <AgendaSection
              key={seccionActual.id}
              usuarioActual={usuarioPerfil}
              soloAgendaPropia={seccionActual.id === 'mi-agenda'}
            />
          ) : seccionActual.id === 'horarios' ? (
            <HorariosSection />
          ) : seccionActual.id === 'excepciones' ? (
            <ExcepcionesPanel />
          ) : seccionActual.id === 'servicios' ? (
            <ServiciosSection />
          ) : seccionActual.id === 'equipo' ? (
            <EquipoSection
              usuarioActual={usuarioPerfil}
              onUsuarioActualizado={setUsuarioPerfil}
            />
          ) : seccionActual.id === 'negocio' ? (
            <DatosNegocioSection />
          ) : (
            <section
              className="rounded-2xl border p-6 shadow-sm"
              style={{
                backgroundColor: 'var(--color-brand-surface)',
                borderColor: 'var(--color-brand-border)',
              }}
            >
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--color-brand-accent)',
                  color: 'var(--color-brand-accent-fg)',
                }}
              >
                {seccionActual.stepHint}
              </span>
              <h2 className="mt-3 text-base font-semibold">
                Sección lista para conectar
              </h2>
              <p
                className="mt-1 text-sm"
                style={{ color: 'var(--color-brand-text-muted)' }}
              >
                El cascarón protegido y los permisos de navegación para{' '}
                <strong>{seccionActual.label}</strong> están activos. La funcionalidad
                específica se habilitará en su paso correspondiente del plan.
              </p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
