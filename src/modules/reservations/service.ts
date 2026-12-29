import { and, asc, desc, eq, gt, lte, lt, sql } from "drizzle-orm";
import { recordAuditEvent } from "@/modules/audit";
import {
  calculateNights,
  isValidIsoDate,
  validateStayDateRange,
} from "@/shared/dates";
import {
  isPostgresExclusionViolation,
  isValidUuid,
  reservations,
  unitOccupancy,
  units,
  withTenantContext,
  type TenantTransaction,
} from "@/shared/db";
import {
  calculateEstimatedPrice,
  validateCancelReservationInput,
  validateConfirmReservationInput,
  validatePendingReservationInput,
  validateRescheduleReservationInput,
  validateUpdateReservationInput,
  type CancelReservationInput,
  type ConfirmReservationInput,
  type CreatePendingReservationInput,
  type RescheduleReservationInput,
  type UpdateReservationInput,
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

export type ReservationMutationResult =
  | {
      ok: true;
      reservation: ReservationRecord;
      nights: number;
      occupancyId?: string;
    }
  | {
      ok: false;
      error: string;
    };

export type CancelReservationResult =
  | {
      ok: true;
      reservation: ReservationRecord;
      releasedOccupancy: boolean;
    }
  | {
      ok: false;
      error: string;
    };

interface LockedUnitAndReservation {
  unit: {
    id: string;
    status: string;
    deletedAt: Date | null;
    propertyDeletedAt: Date | null;
    capacity: number;
    basePrice: string | null;
    currency: string;
    timezone: string;
  };
  reservation: ReservationRecord;
}

/**
 * Adquiere bloqueos en orden consistente: `units` -> `reservations`
 * para prevenir deadlocks entre `archiveUnit`, `createManualBlock`,
 * `confirmReservation`, `cancelReservation` y `rescheduleConfirmedReservation`.
 */
async function lockUnitAndReservation(
  tx: TenantTransaction,
  organizationId: string,
  reservationId: string
): Promise<LockedUnitAndReservation | null> {
  const unitLockResult = await tx.execute(sql`
    SELECT
      u.id,
      u.status,
      u.deleted_at,
      p.deleted_at AS property_deleted_at,
      u.capacity,
      u.base_price,
      u.currency,
      p.timezone
    FROM units u
    INNER JOIN properties p
      ON p.id = u.property_id
     AND p.organization_id = u.organization_id
    WHERE u.id = (
      SELECT r.unit_id
      FROM reservations r
      WHERE r.id = ${reservationId}::uuid
        AND r.organization_id = ${organizationId}::uuid
    )
      AND u.organization_id = ${organizationId}::uuid
    FOR UPDATE OF u
  `);

  const unitRows = unitLockResult as unknown as Array<{
    id: string;
    status: string;
    deleted_at: Date | null;
    property_deleted_at: Date | null;
    capacity: number;
    base_price: string | null;
    currency: string;
    timezone: string;
  }>;
  const unitRow = unitRows[0];
  if (!unitRow) {
    return null;
  }

  const reservationLockResult = await tx.execute(sql`
    SELECT
      id,
      organization_id,
      unit_id,
      guest_name,
      guest_email,
      guest_phone,
      adults,
      children,
      check_in::text AS check_in,
      check_out::text AS check_out,
      estimated_price::text AS estimated_price,
      agreed_price::text AS agreed_price,
      currency,
      status,
      notes,
      created_at,
      updated_at
    FROM reservations
    WHERE id = ${reservationId}::uuid
      AND organization_id = ${organizationId}::uuid
    FOR UPDATE
  `);

  const resRows = reservationLockResult as unknown as Array<{
    id: string;
    organization_id: string;
    unit_id: string;
    guest_name: string;
    guest_email: string | null;
    guest_phone: string;
    adults: number;
    children: number;
    check_in: string;
    check_out: string;
    estimated_price: string;
    agreed_price: string | null;
    currency: string;
    status: string;
    notes: string | null;
    created_at: Date;
    updated_at: Date;
  }>;
  const resRow = resRows[0];
  if (!resRow) {
    return null;
  }

  return {
    unit: {
      id: unitRow.id,
      status: unitRow.status,
      deletedAt: unitRow.deleted_at,
      propertyDeletedAt: unitRow.property_deleted_at,
      capacity: Number(unitRow.capacity),
      basePrice: unitRow.base_price,
      currency: unitRow.currency,
      timezone: unitRow.timezone,
    },
    reservation: {
      id: resRow.id,
      organizationId: resRow.organization_id,
      unitId: resRow.unit_id,
      guestName: resRow.guest_name,
      guestEmail: resRow.guest_email,
      guestPhone: resRow.guest_phone,
      adults: Number(resRow.adults),
      children: Number(resRow.children),
      checkIn: resRow.check_in,
      checkOut: resRow.check_out,
      estimatedPrice: resRow.estimated_price,
      agreedPrice: resRow.agreed_price,
      currency: resRow.currency,
      status:
        resRow.status === "confirmed"
          ? "confirmed"
          : resRow.status === "cancelled"
            ? "cancelled"
            : "pending",
      notes: resRow.notes,
      createdAt: new Date(resRow.created_at),
      updatedAt: new Date(resRow.updated_at),
    },
  };
}

/**
 * Confirma atómicamente una reserva en estado `pending`:
 * - Bloquea `units` y `reservations` en orden consistente (`FOR UPDATE`).
 * - Valida fechas, capacidad, estado de la unidad y disponibilidad actual.
 * - Inserta ocupación `active` en `unit_occupancy` y protege con `EXCLUDE USING GiST` (`23P01`).
 * - Recalcula `estimatedPrice` en el servidor y registra auditoría sin PII.
 */
export async function confirmReservation(
  organizationId: string,
  actorUserId: string,
  input: ConfirmReservationInput
): Promise<ReservationMutationResult> {
  if (!isValidUuid(organizationId)) {
    return { ok: false, error: "Identificador de organización inválido." };
  }
  if (!isValidUuid(actorUserId)) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }

  const validation = validateConfirmReservationInput(input);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const validOrgId = organizationId.trim();
  const validActorId = actorUserId.trim();
  const validReservationId = validation.reservationId;

  try {
    return await withTenantContext(validOrgId, async (tx) => {
      const locked = await lockUnitAndReservation(
        tx,
        validOrgId,
        validReservationId
      );

      if (!locked) {
        return {
          ok: false,
          error: "La reserva no existe o no pertenece a tu organización.",
        };
      }

      const { unit, reservation } = locked;

      if (
        unit.deletedAt !== null ||
        unit.propertyDeletedAt !== null ||
        unit.status !== "active"
      ) {
        return {
          ok: false,
          error:
            "No se puede confirmar una reserva en una unidad inactiva o archivada.",
        };
      }

      if (reservation.status !== "pending") {
        return {
          ok: false,
          error:
            reservation.status === "confirmed"
              ? "La reserva ya se encuentra confirmada."
              : "Solo se pueden confirmar reservas en estado pendiente.",
        };
      }

      const dateValidation = validateStayDateRange({
        checkIn: reservation.checkIn,
        checkOut: reservation.checkOut,
        timezone: unit.timezone,
        allowSameDayBooking: true,
        allowPastDates: input.allowPastDates,
        now: input.now,
      });

      if (!dateValidation.valid) {
        return { ok: false, error: dateValidation.error };
      }

      const totalGuests = reservation.adults + reservation.children;
      if (reservation.adults < 1 || reservation.children < 0 || totalGuests > unit.capacity) {
        return {
          ok: false,
          error: `El total de huéspedes (${totalGuests}) supera la capacidad máxima de la unidad (${unit.capacity}).`,
        };
      }

      const conflicts = await tx
        .select({ id: unitOccupancy.id })
        .from(unitOccupancy)
        .where(
          and(
            eq(unitOccupancy.organizationId, validOrgId),
            eq(unitOccupancy.unitId, unit.id),
            eq(unitOccupancy.status, "active"),
            lt(unitOccupancy.startDate, dateValidation.checkOut),
            gt(unitOccupancy.endDate, dateValidation.checkIn)
          )
        )
        .limit(1);

      if (conflicts.length > 0) {
        return {
          ok: false,
          error:
            "Las fechas seleccionadas ya están ocupadas por otra reserva o bloqueo.",
        };
      }

      const estimatedPrice = calculateEstimatedPrice(
        dateValidation.nights,
        unit.basePrice
      );
      const currency = unit.currency || "COP";
      const nextAgreedPrice = validation.hasAgreedPrice
        ? validation.agreedPrice
        : reservation.agreedPrice;
      const nextNotes = validation.hasNotes ? validation.notes : reservation.notes;
      const now = new Date();

      const [occupancy] = await tx
        .insert(unitOccupancy)
        .values({
          organizationId: validOrgId,
          unitId: unit.id,
          reservationId: reservation.id,
          occupancyType: "reservation",
          status: "active",
          startDate: dateValidation.checkIn,
          endDate: dateValidation.checkOut,
          reason: null,
          createdByUserId: validActorId,
        })
        .returning({ id: unitOccupancy.id });

      if (!occupancy) {
        throw new Error("Failed to insert active occupancy for confirmed reservation.");
      }

      const [updated] = await tx
        .update(reservations)
        .set({
          status: "confirmed",
          estimatedPrice,
          agreedPrice: nextAgreedPrice,
          currency,
          notes: nextNotes,
          updatedAt: now,
        })
        .where(
          and(
            eq(reservations.id, reservation.id),
            eq(reservations.organizationId, validOrgId),
            eq(reservations.status, "pending")
          )
        )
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

      if (!updated) {
        throw new Error("Failed to update reservation status to confirmed.");
      }

      await recordAuditEvent(tx, {
        organizationId: validOrgId,
        actorUserId: validActorId,
        action: "reservation.confirmed",
        entityType: "reservation",
        entityId: updated.id,
        metadata: {
          unitId: unit.id,
          occupancyId: occupancy.id,
          checkIn: dateValidation.checkIn,
          checkOut: dateValidation.checkOut,
          nights: dateValidation.nights,
          estimatedPrice,
          currency,
          status: "confirmed",
        },
      });

      return {
        ok: true,
        nights: dateValidation.nights,
        occupancyId: occupancy.id,
        reservation: {
          ...updated,
          status: "confirmed",
        },
      };
    });
  } catch (error) {
    if (isPostgresExclusionViolation(error)) {
      return {
        ok: false,
        error:
          "Las fechas seleccionadas ya están ocupadas por otra reserva o bloqueo.",
      };
    }
    throw error;
  }
}

