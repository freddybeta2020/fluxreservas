"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/modules/auth";
import { requireActiveOwnerOrganization } from "@/modules/organizations";
import { createManualBlock, releaseManualBlock } from "./service";

export type AvailabilityActionState = {
  error?: string;
  success?: string;
} | null;

function getStringField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

function revalidateAvailabilityPaths(): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/unidades");
  revalidatePath("/dashboard/calendario");
  revalidatePath("/dashboard/reservas");
}

/**
 * Server Action protegida para crear un bloqueo manual de disponibilidad.
 */
export async function createManualBlockAction(
  _prevState: AvailabilityActionState,
  formData: FormData
): Promise<AvailabilityActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const result = await createManualBlock(
    ownership.organization.organizationId,
    user.id,
    {
      unitId: getStringField(formData.get("unitId")),
      startDate: getStringField(formData.get("startDate")),
      endDate: getStringField(formData.get("endDate")),
      reason: getStringField(formData.get("reason")),
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateAvailabilityPaths();

  return { success: "Bloqueo manual creado correctamente." };
}

/**
 * Server Action protegida para liberar un bloqueo manual activo.
 */
export async function releaseManualBlockAction(
  _prevState: AvailabilityActionState,
  formData: FormData
): Promise<AvailabilityActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const result = await releaseManualBlock(
    ownership.organization.organizationId,
    user.id,
    getStringField(formData.get("occupancyId"))
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateAvailabilityPaths();

  return { success: "Bloqueo manual liberado correctamente." };
}
