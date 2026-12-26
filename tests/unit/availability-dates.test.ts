import { describe, expect, it } from "vitest";
import {
  isPostgresExclusionViolation,
  validateManualBlockInput,
} from "@/modules/availability";
import {
  calculateNights,
  doHalfOpenRangesOverlap,
  getTodayInTimezone,
  isValidIsoDate,
  validateStayDateRange,
} from "@/shared/dates";

describe("Utilidades de fechas e intervalos [check_in, check_out) (DEC-013 / DEC-014)", () => {
  it("permite reservas consecutivas (salida = nueva entrada) y detecta solapamientos", () => {
    // Reserva A: 10 al 12 de enero; Reserva B: 12 al 14 de enero -> compatibles
    expect(
      doHalfOpenRangesOverlap(
        "2026-01-10",
        "2026-01-12",
        "2026-01-12",
        "2026-01-14"
      )
    ).toBe(false);

    // Reserva A: 10 al 12; Reserva B: 9 al 10 -> compatibles
    expect(
      doHalfOpenRangesOverlap(
        "2026-01-10",
        "2026-01-12",
        "2026-01-09",
        "2026-01-10"
      )
    ).toBe(false);

    // Solapamiento parcial: 10 al 12 vs 11 al 13
    expect(
      doHalfOpenRangesOverlap(
        "2026-01-10",
        "2026-01-12",
        "2026-01-11",
        "2026-01-13"
      )
    ).toBe(true);

    // Solapamiento idéntico: 10 al 12 vs 10 al 12
    expect(
      doHalfOpenRangesOverlap(
        "2026-01-10",
        "2026-01-12",
        "2026-01-10",
        "2026-01-12"
      )
    ).toBe(true);

    // Rango contenido: 10 al 15 vs 12 al 13
    expect(
      doHalfOpenRangesOverlap(
        "2026-01-10",
        "2026-01-15",
        "2026-01-12",
        "2026-01-13"
      )
    ).toBe(true);
  });

  it("rechaza fechas inválidas y formatos incorrectos", () => {
    expect(isValidIsoDate("2026-01-15")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true); // año bisiesto
    expect(isValidIsoDate("2026-02-29")).toBe(false); // 2026 no es bisiesto
    expect(isValidIsoDate("2026-04-31")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("15-01-2026")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);

    expect(() => calculateNights("2026-01-10", "2026-01-10")).toThrow();
    expect(() => calculateNights("2026-01-12", "2026-01-10")).toThrow();
  });

  it("calcula noches exactamente en años bisiestos, cambios de mes y cambios de año", () => {
    expect(calculateNights("2024-02-28", "2024-03-01")).toBe(2);
    expect(calculateNights("2026-02-28", "2026-03-01")).toBe(1);
    expect(calculateNights("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("resuelve correctamente la fecha actual según la zona horaria IANA", () => {
    // 2026-05-10 02:30 UTC es 2026-05-09 21:30 en America/Bogota (UTC-5)
    const utcMidnightCross = new Date("2026-05-10T02:30:00.000Z");

    expect(getTodayInTimezone("UTC", utcMidnightCross)).toBe("2026-05-10");
    expect(getTodayInTimezone("America/Bogota", utcMidnightCross)).toBe(
      "2026-05-09"
    );
    expect(() => getTodayInTimezone("Invalid/Zone_XYZ", utcMidnightCross)).toThrow();
  });

  it("valida fechas pasadas y allowSameDayBooking usando la zona horaria del alojamiento", () => {
    const now = new Date("2026-05-10T02:30:00.000Z"); // hoy en Bogota = 2026-05-09

    // Entrada anterior a hoy en Bogotá -> rechazada
    expect(
      validateStayDateRange({
        checkIn: "2026-05-08",
        checkOut: "2026-05-10",
        timezone: "America/Bogota",
        allowSameDayBooking: true,
        now,
      }).valid
    ).toBe(false);

    // Entrada igual a hoy en Bogotá con allowSameDayBooking: false -> rechazada
    expect(
      validateStayDateRange({
        checkIn: "2026-05-09",
        checkOut: "2026-05-11",
        timezone: "America/Bogota",
        allowSameDayBooking: false,
        now,
      }).valid
    ).toBe(false);

    // Entrada igual a hoy en Bogotá con allowSameDayBooking: true -> permitida
    const sameDayOk = validateStayDateRange({
      checkIn: "2026-05-09",
      checkOut: "2026-05-11",
      timezone: "America/Bogota",
      allowSameDayBooking: true,
      now,
    });
    expect(sameDayOk).toEqual({
      valid: true,
      checkIn: "2026-05-09",
      checkOut: "2026-05-11",
      nights: 2,
      today: "2026-05-09",
    });
  });

  it("valida entrada de bloqueos manuales y detección de error PostgreSQL 23P01", () => {
    const unitId = "550e8400-e29b-41d4-a716-446655440000";
    const now = new Date("2026-05-10T02:30:00.000Z"); // hoy en Bogota = 2026-05-09

    const valid = validateManualBlockInput(
      {
        unitId,
        startDate: "2026-05-09",
        endDate: "2026-05-11",
        reason: "  Mantenimiento eléctrico  ",
        now,
      },
      "America/Bogota"
    );

    expect(valid).toEqual({
      valid: true,
      data: {
        unitId,
        startDate: "2026-05-09",
        endDate: "2026-05-11",
        reason: "Mantenimiento eléctrico",
        nights: 2,
      },
    });

    expect(
      validateManualBlockInput(
        {
          unitId: "invalid-uuid",
          startDate: "2026-05-10",
          endDate: "2026-05-12",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    expect(
      validateManualBlockInput(
        {
          unitId,
          startDate: "2026-05-08",
          endDate: "2026-05-10",
          now,
        },
        "America/Bogota"
      ).valid
    ).toBe(false);

    expect(isPostgresExclusionViolation({ code: "23P01" })).toBe(true);
    expect(
      isPostgresExclusionViolation({ cause: { code: "23P01" } })
    ).toBe(true);
    expect(isPostgresExclusionViolation({ code: "23505" })).toBe(false);
  });
});
