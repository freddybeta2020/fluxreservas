/**
 * Módulo de Reservas.
 * Responsabilidad: ciclo de vida de reservas, huéspedes y precios históricos.
 */
export const RESERVATIONS_MODULE = "reservations" as const;

export {
  MAX_CANCELLATION_REASON_LENGTH,
  MAX_RESERVATION_NOTES_LENGTH,
  calculateEstimatedPrice,
  normalizeGuestPhone,
  parseOptionalPrice,
  validateCancelReservationInput,
  validateConfirmReservationInput,
  validatePendingReservationInput,
  validateRescheduleReservationInput,
  type CancelReservationInput,
  type ConfirmReservationInput,
  type CreatePendingReservationInput,
  type PendingReservationValidationResult,
  type RescheduleReservationInput,
  type ValidatedPendingReservationInput,
} from "./validation";

export {
  cancelReservation,
  confirmReservation,
  createPendingReservation,
  listOrganizationReservations,
  rescheduleConfirmedReservation,
  type CancelReservationResult,
  type CreatePendingReservationResult,
  type ListReservationsFilters,
  type ReservationListItem,
  type ReservationMutationResult,
  type ReservationRecord,
  type ReservationStatus,
} from "./service";

export {
  cancelReservationAction,
  confirmReservationAction,
  createPendingReservationAction,
  rescheduleConfirmedReservationAction,
  type ReservationActionState,
} from "./actions";
