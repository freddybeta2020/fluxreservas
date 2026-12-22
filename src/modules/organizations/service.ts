import { and, eq, sql } from "drizzle-orm";
import { DEFAULT_PLAN_CODE } from "@/modules/subscriptions";
import {
  assertValidUuid,
  auditLogs,
  getDb,
  organizationMembers,
  organizations,
  plans,
  siteSettings,
  subscriptions,
} from "@/shared/db";
import { validateOrganizationSlug } from "./slug";

export interface CreateOrganizationInput {
  name: string;
  slug: string;
}

export type CreateOrganizationResult =
  | {
      ok: true;
      organization: {
        id: string;
        name: string;
        slug: string;
        status: string;
      };
    }
  | {
      ok: false;
      error: string;
    };

export interface UserOrganization {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  organizationStatus: string;
  memberRole: "owner" | "collaborator";
  planCode: string | null;
  planName: string | null;
  maxUnits: number | null;
  subscriptionStatus: string | null;
}

interface RawUserOrganizationRow {
  organization_id: string;
  organization_name: string;
  organization_slug: string;
  organization_status: string;
  member_role: string;
  plan_code: string | null;
  plan_name: string | null;
  max_units: number | null;
  subscription_status: string | null;
}

function isPostgresUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === "23505") {
    return true;
  }

  if (record.cause && typeof record.cause === "object") {
    return (record.cause as { code?: unknown }).code === "23505";
  }

  return false;
}

/**
 * Crea una nueva organización y todos sus registros iniciales en una transacción atómica
 * cumpliendo `FORCE ROW LEVEL SECURITY` mediante `set_config('app.current_organization_id', ..., true)`.
 */
export async function createOrganizationForOwner(
  userId: string,
  input: CreateOrganizationInput
): Promise<CreateOrganizationResult> {
  const validUserId = assertValidUuid(userId, "userId");
  const name = input.name.trim();

  if (name.length < 2 || name.length > 200) {
    return {
      ok: false,
      error: "El nombre del alojamiento debe tener entre 2 y 200 caracteres.",
    };
  }

  const slugResult = validateOrganizationSlug(input.slug);
  if (!slugResult.valid) {
    return { ok: false, error: slugResult.error };
  }

  const db = getDb();
  const [initialPlan] = await db
    .select({
      id: plans.id,
      code: plans.code,
    })
    .from(plans)
    .where(and(eq(plans.code, DEFAULT_PLAN_CODE), eq(plans.active, true)))
    .limit(1);

  if (!initialPlan) {
    throw new Error(
      `Initial subscription plan '${DEFAULT_PLAN_CODE}' was not found or is inactive.`
    );
  }

  const startDate = new Date().toISOString().slice(0, 10);

  try {
    const result = await db.transaction(async (tx) => {
      // Bloquear fila del usuario para serializar solicitudes simultáneas (ALTO-02)
      await tx.execute(
        sql`SELECT id FROM users WHERE id = ${validUserId}::uuid FOR UPDATE`
      );

      const existingOrgsResult = await tx.execute(sql`
        SELECT organization_id
        FROM public.get_user_organizations(${validUserId}::uuid)
        LIMIT 1
      `);
      const existingOrgs = existingOrgsResult as unknown as Array<{
        organization_id: string;
      }>;

      if (existingOrgs.length > 0) {
        return {
          ok: false as const,
          error:
            "Ya tienes una organización activa. Durante el MVP solo se permite una organización por propietario.",
        };
      }

      const [org] = await tx
        .insert(organizations)
        .values({
          name,
          slug: slugResult.slug,
          status: "active",
        })
        .returning({
          id: organizations.id,
          name: organizations.name,
          slug: organizations.slug,
          status: organizations.status,
        });

      if (!org) {
        throw new Error("Failed to insert organization record.");
      }

      await tx.execute(
        sql`SELECT set_config('app.current_organization_id', ${org.id}, true)`
      );

      await tx.insert(organizationMembers).values({
        organizationId: org.id,
        userId: validUserId,
        role: "owner",
      });

      await tx.insert(subscriptions).values({
        organizationId: org.id,
        planId: initialPlan.id,
        status: "active",
        startDate,
      });

      await tx.insert(siteSettings).values({
        organizationId: org.id,
        templateId: "classic-nature",
        primaryColor: "#0f766e",
        secondaryColor: "#1e293b",
        published: false,
      });

      await tx.insert(auditLogs).values({
        organizationId: org.id,
        actorUserId: validUserId,
        action: "organization.created",
        entityType: "organization",
        entityId: org.id,
        metadata: {
          name: org.name,
          slug: org.slug,
          planCode: initialPlan.code,
        },
      });

      return { ok: true as const, organization: org };
    });

    return result;
  } catch (error) {
    if (isPostgresUniqueViolation(error)) {
      return {
        ok: false,
        error: "Este subdominio ya está en uso. Elige otro diferente.",
      };
    }

    throw error;
  }
}

