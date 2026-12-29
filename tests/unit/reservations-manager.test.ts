import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReservationsManager } from "@/app/(dashboard)/dashboard/reservas/reservations-manager";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("Interfaz de gestión administrativa de reservas (Bloque 5B)", () => {
  const sampleUnits = [
    {
      id: "unit-1",
      name: "Cabaña Roble",
      status: "active" as const,
      capacity: 4,
      basePrice: "180000.00",
    },
  ];

  const sampleReservations = [
    {
      id: "res-1",
      organizationId: "org-1",
      unitId: "unit-1",
      unitName: "Cabaña Roble",
      guestName: "María González",
      guestEmail: "maria@ejemplo.com",
      guestPhone: "573101234567",
      adults: 2,
      children: 1,
      checkIn: "2027-01-10",
      checkOut: "2027-01-12",
      nights: 2,
      estimatedPrice: "360000.00",
      agreedPrice: "350000.00",
      currency: "COP",
      status: "pending" as const,
      notes: "Llega en la tarde",
      createdAt: new Date("2026-12-20T10:00:00Z"),
      updatedAt: new Date("2026-12-20T10:00:00Z"),
    },
    {
      id: "res-2",
      organizationId: "org-1",
      unitId: "unit-1",
      unitName: "Cabaña Roble",
      guestName: "Carlos Ruiz",
      guestEmail: null,
      guestPhone: "573112223344",
      adults: 2,
      children: 0,
      checkIn: "2027-01-12",
      checkOut: "2027-01-14",
      nights: 2,
      estimatedPrice: "360000.00",
      agreedPrice: null,
      currency: "COP",
      status: "confirmed" as const,
      notes: null,
      createdAt: new Date("2026-12-20T11:00:00Z"),
      updatedAt: new Date("2026-12-20T11:00:00Z"),
    },
  ];

  it("renderiza el listado de reservas con filtros, estados y acciones según estado", () => {
    const html = renderToStaticMarkup(
      createElement(ReservationsManager, {
        propertyName: "Villa Celina",
        timezone: "America/Bogota",
        todayIso: "2026-12-22",
        canEdit: true,
        subscriptionWarning: null,
        units: sampleUnits,
        reservations: sampleReservations,
      })
    );

    expect(html).toContain("Reservas");
    expect(html).toContain("+ Nueva reserva");
    expect(html).toContain("María González");
    expect(html).toContain("Carlos Ruiz");
    expect(html).toContain("Cabaña Roble");
    expect(html).toContain("Pendiente");
    expect(html).toContain("Confirmada");
    expect(html).toContain("Confirmar");
    expect(html).toContain("Editar");
    expect(html).toContain("Reprogramar");
    expect(html).toContain("Cancelar");
    expect(html).toContain("filter-status");
    expect(html).toContain("filter-unit");
    expect(html).toContain("filter-date");
  });

  it("preselecciona unidad y fechas en el formulario + Nueva reserva cuando viene desde el calendario", () => {
    const html = renderToStaticMarkup(
      createElement(ReservationsManager, {
        propertyName: "Villa Celina",
        timezone: "America/Bogota",
        todayIso: "2026-12-22",
        canEdit: true,
        subscriptionWarning: null,
        units: sampleUnits,
        reservations: [],
        initialCreateDraft: {
          open: true,
          unitId: "unit-1",
          checkIn: "2027-01-15",
          checkOut: "2027-01-18",
        },
      })
    );

    expect(html).toContain("Registrar reserva manual (pendiente)");
    expect(html).toContain("2027-01-15");
    expect(html).toContain("2027-01-18");
    expect(html).toContain("3 noches");
    expect(html).toContain('data-hydrated="false"');
    expect(html).toContain("Preparando...");
  });
});
