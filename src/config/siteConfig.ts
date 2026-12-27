export type SiteColorScheme = 'light' | 'dark';

/**
 * Presets cerrados de combinaciones tipográficas curadas para peluquerías y barberías.
 * Se inyectan vía `--font-heading` y `--font-body` descargando únicamente el `<link>` activo.
 */
export type SiteFontPreset = 'moderna' | 'clasica' | 'urbana' | 'editorial';

export interface SiteFontPresetDefinition {
  headingFamily: string;
  bodyFamily: string;
  googleFontsUrl: string;
}

const SYSTEM_SANS_FALLBACK =
  'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SYSTEM_SERIF_FALLBACK = 'Georgia, Cambria, "Times New Roman", Times, serif';

export const SITE_FONT_PRESETS: Record<SiteFontPreset, SiteFontPresetDefinition> = {
  moderna: {
    headingFamily: `"Plus Jakarta Sans", ${SYSTEM_SANS_FALLBACK}`,
    bodyFamily: `"Inter", ${SYSTEM_SANS_FALLBACK}`,
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap',
  },
  clasica: {
    headingFamily: `"Playfair Display", ${SYSTEM_SERIF_FALLBACK}`,
    bodyFamily: `"DM Sans", ${SYSTEM_SANS_FALLBACK}`,
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:wght@600;700&display=swap',
  },
  urbana: {
    headingFamily: `"Oswald", ${SYSTEM_SANS_FALLBACK}`,
    bodyFamily: `"Space Grotesk", ${SYSTEM_SANS_FALLBACK}`,
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap',
  },
  editorial: {
    headingFamily: `"Cormorant Garamond", ${SYSTEM_SERIF_FALLBACK}`,
    bodyFamily: `"Outfit", ${SYSTEM_SANS_FALLBACK}`,
    googleFontsUrl:
      'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=Outfit:wght@400;500;600;700&display=swap',
  },
};

export interface SiteThemeColors {
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  border: string;
}

export type SiteBaseColors = Pick<
  SiteThemeColors,
  'background' | 'surface' | 'text' | 'textMuted' | 'border'
>;

export interface SiteConfig {
  clave: string;
  nombreComercial: string;
  eslogan: string;
  logoUrl: string;
  faviconUrl?: string;
  colorScheme: SiteColorScheme;
  fontPreset?: SiteFontPreset;
  colores: SiteThemeColors;
}

export interface PlatformFooterCredit {
  texto: string;
  url?: string;
}

export const DEFAULT_FAVICON_URL = '/favicon.svg';

/**
 * Crédito opcional mostrado en el pie de página de la vista pública (`/`).
 * Si se define `url` (`https://...`), el crédito se renderiza como enlace externo;
 * si se asigna `null`, se oculta.
 */
export const PLATFORM_FOOTER_CREDIT: PlatformFooterCredit | null = {
  texto: 'Creado por Diseño Simple · Mauricio F. Flores',
};

export const DEMO_DEV_SUBDOMINIO = 'demo.turnero.local';

/**
 * Bases estructurales reutilizables para facilitar el alta rápida de clientes
 * con estética clara u oscura manteniendo contraste accesible.
 */
export const BASE_CLARA: SiteBaseColors = {
  background: '#faf7f2',
  surface: '#ffffff',
  text: '#18181b',
  textMuted: '#57534e',
  border: '#e7e0d5',
};

export const BASE_OSCURA: SiteBaseColors = {
  background: '#09090b',
  surface: '#18181b',
  text: '#f4f4f5',
  textMuted: '#a1a1aa',
  border: '#27272a',
};

const PELUQUERIA_DEMO_CONFIG: SiteConfig = {
  clave: 'peluqueria-demo',
  nombreComercial: 'Peluquería Demo',
  eslogan: 'Cortes, estilo y tu turno reservado en segundos.',
  logoUrl: '/logos/peluqueria-demo.svg',
  colorScheme: 'light',
  // Opciones disponibles: 'moderna' | 'clasica' | 'urbana' | 'editorial'
  fontPreset: 'clasica',
  colores: {
    ...BASE_CLARA,
    primary: '#18181b',
    primaryForeground: '#faf7f2',
    accent: '#b4833e',
    accentForeground: '#ffffff',
  },
};

