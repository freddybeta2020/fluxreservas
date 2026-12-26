import { describe, expect, it } from "vitest";
import {
  calculateEstimatedPrice,
  normalizeGuestPhone,
  validateCancelReservationInput,
  validateConfirmReservationInput,
  validatePendingReservationInput,
  validateRescheduleReservationInput,
  validateUpdateReservationInput,
} from "@/modules/reservations";

describe("Validaciones de reservas manuales pendientes (Bloque 3A)", () => {
  const validUnitId = "550e8400-e29b-41d4-a716-446655440000";
  const now = new Date("2026-05-10T02:30:00.000Z"); // hoy en Bogota = 2026-05-09

  it("normaliza teléfonos de huéspedes y rechaza formatos inválidos", () => {
    expect(normalizeGuestPhone("+57 310 555-1234")).toBe("573105551234");
    expect(normalizeGuestPhone("3105551234")).toBe("3105551234");
    expect(normalizeGuestPhone("01234567")).toBeNull();
    expect(normalizeGuestPhone("123")).toBeNull();
    expect(normalizeGuestPhone("abc")).toBeNull();
  });

  it("calcula el precio estimado en servidor sin errores de punto flotante", () => {
    expect(calculateEstimatedPrice(3, "180000.00")).toBe("540000.00");
    expect(calculateEstimatedPrice(2, 250000)).toBe("500000.00");
    expect(calculateEstimatedPrice(3, "100.10")).toBe("300.30");
    expect(calculateEstimatedPrice(0, "180000.00")).toBe("0.00");
    expect(calculateEstimatedPrice(2, null)).toBe("0.00");
  });

  it("valida una reserva pendiente válida y rechaza datos inválidos", () => {
    const valid = validatePendingReservationInput(
      {
        unitId: validUnitId,
        guestName: "  Carlos Pérez  ",
        guestPhone: "+57 311 222 3344",
        guestEmail: "Carlos@Ejemplo.COM",
        adults: 2,
        children: 1,
        checkIn: "2026-05-10",
        checkOut: "2026-05-13",
        agreedPrice: "500000",
        notes: "Llega a las 3pm",
        now,
      },
      "America/Bogota"
    );

    expect(valid).toEqual({
      valid: true,
      data: {
        unitId: validUnitId,
        guestName: "Carlos Pérez",
        guestPhone: "573112223344",
        guestEmail: "carlos@ejemplo.com",
        adults: 2,
        children: 1,
        totalGuests: 3,
        checkIn: "2026-05-10",
        checkOut: "2026-05-13",
        nights: 3,
        agreedPrice: "500000.00",
        notes: "Llega a las 3pm",
      },
    });

    // 0 adultos rechazado
    expect(
      validatePendingReservationInput(
        {
          unitId: validUnitId,
          guestName: "Carlos",
          guestPhone: "573112223344",
          adults: 0,
          children: 2,
          checkIn: "2026-05-10",
          checkOut: "2026-05-12",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    // Niños negativos o decimales rechazados
    expect(
      validatePendingReservationInput(
        {
          unitId: validUnitId,
          guestName: "Carlos",
          guestPhone: "573112223344",
          adults: 2,
          children: -1,
          checkIn: "2026-05-10",
          checkOut: "2026-05-12",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    expect(
      validatePendingReservationInput(
        {
          unitId: validUnitId,
          guestName: "Carlos",
          guestPhone: "573112223344",
          adults: 1.5,
          children: 0,
          checkIn: "2026-05-10",
          checkOut: "2026-05-12",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    // Fecha pasada en América/Bogotá rechazada
    expect(
      validatePendingReservationInput(
        {
          unitId: validUnitId,
          guestName: "Carlos",
          guestPhone: "573112223344",
          adults: 2,
          children: 0,
          checkIn: "2026-05-08",
          checkOut: "2026-05-10",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    // Precio acordado negativo rechazado
    expect(
      validatePendingReservationInput(
        {
          unitId: validUnitId,
          guestName: "Carlos",
          guestPhone: "573112223344",
          adults: 2,
          children: 0,
          checkIn: "2026-05-10",
          checkOut: "2026-05-12",
          agreedPrice: -50000,
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    // Email inválido rechazado
    expect(
      validatePendingReservationInput(
        {
          unitId: validUnitId,
          guestName: "Carlos",
          guestPhone: "573112223344",
          guestEmail: "no-es-email",
          adults: 2,
          children: 0,
          checkIn: "2026-05-10",
          checkOut: "2026-05-12",
          now,
        },
      "America/Bogota"
    ).valid
  ).toBe(false);
  });

  it("valida entradas de confirmación, cancelación y reprogramación (Bloque 3B)", () => {
    expect(
      validateConfirmReservationInput({
        reservationId: "invalido",
      }).valid
    ).toBe(false);

    expect(
      validateConfirmReservationInput({
        reservationId: validUnitId,
        agreedPrice: "-50",
      }).valid
    ).toBe(false);

    expect(
      validateConfirmReservationInput({
        reservationId: validUnitId,
        agreedPrice: "350000",
        notes: "  Confirmada por WhatsApp  ",
      })
    ).toEqual({
      valid: true,
      reservationId: validUnitId,
      hasAgreedPrice: true,
      agreedPrice: "350000.00",
      hasNotes: true,
      notes: "Confirmada por WhatsApp",
    });

    expect(
      validateCancelReservationInput({
        reservationId: validUnitId,
        reason: "  Solicitud del huésped  ",
      })
    ).toEqual({
      valid: true,
      reservationId: validUnitId,
      reason: "Solicitud del huésped",
    });

    expect(
      validateRescheduleReservationInput(
        {
          reservationId: validUnitId,
          checkIn: "2026-05-12",
          checkOut: "2026-05-15",
          now,
        },
        "America/Bogota"
      )
    ).toEqual({
      valid: true,
      reservationId: validUnitId,
      checkIn: "2026-05-12",
      checkOut: "2026-05-15",
      nights: 3,
      hasAgreedPrice: false,
      agreedPrice: null,
    });

    // Rechaza reprogramación con fechas pasadas o salida <= entrada
    expect(
      validateRescheduleReservationInput(
        {
          reservationId: validUnitId,
          checkIn: "2026-05-08",
          checkOut: "2026-05-10",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);
  });

  it("valida edición completa de reservas (Bloque 5C-1)", () => {
    expect(
      validateUpdateReservationInput(
        {
          reservationId: "invalido",
          unitId: validUnitId,
          guestName: "María Gómez",
          guestPhone: "3105551234",
          adults: 2,
          checkIn: "2026-05-12",
          checkOut: "2026-05-14",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    const valid = validateUpdateReservationInput(
      {
        reservationId: validUnitId,
        unitId: validUnitId,
        guestName: "María Gómez",
        guestPhone: "+57 310 555 1234",
        adults: 2,
        children: 1,
        checkIn: "2026-05-12",
        checkOut: "2026-05-15",
        agreedPrice: "420000",
        notes: "Editada",
        now,
      },
      "America/Bogota"
    );

    expect(valid.valid).toBe(true);
    if (valid.valid) {
      expect(valid.data.reservationId).toBe(validUnitId);
      expect(valid.data.nights).toBe(3);
      expect(valid.data.agreedPrice).toBe("420000.00");
    }
  });
});
