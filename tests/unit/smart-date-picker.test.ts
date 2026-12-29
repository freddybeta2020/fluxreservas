import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  getFirstOccupiedDateAfterCheckIn,
  hasRangeOccupancyConflict,
  isDateOccupiedForCheckIn,
  isDayDisabledForPicker,
} from "@/modules/availability/calendar";
import type { ActiveOccupancyWindow } from "@/modules/availability/service";
import { SmartDateRangePicker } from "@/app/(dashboard)/dashboard/reservas/smart-date-range-picker";

describe("Selector visual inteligente de fechas (Bloque 5C-2)", () => {
  const occupancies: ActiveOccupancyWindow[] = [
    {
      id: "occ-1",
      unitId: "u1",
      occupancyType: "reservation",
      startDate: "2027-01-10",
      endDate: "2027-01-12",
    },
    {
      id: "occ-2",
      unitId: "u1",
      occupancyType: "manual_block",
      startDate: "2027-01-15",
      endDate: "2027-01-17",
    },
  ];

  it("permite entrada el día de salida [10, 12) y bloquea noches ocupadas en modo estricto", () => {
    expect(isDateOccupiedForCheckIn("2027-01-10", occupancies)).toBe(true);
    expect(isDateOccupiedForCheckIn("2027-01-11", occupancies)).toBe(true);
    // Día 12 es salida de occ-1 -> disponible para nueva entrada
    expect(isDateOccupiedForCheckIn("2027-01-12", occupancies)).toBe(false);

    expect(
      isDayDisabledForPicker({
        dayIso: "2027-01-09",
        todayIso: "2027-01-10",
        occupancies,
        selectedCheckIn: "",
        selectingPhase: "checkIn",
        strictAvailability: true,
      })
    ).toBe(true); // pasada

    expect(
      isDayDisabledForPicker({
        dayIso: "2027-01-12",
        todayIso: "2027-01-05",
        occupancies,
        selectedCheckIn: "",
        selectingPhase: "checkIn",
        strictAvailability: true,
      })
    ).toBe(false); // salida previa habilitada

    // Si elige checkIn = 2027-01-12, la salida máxima permitida es 2027-01-15 (inicio del bloqueo)
    expect(getFirstOccupiedDateAfterCheckIn("2027-01-12", occupancies)).toBe(
      "2027-01-15"
    );
    expect(
      isDayDisabledForPicker({
        dayIso: "2027-01-15",
        todayIso: "2027-01-05",
        occupancies,
        selectedCheckIn: "2027-01-12",
        selectingPhase: "checkOut",
        strictAvailability: true,
      })
    ).toBe(false); // salida el 15 ([12, 15)) no se solapa con [15, 17)

    expect(
      isDayDisabledForPicker({
        dayIso: "2027-01-16",
        todayIso: "2027-01-05",
        occupancies,
        selectedCheckIn: "2027-01-12",
        selectingPhase: "checkOut",
        strictAvailability: true,
      })
    ).toBe(true); // salida el 16 cruzaría el bloqueo [15, 17)
  });

  it("detecta conflictos [checkIn, checkOut) y renderiza advertencias en SmartDateRangePicker", () => {
    expect(
      hasRangeOccupancyConflict("2027-01-12", "2027-01-15", occupancies)
    ).toBe(false);
    expect(
      hasRangeOccupancyConflict("2027-01-12", "2027-01-16", occupancies)
    ).toBe(true);

    const html = renderToStaticMarkup(
      createElement(SmartDateRangePicker, {
        todayIso: "2027-01-05",
        checkIn: "2027-01-10",
        checkOut: "2027-01-13",
        occupancies,
        strictAvailability: true,
        onChangeDates: () => {},
      })
    );

    expect(html).toContain("Enero 2027");
    expect(html).toContain("Reservado");
    expect(html).toContain("Bloqueo manual");
    expect(html).toContain("Salida previa");
    expect(html).toContain(
      "Las fechas seleccionadas se solapan con una reserva confirmada o bloqueo activo."
    );
  });
});
