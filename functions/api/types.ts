import type {
  RolUsuario,
  UsuarioAutenticadoPublico,
} from '../../shared/schemas/auth';
import type { PlantillaLanding } from '../../shared/schemas/negocio';

export type EstadoSuscripcion = 'prueba' | 'activo' | 'moroso' | 'pausado' | 'baja';

export interface NegocioTenant {
  id: string;
  plantilla_landing: PlantillaLanding;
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
  foto_portada_url: string | null;
  sobre_nosotros: string | null;
  margen_cancelacion_horas: number;
  max_fotos_galeria: number;
  max_turnos_activos_cliente: number | null;
  estado_suscripcion: EstadoSuscripcion;
}

export interface AuthContext {
  usuarioId: string;
  negocioId: string;
  rol: Exclude<RolUsuario, 'super_admin'>;
  esPeluquero: boolean;
  usuario: UsuarioAutenticadoPublico;
}

export interface EnvBindings {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  JWT_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  EMAIL_PROVIDER?: 'resend' | 'console' | string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  RESEND_FROM_EMAIL?: string;
}

export interface ApiVariables {
  tenant?: NegocioTenant;
  resolvedHost?: string;
  auth?: AuthContext;
}

export type ApiEnv = {
  Bindings: EnvBindings;
  Variables: ApiVariables;
};