/**
 * Cancela una reserva en estado `pending` o `confirmed` dentro de `withTenantContext`:
 * - Evita cancelaciones repetidas.
 * - Si estaba `confirmed`, libera la ocupación activa en `unit_occupancy`.
 * - Registra `reservation.cancelled` en `audit_logs` sin PII.
 */
export async function cancelReservation(
  organizationId: string,
  actorUserId: string,
  input: CancelReservationInput
): Promise<CancelReservationResult> {
  if (!isValidUuid(organizationId)) {
    return { ok: false, error: "Identificador de organización inválido." };
  }
  if (!isValidUuid(actorUserId)) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }

  const validation = validateCancelReservationInput(input);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  const validOrgId = organizationId.trim();
  const validActorId = actorUserId.trim();
  const validReservationId = validation.reservationId;

  return withTenantContext(validOrgId, async (tx) => {
    const locked = await lockUnitAndReservation(
      tx,
      validOrgId,
      validReservationId
    );

    if (!locked) {
      return {
        ok: false,
        error: "La reserva no existe o no pertenece a tu organización.",
      };
    }

    const { unit, reservation } = locked;

    if (reservation.status === "cancelled") {
      return {
        ok: false,
        error: "La reserva ya fue cancelada.",
      };
    }

    if (reservation.status !== "pending" && reservation.status !== "confirmed") {
      return {
        ok: false,
        error: "No se puede cancelar la reserva en su estado actual.",
      };
    }

    const now = new Date();
    let releasedOccupancy = false;

    if (reservation.status === "confirmed") {
      const releasedRows = await tx
        .update(unitOccupancy)
        .set({
          status: "released",
          releasedAt: now,
        })
        .where(
          and(
            eq(unitOccupancy.organizationId, validOrgId),
            eq(unitOccupancy.reservationId, reservation.id),
            eq(unitOccupancy.status, "active")
          )
        )
        .returning({ id: unitOccupancy.id });

      releasedOccupancy = releasedRows.length > 0;
    }

    const [updated] = await tx
      .update(reservations)
      .set({
        status: "cancelled",
        updatedAt: now,
      })
      .where(
        and(
          eq(reservations.id, reservation.id),
          eq(reservations.organizationId, validOrgId)
        )
      )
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

    if (!updated) {
      throw new Error("Failed to update reservation status to cancelled.");
    }

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "reservation.cancelled",
      entityType: "reservation",
      entityId: updated.id,
      metadata: {
        unitId: unit.id,
        previousStatus: reservation.status,
        releasedOccupancy,
        checkIn: reservation.checkIn,
        checkOut: reservation.checkOut,
        hasReason: validation.reason !== null,
      },
    });

    return {
      ok: true,
      releasedOccupancy,
      reservation: {
        ...updated,
        status: "cancelled",
      },
    };
  });
}

