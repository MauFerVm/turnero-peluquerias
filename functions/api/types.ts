export type EstadoSuscripcion = 'prueba' | 'activo' | 'moroso' | 'pausado' | 'baja';

export interface NegocioTenant {
  id: string;
  nombre_comercial: string;
  subdominio_prueba: string;
  dominio_personalizado: string | null;
  clave_config_estatica: string;
  direccion: string | null;
  url_google_maps: string | null;
  whatsapp: string | null;
  instagram: string | null;
  facebook: string | null;
  correo_contacto: string | null;
  margen_cancelacion_horas: number;
  max_fotos_galeria: number;
  max_turnos_activos_cliente: number | null;
  estado_suscripcion: EstadoSuscripcion;
}

export interface EnvBindings {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  JWT_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
}

export interface ApiVariables {
  tenant?: NegocioTenant;
  resolvedHost?: string;
}

export type ApiEnv = {
  Bindings: EnvBindings;
  Variables: ApiVariables;
};