const DEFAULT_SITE_CONFIG: SiteConfig = {
  clave: 'default',
  nombreComercial: 'Turnero Peluquerías',
  eslogan: 'Reservá tu próximo turno de forma rápida y simple.',
  logoUrl: '/logos/peluqueria-demo.svg',
  colorScheme: 'light',
  fontPreset: 'moderna',
  colores: {
    ...BASE_CLARA,
    primary: '#0f172a',
    primaryForeground: '#f8fafc',
    accent: '#0284c7',
    accentForeground: '#ffffff',
  },
};

const DOMAIN_SITE_CONFIG_MAP: Record<string, SiteConfig> = {
  localhost: PELUQUERIA_DEMO_CONFIG,
  '127.0.0.1': PELUQUERIA_DEMO_CONFIG,
  [DEMO_DEV_SUBDOMINIO]: PELUQUERIA_DEMO_CONFIG,
  'peluqueria-demo.pages.dev': PELUQUERIA_DEMO_CONFIG,
};

function normalizarHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/:\d+$/, '');
}

export function resolveSiteConfig(
  hostname: string = typeof window !== 'undefined' ? window.location.hostname : 'localhost',
): SiteConfig {
  const hostNormalizado = normalizarHostname(hostname);
  return DOMAIN_SITE_CONFIG_MAP[hostNormalizado] ?? DEFAULT_SITE_CONFIG;
}

function inferirMimeTypeIcono(href: string): string | null {
  const limpio = href.split('?')[0]?.toLowerCase() ?? '';
  if (limpio.endsWith('.svg')) return 'image/svg+xml';
  if (limpio.endsWith('.png')) return 'image/png';
  if (limpio.endsWith('.ico')) return 'image/x-icon';
  return null;
}

function actualizarLinkIcono(
  rel: 'icon' | 'apple-touch-icon',
  href: string,
): void {
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }

  link.href = href;

  if (rel === 'icon') {
    const mimeType = inferirMimeTypeIcono(href);
    if (mimeType) {
      link.type = mimeType;
    } else {
      link.removeAttribute('type');
    }
  }
}

function asegurarPreconnect(href: string, crossOrigin = false): void {
  if (document.head.querySelector(`link[rel="preconnect"][href="${href}"]`)) {
    return;
  }
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = href;
  if (crossOrigin) {
    link.crossOrigin = 'anonymous';
  }
  document.head.appendChild(link);
}

function cargarGoogleFontPresetActivo(googleFontsUrl: string): void {
  asegurarPreconnect('https://fonts.googleapis.com');
  asegurarPreconnect('https://fonts.gstatic.com', true);

  const fontLinkId = 'site-active-google-fonts';
  let link = document.getElementById(fontLinkId) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = fontLinkId;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.href !== googleFontsUrl) {
    link.href = googleFontsUrl;
  }
}

/**
 * Inyecta `color-scheme`, variables CSS de marca y tipografía en `:root`,
 * título, favicon y hoja de Google Fonts del preset activo antes del primer render.
 */
export function applySiteTheme(config: SiteConfig): void {
  if (typeof document === 'undefined') {
    return;
  }

  const fontDef = SITE_FONT_PRESETS[config.fontPreset ?? 'moderna'];
  const rootStyle = document.documentElement.style;
  rootStyle.colorScheme = config.colorScheme;
  rootStyle.setProperty('--color-brand-primary', config.colores.primary);
  rootStyle.setProperty('--color-brand-primary-fg', config.colores.primaryForeground);
  rootStyle.setProperty('--color-brand-accent', config.colores.accent);
  rootStyle.setProperty('--color-brand-accent-fg', config.colores.accentForeground);
  rootStyle.setProperty('--color-brand-bg', config.colores.background);
  rootStyle.setProperty('--color-brand-surface', config.colores.surface);
  rootStyle.setProperty('--color-brand-text', config.colores.text);
  rootStyle.setProperty('--color-brand-text-muted', config.colores.textMuted);
  rootStyle.setProperty('--color-brand-border', config.colores.border);
  rootStyle.setProperty('--font-heading', fontDef.headingFamily);
  rootStyle.setProperty('--font-body', fontDef.bodyFamily);

  cargarGoogleFontPresetActivo(fontDef.googleFontsUrl);

  document.title = config.nombreComercial;

  const iconHref = config.faviconUrl?.trim() || DEFAULT_FAVICON_URL;
  actualizarLinkIcono('icon', iconHref);
  actualizarLinkIcono('apple-touch-icon', iconHref);
}

export const currentSiteConfig: SiteConfig = resolveSiteConfig();
