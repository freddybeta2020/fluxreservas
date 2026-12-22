import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  buildMonthDays,
  countOccupiedNightsInMonth,
  parseCalendarMonthParam,
  resolveDayCellState,
  type ActiveOccupancyWindow,
} from "@/modules/availability";
import { AdminCalendarView } from "@/app/(dashboard)/dashboard/calendario/admin-calendar-view";

describe("Calendario administrativo visual (Bloque 5A)", () => {
  it("resuelve correctamente navegación por meses y años bisiestos", () => {
    const dec = parseCalendarMonthParam("2026-12", "2026-12-22");
    expect(dec.monthKey).toBe("2026-12");
    expect(dec.prevMonthKey).toBe("2026-11");
    expect(dec.nextMonthKey).toBe("2027-01");
    expect(dec.rangeStart).toBe("2026-12-01");
    expect(dec.rangeEnd).toBe("2027-01-01");
    expect(dec.daysInMonth).toBe(31);

    const febLeap = parseCalendarMonthParam("2028-02", "2026-12-22");
    expect(febLeap.daysInMonth).toBe(29);
    expect(febLeap.prevMonthKey).toBe("2028-01");
    expect(febLeap.nextMonthKey).toBe("2028-03");

    const fallback = parseCalendarMonthParam("invalido", "2026-05-15");
    expect(fallback.monthKey).toBe("2026-05");
  });

  it("modela [check_in, check_out), fechas consecutivas y bloqueos manuales sin ambigüedad", () => {
    const occupancies: ActiveOccupancyWindow[] = [
      {
        id: "occ-res-1",
        unitId: "unit-1",
        occupancyType: "reservation",
        startDate: "2031-01-10",
        endDate: "2031-01-12",
      },
      {
        id: "occ-res-2",
        unitId: "unit-1",
        occupancyType: "reservation",
        startDate: "2031-01-12",
        endDate: "2031-01-14",
      },
      {
        id: "occ-blk-1",
        unitId: "unit-1",
        occupancyType: "manual_block",
        startDate: "2031-01-15",
        endDate: "2031-01-17",
      },
    ];

    const day09 = resolveDayCellState("2031-01-09", occupancies);
    expect(day09.morning).toBe("available");
    expect(day09.night).toBe("available");

    const day10 = resolveDayCellState("2031-01-10", occupancies);
    expect(day10.morning).toBe("available");
    expect(day10.night).toBe("reservation");
    expect(day10.isCheckIn).toBe(true);
    expect(day10.isTurnover).toBe(false);

    const day11 = resolveDayCellState("2031-01-11", occupancies);
    expect(day11.morning).toBe("reservation");
    expect(day11.night).toBe("reservation");
    expect(day11.isTurnover).toBe(false);

    // Día 12: salida de occ-res-1 y entrada consecutiva de occ-res-2
    const day12 = resolveDayCellState("2031-01-12", occupancies);
    expect(day12.morning).toBe("reservation");
    expect(day12.night).toBe("reservation");
    expect(day12.isCheckIn).toBe(true);
    expect(day12.isCheckOut).toBe(true);
    expect(day12.isTurnover).toBe(true);

    // Día 14: salida de occ-res-2 y disponible para nueva entrada
    const day14 = resolveDayCellState("2031-01-14", occupancies);
    expect(day14.morning).toBe("reservation");
    expect(day14.night).toBe("available");
    expect(day14.isCheckOut).toBe(true);

    // Día 15: entrada de bloqueo manual
    const day15 = resolveDayCellState("2031-01-15", occupancies);
    expect(day15.morning).toBe("available");
    expect(day15.night).toBe("manual_block");
    expect(day15.isCheckIn).toBe(true);

    const days = buildMonthDays(2031, 1, "2031-01-10");
    expect(days.find((d) => d.date === "2031-01-10")?.isToday).toBe(true);
    expect(countOccupiedNightsInMonth(days, occupancies)).toEqual({
      reservedNights: 4,
      blockedNights: 2,
    });
  });

  it("renderiza AdminCalendarView con unidades ocupadas, sin ocupaciones, leyenda y sin formularios ni PII", () => {
    const monthInfo = parseCalendarMonthParam("2031-01", "2031-01-10");
    const html = renderToStaticMarkup(
      createElement(AdminCalendarView, {
        propertyName: "Villa Celina",
        timezone: "America/Bogota",
        todayIso: "2031-01-10",
        currentMonthKey: "2031-01",
        monthInfo,
        units: [
          { id: "u1", name: "Cabaña Roble", status: "active", capacity: 4 },
          { id: "u2", name: "Cabaña Pino", status: "active", capacity: 2 },
        ],
        occupanciesByUnit: {
          u1: [
            {
              id: "occ-1",
              unitId: "u1",
              occupancyType: "reservation",
              startDate: "2031-01-10",
              endDate: "2031-01-12",
            },
            {
              id: "occ-2",
              unitId: "u1",
              occupancyType: "manual_block",
              startDate: "2031-01-15",
              endDate: "2031-01-17",
            },
          ],
          u2: [],
        },
      })
    );

    expect(html).toContain("Calendario de disponibilidad");
    expect(html).toContain("Cabaña Roble");
    expect(html).toContain("Cabaña Pino");
    expect(html).toContain("Sin ocupaciones");
    expect(html).toContain("Reservado (confirmada)");
    expect(html).toContain("Bloqueo manual");
    expect(html).toContain("Fecha actual");
    expect(html).toContain("/dashboard/calendario?month=2030-12");
    expect(html).toContain("/dashboard/calendario?month=2031-02");
    expect(html).not.toContain("<form");
  });
});