/**
 * Reprograma atómicamente las fechas de una reserva en estado `confirmed`:
 * - Bloquea `units` y `reservations` en orden consistente (`FOR UPDATE`).
 * - Valida nuevas fechas `[checkIn, checkOut)` y capacidad.
 * - Libera la ocupación anterior e inserta la nueva ocupación activa,
 *   permitiendo que `EXCLUDE USING GiST` (`23P01`) revierta toda la transacción si hay conflicto.
 * - Recalcula `estimatedPrice` en servidor y registra auditoría sin PII.
 */
export async function rescheduleConfirmedReservation(
  organizationId: string,
  actorUserId: string,
  input: RescheduleReservationInput
): Promise<ReservationMutationResult> {
  if (!isValidUuid(organizationId)) {
    return { ok: false, error: "Identificador de organización inválido." };
  }
  if (!isValidUuid(actorUserId)) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }
  if (typeof input.reservationId !== "string" || !isValidUuid(input.reservationId)) {
    return { ok: false, error: "Identificador de reserva inválido." };
  }

  const validOrgId = organizationId.trim();
  const validActorId = actorUserId.trim();
  const validReservationId = input.reservationId.trim();

  try {
    return await withTenantContext(validOrgId, async (tx) => {
      const locked = await lockUnitAndReservation(
        tx,
        validOrgId,
        validReservationId
      );

      if (!locked) {
        return {
          ok: false,
          error: "La reserva no existe o no pertenece a tu organización.",
        };
      }

      const { unit, reservation } = locked;

      if (
        unit.deletedAt !== null ||
        unit.propertyDeletedAt !== null ||
        unit.status !== "active"
      ) {
        return {
          ok: false,
          error:
            "No se puede reprogramar una reserva en una unidad inactiva o archivada.",
        };
      }

      if (reservation.status !== "confirmed") {
        return {
          ok: false,
          error: "Solo se pueden reprogramar reservas confirmadas.",
        };
      }

      const validation = validateRescheduleReservationInput(input, unit.timezone);
      if (!validation.valid) {
        return { ok: false, error: validation.error };
      }

      const totalGuests = reservation.adults + reservation.children;
      if (reservation.adults < 1 || reservation.children < 0 || totalGuests > unit.capacity) {
        return {
          ok: false,
          error: `El total de huéspedes (${totalGuests}) supera la capacidad máxima de la unidad (${unit.capacity}).`,
        };
      }

      const estimatedPrice = calculateEstimatedPrice(
        validation.nights,
        unit.basePrice
      );
      const currency = unit.currency || "COP";
      const nextAgreedPrice = validation.hasAgreedPrice
        ? validation.agreedPrice
        : reservation.agreedPrice;
      const now = new Date();

      await tx
        .update(unitOccupancy)
        .set({
          status: "released",
          releasedAt: now,
        })
        .where(
          and(
            eq(unitOccupancy.organizationId, validOrgId),
            eq(unitOccupancy.reservationId, reservation.id),
            eq(unitOccupancy.status, "active")
          )
        );

      const [newOccupancy] = await tx
        .insert(unitOccupancy)
        .values({
          organizationId: validOrgId,
          unitId: unit.id,
          reservationId: reservation.id,
          occupancyType: "reservation",
          status: "active",
          startDate: validation.checkIn,
          endDate: validation.checkOut,
          reason: null,
          createdByUserId: validActorId,
        })
        .returning({ id: unitOccupancy.id });

      if (!newOccupancy) {
        throw new Error("Failed to insert rescheduled occupancy.");
      }

      const [updated] = await tx
        .update(reservations)
        .set({
          checkIn: validation.checkIn,
          checkOut: validation.checkOut,
          estimatedPrice,
          agreedPrice: nextAgreedPrice,
          currency,
          updatedAt: now,
        })
        .where(
          and(
            eq(reservations.id, reservation.id),
            eq(reservations.organizationId, validOrgId),
            eq(reservations.status, "confirmed")
          )
        )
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

      if (!updated) {
        throw new Error("Failed to update rescheduled reservation.");
      }

      await recordAuditEvent(tx, {
        organizationId: validOrgId,
        actorUserId: validActorId,
        action: "reservation.rescheduled",
        entityType: "reservation",
        entityId: updated.id,
        metadata: {
          unitId: unit.id,
          occupancyId: newOccupancy.id,
          previousCheckIn: reservation.checkIn,
          previousCheckOut: reservation.checkOut,
          checkIn: validation.checkIn,
          checkOut: validation.checkOut,
          nights: validation.nights,
          estimatedPrice,
          currency,
        },
      });

      return {
        ok: true,
        nights: validation.nights,
        occupancyId: newOccupancy.id,
        reservation: {
          ...updated,
          status: "confirmed",
        },
      };
    });
  } catch (error) {
    if (isPostgresExclusionViolation(error)) {
      return {
        ok: false,
        error:
          "Las nuevas fechas seleccionadas se solapan con otra reserva o bloqueo activo.",
      };
    }
    throw error;
  }
}

