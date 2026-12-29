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
  validateUpdateReservationInput,
  type CancelReservationInput,
  type ConfirmReservationInput,
  type CreatePendingReservationInput,
  type PendingReservationValidationResult,
  type RescheduleReservationInput,
  type UpdateReservationInput,
  type UpdateReservationValidationResult,
  type ValidatedPendingReservationInput,
  type ValidatedUpdateReservationInput,
} from "./validation";

export {
  cancelReservation,
  confirmReservation,
  createPendingReservation,
  listOrganizationReservations,
  rescheduleConfirmedReservation,
  updateReservation,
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
  updateReservationAction,
  type ReservationActionState,
} from "./actions";
