import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidatePathMock } = vi.hoisted(() => ({
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/modules/auth", () => ({
  requireAuthenticatedUser: vi.fn(async () => ({
    id: "user-1",
    email: "owner@example.com",
    name: "Owner",
  })),
}));

vi.mock("@/modules/organizations", () => ({
  requireActiveOwnerOrganization: vi.fn(async () => ({
    ok: true,
    organization: {
      organizationId: "org-1",
      organizationName: "Org 1",
      organizationSlug: "org-1",
      organizationStatus: "active",
      memberRole: "owner",
      planCode: "emprendedor",
      planName: "Emprendedor",
      maxUnits: 2,
      subscriptionStatus: "active",
    },
  })),
}));

vi.mock("@/modules/reservations/service", () => ({
  createPendingReservation: vi.fn(async () => ({ ok: true })),
  confirmReservation: vi.fn(async () => ({ ok: true })),
  cancelReservation: vi.fn(async () => ({ ok: true })),
  rescheduleConfirmedReservation: vi.fn(async () => ({ ok: true })),
  updateReservation: vi.fn(async () => ({ ok: true })),
}));

import {
  cancelReservationAction,
  confirmReservationAction,
  createPendingReservationAction,
  rescheduleConfirmedReservationAction,
  updateReservationAction,
} from "@/modules/reservations/actions";

describe("Server Actions de reservas (revalidación sin recursión)", () => {
  beforeEach(() => {
    revalidatePathMock.mockClear();
  });

  it("createPendingReservationAction revalida dashboard, reservas y calendario sin lanzar errores", async () => {
    const fd = new FormData();
    fd.set("unitId", "unit-1");
    fd.set("guestName", "María González");
    fd.set("guestPhone", "573101234567");
    fd.set("adults", "2");
    fd.set("checkIn", "2027-01-10");
    fd.set("checkOut", "2027-01-12");

    const res = await createPendingReservationAction(null, fd);
    expect(res).toEqual({
      success: "Reserva registrada en estado pendiente correctamente.",
    });
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard");
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard/reservas");
    expect(revalidatePathMock).toHaveBeenCalledWith("/dashboard/calendario");
  });

  it("confirmReservationAction, cancelReservationAction y rescheduleConfirmedReservationAction revalidan sin errores", async () => {
    const fd = new FormData();
    fd.set("reservationId", "res-1");
    fd.set("checkIn", "2027-01-15");
    fd.set("checkOut", "2027-01-17");

    expect(await confirmReservationAction(null, fd)).toEqual({
      success: "Reserva confirmada correctamente.",
    });
    expect(await cancelReservationAction(null, fd)).toEqual({
      success: "Reserva cancelada correctamente.",
    });
    expect(await rescheduleConfirmedReservationAction(null, fd)).toEqual({
      success: "Reserva reprogramada correctamente.",
    });
    expect(await updateReservationAction(null, fd)).toEqual({
      success: "Reserva actualizada correctamente.",
    });
    expect(revalidatePathMock).toHaveBeenCalledTimes(12);
  });
});
