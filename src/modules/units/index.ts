/**
 * Módulo de Unidades.
 * Responsabilidad: gestión de unidades reservables, capacidad y tarifa base.
 */
export const UNITS_MODULE = "units" as const;

export {
  UNIT_STATUSES,
  validateUnitInput,
  type UnitInput,
  type UnitStatus,
  type UnitValidationResult,
  type ValidatedUnitInput,
} from "./validation";

export {
  archiveUnit,
  createUnit,
  listPropertyUnits,
  updateUnit,
  type ArchiveUnitResult,
  type UnitMutationResult,
  type UnitRecord,
} from "./service";

export {
  archiveUnitAction,
  createUnitAction,
  updateUnitAction,
  type UnitActionState,
} from "./actions";
