-- FluxReservas: Bucket de Storage para fotografías de alojamientos y unidades
-- Idempotente: crea o actualiza el bucket público `property-media` y sus políticas RLS.
-- Seguridad: Toda escritura/eliminación se realiza únicamente desde el servidor con
-- SUPABASE_SERVICE_ROLE_KEY tras validar membresía owner y cuota; nunca desde el cliente.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'property-media',
  'property-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "property_media_public_read" ON storage.objects;
CREATE POLICY "property_media_public_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'property-media');

-- Eliminar políticas permisivas para authenticated (evita acceso directo multi-tenant vía anon key)
DROP POLICY IF EXISTS "property_media_authenticated_insert" ON storage.objects;
DROP POLICY IF EXISTS "property_media_authenticated_update" ON storage.objects;
DROP POLICY IF EXISTS "property_media_authenticated_delete" ON storage.objects;
