-- ============================================================================
-- SEED DE DESARROLLO LOCAL — Sub-paso 1.2
-- Ejecutar manualmente en el SQL Editor de Supabase.
-- Idempotente: se puede re-ejecutar sin duplicar el negocio ni el admin.
-- ============================================================================

DO $$
DECLARE
  v_negocio_id UUID;
BEGIN
  -- 1. Insertar o actualizar negocio de prueba: Peluquería Demo
  INSERT INTO negocios (
    nombre_comercial,
    subdominio_prueba,
    dominio_personalizado,
    clave_config_estatica,
    direccion,
    url_google_maps,
    whatsapp,
    instagram,
    facebook,
    correo_contacto,
    margen_cancelacion_horas,
    max_fotos_galeria,
    max_turnos_activos_cliente,
    estado_suscripcion,
    tarifa_mensual_pactada,
    fecha_alta_comercial
  ) VALUES (
    'Peluquería Demo',
    'demo.turnero.local',
    NULL,
    'peluqueria-demo',
    'Av. Principal 1234, Córdoba Capital',
    'https://maps.google.com/?q=Cordoba+Argentina',
    '3515550199',
    '@peluqueriademo',
    'Peluquería Demo',
    'contacto@peluqueriademo.com.ar',
    2,
    10,
    2,
    'activo',
    26000.00,
    CURRENT_DATE
  )
  ON CONFLICT (subdominio_prueba) DO UPDATE
  SET
    nombre_comercial = EXCLUDED.nombre_comercial,
    clave_config_estatica = EXCLUDED.clave_config_estatica,
    direccion = EXCLUDED.direccion,
    url_google_maps = EXCLUDED.url_google_maps,
    whatsapp = EXCLUDED.whatsapp,
    instagram = EXCLUDED.instagram,
    facebook = EXCLUDED.facebook,
    correo_contacto = EXCLUDED.correo_contacto,
    estado_suscripcion = EXCLUDED.estado_suscripcion
  RETURNING id INTO v_negocio_id;

  -- 2. Insertar usuario admin mixto (rol = 'admin', es_peluquero = true) si no existe
  -- Nota: En el Paso 2.1 se reemplazará el contrasena_hash por el hash PBKDF2/Web Crypto definitivo.
  IF NOT EXISTS (
    SELECT 1
    FROM usuarios
    WHERE negocio_id = v_negocio_id
      AND rol = 'admin'
      AND eliminado_el IS NULL
  ) THEN
    INSERT INTO usuarios (
      negocio_id,
      nombre,
      apellido,
      correo,
      contrasena_hash,
      rol,
      es_peluquero,
      activo
    ) VALUES (
      v_negocio_id,
      'Lucas',
      'Demo',
      'admin@peluqueriademo.com.ar',
      'pendiente_hash_paso_2_1',
      'admin',
      true,
      true
    );
  END IF;
END $$;

-- Verificación rápida tras ejecutar el seed:
SELECT
  n.id AS negocio_id,
  n.nombre_comercial,
  n.subdominio_prueba,
  n.clave_config_estatica,
  n.estado_suscripcion,
  u.id AS admin_id,
  u.correo AS admin_correo,
  u.rol,
  u.es_peluquero
FROM negocios n
LEFT JOIN usuarios u
  ON u.negocio_id = n.id
  AND u.eliminado_el IS NULL
WHERE n.subdominio_prueba = 'demo.turnero.local';
