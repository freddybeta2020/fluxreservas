import { sql } from "drizzle-orm";
import { recordAuditEvent } from "@/modules/audit";
import { isValidUuid, reservations, withTenantContext } from "@/shared/db";
import {
  calculateEstimatedPrice,
  validatePendingReservationInput,
  type CreatePendingReservationInput,
} from "./validation";

export type ReservationStatus = "pending" | "confirmed" | "cancelled";

export interface ReservationRecord {
  id: string;
  organizationId: string;
  unitId: string;
  guestName: string;
  guestEmail: string | null;
  guestPhone: string;
  adults: number;
  children: number;
  checkIn: string;
  checkOut: string;
  estimatedPrice: string;
  agreedPrice: string | null;
  currency: string;
  status: ReservationStatus;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CreatePendingReservationResult =
  | {
      ok: true;
      reservation: ReservationRecord;
      nights: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Crea una reserva manual exclusivamente en estado `pending` dentro de `withTenantContext`.
 * - No inserta filas en `unit_occupancy` ni bloquea fechas (`DEC-013`).
 * - Calcula `estimatedPrice` exclusivamente en el servidor.
 * - Valida capacidad máxima, unidad activa y pertenencia a la organización.
 * - Registra `reservation.created` en `audit_logs` sin exponer PII en metadata.
 */
export async function createPendingReservation(
  organizationId: string,
  actorUserId: string,
  input: CreatePendingReservationInput
): Promise<CreatePendingReservationResult> {
  if (!isValidUuid(organizationId)) {
    return { ok: false, error: "Identificador de organización inválido." };
  }
  if (!isValidUuid(actorUserId)) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }
  if (typeof input.unitId !== "string" || !isValidUuid(input.unitId)) {
    return { ok: false, error: "Identificador de unidad inválido." };
  }

  const validOrgId = organizationId.trim();
  const validActorId = actorUserId.trim();
  const validUnitId = input.unitId.trim();

  return withTenantContext(validOrgId, async (tx) => {
    const unitLockResult = await tx.execute(sql`
      SELECT
        u.id,
        u.status,
        u.capacity,
        u.base_price,
        u.currency,
        p.timezone
      FROM units u
      INNER JOIN properties p
        ON p.id = u.property_id
       AND p.organization_id = u.organization_id
      WHERE u.id = ${validUnitId}::uuid
        AND u.organization_id = ${validOrgId}::uuid
        AND u.deleted_at IS NULL
        AND p.deleted_at IS NULL
      FOR UPDATE OF u
    `);

    const unitRows = unitLockResult as unknown as Array<{
      id: string;
      status: string;
      capacity: number;
      base_price: string | null;
      currency: string;
      timezone: string;
    }>;
    const unitRow = unitRows[0];

    if (!unitRow) {
      return {
        ok: false,
        error: "La unidad no existe o no pertenece a tu organización.",
      };
    }

    if (unitRow.status !== "active") {
      return {
        ok: false,
        error: "Solo se pueden registrar reservas en unidades activas.",
      };
    }

    const validation = validatePendingReservationInput(input, unitRow.timezone);
    if (!validation.valid) {
      return { ok: false, error: validation.error };
    }

    const data = validation.data;

    if (data.totalGuests > Number(unitRow.capacity)) {
      return {
        ok: false,
        error: `El total de huéspedes (${data.totalGuests}) supera la capacidad máxima de la unidad (${unitRow.capacity}).`,
      };
    }

    const estimatedPrice = calculateEstimatedPrice(
      data.nights,
      unitRow.base_price
    );
    const currency = unitRow.currency || "COP";

    const [inserted] = await tx
      .insert(reservations)
      .values({
        organizationId: validOrgId,
        unitId: data.unitId,
        guestName: data.guestName,
        guestEmail: data.guestEmail,
        guestPhone: data.guestPhone,
        adults: data.adults,
        children: data.children,
        checkIn: data.checkIn,
        checkOut: data.checkOut,
        estimatedPrice,
        agreedPrice: data.agreedPrice,
        currency,
        status: "pending",
        notes: data.notes,
        createdByUserId: validActorId,
      })
      .returning({
        id: reservations.id,
        organizationId: reservations.organizationId,
        unitId: reservations.unitId,
        guestName: reservations.guestName,
        guestEmail: reservations.guestEmail,
        guestPhone: reservations.guestPhone,
        adults: reservations.adults,
        children: reservations.children,
        checkIn: reservations.checkIn,
        checkOut: reservations.checkOut,
        estimatedPrice: reservations.estimatedPrice,
        agreedPrice: reservations.agreedPrice,
        currency: reservations.currency,
        status: reservations.status,
        notes: reservations.notes,
        createdAt: reservations.createdAt,
        updatedAt: reservations.updatedAt,
      });

    if (!inserted) {
      throw new Error("Failed to create pending reservation.");
    }

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "reservation.created",
      entityType: "reservation",
      entityId: inserted.id,
      metadata: {
        unitId: data.unitId,
        checkIn: data.checkIn,
        checkOut: data.checkOut,
        nights: data.nights,
        adults: data.adults,
        children: data.children,
        estimatedPrice,
        currency,
        status: "pending",
      },
    });

    return {
      ok: true,
      nights: data.nights,
      reservation: {
        ...inserted,
        status: "pending",
      },
    };
  });
}
