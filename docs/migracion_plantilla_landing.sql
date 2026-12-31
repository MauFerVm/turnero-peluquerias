-- ============================================================================
-- MIGRACION: plantilla visual de la web publica (landing + /reservar)
-- Ejecutar UNA vez en el SQL Editor de Supabase. Idempotente.
-- Solo se cambia desde la base de datos (el panel del cliente NO la expone).
-- ============================================================================

ALTER TABLE negocios
  ADD COLUMN IF NOT EXISTS plantilla_landing TEXT NOT NULL DEFAULT 'clasica';

ALTER TABLE negocios
  DROP CONSTRAINT IF EXISTS negocios_plantilla_landing_check;

ALTER TABLE negocios
  ADD CONSTRAINT negocios_plantilla_landing_check
  CHECK (plantilla_landing IN ('clasica', 'bandas'));

-- Ejemplo: activar la plantilla "bandas" en el negocio de desarrollo
-- UPDATE negocios SET plantilla_landing = 'bandas' WHERE subdominio_prueba = 'demo.turnero.local';
-- Volver a la plantilla actual
-- UPDATE negocios SET plantilla_landing = 'clasica' WHERE subdominio_prueba = 'demo.turnero.local';
