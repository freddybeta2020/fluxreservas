-- FluxReservas / FluxBooking - Migración inicial (v0.2)
-- Referencias: docs/DATABASE.md (v0.2), docs/ARCHITECTURE.md (v0.2), DEC-011 a DEC-015

-- 1. Extensiones requeridas
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- 2. Rol de aplicación sin privilegios de superusuario ni BYPASSRLS
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'flux_app') THEN
    CREATE ROLE flux_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

-- 3. Tablas del modelo conceptual v0.2 (12 tablas)

-- 3.1. USERS
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_provider_id VARCHAR(255) NOT NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  platform_role VARCHAR(30) NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT uq_users_auth_provider_id UNIQUE (auth_provider_id),
  CONSTRAINT chk_users_platform_role CHECK (platform_role IN ('user', 'platform_admin'))
);

CREATE UNIQUE INDEX uq_users_email_active
  ON users (email)
  WHERE deleted_at IS NULL;

-- 3.2. ORGANIZATIONS
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL,
  slug VARCHAR(63) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT uq_organizations_slug UNIQUE (slug),
  CONSTRAINT chk_organizations_slug_dns CHECK (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$'),
  CONSTRAINT chk_organizations_slug_reserved CHECK (slug NOT IN ('www', 'app', 'api', 'admin', 'auth', 'mail', 'static')),
  CONSTRAINT chk_organizations_status CHECK (status IN ('active', 'suspended', 'archived'))
);

CREATE INDEX idx_organizations_status
  ON organizations (status);

-- 3.3. ORGANIZATION_MEMBERS
CREATE TABLE organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  role VARCHAR(30) NOT NULL DEFAULT 'owner',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_organization_members_org_user UNIQUE (organization_id, user_id),
  CONSTRAINT chk_organization_members_role CHECK (role IN ('owner', 'collaborator'))
);

CREATE INDEX idx_organization_members_user_id
  ON organization_members (user_id);

-- 3.4. PROPERTIES
CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  address TEXT,
  city VARCHAR(100) NOT NULL,
  whatsapp_number VARCHAR(20) NOT NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'America/Bogota',
  allow_same_day_booking BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT uq_properties_org_id UNIQUE (organization_id, id),
  CONSTRAINT chk_properties_whatsapp_e164 CHECK (whatsapp_number ~ '^[1-9][0-9]{7,14}$')
);

-- MVP: máximo 1 propiedad activa por organización (DEC-011)
CREATE UNIQUE INDEX uq_properties_org_active
  ON properties (organization_id)
  WHERE deleted_at IS NULL;

-- 3.5. UNITS
CREATE TABLE units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  property_id UUID NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  capacity INTEGER NOT NULL,
  base_price NUMERIC(12, 2),
  currency VARCHAR(3) NOT NULL DEFAULT 'COP',
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT uq_units_org_id UNIQUE (organization_id, id),
  CONSTRAINT fk_units_property_tenant FOREIGN KEY (organization_id, property_id)
    REFERENCES properties (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_units_capacity CHECK (capacity > 0),
  CONSTRAINT chk_units_base_price CHECK (base_price IS NULL OR base_price >= 0),
  CONSTRAINT chk_units_status CHECK (status IN ('active', 'inactive', 'maintenance')),
  CONSTRAINT chk_units_currency CHECK (currency ~ '^[A-Z]{3}$')
);

CREATE INDEX idx_units_org_property_active
  ON units (organization_id, property_id)
  WHERE deleted_at IS NULL;

