/**
 * Módulo de Reservas.
 * Responsabilidad: ciclo de vida de reservas, huéspedes y precios históricos.
 */
export const RESERVATIONS_MODULE = "reservations" as const;

export {
  MAX_RESERVATION_NOTES_LENGTH,
  calculateEstimatedPrice,
  normalizeGuestPhone,
  validatePendingReservationInput,
  type CreatePendingReservationInput,
  type PendingReservationValidationResult,
  type ValidatedPendingReservationInput,
} from "./validation";

export {
  createPendingReservation,
  type CreatePendingReservationResult,
  type ReservationRecord,
  type ReservationStatus,
} from "./service";

export {
  createPendingReservationAction,
  type ReservationActionState,
} from "./actions";
