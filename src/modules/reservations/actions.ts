"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedUser } from "@/modules/auth";
import { requireActiveOwnerOrganization } from "@/modules/organizations";
import {
  cancelReservation,
  confirmReservation,
  createPendingReservation,
  rescheduleConfirmedReservation,
  updateReservation,
} from "./service";

export type ReservationActionState = {
  error?: string;
  success?: string;
} | null;

function getStringField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

function revalidateReservationPaths(): void {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/reservas");
  revalidatePath("/dashboard/calendario");
}

/**
 * Server Action protegida para registrar una reserva manual en estado `pending`.
 * Ignora cualquier `organizationId` o `estimatedPrice` enviado desde el navegador.
 */
export async function createPendingReservationAction(
  _prevState: ReservationActionState,
  formData: FormData
): Promise<ReservationActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const result = await createPendingReservation(
    ownership.organization.organizationId,
    user.id,
    {
      unitId: getStringField(formData.get("unitId")),
      guestName: getStringField(formData.get("guestName")),
      guestPhone: getStringField(formData.get("guestPhone")),
      guestEmail: getStringField(formData.get("guestEmail")),
      adults: getStringField(formData.get("adults")),
      children: getStringField(formData.get("children")) || "0",
      checkIn: getStringField(formData.get("checkIn")),
      checkOut: getStringField(formData.get("checkOut")),
      agreedPrice: getStringField(formData.get("agreedPrice")),
      notes: getStringField(formData.get("notes")),
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateReservationPaths();

  return {
    success: "Reserva registrada en estado pendiente correctamente.",
  };
}

/**
 * Server Action protegida para confirmar una reserva en estado `pending`.
 */
export async function confirmReservationAction(
  _prevState: ReservationActionState,
  formData: FormData
): Promise<ReservationActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const agreedRaw = formData.get("agreedPrice");
  const notesRaw = formData.get("notes");

  const result = await confirmReservation(
    ownership.organization.organizationId,
    user.id,
    {
      reservationId: getStringField(formData.get("reservationId")),
      agreedPrice: typeof agreedRaw === "string" ? agreedRaw : undefined,
      notes: typeof notesRaw === "string" ? notesRaw : undefined,
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateReservationPaths();

  return {
    success: "Reserva confirmada correctamente.",
  };
}

/**
 * Server Action protegida para cancelar una reserva `pending` o `confirmed`.
 */
export async function cancelReservationAction(
  _prevState: ReservationActionState,
  formData: FormData
): Promise<ReservationActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const result = await cancelReservation(
    ownership.organization.organizationId,
    user.id,
    {
      reservationId: getStringField(formData.get("reservationId")),
      reason: getStringField(formData.get("reason")),
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateReservationPaths();

  return {
    success: "Reserva cancelada correctamente.",
  };
}

/**
 * Server Action protegida para reprogramar las fechas de una reserva `confirmed`.
 */
export async function rescheduleConfirmedReservationAction(
  _prevState: ReservationActionState,
  formData: FormData
): Promise<ReservationActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const agreedRaw = formData.get("agreedPrice");

  const result = await rescheduleConfirmedReservation(
    ownership.organization.organizationId,
    user.id,
    {
      reservationId: getStringField(formData.get("reservationId")),
      checkIn: getStringField(formData.get("checkIn")),
      checkOut: getStringField(formData.get("checkOut")),
      agreedPrice: typeof agreedRaw === "string" ? agreedRaw : undefined,
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateReservationPaths();

  return {
    success: "Reserva reprogramada correctamente.",
  };
}

/**
 * Server Action protegida para editar completamente una reserva `pending` o `confirmed`.
 * Ignora cualquier `organizationId` o `estimatedPrice` enviado desde el navegador.
 */
export async function updateReservationAction(
  _prevState: ReservationActionState,
  formData: FormData
): Promise<ReservationActionState> {
  const user = await requireAuthenticatedUser();
  const ownership = await requireActiveOwnerOrganization(user.id);

  if (!ownership.ok) {
    return { error: ownership.error };
  }

  const result = await updateReservation(
    ownership.organization.organizationId,
    user.id,
    {
      reservationId: getStringField(formData.get("reservationId")),
      unitId: getStringField(formData.get("unitId")),
      guestName: getStringField(formData.get("guestName")),
      guestPhone: getStringField(formData.get("guestPhone")),
      guestEmail: getStringField(formData.get("guestEmail")),
      adults: getStringField(formData.get("adults")),
      children: getStringField(formData.get("children")) || "0",
      checkIn: getStringField(formData.get("checkIn")),
      checkOut: getStringField(formData.get("checkOut")),
      agreedPrice: getStringField(formData.get("agreedPrice")),
      notes: getStringField(formData.get("notes")),
    }
  );

  if (!result.ok) {
    return { error: result.error };
  }

  revalidateReservationPaths();

  return {
    success: "Reserva actualizada correctamente.",
  };
}
