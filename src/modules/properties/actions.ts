"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/modules/auth";
import { requireActiveOwnerOrganization } from "@/modules/organizations";
import { isValidUuid } from "@/shared/db";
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

function revalidatePropertyPaths(): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/alojamiento");
  revalidatePath("/dashboard/unidades");
  revalidatePath("/dashboard/galeria");
}

/**
 * Server Action para crear o actualizar el alojamiento único de la organización.
 */
export async function savePropertyAction(
  _prevState: PropertyActionState,
  formData: FormData
): Promise<PropertyActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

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
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return { error: "Selecciona una imagen válida para subir." };
  }

  const property = await getOrganizationProperty(
    ownership.organization.organizationId
  );
  if (!property) {
    return {
      error: "Primero debes guardar los datos básicos del alojamiento.",
    };
  }

  const rawUnitId = getStringField(formData.get("unitId")).trim();
  if (rawUnitId && !isValidUuid(rawUnitId)) {
    return { error: "El identificador de la unidad no es válido." };
  }

  const altText = getStringField(formData.get("altText")).trim() || null;

  const result = await uploadPropertyMedia(
    ownership.organization.organizationId,
    user.id,
    {
      propertyId: property.id,
      unitId: rawUnitId || null,
      file: fileEntry,
      altText,
      visibility: "public",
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
 * Retorna estado controlado en lugar de lanzar excepciones crudas.
 */
export async function deleteMediaAction(
  formData: FormData
): Promise<PropertyActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const mediaId = getStringField(formData.get("mediaId")).trim();
  if (!mediaId || !isValidUuid(mediaId)) {
    return { error: "Identificador de fotografía inválido." };
  }

  const result = await deletePropertyMedia(
    ownership.organization.organizationId,
    user.id,
    mediaId
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidatePropertyPaths();

  return { success: "Fotografía eliminada correctamente." };
}
