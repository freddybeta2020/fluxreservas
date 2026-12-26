/**
 * Módulo de Disponibilidad.
 * Responsabilidad: cálculo sobre UNIT_OCCUPANCY con intervalos [check_in, check_out) y bloqueos manuales (DEC-013).
 */
export const AVAILABILITY_MODULE = "availability" as const;

export {
  MAX_MANUAL_BLOCK_REASON_LENGTH,
  isPostgresExclusionViolation,
  validateManualBlockInput,
  type ManualBlockInput,
  type ManualBlockValidationResult,
} from "./validation";

export {
  checkUnitAvailability,
  createManualBlock,
  listOrganizationActiveManualBlocks,
  listUnitActiveOccupancies,
  releaseManualBlock,
  type ActiveManualBlockListItem,
  type ActiveOccupancyWindow,
  type CheckUnitAvailabilityInput,
  type CheckUnitAvailabilityResult,
  type CreateManualBlockResult,
  type ListUnitOccupanciesInput,
  type ListUnitOccupanciesResult,
  type ManualBlockRecord,
  type OccupiedDateRange,
  type ReleaseManualBlockResult,
} from "./service";

export {
  createManualBlockAction,
  getUnitOccupanciesAction,
  releaseManualBlockAction,
  type AvailabilityActionState,
} from "./actions";

export {
  buildMondayFirstMonthGrid,
  buildMonthDays,
  countOccupiedNightsInMonth,
  getFirstOccupiedDateAfterCheckIn,
  hasRangeOccupancyConflict,
  isDateOccupiedForCheckIn,
  isDayDisabledForPicker,
  parseCalendarMonthParam,
  resolveDayCellState,
  resolveDayOccupancySegments,
  type CalendarDayCellState,
  type CalendarDayInfo,
  type CalendarDayOccupancySegment,
  type CalendarEventRole,
  type CalendarGridSlot,
  type CalendarMonthInfo,
  type DayHalfStatus,
} from "./calendar";