-- 3.6. RESERVATIONS
CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  unit_id UUID NOT NULL,
  guest_name VARCHAR(150) NOT NULL,
  guest_email VARCHAR(255),
  guest_phone VARCHAR(30) NOT NULL,
  adults INTEGER NOT NULL,
  children INTEGER NOT NULL DEFAULT 0,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  estimated_price NUMERIC(12, 2) NOT NULL,
  agreed_price NUMERIC(12, 2),
  currency VARCHAR(3) NOT NULL DEFAULT 'COP',
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  notes TEXT,
  created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_reservations_org_id UNIQUE (organization_id, id),
  CONSTRAINT fk_reservations_unit_tenant FOREIGN KEY (organization_id, unit_id)
    REFERENCES units (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_reservations_adults CHECK (adults >= 1),
  CONSTRAINT chk_reservations_children CHECK (children >= 0),
  CONSTRAINT chk_reservations_dates CHECK (check_out > check_in),
  CONSTRAINT chk_reservations_estimated_price CHECK (estimated_price >= 0),
  CONSTRAINT chk_reservations_agreed_price CHECK (agreed_price IS NULL OR agreed_price >= 0),
  CONSTRAINT chk_reservations_status CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  CONSTRAINT chk_reservations_currency CHECK (currency ~ '^[A-Z]{3}$')
);

CREATE INDEX idx_reservations_org_unit_status
  ON reservations (organization_id, unit_id, status);

CREATE INDEX idx_reservations_org_dates
  ON reservations (organization_id, check_in, check_out);

