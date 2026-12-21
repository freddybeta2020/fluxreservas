-- FluxReservas: Función SECURITY DEFINER para listar membresías de un usuario
-- Permite resolver las organizaciones de un usuario autenticado sin debilitar
-- FORCE ROW LEVEL SECURITY en organization_members cuando aún no existe
-- app.current_organization_id en el contexto de sesión.

CREATE OR REPLACE FUNCTION public.get_user_organizations(p_user_id UUID)
RETURNS TABLE (
  organization_id UUID,
  organization_name TEXT,
  organization_slug TEXT,
  organization_status TEXT,
  member_role TEXT,
  plan_code TEXT,
  plan_name TEXT,
  max_units INTEGER,
  subscription_status TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    o.id AS organization_id,
    o.name::TEXT AS organization_name,
    o.slug::TEXT AS organization_slug,
    o.status::TEXT AS organization_status,
    om.role::TEXT AS member_role,
    p.code::TEXT AS plan_code,
    p.name::TEXT AS plan_name,
    p.max_units AS max_units,
    s.status::TEXT AS subscription_status
  FROM organization_members om
  INNER JOIN organizations o
    ON o.id = om.organization_id
  LEFT JOIN LATERAL (
    SELECT sub.plan_id, sub.status
    FROM subscriptions sub
    WHERE sub.organization_id = o.id
    ORDER BY
      CASE WHEN sub.status = 'active' THEN 0 ELSE 1 END,
      sub.created_at DESC
    LIMIT 1
  ) s ON TRUE
  LEFT JOIN plans p
    ON p.id = s.plan_id
  WHERE om.user_id = p_user_id
    AND o.deleted_at IS NULL
  ORDER BY om.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.get_user_organizations(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_organizations(UUID) TO flux_app;
