import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  buildMondayFirstMonthGrid,
  buildMonthDays,
  countOccupiedNightsInMonth,
  parseCalendarMonthParam,
  resolveDayCellState,
  resolveDayOccupancySegments,
  type ActiveOccupancyWindow,
} from "@/modules/availability";
import { AdminCalendarView } from "@/app/(dashboard)/dashboard/calendario/admin-calendar-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

describe("Calendario administrativo visual estilo Google Calendar (Bloque 5A)", () => {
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

  it("construye grilla mensual de Lunes a Domingo con múltiplos de 7", () => {
    // 2031-01-01 es miércoles -> 2 celdas vacías (Lun, Mar) antes del día 1
    const slots = buildMondayFirstMonthGrid(2031, 1, "2031-01-10");
    expect(slots.length % 7).toBe(0);
    expect(slots[0]?.day).toBeNull();
    expect(slots[1]?.day).toBeNull();
    expect(slots[2]?.day?.date).toBe("2031-01-01");
    expect(slots[2]?.day?.weekdayShort).toBe("Mié");
  });

  it("modela [check_in, check_out), fechas consecutivas y bloqueos manuales en segmentos diarios", () => {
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

    expect(resolveDayOccupancySegments("2031-01-09", occupancies)).toEqual([]);

    const day10Segments = resolveDayOccupancySegments("2031-01-10", occupancies);
    expect(day10Segments).toHaveLength(1);
    expect(day10Segments[0]?.role).toBe("checkin");
    expect(day10Segments[0]?.occupancyType).toBe("reservation");

    const day11Segments = resolveDayOccupancySegments("2031-01-11", occupancies);
    expect(day11Segments).toHaveLength(1);
    expect(day11Segments[0]?.role).toBe("stay");

    // Día 12: salida de occ-res-1 y entrada consecutiva de occ-res-2 el mismo día
    const day12Segments = resolveDayOccupancySegments("2031-01-12", occupancies);
    expect(day12Segments).toHaveLength(2);
    expect(day12Segments[0]?.role).toBe("checkout");
    expect(day12Segments[0]?.occupancyId).toBe("occ-res-1");
    expect(day12Segments[1]?.role).toBe("checkin");
    expect(day12Segments[1]?.occupancyId).toBe("occ-res-2");

    const day12State = resolveDayCellState("2031-01-12", occupancies);
    expect(day12State.isTurnover).toBe(true);

    // Día 14: salida únicamente
    const day14Segments = resolveDayOccupancySegments("2031-01-14", occupancies);
    expect(day14Segments).toHaveLength(1);
    expect(day14Segments[0]?.role).toBe("checkout");

    // Día 15: bloqueo manual
    const day15Segments = resolveDayOccupancySegments("2031-01-15", occupancies);
    expect(day15Segments).toHaveLength(1);
    expect(day15Segments[0]?.occupancyType).toBe("manual_block");
    expect(day15Segments[0]?.role).toBe("checkin");

    const days = buildMonthDays(2031, 1, "2031-01-10");
    expect(countOccupiedNightsInMonth(days, occupancies)).toEqual({
      reservedNights: 4,
      blockedNights: 2,
    });
  });

  it("renderiza AdminCalendarView con 7 columnas Lun-Dom, selector de unidad, barras verdes/naranjas y sin formularios ni PII", () => {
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
        selectedUnitId: "u1",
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

    expect(html).toContain("Enero 2031");
    expect(html).toContain("Lunes");
    expect(html).toContain("Domingo");
    expect(html).toContain("calendar-unit-select");
    expect(html).toContain("Cabaña Roble");
    expect(html).toContain("Cabaña Pino");
    expect(html).toContain("bg-emerald-600");
    expect(html).toContain("bg-orange-500");
    expect(html).toContain("Entrada · Reserva");
    expect(html).toContain("Salida · Reserva");
    expect(html).toContain("Inicio bloqueo");
    expect(html).toContain("/dashboard/calendario?month=2030-12&amp;unit=u1");
    expect(html).toContain("/dashboard/calendario?month=2031-02&amp;unit=u1");
    expect(html).not.toContain("<form");
  });
});
