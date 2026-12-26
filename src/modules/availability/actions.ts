"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/modules/auth";
import { requireActiveOwnerOrganization } from "@/modules/organizations";
import {
  createManualBlock,
  listUnitActiveOccupancies,
  releaseManualBlock,
  type ActiveOccupancyWindow,
} from "./service";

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

/**
 * Server Action de lectura segura para obtener ventanas activas de ocupación de una unidad
 * sin exponer PII ni detalles internos, manteniendo RLS y validación de propiedad.
 */
export async function getUnitOccupanciesAction(input: {
  unitId: string;
  rangeStart: string;
  rangeEnd: string;
  excludeReservationId?: string;
}): Promise<
  | { ok: true; occupancies: ActiveOccupancyWindow[] }
  | { ok: false; error: string }
> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { ok: false, error: ownership.error };
  }

  const result = await listUnitActiveOccupancies(
    ownership.organization.organizationId,
    {
      unitId: input.unitId,
      rangeStart: input.rangeStart,
      rangeEnd: input.rangeEnd,
      excludeReservationId: input.excludeReservationId,
    }
  );

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  return { ok: true, occupancies: result.occupancies };
}
