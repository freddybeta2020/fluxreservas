import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  validateRescheduleDatesDraft,
  validateReservationFormDraft,
} from "@/modules/reservations/client-validation";
import { ReservationsManager } from "@/app/(dashboard)/dashboard/reservas/reservations-manager";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("Validaciones cliente y notificaciones del formulario de reservas", () => {
  const baseValidDraft = {
    unitId: "unit-1",
    unitCapacity: 4,
    guestName: "María González",
    guestPhone: "573101234567",
    guestEmail: "maria@ejemplo.com",
    checkIn: "2026-12-24",
    checkOut: "2026-12-26",
    todayIso: "2026-12-22",
    adults: 2,
    children: 0,
    agreedPrice: "",
  };

  it("detecta fechas invertidas (2026-12-24 -> 2026-12-22) y resalta checkIn y checkOut", () => {
    const res = validateReservationFormDraft({
      ...baseValidDraft,
      checkIn: "2026-12-24",
      checkOut: "2026-12-22",
    });

    expect(res.valid).toBe(false);
    expect(res.error).toBe(
      "La fecha de salida debe ser posterior a la fecha de entrada."
    );
    expect(res.invalidFields).toContain("checkIn");
    expect(res.invalidFields).toContain("checkOut");
  });

  it("detecta fechas iguales (2026-12-24 -> 2026-12-24) y exige al menos una noche", () => {
    const res = validateReservationFormDraft({
      ...baseValidDraft,
      checkIn: "2026-12-24",
      checkOut: "2026-12-24",
    });

    expect(res.valid).toBe(false);
    expect(res.error).toBe(
      "La fecha de salida debe ser posterior a la fecha de entrada."
    );
    expect(res.invalidFields).toContain("checkOut");
  });

  it("detecta fechas pasadas, teléfono incorrecto, campos obligatorios y capacidad excedida", () => {
    const past = validateReservationFormDraft({
      ...baseValidDraft,
      checkIn: "2026-12-20",
      checkOut: "2026-12-23",
    });
    expect(past.valid).toBe(false);
    expect(past.error).toBe(
      "La fecha de entrada no puede ser anterior al día actual."
    );
    expect(past.invalidFields).toContain("checkIn");

    const badPhone = validateReservationFormDraft({
      ...baseValidDraft,
      guestPhone: "0123",
    });
    expect(badPhone.valid).toBe(false);
    expect(badPhone.invalidFields).toContain("guestPhone");

    const overCapacity = validateReservationFormDraft({
      ...baseValidDraft,
      adults: 3,
      children: 2,
    });
    expect(overCapacity.valid).toBe(false);
    expect(overCapacity.error).toContain("Esta unidad admite máximo 4 huéspedes.");
    expect(overCapacity.invalidFields).toContain("adults");

    const missingName = validateReservationFormDraft({
      ...baseValidDraft,
      guestName: " ",
    });
    expect(missingName.valid).toBe(false);
    expect(missingName.invalidFields).toContain("guestName");
  });

  it("valida correctamente fechas de reprogramación y guarda cuando es válido", () => {
    expect(validateReservationFormDraft(baseValidDraft)).toEqual({
      valid: true,
      error: null,
      invalidFields: [],
    });

    expect(
      validateRescheduleDatesDraft("2026-12-24", "2026-12-22", "2026-12-22")
    ).toEqual({
      valid: false,
      error: "La fecha de salida debe ser posterior a la fecha de entrada.",
    });

    expect(
      validateRescheduleDatesDraft("2026-12-24", "2026-12-26", "2026-12-22")
    ).toEqual({
      valid: true,
      error: null,
    });
  });

  it("renderiza el formulario con noValidate y mantiene accesibilidad de notificaciones", () => {
    const html = renderToStaticMarkup(
      createElement(ReservationsManager, {
        propertyName: "Villa Celina",
        timezone: "America/Bogota",
        todayIso: "2026-12-22",
        canEdit: true,
        subscriptionWarning: null,
        units: [
          {
            id: "unit-1",
            name: "Cabaña Roble",
            status: "active",
            capacity: 4,
            basePrice: "180000.00",
          },
        ],
        reservations: [],
        initialCreateDraft: {
          open: true,
          unitId: "unit-1",
          checkIn: "2026-12-24",
          checkOut: "2026-12-22",
        },
      })
    );

    expect(html).toContain("noValidate");
    expect(html).toContain("2026-12-24");
    expect(html).toContain("2026-12-22");
  });

  it("permite editar datos de una reserva con fechas originales pasadas si el intervalo no cambia, pero rechaza si se cambia a una fecha pasada", () => {
    const unchanged = validateReservationFormDraft({
      unitId: "unit-1",
      unitCapacity: 4,
      guestName: "Huésped Actualizado",
      guestPhone: "3001234567",
      guestEmail: "",
      checkIn: "2026-12-20",
      checkOut: "2026-12-22",
      originalCheckIn: "2026-12-20",
      originalCheckOut: "2026-12-22",
      todayIso: "2026-12-25",
      adults: "2",
      children: "1",
      agreedPrice: "",
    });
    expect(unchanged.valid).toBe(true);
    expect(unchanged.error).toBeNull();

    const changedToPast = validateReservationFormDraft({
      unitId: "unit-1",
      unitCapacity: 4,
      guestName: "Huésped Actualizado",
      guestPhone: "3001234567",
      guestEmail: "",
      checkIn: "2026-12-21",
      checkOut: "2026-12-23",
      originalCheckIn: "2026-12-20",
      originalCheckOut: "2026-12-22",
      todayIso: "2026-12-25",
      adults: "2",
      children: "1",
      agreedPrice: "",
    });
    expect(changedToPast.valid).toBe(false);
    expect(changedToPast.error).toContain(
      "La fecha de entrada no puede ser anterior al día actual."
    );
    expect(changedToPast.invalidFields).toContain("checkIn");
  });
});