-- 3.7. UNIT_OCCUPANCY
CREATE TABLE unit_occupancy (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  unit_id UUID NOT NULL,
  reservation_id UUID,
  occupancy_type VARCHAR(30) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT,
  created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  released_at TIMESTAMPTZ,
  CONSTRAINT fk_unit_occupancy_unit_tenant FOREIGN KEY (organization_id, unit_id)
    REFERENCES units (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_unit_occupancy_reservation_tenant FOREIGN KEY (organization_id, reservation_id)
    REFERENCES reservations (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_unit_occupancy_dates CHECK (end_date > start_date),
  CONSTRAINT chk_unit_occupancy_type CHECK (occupancy_type IN ('reservation', 'manual_block')),
  CONSTRAINT chk_unit_occupancy_status CHECK (status IN ('active', 'released')),
  CONSTRAINT chk_unit_occupancy_reservation_coherence CHECK (
    (occupancy_type = 'reservation' AND reservation_id IS NOT NULL) OR
    (occupancy_type = 'manual_block' AND reservation_id IS NULL)
  ),
  CONSTRAINT excl_unit_occupancy_no_overlap EXCLUDE USING GiST (
    unit_id WITH =,
    daterange(start_date, end_date, '[)') WITH &&
  ) WHERE (status = 'active')
);

CREATE UNIQUE INDEX uq_unit_occupancy_active_reservation
  ON unit_occupancy (reservation_id)
  WHERE status = 'active' AND reservation_id IS NOT NULL;

CREATE INDEX idx_unit_occupancy_org_unit_status
  ON unit_occupancy (organization_id, unit_id, status);

-- 3.8. MEDIA
CREATE TABLE media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  property_id UUID NOT NULL,
  unit_id UUID,
  storage_path TEXT NOT NULL,
  alt_text VARCHAR(255),
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  visibility VARCHAR(20) NOT NULL DEFAULT 'public',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT fk_media_property_tenant FOREIGN KEY (organization_id, property_id)
    REFERENCES properties (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_media_unit_tenant FOREIGN KEY (organization_id, unit_id)
    REFERENCES units (organization_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_media_size_bytes CHECK (size_bytes > 0),
  CONSTRAINT chk_media_sort_order CHECK (sort_order >= 0),
  CONSTRAINT chk_media_visibility CHECK (visibility IN ('public', 'private')),
  CONSTRAINT chk_media_mime_type CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp'))
);

CREATE INDEX idx_media_org_prop_unit_sort
  ON media (organization_id, property_id, unit_id, sort_order)
  WHERE deleted_at IS NULL;

-- 3.9. SITE_SETTINGS
CREATE TABLE site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  template_id VARCHAR(100) NOT NULL DEFAULT 'default',
  primary_color VARCHAR(20) NOT NULL DEFAULT '#0F172A',
  secondary_color VARCHAR(20) NOT NULL DEFAULT '#38BDF8',
  logo_path TEXT,
  published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_site_settings_organization_id UNIQUE (organization_id),
  CONSTRAINT chk_site_settings_primary_color CHECK (primary_color ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$'),
  CONSTRAINT chk_site_settings_secondary_color CHECK (secondary_color ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$')
);

-- 3.10. PLANS
CREATE TABLE plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  monthly_price NUMERIC(12, 2) NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'COP',
  max_units INTEGER NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_plans_code UNIQUE (code),
  CONSTRAINT chk_plans_monthly_price CHECK (monthly_price >= 0),
  CONSTRAINT chk_plans_max_units CHECK (max_units > 0),
  CONSTRAINT chk_plans_currency CHECK (currency ~ '^[A-Z]{3}$')
);

-- 3.11. SUBSCRIPTIONS
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE RESTRICT,
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  start_date DATE NOT NULL,
  end_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_subscriptions_status CHECK (status IN ('active', 'trial', 'past_due', 'suspended', 'cancelled')),
  CONSTRAINT chk_subscriptions_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE UNIQUE INDEX uq_subscriptions_org_active
  ON subscriptions (organization_id)
  WHERE status = 'active';

CREATE INDEX idx_subscriptions_org_status
  ON subscriptions (organization_id, status);

-- 3.12. AUDIT_LOGS (append-only)
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_org_created_at
  ON audit_logs (organization_id, created_at DESC);

-- 4. Permisos del rol de aplicación (flux_app)
GRANT USAGE ON SCHEMA public TO flux_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  users,
  organizations,
  organization_members,
  properties,
  units,
  reservations,
  unit_occupancy,
  media,
  site_settings,
  subscriptions
TO flux_app;

GRANT SELECT ON plans TO flux_app;
GRANT SELECT, INSERT ON audit_logs TO flux_app;

-- 5. Row Level Security (ENABLE + FORCE) y políticas explícitas fail-closed

-- Tablas raíz sin organization_id (evita bloqueo si Supabase activa auto-RLS)
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
ALTER TABLE organizations DISABLE ROW LEVEL SECURITY;
ALTER TABLE plans DISABLE ROW LEVEL SECURITY;

-- organization_members
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_organization_members_select ON organization_members
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_organization_members_insert ON organization_members
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_organization_members_update ON organization_members
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_organization_members_delete ON organization_members
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- properties
ALTER TABLE properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_properties_select ON properties
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_properties_insert ON properties
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_properties_update ON properties
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_properties_delete ON properties
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- units
ALTER TABLE units ENABLE ROW LEVEL SECURITY;
ALTER TABLE units FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_units_select ON units
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_units_insert ON units
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_units_update ON units
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_units_delete ON units
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- reservations
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_reservations_select ON reservations
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_reservations_insert ON reservations
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_reservations_update ON reservations
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_reservations_delete ON reservations
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- unit_occupancy
ALTER TABLE unit_occupancy ENABLE ROW LEVEL SECURITY;
ALTER TABLE unit_occupancy FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_unit_occupancy_select ON unit_occupancy
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_unit_occupancy_insert ON unit_occupancy
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_unit_occupancy_update ON unit_occupancy
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_unit_occupancy_delete ON unit_occupancy
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- media
ALTER TABLE media ENABLE ROW LEVEL SECURITY;
ALTER TABLE media FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_media_select ON media
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_media_insert ON media
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_media_update ON media
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_media_delete ON media
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- site_settings
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE site_settings FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_site_settings_select ON site_settings
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_site_settings_insert ON site_settings
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_site_settings_update ON site_settings
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_site_settings_delete ON site_settings
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- subscriptions
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_subscriptions_select ON subscriptions
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_subscriptions_insert ON subscriptions
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_subscriptions_update ON subscriptions
  FOR UPDATE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_subscriptions_delete ON subscriptions
  FOR DELETE
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

-- audit_logs (append-only)
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

CREATE POLICY rls_audit_logs_select ON audit_logs
  FOR SELECT
  USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_audit_logs_insert ON audit_logs
  FOR INSERT
  WITH CHECK (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid);

CREATE POLICY rls_audit_logs_no_update ON audit_logs
  FOR UPDATE
  USING (FALSE);

CREATE POLICY rls_audit_logs_no_delete ON audit_logs
  FOR DELETE
  USING (FALSE);

-- 6. Acceso público seguro sin PII mediante función SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_public_site_by_slug(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_org RECORD;
  v_settings RECORD;
  v_property RECORD;
  v_units JSONB;
  v_media JSONB;
  v_occupied_ranges JSONB;
BEGIN
  SELECT o.id, o.name, o.slug
  INTO v_org
  FROM organizations o
  INNER JOIN site_settings s ON s.organization_id = o.id
  WHERE o.slug = p_slug
    AND o.status = 'active'
    AND o.deleted_at IS NULL
    AND s.published = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT s.template_id, s.primary_color, s.secondary_color, s.logo_path
  INTO v_settings
  FROM site_settings s
  WHERE s.organization_id = v_org.id;

  SELECT p.id, p.name, p.description, p.city, p.whatsapp_number, p.timezone, p.allow_same_day_booking
  INTO v_property
  FROM properties p
  WHERE p.organization_id = v_org.id
    AND p.deleted_at IS NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'name', u.name,
        'description', u.description,
        'capacity', u.capacity,
        'base_price', u.base_price,
        'currency', u.currency
      )
      ORDER BY u.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_units
  FROM units u
  WHERE u.organization_id = v_org.id
    AND u.property_id = v_property.id
    AND u.status = 'active'
    AND u.deleted_at IS NULL;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'unit_id', m.unit_id,
        'storage_path', m.storage_path,
        'alt_text', m.alt_text,
        'sort_order', m.sort_order
      )
      ORDER BY m.sort_order ASC, m.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_media
  FROM media m
  WHERE m.organization_id = v_org.id
    AND m.property_id = v_property.id
    AND m.visibility = 'public'
    AND m.deleted_at IS NULL;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'unit_id', uo.unit_id,
        'start_date', uo.start_date,
        'end_date', uo.end_date
      )
      ORDER BY uo.start_date ASC
    ),
    '[]'::jsonb
  )
  INTO v_occupied_ranges
  FROM unit_occupancy uo
  INNER JOIN units u ON u.organization_id = uo.organization_id AND u.id = uo.unit_id
  WHERE uo.organization_id = v_org.id
    AND uo.status = 'active'
    AND u.status = 'active'
    AND u.deleted_at IS NULL;

  RETURN jsonb_build_object(
    'organization', jsonb_build_object(
      'id', v_org.id,
      'name', v_org.name,
      'slug', v_org.slug
    ),
    'site_settings', jsonb_build_object(
      'template_id', v_settings.template_id,
      'primary_color', v_settings.primary_color,
      'secondary_color', v_settings.secondary_color,
      'logo_path', v_settings.logo_path
    ),
    'property', jsonb_build_object(
      'id', v_property.id,
      'name', v_property.name,
      'description', v_property.description,
      'city', v_property.city,
      'whatsapp_number', v_property.whatsapp_number,
      'timezone', v_property.timezone,
      'allow_same_day_booking', v_property.allow_same_day_booking
    ),
    'units', v_units,
    'media', v_media,
    'occupied_ranges', v_occupied_ranges
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_site_by_slug(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_site_by_slug(TEXT) TO flux_app;

-- 7. Seed inicial idempotente del plan Emprendedor
INSERT INTO plans (code, name, monthly_price, currency, max_units, active)
VALUES ('emprendedor', 'Emprendedor', 60000.00, 'COP', 2, TRUE)
ON CONFLICT (code) DO NOTHING;
