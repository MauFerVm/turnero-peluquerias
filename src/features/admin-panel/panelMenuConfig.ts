import type { UsuarioAutenticadoPublico } from '../../../shared/schemas/auth';

export interface PanelMenuItem {
  id: string;
  label: string;
  path: string;
  description: string;
  stepHint: string;
}

export function construirMenuPorRol(
  usuario: UsuarioAutenticadoPublico,
): PanelMenuItem[] {
  if (usuario.rol === 'peluquero') {
    return [
      {
        id: 'agenda',
        label: 'Agenda',
        path: '/panel/agenda',
        description:
          'Consulta diaria y semanal de tus turnos asignados y acciones rápidas.',
        stepHint: 'Módulo operativo — Paso 8',
      },
      {
        id: 'estadisticas',
        label: 'Estadísticas y Caja',
        path: '/panel/estadisticas',
        description:
          'Resumen diario y mensual de tus trabajos completados, ingresos históricos y asistencia.',
        stepHint: 'Caja y métricas personales — Paso 8.3',
      },
      {
        id: 'mis-horarios',
        label: 'Mis horarios',
        path: '/panel/horarios',
        description:
          'Configuración de tus franjas habituales dentro del horario del local.',
        stepHint: 'Módulo de horarios — Paso 4',
      },
      {
        id: 'mis-excepciones',
        label: 'Mis excepciones',
        path: '/panel/excepciones',
        description:
          'Ausencias programadas, vacaciones o recortes puntuales de tu jornada.',
        stepHint: 'Módulo de excepciones — Paso 4.3',
      },
    ];
  }

  return [
    {
      id: 'agenda',
      label: 'Agenda',
      path: '/panel/agenda',
      description:
        'Agenda diaria y semanal del equipo con filtro por profesional y acciones rápidas.',
      stepHint: 'Módulo operativo — Paso 8.1 / 8.2',
    },
    {
      id: 'horarios',
      label: 'Horarios',
      path: '/panel/horarios',
      description:
        'Franjas de apertura del local y horarios individuales del equipo.',
      stepHint: 'Módulo de horarios — Paso 4.1 / 4.2',
    },
    {
      id: 'excepciones',
      label: 'Excepciones',
      path: '/panel/excepciones',
      description:
        'Feriados globales del local, cierres temporales y bloqueos individuales.',
      stepHint: 'Módulo de excepciones — Paso 4.3',
    },
    {
      id: 'servicios',
      label: 'Servicios',
      path: '/panel/servicios',
      description:
        'Catálogo de servicios, duraciones en múltiplos de 15 min y precios.',
      stepHint: 'Administración del local — Paso 3.1',
    },
    {
      id: 'equipo',
      label: 'Equipo',
      path: '/panel/equipo',
      description:
        'Gestión de peluqueros del local y asignación de especialidades.',
      stepHint: 'Administración del local — Paso 3.2',
    },
    {
      id: 'estadisticas',
      label: 'Estadísticas y Caja',
      path: '/panel/estadisticas',
      description:
        'Resumen diario y mensual sobre precios históricos, desglose por profesional y asistencia.',
      stepHint: 'Caja y métricas — Paso 8.3',
    },
    {
      id: 'galeria',
      label: 'Galería',
      path: '/panel/galeria',
      description:
        'Fotos de trabajos del local optimizadas para el carrusel público.',
      stepHint: 'Galería multimedia — Paso 9',
    },
    {
      id: 'negocio',
      label: 'Datos del local',
      path: '/panel/negocio',
      description:
        'Dirección, Google Maps, WhatsApp, redes sociales y margen de cancelación.',
      stepHint: 'Configuración del local — Paso 3.3',
    },
  ];
}
