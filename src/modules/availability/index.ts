/**
 * Módulo de Disponibilidad.
 * Responsabilidad: cálculo sobre UNIT_OCCUPANCY con intervalos [check_in, check_out) (DEC-013).
 */
export const AVAILABILITY_MODULE = "availability" as const;

export {
  checkUnitAvailability,
  listUnitActiveOccupancies,
  type ActiveOccupancyWindow,
  type CheckUnitAvailabilityInput,
  type CheckUnitAvailabilityResult,
  type ListUnitOccupanciesInput,
  type ListUnitOccupanciesResult,
  type OccupiedDateRange,
} from "./service";
