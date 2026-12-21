"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/modules/auth";
import { getUserOrganizations, type UserOrganization } from "@/modules/organizations";
import {
  deletePropertyMedia,
  uploadPropertyMedia,
} from "./media";
import {
  getOrganizationProperty,
  upsertOrganizationProperty,
} from "./service";

export type PropertyActionState = {
  error?: string;
  success?: string;
} | null;

function getStringField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

function getBooleanField(value: FormDataEntryValue | null): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "on" || normalized === "1";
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
      error: "Solo el propietario puede modificar la configuración del alojamiento.",
    };
  }

  return { ok: true, organization };
}

function revalidatePropertyPaths(): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/alojamiento");
  revalidatePath("/dashboard/unidades");
}

/**
 * Server Action para crear o actualizar el alojamiento único de la organización.
 */
export async function savePropertyAction(
  _prevState: PropertyActionState,
  formData: FormData
): Promise<PropertyActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await resolveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const result = await upsertOrganizationProperty(
    ownership.organization.organizationId,
    user.id,
    {
      name: getStringField(formData.get("name")),
      city: getStringField(formData.get("city")),
      whatsappNumber: getStringField(formData.get("whatsappNumber")),
      timezone: getStringField(formData.get("timezone")) || undefined,
      description: getStringField(formData.get("description")),
      address: getStringField(formData.get("address")),
      allowSameDayBooking: getBooleanField(formData.get("allowSameDayBooking")),
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidatePropertyPaths();

  return {
    success: result.created
      ? "Alojamiento creado correctamente."
      : "Alojamiento actualizado correctamente.",
  };
}

/**
 * Server Action para subir una fotografía del alojamiento a Supabase Storage.
 */
export async function uploadMediaAction(
  _prevState: PropertyActionState,
  formData: FormData
): Promise<PropertyActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await resolveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return { error: "Selecciona una imagen válida para subir." };
  }

  let propertyId = getStringField(formData.get("propertyId")).trim();
  if (!propertyId) {
    const property = await getOrganizationProperty(
      ownership.organization.organizationId
    );
    if (!property) {
      return {
        error: "Primero debes guardar los datos básicos del alojamiento.",
      };
    }
    propertyId = property.id;
  }

  const unitId = getStringField(formData.get("unitId")).trim() || null;
  const altText = getStringField(formData.get("altText")).trim() || null;
  const visibility =
    getStringField(formData.get("visibility")).trim() === "private"
      ? "private"
      : "public";

  const result = await uploadPropertyMedia(
    ownership.organization.organizationId,
    user.id,
    {
      propertyId,
      unitId,
      file: fileEntry,
      altText,
      visibility,
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidatePropertyPaths();

  return { success: "Fotografía subida correctamente." };
}

/**
 * Server Action para eliminar (soft-delete) una fotografía del alojamiento.
 */
export async function deleteMediaAction(formData: FormData): Promise<void> {
  const user = await requireAuthenticatedUser();
  const ownership = await resolveOwnerOrganization(user.id);

  if (!ownership.ok) {
    throw new Error(ownership.error);
  }

  const mediaId = getStringField(formData.get("mediaId")).trim();
  if (!mediaId) {
    throw new Error("Identificador de fotografía requerido.");
  }

  const result = await deletePropertyMedia(
    ownership.organization.organizationId,
    user.id,
    mediaId
  );

  if (!result.ok) {
    throw new Error(result.error);
  }

  revalidatePropertyPaths();
}