/**
 * Edita una reserva en estado `pending` o `confirmed` dentro de `withTenantContext`:
 * - Rechaza reservas `cancelled`.
 * - Adquiere bloqueos `FOR UPDATE` en orden determinístico (`units` ordenados por UUID -> `reservations`)
 *   para evitar deadlocks en cambios de unidad concurrentes.
 * - Valida unidad activa, capacidad, fechas y recalcula `estimatedPrice` en servidor.
 * - Si la reserva es `confirmed` y cambian unidad o fechas, actualiza atómicamente `unit_occupancy`
 *   protegido por `EXCLUDE USING GiST` (`23P01`).
 * - Registra `reservation.updated` en `audit_logs` sin PII.
 */
export async function updateReservation(
  organizationId: string,
  actorUserId: string,
  input: UpdateReservationInput
): Promise<ReservationMutationResult> {
  if (!isValidUuid(organizationId)) {
    return { ok: false, error: "Identificador de organización inválido." };
  }
  if (!isValidUuid(actorUserId)) {
    return { ok: false, error: "Identificador de usuario inválido." };
  }
  if (typeof input.reservationId !== "string" || !isValidUuid(input.reservationId)) {
    return { ok: false, error: "Identificador de reserva inválido." };
  }
  if (typeof input.unitId !== "string" || !isValidUuid(input.unitId)) {
    return { ok: false, error: "Identificador de unidad inválido." };
  }

  const validOrgId = organizationId.trim();
  const validActorId = actorUserId.trim();
  const validReservationId = input.reservationId.trim();
  const validTargetUnitId = input.unitId.trim();

  try {
    return await withTenantContext(validOrgId, async (tx) => {
      const refResult = await tx.execute(sql`
        SELECT unit_id
        FROM reservations
        WHERE id = ${validReservationId}::uuid
          AND organization_id = ${validOrgId}::uuid
      `);
      const refRows = refResult as unknown as Array<{ unit_id: string }>;
      const existingRef = refRows[0];

      if (!existingRef) {
        return {
          ok: false,
          error: "La reserva no existe o no pertenece a tu organización.",
        };
      }

      // Bloqueo determinístico de unidades en orden lexicográfico para evitar deadlocks AB-BA
      const unitIdsToLock = Array.from(
        new Set([existingRef.unit_id, validTargetUnitId])
      ).sort();

      const unitMap = new Map<
        string,
        {
          id: string;
          status: string;
          deletedAt: Date | null;
          propertyDeletedAt: Date | null;
          capacity: number;
          basePrice: string | null;
          currency: string;
          timezone: string;
        }
      >();

      for (const uid of unitIdsToLock) {
        const unitLockResult = await tx.execute(sql`
          SELECT
            u.id,
            u.status,
            u.deleted_at,
            p.deleted_at AS property_deleted_at,
            u.capacity,
            u.base_price,
            u.currency,
            p.timezone
          FROM units u
          INNER JOIN properties p
            ON p.id = u.property_id
           AND p.organization_id = u.organization_id
          WHERE u.id = ${uid}::uuid
            AND u.organization_id = ${validOrgId}::uuid
          FOR UPDATE OF u
        `);

        const unitRows = unitLockResult as unknown as Array<{
          id: string;
          status: string;
          deleted_at: Date | null;
          property_deleted_at: Date | null;
          capacity: number;
          base_price: string | null;
          currency: string;
          timezone: string;
        }>;
        const row = unitRows[0];
        if (row) {
          unitMap.set(row.id, {
            id: row.id,
            status: row.status,
            deletedAt: row.deleted_at,
            propertyDeletedAt: row.property_deleted_at,
            capacity: Number(row.capacity),
            basePrice: row.base_price,
            currency: row.currency,
            timezone: row.timezone,
          });
        }
      }

      const reservationLockResult = await tx.execute(sql`
        SELECT
          id,
          organization_id,
          unit_id,
          guest_name,
          guest_email,
          guest_phone,
          adults,
          children,
          check_in::text AS check_in,
          check_out::text AS check_out,
          estimated_price::text AS estimated_price,
          agreed_price::text AS agreed_price,
          currency,
          status,
          notes,
          created_at,
          updated_at
        FROM reservations
        WHERE id = ${validReservationId}::uuid
          AND organization_id = ${validOrgId}::uuid
        FOR UPDATE
      `);

      const resRows = reservationLockResult as unknown as Array<{
        id: string;
        organization_id: string;
        unit_id: string;
        guest_name: string;
        guest_email: string | null;
        guest_phone: string;
        adults: number;
        children: number;
        check_in: string;
        check_out: string;
        estimated_price: string;
        agreed_price: string | null;
        currency: string;
        status: string;
        notes: string | null;
        created_at: Date;
        updated_at: Date;
      }>;
      const resRow = resRows[0];
      if (!resRow) {
        return {
          ok: false,
          error: "La reserva no existe o no pertenece a tu organización.",
        };
      }

      if (resRow.status === "cancelled") {
        return {
          ok: false,
          error: "No se pueden editar reservas canceladas.",
        };
      }

      const targetUnit = unitMap.get(validTargetUnitId);
      if (
        !targetUnit ||
        targetUnit.deletedAt !== null ||
        targetUnit.propertyDeletedAt !== null ||
        targetUnit.status !== "active"
      ) {
        return {
          ok: false,
          error:
            "La unidad seleccionada no existe, no pertenece a tu organización o no está activa.",
        };
      }

      const datesUnchanged =
        typeof input.checkIn === "string" &&
        typeof input.checkOut === "string" &&
        input.checkIn.trim() === resRow.check_in &&
        input.checkOut.trim() === resRow.check_out;

      const validation = validateUpdateReservationInput(
        {
          ...input,
          allowPastDates: input.allowPastDates ?? datesUnchanged,
        },
        targetUnit.timezone
      );
      if (!validation.valid) {
        return { ok: false, error: validation.error };
      }

      const data = validation.data;
      if (data.totalGuests > targetUnit.capacity) {
        return {
          ok: false,
          error: `El total de huéspedes (${data.totalGuests}) supera la capacidad máxima de la unidad (${targetUnit.capacity}).`,
        };
      }

      const estimatedPrice = calculateEstimatedPrice(
        data.nights,
        targetUnit.basePrice
      );
      const currency = targetUnit.currency || "COP";
      const now = new Date();
      const unitOrDatesChanged =
        data.unitId !== resRow.unit_id ||
        data.checkIn !== resRow.check_in ||
        data.checkOut !== resRow.check_out;

      let occupancyId: string | undefined;

      if (resRow.status === "confirmed" && unitOrDatesChanged) {
        await tx
          .update(unitOccupancy)
          .set({
            status: "released",
            releasedAt: now,
          })
          .where(
            and(
              eq(unitOccupancy.organizationId, validOrgId),
              eq(unitOccupancy.reservationId, resRow.id),
              eq(unitOccupancy.status, "active")
            )
          );

        const [newOccupancy] = await tx
          .insert(unitOccupancy)
          .values({
            organizationId: validOrgId,
            unitId: data.unitId,
            reservationId: resRow.id,
            occupancyType: "reservation",
            status: "active",
            startDate: data.checkIn,
            endDate: data.checkOut,
            reason: null,
            createdByUserId: validActorId,
          })
          .returning({ id: unitOccupancy.id });

        if (!newOccupancy) {
          throw new Error("Failed to update occupancy for edited reservation.");
        }
        occupancyId = newOccupancy.id;
      }

      const [updated] = await tx
        .update(reservations)
        .set({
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
          notes: data.notes,
          updatedAt: now,
        })
        .where(
          and(
            eq(reservations.id, resRow.id),
            eq(reservations.organizationId, validOrgId)
          )
        )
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

      if (!updated) {
        throw new Error("Failed to update reservation.");
      }

      const changedFields: string[] = [];
      if (data.unitId !== resRow.unit_id) changedFields.push("unitId");
      if (data.guestName !== resRow.guest_name) changedFields.push("guestName");
      if (data.guestPhone !== resRow.guest_phone) changedFields.push("guestPhone");
      if (data.guestEmail !== resRow.guest_email) changedFields.push("guestEmail");
      if (data.adults !== Number(resRow.adults)) changedFields.push("adults");
      if (data.children !== Number(resRow.children)) changedFields.push("children");
      if (data.checkIn !== resRow.check_in) changedFields.push("checkIn");
      if (data.checkOut !== resRow.check_out) changedFields.push("checkOut");
      if (data.agreedPrice !== resRow.agreed_price) changedFields.push("agreedPrice");
      if (data.notes !== resRow.notes) changedFields.push("notes");

      await recordAuditEvent(tx, {
        organizationId: validOrgId,
        actorUserId: validActorId,
        action: "reservation.updated",
        entityType: "reservation",
        entityId: updated.id,
        metadata: {
          unitId: data.unitId,
          previousUnitId: resRow.unit_id,
          checkIn: data.checkIn,
          checkOut: data.checkOut,
          nights: data.nights,
          estimatedPrice,
          currency,
          status: updated.status,
          unitOrDatesChanged,
          changedFields,
          ...(occupancyId ? { occupancyId } : {}),
        },
      });

      return {
        ok: true,
        nights: data.nights,
        ...(occupancyId ? { occupancyId } : {}),
        reservation: {
          ...updated,
          status: updated.status === "confirmed" ? "confirmed" : "pending",
        },
      };
    });
  } catch (error) {
    if (isPostgresExclusionViolation(error)) {
      return {
        ok: false,
        error:
          "Las fechas o unidad seleccionadas se solapan con otra reserva o bloqueo activo.",
      };
    }
    throw error;
  }
}

