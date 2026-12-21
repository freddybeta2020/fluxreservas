"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/modules/auth";
import { getUserOrganizations, type UserOrganization } from "@/modules/organizations";
import { getOrganizationProperty } from "@/modules/properties";
import { archiveUnit, createUnit, updateUnit } from "./service";

export type UnitActionState = {
  error?: string;
  success?: string;
} | null;

function getStringField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

async function resolveOwnerOrganization(
  userId: string
): Promise<
  | { ok: true; organization: UserOrganization }
  | { ok: false; error: string }
> {
  const organizations = await getUserOrganizations(userId);
  const organization = organizations[0];

  if (!organization) {
    return {
      ok: false,
      error: "No tienes una organización activa.",
    };
  }

  if (organization.memberRole !== "owner") {
    return {
      ok: false,
      error: "Solo el propietario puede gestionar las unidades.",
    };
  }

  return { ok: true, organization };
}

function revalidateUnitPaths(): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/unidades");
  revalidatePath("/dashboard/alojamiento");
}

/**
 * Server Action para crear una unidad reservable respetando el límite del plan.
 */
export async function createUnitAction(
  _prevState: UnitActionState,
  formData: FormData
): Promise<UnitActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await resolveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const org = ownership.organization;
  let propertyId = getStringField(formData.get("propertyId")).trim();

  if (!propertyId) {
    const property = await getOrganizationProperty(org.organizationId);
    if (!property) {
      return {
        error: "Primero debes configurar tu alojamiento antes de crear unidades.",
      };
    }
    propertyId = property.id;
  }

  const maxUnits = org.maxUnits ?? 1;
  const result = await createUnit(
    org.organizationId,
    user.id,
    propertyId,
    maxUnits,
    {
      name: getStringField(formData.get("name")),
      description: getStringField(formData.get("description")),
      capacity: getStringField(formData.get("capacity")),
      status: getStringField(formData.get("status")) || "active",
      basePrice: getStringField(formData.get("basePrice")),
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateUnitPaths();

  return { success: "Unidad creada correctamente." };
}

/**
 * Server Action para actualizar una unidad reservable existente.
 */
export async function updateUnitAction(
  _prevState: UnitActionState,
  formData: FormData
): Promise<UnitActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await resolveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const unitId = getStringField(formData.get("unitId")).trim();
  if (!unitId) {
    return { error: "Identificador de unidad requerido." };
  }

  const result = await updateUnit(
    ownership.organization.organizationId,
    user.id,
    unitId,
    {
      name: getStringField(formData.get("name")),
      description: getStringField(formData.get("description")),
      capacity: getStringField(formData.get("capacity")),
      status: getStringField(formData.get("status")) || "active",
      basePrice: getStringField(formData.get("basePrice")),
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateUnitPaths();

  return { success: "Unidad actualizada correctamente." };
}

/**
 * Server Action para archivar (soft-delete) una unidad sin ocupaciones futuras activas.
 */
export async function archiveUnitAction(
  _prevState: UnitActionState,
  formData: FormData
): Promise<UnitActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await resolveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const unitId = getStringField(formData.get("unitId")).trim();
  if (!unitId) {
    return { error: "Identificador de unidad requerido." };
  }

  const result = await archiveUnit(
    ownership.organization.organizationId,
    user.id,
    unitId
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateUnitPaths();

  return { success: "Unidad archivada correctamente." };
}
