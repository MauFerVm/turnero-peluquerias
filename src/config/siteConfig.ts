export type SiteColorScheme = 'light' | 'dark';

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
  colorScheme: SiteColorScheme;
  colores: SiteThemeColors;
}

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
  colores: {
    ...BASE_CLARA,
    primary: '#0f172a',
    primaryForeground: '#f8fafc',
    accent: '#0284c7',
    accentForeground: '#ffffff',
  },
};

/**
 * Mapa estático de dominios (sin puertos) a identidad visual.
 * Se resuelve en 0 ms antes del primer render de React para evitar FOUC.
 */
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

/**
 * Inyecta `color-scheme`, variables CSS de marca en `:root` y actualiza `document.title`
 * de forma síncrona antes del primer render de React (0 ms, sin FOUC).
 */
export function applySiteTheme(config: SiteConfig): void {
  if (typeof document === 'undefined') {
    return;
  }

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

  document.title = config.nombreComercial;
}

export const currentSiteConfig: SiteConfig = resolveSiteConfig();