export interface ReservationListItem extends ReservationRecord {
  unitName: string;
  nights: number;
}

export interface ListReservationsFilters {
  status?: ReservationStatus | "all";
  unitId?: string;
  date?: string;
}

/**
 * Lista las reservas de la organización dentro de `withTenantContext`,
 * ordenadas para la operación diaria (`pending` primero, luego `confirmed` por `checkIn`,
 * luego `cancelled`) sin exponer datos de otras organizaciones.
 */
export async function listOrganizationReservations(
  organizationId: string,
  filters: ListReservationsFilters = {}
): Promise<ReservationListItem[]> {
  if (!isValidUuid(organizationId)) {
    return [];
  }

  const validOrgId = organizationId.trim();
  const statusFilter =
    filters.status && filters.status !== "all" ? filters.status : undefined;
  const unitFilter =
    filters.unitId && isValidUuid(filters.unitId)
      ? filters.unitId.trim()
      : undefined;
  const dateFilter =
    filters.date && isValidIsoDate(filters.date)
      ? filters.date.trim()
      : undefined;

  return withTenantContext(validOrgId, async (tx) => {
    const conditions = [
      eq(reservations.organizationId, validOrgId),
    ];

    if (statusFilter) {
      conditions.push(eq(reservations.status, statusFilter));
    }
    if (unitFilter) {
      conditions.push(eq(reservations.unitId, unitFilter));
    }
    if (dateFilter) {
      conditions.push(lte(reservations.checkIn, dateFilter));
      conditions.push(gt(reservations.checkOut, dateFilter));
    }

    const rows = await tx
      .select({
        id: reservations.id,
        organizationId: reservations.organizationId,
        unitId: reservations.unitId,
        unitName: units.name,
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
      })
      .from(reservations)
      .innerJoin(
        units,
        and(
          eq(units.id, reservations.unitId),
          eq(units.organizationId, reservations.organizationId)
        )
      )
      .where(and(...conditions))
      .orderBy(
        sql`CASE ${reservations.status} WHEN 'pending' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END`,
        asc(reservations.checkIn),
        desc(reservations.createdAt)
      );

    return rows.map((row) => ({
      id: row.id,
      organizationId: row.organizationId,
      unitId: row.unitId,
      unitName: row.unitName,
      guestName: row.guestName,
      guestEmail: row.guestEmail,
      guestPhone: row.guestPhone,
      adults: Number(row.adults),
      children: Number(row.children),
      checkIn: row.checkIn,
      checkOut: row.checkOut,
      nights: calculateNights(row.checkIn, row.checkOut),
      estimatedPrice: row.estimatedPrice,
      agreedPrice: row.agreedPrice,
      currency: row.currency,
      status:
        row.status === "confirmed"
          ? "confirmed"
          : row.status === "cancelled"
            ? "cancelled"
            : "pending",
      notes: row.notes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
  });
}
