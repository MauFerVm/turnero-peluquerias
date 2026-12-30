import type { DiaSemana } from '../../../shared/schemas/horarios';
import type {
  FotoGaleriaPublicaItem,
  HorarioPublicoNegocioItem,
  PerfilPublicoNegocioData,
  ServicioPublicoItem,
} from '../../../shared/schemas/negocio';
import {
  BASE_CLARA,
  BASE_OSCURA,
  type SiteConfig,
} from '../../config/siteConfig';

export interface LandingPreviewPreset {
  id: string;
  etiquetaCorta: string;
  tituloPerfil: string;
  siteConfig: SiteConfig;
  perfil: PerfilPublicoNegocioData;
}

function crearLogoSvgDataUrl(
  sigla: string,
  fondoHex: string,
  bordeHex: string,
  textoHex: string,
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect x="4" y="4" width="88" height="88" rx="22" fill="${fondoHex}" stroke="${bordeHex}" stroke-width="3"/><text x="48" y="57" text-anchor="middle" font-family="Georgia, Arial, sans-serif" font-size="30" font-weight="700" fill="${textoHex}">${sigla}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function srv(
  id: string,
  nombre: string,
  duracion_minutos: number,
  precio_actual: number,
  descripcion: string | null = null,
): ServicioPublicoItem {
  return { id, nombre, descripcion, duracion_minutos, precio_actual };
}

function franjasDias(
  dias: readonly DiaSemana[],
  tramos: readonly [string, string][],
): HorarioPublicoNegocioItem[] {
  return dias.flatMap((dia_semana) =>
    tramos.map(([hora_inicio, hora_fin]) => ({ dia_semana, hora_inicio, hora_fin })),
  );
}

function foto(
  id: string,
  orden: number,
  unsplashId: string,
  descripcion: string | null = null,
): FotoGaleriaPublicaItem {
  return {
    id,
    orden,
    url_publica: `https://images.unsplash.com/${unsplashId}?auto=format&fit=crop&w=900&q=80`,
    descripcion,
  };
}

export const LANDING_PREVIEW_PRESETS: readonly LandingPreviewPreset[] = [
  {
    id: 'barberia-clasica',
    etiquetaCorta: '1 · Barbería Clásica',
    tituloPerfil: 'Barbería Clásica (Oscura · Ámbar)',
    siteConfig: {
      clave: 'preset-barberia-clasica',
      nombreComercial: 'Imperial Barbería & Navaja',
      eslogan: 'Oficio clásico, toalla caliente y puntualidad en cada corte.',
      logoUrl: crearLogoSvgDataUrl('IB', '#18181b', '#d97706', '#f59e0b'),
      colorScheme: 'dark',
      fontPreset: 'clasica',
      colores: {
        ...BASE_OSCURA,
        primary: '#d97706',
        primaryForeground: '#09090b',
        accent: '#f59e0b',
        accentForeground: '#09090b',
      },
    },
    perfil: {
      total_peluqueros_activos: 3,
      negocio: {
        nombre_comercial: 'Imperial Barbería & Navaja',
        subdominio_prueba: 'imperial.turnero.local',
        dominio_personalizado: null,
        clave_config_estatica: 'preset-barberia-clasica',
        direccion: 'Av. Hipólito Yrigoyen 420, Nueva Córdoba, Córdoba',
        url_google_maps:
          'https://www.google.com/maps/search/?api=1&query=Av.+Hipolito+Yrigoyen+420+Cordoba',
        whatsapp: '3515550101',
        instagram: '@imperial.barberiacba',
        facebook: null,
        correo_contacto: null,
        foto_portada_url:
          'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1400&q=80',
        sobre_nosotros:
          'Desde 2016 combinamos la barbería tradicional de sillón clásico con técnicas actuales de visagismo masculino.\n\nTrabajamos exclusivamente con turnos programados para dedicarte el tiempo que merece cada corte, perfilado a navaja y ritual de toalla caliente.',
        margen_cancelacion_horas: 4,
        max_fotos_galeria: 12,
        max_turnos_activos_cliente: 2,
        estado_suscripcion: 'activo',
      },
      servicios: [
        srv('srv-bc-1', 'Corte Clásico a Tijera y Máquina', 45, 16500, 'Asesoramiento, lavado, corte de precisión y terminación a navaja.'),
        srv('srv-bc-2', 'Ritual de Barba con Toalla Caliente', 30, 12000, 'Perfilado anatómico, fomentos calientes, aceites esenciales y bálsamo.'),
        srv('srv-bc-3', 'Servicio Completo Corte + Barba', 60, 25000, 'Experiencia integral de corte clásico más ritual tradicional de barba.'),
        srv('srv-bc-4', 'Afeitado Tradicional a Navaja', 30, 11500, 'Espuma tibia batida a brocha, doble pasada y loción calmante.'),
      ],
      horarios: [
        ...franjasDias([2, 3, 4], [['09:30', '13:30'], ['16:30', '20:30']]),
        ...franjasDias([5], [['09:30', '13:30'], ['16:30', '21:00']]),
        ...franjasDias([6], [['09:00', '14:00'], ['16:00', '20:00']]),
      ],
      galeria: [
        foto('gal-bc-1', 1, 'photo-1503951914875-452162b0f3f1', 'Perfilado clásico a navaja'),
        foto('gal-bc-2', 2, 'photo-1621605815971-fbc98d665033', 'Degradé medio y textura superior'),
        foto('gal-bc-3', 3, 'photo-1599351431202-1e0f0137899a', 'Corte ejecutivo a tijera'),
        foto('gal-bc-4', 4, 'photo-1622286342621-4bd786c2447c', 'Terminación de contornos'),
        foto('gal-bc-5', 5, 'photo-1517832606299-7ae9b720a186', 'Ritual de barba y bigote'),
      ],
    },
  },
  {
    id: 'salon-minimalista',
    etiquetaCorta: '2 · Salón Minimalista',
    tituloPerfil: 'Salón Minimalista (Clara · Verde Salvia)',
    siteConfig: {
      clave: 'preset-salon-minimalista',
      nombreComercial: 'Calma Estudio Capilar',
      eslogan: 'Cuidado orgánico, cortes limpios y turnos sin esperas.',
      logoUrl: crearLogoSvgDataUrl('CE', '#faf7f2', '#5f8566', '#2c3e30'),
      colorScheme: 'light',
      fontPreset: 'moderna',
      colores: {
        ...BASE_CLARA,
        primary: '#2c3e30',
        primaryForeground: '#faf7f2',
        accent: '#5f8566',
        accentForeground: '#ffffff',
      },
    },
    perfil: {
      total_peluqueros_activos: 2,
      negocio: {
        nombre_comercial: 'Calma Estudio Capilar',
        subdominio_prueba: 'calma.turnero.local',
        dominio_personalizado: null,
        clave_config_estatica: 'preset-salon-minimalista',
        direccion: 'Luis de Tejeda 4180, Cerro de las Rosas, Córdoba',
        url_google_maps:
          'https://www.google.com/maps/search/?api=1&query=Luis+de+Tejeda+4180+Cordoba',
        whatsapp: '3515550202',
        instagram: '@calma.estudiocapilar',
        facebook: 'calmaestudiocapilar',
        correo_contacto: null,
        foto_portada_url: null,
        sobre_nosotros: null,
        margen_cancelacion_horas: 12,
        max_fotos_galeria: 12,
        max_turnos_activos_cliente: 2,
        estado_suscripcion: 'activo',
      },
      servicios: [
        srv('srv-sm-1', 'Corte de Diseño & Lavado Botánico', 45, 22000, 'Diagnóstico de caída natural, lavado neutro y secado suave.'),
        srv('srv-sm-2', 'Brushing & Modelado Natural', 45, 17500, 'Movimiento liviano con protección térmica sin rigidez.'),
        srv('srv-sm-3', 'Nutrición Profunda Vegana', 60, 26000, 'Reposición lipídica con vapor de ozono y masaje capilar.'),
        srv('srv-sm-4', 'Retoque de Flequillo y Contornos', 15, 8500),
        srv('srv-sm-5', 'Peinado Social Minimal', 60, 29000, 'Recogidos descontracturados y ondas suaves para eventos.'),
      ],
      horarios: [
        ...franjasDias([2, 3, 4, 5], [['10:00', '19:00']]),
        ...franjasDias([6], [['09:30', '16:30']]),
      ],
      galeria: [
        foto('gal-sm-1', 1, 'photo-1560066984-138dadb4c035'),
        foto('gal-sm-2', 2, 'photo-1522337360788-8b13dee7a37e'),
        foto('gal-sm-3', 3, 'photo-1595476108010-b4d1f102b1b1'),
        foto('gal-sm-4', 4, 'photo-1562322140-8baeececf3df'),
      ],
    },
  },
  {
    id: 'barberia-barrio',
    etiquetaCorta: '3 · Barbería de Barrio',
    tituloPerfil: 'Barbería de Barrio (Oscura · Cobre/Terracota)',
    siteConfig: {
      clave: 'preset-barberia-barrio',
      nombreComercial: 'La Esquina Barber',
      eslogan: 'Sin vueltas: elegís tu hora, venís y te cortás.',
      logoUrl: crearLogoSvgDataUrl('LE', '#18181b', '#c85a32', '#f4f4f5'),
      colorScheme: 'dark',
      fontPreset: 'urbana',
      colores: {
        ...BASE_OSCURA,
        primary: '#c85a32',
        primaryForeground: '#ffffff',
        accent: '#d96b43',
        accentForeground: '#ffffff',
      },
    },
    perfil: {
      total_peluqueros_activos: 1,
      negocio: {
        nombre_comercial: 'La Esquina Barber',
        subdominio_prueba: 'laesquina.turnero.local',
        dominio_personalizado: null,
        clave_config_estatica: 'preset-barberia-barrio',
        direccion: 'Juan B. Justo 2310, Alta Córdoba, Córdoba',
        url_google_maps:
          'https://www.google.com/maps/search/?api=1&query=Juan+B.+Justo+2310+Cordoba',
        whatsapp: '3515550303',
        instagram: null,
        facebook: null,
        correo_contacto: null,
        foto_portada_url: null,
        sobre_nosotros:
          'Barbería directa de barrio en Alta Córdoba. Reservá tu turno online en 30 segundos y olvidate de esperar sentado.',
        margen_cancelacion_horas: 2,
        max_fotos_galeria: 12,
        max_turnos_activos_cliente: 1,
        estado_suscripcion: 'activo',
      },
      servicios: [
        srv('srv-bb-1', 'Corte / Degradé', 30, 11000, 'Fade limpio, clásico o mullet a máquina y tijera.'),
        srv('srv-bb-2', 'Corte + Barba', 45, 15000, 'Corte completo y rebaje/marcación de barba.'),
        srv('srv-bb-3', 'Prolijado de Barba y Cejas', 15, 6500),
      ],
      horarios: [
        ...franjasDias([1, 2, 3, 4, 5], [['09:30', '13:00'], ['17:00', '21:00']]),
        ...franjasDias([6], [['09:00', '15:00']]),
      ],
      galeria: [],
    },
  },
  {
    id: 'estudio-boutique',
    etiquetaCorta: '4 · Estudio Boutique',
    tituloPerfil: 'Estudio Boutique / Colorimetría (Clara · Bordó/Ciruela)',
    siteConfig: {
      clave: 'preset-estudio-boutique',
      nombreComercial: 'Atelier Morera · Color & Autor',
      eslogan: 'Colorimetría personalizada, salud de la fibra y diseño de imagen.',
      logoUrl: crearLogoSvgDataUrl('AM', '#4a192c', '#7a284b', '#faf7f2'),
      colorScheme: 'light',
      fontPreset: 'editorial',
      colores: {
        ...BASE_CLARA,
        primary: '#4a192c',
        primaryForeground: '#faf7f2',
        accent: '#7a284b',
        accentForeground: '#ffffff',
      },
    },
    perfil: {
      total_peluqueros_activos: 4,
      negocio: {
        nombre_comercial: 'Atelier Morera · Color & Autor',
        subdominio_prueba: 'ateliermorera.turnero.local',
        dominio_personalizado: null,
        clave_config_estatica: 'preset-estudio-boutique',
        direccion: 'Belgrano 885, Barrio Güemes, Córdoba',
        url_google_maps:
          'https://www.google.com/maps/search/?api=1&query=Belgrano+885+Guemes+Cordoba',
        whatsapp: '3515550404',
        instagram: '@atelier.morera',
        facebook: 'AtelierMoreraColor',
        correo_contacto: 'reservas@ateliermorera.com.ar',
        foto_portada_url:
          'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1400&q=80',
        sobre_nosotros:
          'Atelier Morera nació como un estudio íntimo en Barrio Güemes dedicado a la colorimetría saludable y al diseño capilar a medida. Creemos que un buen color empieza escuchando la historia y la rutina real de cada cabello antes de preparar cualquier fórmula.\n\nCada sesión trabaja con cupos reducidos por bloque horario, diagnóstico previo de porosidad y protectores de enlaces para cuidar la estructura interna de la fibra durante todo el proceso.\n\nNuestro objetivo es que disfrutes un tono luminoso, armónico con tu piel y pensado para crecer con naturalidad mes a mes sin esclavizarte a retoques semanales.',
        margen_cancelacion_horas: 24,
        max_fotos_galeria: 12,
        max_turnos_activos_cliente: 2,
        estado_suscripcion: 'activo',
      },
      servicios: [
        srv('srv-eb-1', 'Balayage de Autor + Plex', 120, 78000, 'Iluminación degradada a mano alzada, protector de enlaces y matiz.'),
        srv('srv-eb-2', 'Babylights & Tonalizado Frío/Cálido', 120, 82000, 'Micro-mechas sutiles desde crecimiento con baño de brillo ácido.'),
        srv('srv-eb-3', 'Color Global & Cobertura Suave', 90, 49000, 'Coloración sin amoníaco de raíz a puntas más sellado nutritivo.'),
        srv('srv-eb-4', 'Corte Anatómico + Styling', 60, 26500, 'Diseño en seco y húmedo adaptado a ondas, rulos o lacios.'),
        srv('srv-eb-5', 'Gloss & Refresco de Matiz', 45, 31000, 'Neutralización de reflejos y brillo espejo entre sesiones de mechas.'),
        srv('srv-eb-6', 'Ritual Reconstructor Molecular', 45, 28000, 'Tratamiento intensivo post-coloración con aminoácidos y ceramidas.'),
      ],
      horarios: [
        ...franjasDias([2], [['13:00', '19:30']]),
        ...franjasDias([3, 4], [['10:00', '19:30']]),
        ...franjasDias([5], [['10:00', '20:00']]),
        ...franjasDias([6], [['09:30', '18:00']]),
      ],
      galeria: [
        foto('gal-eb-1', 1, 'photo-1519699047748-de8e457a634e', 'Balayage miel cálido y ondas suaves'),
        foto('gal-eb-2', 2, 'photo-1492106087820-71f1a00d2b11', 'Cobre dimensional y brillo ácido'),
        foto('gal-eb-3', 3, 'photo-1605497788044-5a32c7078486', 'Corte en capas largas con movimiento'),
        foto('gal-eb-4', 4, 'photo-1580618672591-eb180b1a973f', 'Rubio vainilla con raíz esfumada'),
        foto('gal-eb-5', 5, 'photo-1634449571010-02389ed0f9b0', 'Diagnóstico y formulación en estudio'),
      ],
    },
  },
];