/**
 * Lista las organizaciones a las que pertenece el usuario mediante la función
 * `SECURITY DEFINER` `public.get_user_organizations(UUID)`.
 */
export async function getUserOrganizations(
  userId: string
): Promise<UserOrganization[]> {
  const validUserId = assertValidUuid(userId, "userId");
  const db = getDb();

  const result = await db.execute(sql`
    SELECT
      organization_id,
      organization_name,
      organization_slug,
      organization_status,
      member_role,
      plan_code,
      plan_name,
      max_units,
      subscription_status
    FROM public.get_user_organizations(${validUserId}::uuid)
  `);

  const rows = result as unknown as RawUserOrganizationRow[];

  return rows.map((row) => ({
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationSlug: row.organization_slug,
    organizationStatus: row.organization_status,
    memberRole: row.member_role === "collaborator" ? "collaborator" : "owner",
    planCode: row.plan_code,
    planName: row.plan_name,
    maxUnits: row.max_units === null ? null : Number(row.max_units),
    subscriptionStatus: row.subscription_status,
  }));
}

/**
 * Verifica que el usuario tenga membresía activa en la organización indicada (fail-closed).
 */
export async function requireOrganizationAccess(
  userId: string,
  organizationId: string
): Promise<UserOrganization> {
  const validUserId = assertValidUuid(userId, "userId");
  const validOrgId = assertValidUuid(organizationId, "organizationId");

  const memberships = await getUserOrganizations(validUserId);
  const membership = memberships.find((item) => item.organizationId === validOrgId);

  if (!membership) {
    throw new Error("Forbidden: user does not belong to the requested organization.");
  }

  return membership;
}

export type OwnerOrganizationAuthResult =
  | { ok: true; organization: UserOrganization }
  | { ok: false; error: string };

/**
 * Guard centralizado de autorización administrativa (ALTO-03):
 * Verifica membresía `owner`, organización `active` y suscripción `active` o `trial`.
 */
export async function requireActiveOwnerOrganization(
  userId: string
): Promise<OwnerOrganizationAuthResult> {
  const validUserId = assertValidUuid(userId, "userId");
  const memberships = await getUserOrganizations(validUserId);
  const organization = memberships[0];

  if (!organization) {
    return {
      ok: false,
      error: "No tienes una organización activa.",
    };
  }

  if (organization.memberRole !== "owner") {
    return {
      ok: false,
      error: "Solo el propietario puede realizar esta operación.",
    };
  }

  if (organization.organizationStatus !== "active") {
    return {
      ok: false,
      error: "Tu organización está suspendida o inactiva. Contacta a soporte.",
    };
  }

  if (
    organization.subscriptionStatus !== "active" &&
    organization.subscriptionStatus !== "trial"
  ) {
    return {
      ok: false,
      error: "Tu suscripción no está activa. Verifica el estado de tu plan.",
    };
  }

  return { ok: true, organization };
}
