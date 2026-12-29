"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getUnitOccupanciesAction } from "@/modules/availability/actions";
import type { ActiveOccupancyWindow } from "@/modules/availability/service";
import {
  cancelReservationAction,
  confirmReservationAction,
  createPendingReservationAction,
  rescheduleConfirmedReservationAction,
  updateReservationAction,
  type ReservationActionState,
} from "@/modules/reservations/actions";
import {
  evaluateGuestCapacity,
  sanitizeGuestCountInput,
  validateRescheduleDatesDraft,
  validateReservationFormDraft,
  type ReservationFieldName,
} from "@/modules/reservations/client-validation";
import type {
  ReservationListItem,
  ReservationStatus,
} from "@/modules/reservations/service";
import { SmartDateRangePicker } from "./smart-date-range-picker";

export interface ReservationUnitOption {
  id: string;
  name: string;
  status: "active" | "inactive" | "maintenance";
  capacity: number;
  basePrice: string | null;
}

interface ReservationsManagerProps {
  propertyName: string;
  timezone: string;
  todayIso: string;
  canEdit: boolean;
  subscriptionWarning: string | null;
  units: readonly ReservationUnitOption[];
  reservations: readonly ReservationListItem[];
  initialOccupanciesByUnit?: Record<string, ActiveOccupancyWindow[]>;
  initialCreateDraft?: {
    open: boolean;
    unitId?: string;
    checkIn?: string;
    checkOut?: string;
  };
}

function formatCop(value: string | number | null): string {
  if (value === null || value === "") return "—";
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(num);
}

function computePreviewNights(checkIn: string, checkOut: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
    return 0;
  }
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }
  return Math.round((end - start) / 86_400_000);
}

function getStatusBadge(status: ReservationStatus) {
  switch (status) {
    case "confirmed":
      return {
        label: "Confirmada",
        className: "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200",
      };
    case "cancelled":
      return {
        label: "Cancelada",
        className: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200",
      };
    default:
      return {
        label: "Pendiente",
        className: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200",
      };
  }
}

type ActiveRowPanel =
  | { kind: "details"; reservationId: string }
  | { kind: "edit"; reservationId: string }
  | { kind: "confirm"; reservationId: string }
  | { kind: "reschedule"; reservationId: string }
  | { kind: "cancel"; reservationId: string }
  | null;

function addOneYearIso(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC((y ?? 2026) + 1, (m ?? 1) - 1, d ?? 1))
    .toISOString()
    .slice(0, 10);
}

export function ReservationsManager({
  propertyName,
  timezone,
  todayIso,
  canEdit,
  subscriptionWarning,
  units,
  reservations,
  initialOccupanciesByUnit = {},
  initialCreateDraft,
}: ReservationsManagerProps) {
  const router = useRouter();
  const isHydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const activeUnits = useMemo(
    () => units.filter((u) => u.status === "active"),
    [units]
  );

  // Filtros
  const [statusFilter, setStatusFilter] = useState<"all" | ReservationStatus>("all");
  const [unitFilter, setUnitFilter] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("");

  // Modal / panel de nueva reserva
  const [showCreateForm, setShowCreateForm] = useState<boolean>(
    Boolean(initialCreateDraft?.open)
  );
  const [draftUnitId, setDraftUnitId] = useState<string>(
    initialCreateDraft?.unitId && activeUnits.some((u) => u.id === initialCreateDraft.unitId)
      ? initialCreateDraft.unitId
      : (activeUnits[0]?.id ?? "")
  );
  const [draftCheckIn, setDraftCheckIn] = useState<string>(
    initialCreateDraft?.checkIn ?? todayIso
  );
  const [draftCheckOut, setDraftCheckOut] = useState<string>(
    initialCreateDraft?.checkOut ?? ""
  );
  const [draftAdults, setDraftAdults] = useState<string>("2");
  const [draftChildren, setDraftChildren] = useState<string>("0");
  const [draftGuestName, setDraftGuestName] = useState<string>("");
  const [draftGuestPhone, setDraftGuestPhone] = useState<string>("");
  const [draftGuestEmail, setDraftGuestEmail] = useState<string>("");
  const [draftAgreedPrice, setDraftAgreedPrice] = useState<string>("");
  const [draftNotes, setDraftNotes] = useState<string>("");
  const [confirmDiscardCreate, setConfirmDiscardCreate] = useState<boolean>(false);

  // Panel activo por fila (detalles / confirmar / reprogramar / cancelar)
  const [activePanel, setActivePanel] = useState<ActiveRowPanel>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [invalidFields, setInvalidFields] = useState<ReservationFieldName[]>([]);
  const [rescheduleClientError, setRescheduleClientError] = useState<
    string | null
  >(null);

  // Disponibilidad en caché por unidad para SmartDateRangePicker
  const [occupanciesMap, setOccupanciesMap] = useState<
    Record<string, ActiveOccupancyWindow[]>
  >(initialOccupanciesByUnit);
  const [loadingOccupancies, setLoadingOccupancies] = useState<boolean>(false);

  // Estado controlado del formulario de edición completa (Bloque 5C-2)
  const [editUnitId, setEditUnitId] = useState<string>("");
  const [editGuestName, setEditGuestName] = useState<string>("");
  const [editGuestPhone, setEditGuestPhone] = useState<string>("");
  const [editGuestEmail, setEditGuestEmail] = useState<string>("");
  const [editAdults, setEditAdults] = useState<string>("1");
  const [editChildren, setEditChildren] = useState<string>("0");
  const [editCheckIn, setEditCheckIn] = useState<string>("");
  const [editCheckOut, setEditCheckOut] = useState<string>("");
  const [editAgreedPrice, setEditAgreedPrice] = useState<string>("");
  const [editNotes, setEditNotes] = useState<string>("");
  const [editClientError, setEditClientError] = useState<string | null>(null);
  const [editInvalidFields, setEditInvalidFields] = useState<
    ReservationFieldName[]
  >([]);
  const [editOccupancies, setEditOccupancies] = useState<
    ActiveOccupancyWindow[]
  >([]);
  const [confirmDiscardEdit, setConfirmDiscardEdit] = useState<boolean>(false);
  const [dismissedCreateServerError, setDismissedCreateServerError] =
    useState<boolean>(false);
  const [dismissedUpdateServerError, setDismissedUpdateServerError] =
    useState<boolean>(false);

  const fetchOccupanciesForUnit = async (
    unitId: string,
    excludeReservationId?: string
  ) => {
    if (!unitId) return;
    setLoadingOccupancies(true);
    try {
      const res = await getUnitOccupanciesAction({
        unitId,
        rangeStart: todayIso,
        rangeEnd: addOneYearIso(todayIso),
        excludeReservationId,
      });
      if (res.ok) {
        if (excludeReservationId) {
          setEditOccupancies(res.occupancies);
        } else {
          setOccupanciesMap((prev) => ({
            ...prev,
            [unitId]: res.occupancies,
          }));
        }
      }
    } finally {
      setLoadingOccupancies(false);
    }
  };

  const openEditPanel = (res: ReservationListItem) => {
    if (activePanel?.kind === "edit" && activePanel.reservationId === res.id) {
      setActivePanel(null);
      return;
    }
    setActivePanel({ kind: "edit", reservationId: res.id });
    setEditUnitId(res.unitId);
    setEditGuestName(res.guestName);
    setEditGuestPhone(res.guestPhone);
    setEditGuestEmail(res.guestEmail ?? "");
    setEditAdults(String(res.adults));
    setEditChildren(String(res.children));
    setEditCheckIn(res.checkIn);
    setEditCheckOut(res.checkOut);
    setEditAgreedPrice(res.agreedPrice ?? "");
    setEditNotes(res.notes ?? "");
    setEditClientError(null);
    setEditInvalidFields([]);
    setConfirmDiscardEdit(false);
    setDismissedUpdateServerError(false);
    setEditOccupancies(occupanciesMap[res.unitId] ?? []);
    void fetchOccupanciesForUnit(
      res.unitId,
      res.status === "confirmed" ? res.id : undefined
    );
  };

  // Server Actions con manejo seguro de errores inesperados
  const [createState, createAction, isCreating] = useActionState<
    ReservationActionState,
    FormData
  >(async (prevState, formData) => {
    try {
      setDismissedCreateServerError(false);
      const next = await createPendingReservationAction(prevState, formData);
      if (next?.success) {
        setShowCreateForm(false);
        setConfirmDiscardCreate(false);
        setClientError(null);
        setInvalidFields([]);
        setDraftAdults("2");
        setDraftChildren("0");
        setDraftGuestName("");
        setDraftGuestPhone("");
        setDraftGuestEmail("");
        setDraftAgreedPrice("");
        setDraftNotes("");
        router.refresh();
      }
      return next;
    } catch {
      return {
        error:
          "Ocurrió un error inesperado al guardar la reserva. Tus datos se conservaron; intenta nuevamente.",
      };
    }
  }, null);

  const [confirmState, confirmAction, isConfirming] = useActionState<
    ReservationActionState,
    FormData
  >(async (prevState, formData) => {
    try {
      const next = await confirmReservationAction(prevState, formData);
      if (next?.success) {
        setActivePanel(null);
        router.refresh();
      }
      return next;
    } catch {
      return {
        error:
          "Ocurrió un error inesperado al confirmar la reserva. Intenta nuevamente.",
      };
    }
  }, null);

  const [cancelState, cancelAction, isCancelling] = useActionState<
    ReservationActionState,
    FormData
  >(async (prevState, formData) => {
    try {
      const next = await cancelReservationAction(prevState, formData);
      if (next?.success) {
        setActivePanel(null);
        router.refresh();
      }
      return next;
    } catch {
      return {
        error:
          "Ocurrió un error inesperado al cancelar la reserva. Intenta nuevamente.",
      };
    }
  }, null);

  const [rescheduleState, rescheduleAction, isRescheduling] = useActionState<
    ReservationActionState,
    FormData
  >(async (prevState, formData) => {
    try {
      const next = await rescheduleConfirmedReservationAction(
        prevState,
        formData
      );
      if (next?.success) {
        setActivePanel(null);
        setRescheduleClientError(null);
        router.refresh();
      }
      return next;
    } catch {
      return {
        error:
          "Ocurrió un error inesperado al reprogramar la reserva. Intenta nuevamente.",
      };
    }
  }, null);

  const [updateState, updateAction, isUpdating] = useActionState<
    ReservationActionState,
    FormData
  >(async (prevState, formData) => {
    try {
      setDismissedUpdateServerError(false);
      const next = await updateReservationAction(prevState, formData);
      if (next?.success) {
        setActivePanel(null);
        setConfirmDiscardEdit(false);
        setEditClientError(null);
        setEditInvalidFields([]);
        router.refresh();
      }
      return next;
    } catch {
      return {
        error:
          "Ocurrió un error inesperado al actualizar la reserva. Tus cambios se conservaron; intenta nuevamente.",
      };
    }
  }, null);

  const filteredReservations = useMemo(() => {
    return reservations.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (unitFilter !== "all" && item.unitId !== unitFilter) return false;
      if (
        dateFilter &&
        !(item.checkIn <= dateFilter && item.checkOut > dateFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [reservations, statusFilter, unitFilter, dateFilter]);

  const selectedDraftUnit = activeUnits.find((u) => u.id === draftUnitId);
  const previewNights = computePreviewNights(draftCheckIn, draftCheckOut);
  const previewEstimated =
    selectedDraftUnit?.basePrice && previewNights > 0
      ? Number(selectedDraftUnit.basePrice) * previewNights
      : 0;
  const draftGuestEval = evaluateGuestCapacity(
    draftAdults,
    draftChildren,
    selectedDraftUnit?.capacity
  );
  const draftExceedsCapacity = draftGuestEval.exceedsCapacity;
  const isAnyMutationPending =
    isCreating || isUpdating || isConfirming || isCancelling || isRescheduling;

  const hasUnsavedCreateChanges =
    draftGuestName.trim().length > 0 ||
    draftGuestPhone.trim().length > 0 ||
    draftGuestEmail.trim().length > 0 ||
    draftAgreedPrice.trim().length > 0 ||
    draftNotes.trim().length > 0 ||
    draftAdults !== "2" ||
    draftChildren !== "0" ||
    draftCheckOut !== "";

  const editingReservation = useMemo(
    () =>
      activePanel?.kind === "edit"
        ? (reservations.find((r) => r.id === activePanel.reservationId) ?? null)
        : null,
    [activePanel, reservations]
  );

  const editTargetUnit = activeUnits.find((u) => u.id === editUnitId);
  const editGuestEval = evaluateGuestCapacity(
    editAdults,
    editChildren,
    editTargetUnit?.capacity
  );
  const hasUnsavedEditChanges =
    editingReservation !== null &&
    (editUnitId !== editingReservation.unitId ||
      editGuestName !== editingReservation.guestName ||
      editGuestPhone !== editingReservation.guestPhone ||
      editGuestEmail !== (editingReservation.guestEmail ?? "") ||
      editAdults !== String(editingReservation.adults) ||
      editChildren !== String(editingReservation.children) ||
      editCheckIn !== editingReservation.checkIn ||
      editCheckOut !== editingReservation.checkOut ||
      editAgreedPrice !== (editingReservation.agreedPrice ?? "") ||
      editNotes !== (editingReservation.notes ?? ""));

  useEffect(() => {
    const shouldWarn =
      hasUnsavedEditChanges || (showCreateForm && hasUnsavedCreateChanges);
    if (!shouldWarn) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedEditChanges, showCreateForm, hasUnsavedCreateChanges]);

  const exitEditView = () => {
    setConfirmDiscardEdit(false);
    setActivePanel(null);
    setEditClientError(null);
    setEditInvalidFields([]);
    setDismissedUpdateServerError(true);
  };

  const requestExitEditView = () => {
    if (hasUnsavedEditChanges) {
      setConfirmDiscardEdit(true);
    } else {
      exitEditView();
    }
  };

  const clearCreateFieldError = (field?: ReservationFieldName) => {
    setClientError(null);
    setDismissedCreateServerError(true);
    if (!field) return;
    setInvalidFields((prev) =>
      prev.filter((item) => {
        if (field === "checkIn" || field === "checkOut") {
          return item !== "checkIn" && item !== "checkOut";
        }
        return item !== field;
      })
    );
  };

  const clearEditFieldError = (field?: ReservationFieldName) => {
    setEditClientError(null);
    setDismissedUpdateServerError(true);
    if (!field) return;
    setEditInvalidFields((prev) =>
      prev.filter((item) => {
        if (field === "checkIn" || field === "checkOut") {
          return item !== "checkIn" && item !== "checkOut";
        }
        return item !== field;
      })
    );
  };

  const requestExitCreateView = () => {
    if (hasUnsavedCreateChanges) {
      setConfirmDiscardCreate(true);
    } else {
      resetAndCloseCreateForm();
    }
  };

  const isDedicatedView = editingReservation !== null || showCreateForm;

  const resetAndCloseCreateForm = () => {
    setShowCreateForm(false);
    setConfirmDiscardCreate(false);
    setClientError(null);
    setInvalidFields([]);
    setDismissedCreateServerError(true);
    setDraftAdults("2");
    setDraftChildren("0");
    setDraftGuestName("");
    setDraftGuestPhone("");
    setDraftGuestEmail("");
    setDraftAgreedPrice("");
    setDraftNotes("");
    setDraftCheckIn(todayIso);
    setDraftCheckOut("");
  };

  const counts = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let cancelled = 0;
    for (const r of reservations) {
      if (r.status === "pending") pending += 1;
      else if (r.status === "confirmed") confirmed += 1;
      else cancelled += 1;
    }
    return { pending, confirmed, cancelled, total: reservations.length };
  }, [reservations]);

  const visibleUpdateState =
    updateState?.error &&
    (dismissedUpdateServerError || editingReservation !== null)
      ? null
      : updateState;
  const visibleCreateState =
    createState?.error && (dismissedCreateServerError || showCreateForm)
      ? null
      : createState;
  const globalFeedback =
    visibleUpdateState ??
    confirmState ??
    cancelState ??
    rescheduleState ??
    visibleCreateState;

  const isFieldInvalid = (field: ReservationFieldName): boolean =>
    invalidFields.includes(field);

  const fieldBorderClass = (field: ReservationFieldName): string =>
    isFieldInvalid(field)
      ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30"
      : "border-slate-300";

  const handleCreateSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      !isHydrated ||
      isCreating ||
      draftExceedsCapacity ||
      !draftGuestEval.adultsValid ||
      !draftGuestEval.childrenValid
    ) {
      return;
    }

    const validation = validateReservationFormDraft({
      unitId: draftUnitId,
      unitCapacity: selectedDraftUnit?.capacity,
      guestName: draftGuestName,
      guestPhone: draftGuestPhone,
      guestEmail: draftGuestEmail,
      checkIn: draftCheckIn,
      checkOut: draftCheckOut,
      todayIso,
      adults: draftAdults,
      children: draftChildren,
      agreedPrice: draftAgreedPrice,
    });

    if (!validation.valid) {
      setClientError(validation.error);
      setInvalidFields(validation.invalidFields);
      return;
    }

    setClientError(null);
    setInvalidFields([]);
    setDismissedCreateServerError(false);
    const formData = new FormData(event.currentTarget);
    startTransition(() => {
      createAction(formData);
    });
  };

  const activeCreateError =
    clientError ?? (dismissedCreateServerError ? null : createState?.error ?? null);
  const activeEditError =
    editClientError ??
    (dismissedUpdateServerError ? null : updateState?.error ?? null);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Encabezado y botón + Nueva reserva */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:rounded-2xl sm:p-6 sm:shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Gestión operativa
            </p>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Reservas
            </h1>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              {editingReservation
                ? `${propertyName} · Modo edición (conservaremos tus filtros al regresar)`
                : showCreateForm
                  ? `${propertyName} · Nueva reserva (conservaremos tus filtros al regresar)`
                  : `${propertyName} · Zona horaria ${timezone}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {editingReservation ? (
              <button
                type="button"
                disabled={isUpdating}
                onClick={requestExitEditView}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
              >
                ← Volver al listado
              </button>
            ) : showCreateForm ? (
              <button
                type="button"
                disabled={isCreating}
                onClick={requestExitCreateView}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
              >
                ← Volver al listado
              </button>
            ) : (
              <>
                <Link
                  href="/dashboard/calendario"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:text-sm"
                >
                  Ver calendario
                </Link>
                <button
                  type="button"
                  disabled={!canEdit || activeUnits.length === 0}
                  onClick={() => {
                    setDismissedCreateServerError(true);
                    setShowCreateForm(true);
                  }}
                  className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  + Nueva reserva
                </button>
              </>
            )}
          </div>
        </div>

        {/* Resumen rápido (oculto en vistas dedicadas de creación/edición) */}
        {!isDedicatedView ? (
        <dl className="mt-4 grid grid-cols-4 gap-1.5 sm:gap-2">
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:px-2.5 sm:py-2 sm:text-left">
            <dt className="truncate text-[10px] font-medium uppercase text-slate-500 sm:text-xs">
              Total
            </dt>
            <dd className="text-sm font-bold text-slate-900 sm:text-base">
              {counts.total}
            </dd>
          </div>
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:px-2.5 sm:py-2 sm:text-left">
            <dt className="truncate text-[10px] font-medium uppercase text-slate-500 sm:text-xs">
              <span className="sm:hidden">Pend.</span>
              <span className="hidden sm:inline">Pendientes</span>
            </dt>
            <dd className="text-sm font-bold text-amber-700 sm:text-base">
              {counts.pending}
            </dd>
          </div>
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:px-2.5 sm:py-2 sm:text-left">
            <dt className="truncate text-[10px] font-medium uppercase text-slate-500 sm:text-xs">
              <span className="sm:hidden">Conf.</span>
              <span className="hidden sm:inline">Confirmadas</span>
            </dt>
            <dd className="text-sm font-bold text-emerald-700 sm:text-base">
              {counts.confirmed}
            </dd>
          </div>
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-center sm:px-2.5 sm:py-2 sm:text-left">
            <dt className="truncate text-[10px] font-medium uppercase text-slate-500 sm:text-xs">
              <span className="sm:hidden">Canc.</span>
              <span className="hidden sm:inline">Canceladas</span>
            </dt>
            <dd className="text-sm font-bold text-slate-600 sm:text-base">
              {counts.cancelled}
            </dd>
          </div>
        </dl>
        ) : null}

        {subscriptionWarning ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            {subscriptionWarning}
          </p>
        ) : null}

        {globalFeedback?.success ? (
          <p
            role="status"
            className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 sm:text-sm"
          >
            {globalFeedback.success}
          </p>
        ) : null}
        {globalFeedback?.error ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 sm:text-sm"
          >
            {globalFeedback.error}
          </p>
        ) : null}
      </section>

      {editingReservation ? (
        <section
          aria-label="Vista dedicada de edición de reserva"
          className="rounded-xl border border-teal-200 bg-white p-4 shadow-sm sm:rounded-2xl sm:p-6"
        >
          {(() => {
            const editBadge = getStatusBadge(editingReservation.status);
            const editCapErrorId = `edit-capacity-error-${editingReservation.id}`;
            return (
              <>
                <div className="flex flex-col gap-2 border-b border-slate-200 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                        Editar reserva · {editingReservation.guestName}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${editBadge.className}`}
                      >
                        {editBadge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
                      {editingReservation.unitName} · {editingReservation.checkIn}{" "}
                      → {editingReservation.checkOut} ·{" "}
                      {computePreviewNights(editCheckIn, editCheckOut) > 0
                        ? `${computePreviewNights(editCheckIn, editCheckOut)} noches`
                        : "Selecciona fechas"}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-600">
                    Estimado actual:{" "}
                    <strong className="text-slate-900">
                      {formatCop(editingReservation.estimatedPrice)}
                    </strong>
                  </span>
                </div>

                <form
                  method="post"
                  noValidate
                  data-hydrated={isHydrated ? "true" : "false"}
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (
                      !isHydrated ||
                      isUpdating ||
                      editGuestEval.exceedsCapacity ||
                      !editGuestEval.adultsValid ||
                      !editGuestEval.childrenValid
                    ) {
                      return;
                    }
                    const validation = validateReservationFormDraft({
                      unitId: editUnitId,
                      unitCapacity: editTargetUnit?.capacity,
                      guestName: editGuestName,
                      guestPhone: editGuestPhone,
                      guestEmail: editGuestEmail,
                      checkIn: editCheckIn,
                      checkOut: editCheckOut,
                      originalCheckIn: editingReservation.checkIn,
                      originalCheckOut: editingReservation.checkOut,
                      todayIso,
                      adults: editAdults,
                      children: editChildren,
                      agreedPrice: editAgreedPrice,
                    });
                    if (!validation.valid) {
                      setEditClientError(validation.error);
                      setEditInvalidFields(validation.invalidFields);
                      return;
                    }
                    setEditClientError(null);
                    setEditInvalidFields([]);
                    setDismissedUpdateServerError(false);
                    const formData = new FormData(event.currentTarget);
                    startTransition(() => {
                      updateAction(formData);
                    });
                  }}
                  className="mt-4 space-y-4"
                >
                  <input
                    type="hidden"
                    name="reservationId"
                    value={editingReservation.id}
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`edit-unit-${editingReservation.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Unidad *
                      </label>
                      <select
                        id={`edit-unit-${editingReservation.id}`}
                        name="unitId"
                        value={editUnitId}
                        aria-invalid={editInvalidFields.includes("unitId")}
                        onChange={(e) => {
                          const nextUnit = e.target.value;
                          setEditUnitId(nextUnit);
                          clearEditFieldError("unitId");
                          void fetchOccupanciesForUnit(
                            nextUnit,
                            editingReservation.status === "confirmed"
                              ? editingReservation.id
                              : undefined
                          );
                        }}
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("unitId") ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                      >
                        {activeUnits.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {unit.name} (Máx. {unit.capacity} ·{" "}
                            {formatCop(unit.basePrice)}/noche)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-guest-name-${editingReservation.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Nombre del huésped *
                      </label>
                      <input
                        id={`edit-guest-name-${editingReservation.id}`}
                        name="guestName"
                        type="text"
                        value={editGuestName}
                        aria-invalid={editInvalidFields.includes("guestName")}
                        onChange={(e) => {
                          setEditGuestName(e.target.value);
                          clearEditFieldError("guestName");
                        }}
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("guestName") ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-phone-${editingReservation.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Teléfono *
                      </label>
                      <input
                        id={`edit-phone-${editingReservation.id}`}
                        name="guestPhone"
                        type="tel"
                        value={editGuestPhone}
                        aria-invalid={editInvalidFields.includes("guestPhone")}
                        onChange={(e) => {
                          setEditGuestPhone(e.target.value);
                          clearEditFieldError("guestPhone");
                        }}
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("guestPhone") ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-email-${editingReservation.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Correo electrónico (opcional)
                      </label>
                      <input
                        id={`edit-email-${editingReservation.id}`}
                        name="guestEmail"
                        type="email"
                        value={editGuestEmail}
                        aria-invalid={editInvalidFields.includes("guestEmail")}
                        onChange={(e) => {
                          setEditGuestEmail(e.target.value);
                          clearEditFieldError("guestEmail");
                        }}
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("guestEmail") ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-checkin-${editingReservation.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Entrada *
                      </label>
                      <input
                        id={`edit-checkin-${editingReservation.id}`}
                        name="checkIn"
                        type="date"
                        value={editCheckIn}
                        aria-invalid={editInvalidFields.includes("checkIn")}
                        onChange={(e) => {
                          setEditCheckIn(e.target.value);
                          clearEditFieldError("checkIn");
                        }}
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("checkIn") ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-checkout-${editingReservation.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Salida *
                      </label>
                      <input
                        id={`edit-checkout-${editingReservation.id}`}
                        name="checkOut"
                        type="date"
                        value={editCheckOut}
                        aria-invalid={editInvalidFields.includes("checkOut")}
                        onChange={(e) => {
                          setEditCheckOut(e.target.value);
                          clearEditFieldError("checkOut");
                        }}
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("checkOut") ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor={`edit-adults-${editingReservation.id}`}
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Adultos *
                          </label>
                          <input
                            id={`edit-adults-${editingReservation.id}`}
                            name="adults"
                            type="number"
                            min={1}
                            max={50}
                            step={1}
                            value={editAdults}
                            aria-invalid={
                              editInvalidFields.includes("adults") ||
                              editGuestEval.exceedsCapacity
                            }
                            aria-describedby={
                              editGuestEval.exceedsCapacity
                                ? editCapErrorId
                                : undefined
                            }
                            onKeyDown={(e) => {
                              if (["-", "+", "e", "E"].includes(e.key)) {
                                e.preventDefault();
                              }
                            }}
                            onChange={(e) => {
                              setEditAdults(
                                sanitizeGuestCountInput(e.target.value)
                              );
                              clearEditFieldError("adults");
                            }}
                            className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("adults") || editGuestEval.exceedsCapacity ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`edit-children-${editingReservation.id}`}
                            className="block text-xs font-semibold text-slate-700"
                          >
                            Niños
                          </label>
                          <input
                            id={`edit-children-${editingReservation.id}`}
                            name="children"
                            type="number"
                            min={0}
                            max={50}
                            step={1}
                            value={editChildren}
                            aria-invalid={
                              editInvalidFields.includes("children") ||
                              editGuestEval.exceedsCapacity
                            }
                            aria-describedby={
                              editGuestEval.exceedsCapacity
                                ? editCapErrorId
                                : undefined
                            }
                            onKeyDown={(e) => {
                              if (["-", "+", "e", "E"].includes(e.key)) {
                                e.preventDefault();
                              }
                            }}
                            onChange={(e) => {
                              setEditChildren(
                                sanitizeGuestCountInput(e.target.value)
                              );
                              clearEditFieldError("children");
                            }}
                            className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("children") || editGuestEval.exceedsCapacity ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                          />
                        </div>
                      </div>
                      {editGuestEval.exceedsCapacity &&
                      editGuestEval.capacityError ? (
                        <p
                          id={editCapErrorId}
                          role="alert"
                          aria-live="polite"
                          className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-900"
                        >
                          {editGuestEval.capacityError}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-agreed-${editingReservation.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Precio acordado (opcional, COP)
                      </label>
                      <input
                        id={`edit-agreed-${editingReservation.id}`}
                        name="agreedPrice"
                        type="number"
                        min={0}
                        step="1000"
                        value={editAgreedPrice}
                        aria-invalid={editInvalidFields.includes("agreedPrice")}
                        onChange={(e) => {
                          setEditAgreedPrice(e.target.value);
                          clearEditFieldError("agreedPrice");
                        }}
                        className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 ${editInvalidFields.includes("agreedPrice") ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`edit-notes-${editingReservation.id}`}
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Notas internas
                    </label>
                    <textarea
                      id={`edit-notes-${editingReservation.id}`}
                      name="notes"
                      rows={2}
                      value={editNotes}
                      onChange={(e) => {
                        setEditNotes(e.target.value);
                        clearEditFieldError();
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                    />
                  </div>

                  <SmartDateRangePicker
                    todayIso={todayIso}
                    checkIn={editCheckIn}
                    checkOut={editCheckOut}
                    occupancies={editOccupancies}
                    strictAvailability={
                      editingReservation.status === "confirmed"
                    }
                    loading={loadingOccupancies}
                    onChangeDates={(nextIn, nextOut) => {
                      setEditCheckIn(nextIn);
                      setEditCheckOut(nextOut);
                      clearEditFieldError("checkIn");
                    }}
                  />

                  {activeEditError &&
                  !(
                    editGuestEval.exceedsCapacity &&
                    activeEditError === editGuestEval.capacityError
                  ) ? (
                    <p
                      role="alert"
                      aria-live="assertive"
                      className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900 sm:text-sm"
                    >
                      {activeEditError}
                    </p>
                  ) : null}

                  {confirmDiscardEdit ? (
                    <div
                      role="alert"
                      className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="font-medium">
                        Tienes cambios sin guardar. ¿Deseas descartarlos?
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDiscardEdit(false)}
                          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          Seguir editando
                        </button>
                        <button
                          type="button"
                          onClick={exitEditView}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Sí, descartar
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={requestExitEditView}
                      className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Descartar cambios
                    </button>
                    <button
                      type="submit"
                      disabled={
                        !isHydrated ||
                        isUpdating ||
                        editGuestEval.exceedsCapacity ||
                        !editGuestEval.adultsValid ||
                        !editGuestEval.childrenValid
                      }
                      className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {!isHydrated
                        ? "Preparando..."
                        : isUpdating
                          ? "Guardando cambios..."
                          : "Guardar cambios"}
                    </button>
                  </div>
                </form>
              </>
            );
          })()}
        </section>
      ) : showCreateForm ? (
        <section
          aria-label="Formulario de nueva reserva manual"
          className="rounded-xl border border-teal-200 bg-white p-4 shadow-sm sm:rounded-2xl sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                Registrar reserva manual (pendiente)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Se guardará en estado Pendiente sin bloquear el calendario hasta
                que la confirmes. El precio estimado oficial se calcula en el
                servidor.
              </p>
            </div>
          </div>

          <form
            method="post"
            onSubmit={handleCreateSubmit}
            noValidate
            data-hydrated={isHydrated ? "true" : "false"}
            className="mt-4 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-res-unit"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Unidad *
                </label>
                <select
                  id="new-res-unit"
                  name="unitId"
                  required
                  aria-invalid={isFieldInvalid("unitId")}
                  value={draftUnitId}
                  onChange={(e) => {
                    const nextUnit = e.target.value;
                    setDraftUnitId(nextUnit);
                    clearCreateFieldError("unitId");
                    void fetchOccupanciesForUnit(nextUnit);
                  }}
                  className={`mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${fieldBorderClass("unitId")}`}
                >
                  {activeUnits.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name} (Máx. {unit.capacity} hués. ·{" "}
                      {formatCop(unit.basePrice)}/noche)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="new-res-guest-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nombre del huésped *
                </label>
                <input
                  id="new-res-guest-name"
                  name="guestName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  aria-invalid={isFieldInvalid("guestName")}
                  value={draftGuestName}
                  onChange={(e) => {
                    setDraftGuestName(e.target.value);
                    clearCreateFieldError("guestName");
                  }}
                  placeholder="Ej. María González"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${fieldBorderClass("guestName")}`}
                />
              </div>

              <div>
                <label
                  htmlFor="new-res-phone"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Teléfono / WhatsApp *
                </label>
                <input
                  id="new-res-phone"
                  name="guestPhone"
                  type="tel"
                  required
                  aria-invalid={isFieldInvalid("guestPhone")}
                  value={draftGuestPhone}
                  onChange={(e) => {
                    setDraftGuestPhone(e.target.value);
                    clearCreateFieldError("guestPhone");
                  }}
                  placeholder="Ej. 573101234567"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${fieldBorderClass("guestPhone")}`}
                />
              </div>

              <div>
                <label
                  htmlFor="new-res-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Correo electrónico (opcional)
                </label>
                <input
                  id="new-res-email"
                  name="guestEmail"
                  type="email"
                  aria-invalid={isFieldInvalid("guestEmail")}
                  value={draftGuestEmail}
                  onChange={(e) => {
                    setDraftGuestEmail(e.target.value);
                    clearCreateFieldError("guestEmail");
                  }}
                  placeholder="huesped@correo.com"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${fieldBorderClass("guestEmail")}`}
                />
              </div>

              <div>
                <label
                  htmlFor="new-res-checkin"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Fecha de entrada *
                </label>
                <input
                  id="new-res-checkin"
                  name="checkIn"
                  type="date"
                  required
                  min={todayIso}
                  aria-invalid={isFieldInvalid("checkIn")}
                  value={draftCheckIn}
                  onChange={(e) => {
                    setDraftCheckIn(e.target.value);
                    clearCreateFieldError("checkIn");
                  }}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${fieldBorderClass("checkIn")}`}
                />
              </div>

              <div>
                <label
                  htmlFor="new-res-checkout"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Fecha de salida *
                </label>
                <input
                  id="new-res-checkout"
                  name="checkOut"
                  type="date"
                  required
                  min={draftCheckIn || todayIso}
                  aria-invalid={isFieldInvalid("checkOut")}
                  value={draftCheckOut}
                  onChange={(e) => {
                    setDraftCheckOut(e.target.value);
                    clearCreateFieldError("checkOut");
                  }}
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${fieldBorderClass("checkOut")}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="new-res-adults"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Adultos *
                    </label>
                    <input
                      id="new-res-adults"
                      name="adults"
                      type="number"
                      min={1}
                      max={50}
                      required
                      aria-invalid={isFieldInvalid("adults") || draftExceedsCapacity}
                      aria-describedby={
                        draftExceedsCapacity ? "new-res-capacity-error" : undefined
                      }
                      value={draftAdults}
                      onKeyDown={(e) => {
                        if (["-", "+", "e", "E"].includes(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => {
                        setDraftAdults(sanitizeGuestCountInput(e.target.value));
                        clearCreateFieldError("adults");
                      }}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${isFieldInvalid("adults") || draftExceedsCapacity ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-res-children"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Niños
                    </label>
                    <input
                      id="new-res-children"
                      name="children"
                      type="number"
                      min={0}
                      max={50}
                      aria-invalid={isFieldInvalid("children") || draftExceedsCapacity}
                      aria-describedby={
                        draftExceedsCapacity ? "new-res-capacity-error" : undefined
                      }
                      value={draftChildren}
                      onKeyDown={(e) => {
                        if (["-", "+", "e", "E"].includes(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => {
                        setDraftChildren(sanitizeGuestCountInput(e.target.value));
                        clearCreateFieldError("children");
                      }}
                      className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${isFieldInvalid("children") || draftExceedsCapacity ? "border-rose-500 ring-1 ring-rose-500 bg-rose-50/30" : "border-slate-300"}`}
                    />
                  </div>
                </div>
                {draftExceedsCapacity && draftGuestEval.capacityError ? (
                  <p
                    id="new-res-capacity-error"
                    role="alert"
                    aria-live="polite"
                    className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-900"
                  >
                    {draftGuestEval.capacityError}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="new-res-agreed-price"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Precio acordado (opcional, COP)
                </label>
                <input
                  id="new-res-agreed-price"
                  name="agreedPrice"
                  type="number"
                  min={0}
                  step="1000"
                  aria-invalid={isFieldInvalid("agreedPrice")}
                  value={draftAgreedPrice}
                  onChange={(e) => {
                    setDraftAgreedPrice(e.target.value);
                    setClientError(null);
                  }}
                  placeholder="Dejar vacío para usar estimado"
                  className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${fieldBorderClass("agreedPrice")}`}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="new-res-notes"
                className="block text-xs font-semibold text-slate-700"
              >
                Notas internas (opcional)
              </label>
              <textarea
                id="new-res-notes"
                name="notes"
                rows={2}
                maxLength={2000}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="Hora estimada de llegada o acuerdos..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              />
            </div>

            {/* Selector visual inteligente de fechas */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">
                Selector visual de disponibilidad
              </p>
              <SmartDateRangePicker
                todayIso={todayIso}
                checkIn={draftCheckIn}
                checkOut={draftCheckOut}
                occupancies={occupanciesMap[draftUnitId] ?? []}
                strictAvailability={false}
                loading={loadingOccupancies}
                onChangeDates={(nextIn, nextOut) => {
                  setDraftCheckIn(nextIn);
                  setDraftCheckOut(nextOut);
                  clearCreateFieldError("checkIn");
                }}
              />
            </div>

            {/* Vista previa informativa (el servidor recalcula) */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Estadía:{" "}
                  <strong>
                    {previewNights > 0 ? `${previewNights} noches` : "Selecciona fechas"}
                  </strong>
                </span>
                <span>
                  Precio estimado (referencia):{" "}
                  <strong className="text-slate-900">
                    {previewNights > 0 ? formatCop(previewEstimated) : "—"}
                  </strong>
                </span>
              </div>
            </div>

            {activeCreateError &&
            !(
              draftExceedsCapacity &&
              activeCreateError === draftGuestEval.capacityError
            ) ? (
              <p
                role="alert"
                aria-live="assertive"
                className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-900 sm:text-sm"
              >
                {activeCreateError}
              </p>
            ) : null}

            {confirmDiscardCreate ? (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-medium">
                  Tienes cambios sin guardar. ¿Deseas descartarlos?
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscardCreate(false)}
                    className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Seguir editando
                  </button>
                  <button
                    type="button"
                    onClick={resetAndCloseCreateForm}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Sí, descartar
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isCreating}
                onClick={requestExitCreateView}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Descartar
              </button>
              <button
                type="submit"
                disabled={
                  !isHydrated ||
                  isCreating ||
                  draftExceedsCapacity ||
                  !draftGuestEval.adultsValid ||
                  !draftGuestEval.childrenValid
                }
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {!isHydrated
                  ? "Preparando..."
                  : isCreating
                    ? "Guardando..."
                    : "Guardar como pendiente"}
              </button>
            </div>
          </form>
        </section>
      ) : (
        <>
      {/* Filtros */}
      <section
        aria-label="Filtros de reservas"
        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs sm:rounded-2xl sm:p-4"
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 sm:items-end">
          <div>
            <label
              htmlFor="filter-status"
              className="block text-xs font-semibold text-slate-600"
            >
              Estado
            </label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | ReservationStatus)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
            >
              <option value="all">Todos los estados</option>
              <option value="pending">Pendiente</option>
              <option value="confirmed">Confirmada</option>
              <option value="cancelled">Cancelada</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-unit"
              className="block text-xs font-semibold text-slate-600"
            >
              Unidad
            </label>
            <select
              id="filter-unit"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
            >
              <option value="all">Todas las unidades</option>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-date"
              className="block text-xs font-semibold text-slate-600"
            >
              Fecha de estadía
            </label>
            <input
              id="filter-date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setUnitFilter("all");
              setDateFilter("");
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Limpiar filtros
          </button>
        </div>
      </section>

      {/* Listado de reservas */}
      <section aria-label="Listado de reservas" className="space-y-3">
        {filteredReservations.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs sm:rounded-2xl">
            <h2 className="text-base font-semibold text-slate-900">
              No hay reservas que coincidan con los filtros
            </h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">
              Registra una nueva reserva manual o ajusta los filtros actuales.
            </p>
          </div>
        ) : (
          filteredReservations.map((res) => {
            const badge = getStatusBadge(res.status);
            const isPanelOpen = activePanel?.reservationId === res.id;
            const hasActiveRowPanel =
              isPanelOpen && activePanel?.kind !== "details";

            return (
              <article
                key={res.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:rounded-2xl sm:p-5"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {res.guestName}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-teal-800 sm:text-sm">
                      {res.unitName} · {res.checkIn} → {res.checkOut} (
                      {res.nights} {res.nights === 1 ? "noche" : "noches"})
                    </p>
                    <p className="text-xs text-slate-600">
                      {res.adults} {res.adults === 1 ? "adulto" : "adultos"}
                      {res.children > 0
                        ? ` · ${res.children} ${res.children === 1 ? "niño" : "niños"}`
                        : " · 0 niños"}{" "}
                      · Estimado: <strong>{formatCop(res.estimatedPrice)}</strong>
                      {res.agreedPrice !== null
                        ? ` · Acordado: ${formatCop(res.agreedPrice)}`
                        : ""}
                    </p>
                  </div>

                  {/* Acciones según estado */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={hasActiveRowPanel || isAnyMutationPending}
                      onClick={() =>
                        setActivePanel(
                          isPanelOpen && activePanel?.kind === "details"
                            ? null
                            : { kind: "details", reservationId: res.id }
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Detalles
                    </button>

                    {canEdit &&
                    (res.status === "pending" || res.status === "confirmed") ? (
                      <button
                        type="button"
                        disabled={
                          (hasActiveRowPanel && activePanel?.kind !== "edit") ||
                          isAnyMutationPending
                        }
                        onClick={() => openEditPanel(res)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Editar
                      </button>
                    ) : null}

                    {canEdit && res.status === "pending" ? (
                      <button
                        type="button"
                        disabled={
                          (hasActiveRowPanel &&
                            activePanel?.kind !== "confirm") ||
                          isAnyMutationPending
                        }
                        onClick={() =>
                          setActivePanel(
                            isPanelOpen && activePanel?.kind === "confirm"
                              ? null
                              : { kind: "confirm", reservationId: res.id }
                          )
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Confirmar
                      </button>
                    ) : null}

                    {canEdit && res.status === "confirmed" ? (
                      <button
                        type="button"
                        disabled={
                          (hasActiveRowPanel &&
                            activePanel?.kind !== "reschedule") ||
                          isAnyMutationPending
                        }
                        onClick={() =>
                          setActivePanel(
                            isPanelOpen && activePanel?.kind === "reschedule"
                              ? null
                              : { kind: "reschedule", reservationId: res.id }
                          )
                        }
                        className="rounded-lg border border-teal-600 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Reprogramar
                      </button>
                    ) : null}

                    {canEdit &&
                    (res.status === "pending" || res.status === "confirmed") ? (
                      <button
                        type="button"
                        disabled={
                          (hasActiveRowPanel &&
                            activePanel?.kind !== "cancel") ||
                          isAnyMutationPending
                        }
                        onClick={() =>
                          setActivePanel(
                            isPanelOpen && activePanel?.kind === "cancel"
                              ? null
                              : { kind: "cancel", reservationId: res.id }
                          )
                        }
                        className="rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Paneles contextuales de cada fila */}
                {isPanelOpen && activePanel?.kind === "details" ? (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <p>
                        <strong>Teléfono:</strong> {res.guestPhone}
                      </p>
                      <p>
                        <strong>Correo:</strong> {res.guestEmail ?? "No registrado"}
                      </p>
                      <p>
                        <strong>Moneda:</strong> {res.currency}
                      </p>
                      <p>
                        <strong>Notas:</strong> {res.notes ?? "Sin notas"}
                      </p>
                    </div>
                  </div>
                ) : null}

                {isPanelOpen && activePanel?.kind === "confirm" ? (
                  <form
                    action={confirmAction}
                    className="mt-3 space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3"
                  >
                    <input type="hidden" name="reservationId" value={res.id} />
                    <p className="text-xs font-semibold text-emerald-950">
                      Confirmar reserva y bloquear fechas [{res.checkIn},{" "}
                      {res.checkOut})
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`confirm-price-${res.id}`}
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Precio acordado final (COP, opcional)
                        </label>
                        <input
                          id={`confirm-price-${res.id}`}
                          name="agreedPrice"
                          type="number"
                          min={0}
                          step="1000"
                          defaultValue={res.agreedPrice ?? ""}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`confirm-notes-${res.id}`}
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Notas (opcional)
                        </label>
                        <input
                          id={`confirm-notes-${res.id}`}
                          name="notes"
                          type="text"
                          defaultValue={res.notes ?? ""}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePanel(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Cerrar
                      </button>
                      <button
                        type="submit"
                        disabled={!isHydrated || isConfirming}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {isConfirming ? "Confirmando..." : "Confirmar reserva"}
                      </button>
                    </div>
                  </form>
                ) : null}

                {isPanelOpen && activePanel?.kind === "reschedule" ? (
                  <form
                    method="post"
                    noValidate
                    data-hydrated={isHydrated ? "true" : "false"}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const formData = new FormData(event.currentTarget);
                      const check = validateRescheduleDatesDraft(
                        String(formData.get("checkIn") ?? ""),
                        String(formData.get("checkOut") ?? ""),
                        todayIso
                      );
                      if (!check.valid) {
                        setRescheduleClientError(check.error);
                        return;
                      }
                      setRescheduleClientError(null);
                      startTransition(() => {
                        rescheduleAction(formData);
                      });
                    }}
                    className="mt-3 space-y-2.5 rounded-lg border border-teal-200 bg-teal-50/50 p-3"
                  >
                    <input type="hidden" name="reservationId" value={res.id} />
                    <p className="text-xs font-semibold text-teal-950">
                      Reprogramar fechas de la reserva confirmada
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor={`resched-in-${res.id}`}
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Nueva entrada *
                        </label>
                        <input
                          id={`resched-in-${res.id}`}
                          name="checkIn"
                          type="date"
                          required
                          min={todayIso}
                          defaultValue={res.checkIn}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`resched-out-${res.id}`}
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Nueva salida *
                        </label>
                        <input
                          id={`resched-out-${res.id}`}
                          name="checkOut"
                          type="date"
                          required
                          min={todayIso}
                          defaultValue={res.checkOut}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`resched-price-${res.id}`}
                          className="block text-[11px] font-medium text-slate-700"
                        >
                          Nuevo precio acordado (opcional)
                        </label>
                        <input
                          id={`resched-price-${res.id}`}
                          name="agreedPrice"
                          type="number"
                          min={0}
                          step="1000"
                          defaultValue={res.agreedPrice ?? ""}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                        />
                      </div>
                    </div>
                    {rescheduleClientError || rescheduleState?.error ? (
                      <p
                        role="alert"
                        aria-live="assertive"
                        className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-900"
                      >
                        {rescheduleClientError ?? rescheduleState?.error}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePanel(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Cerrar
                      </button>
                      <button
                        type="submit"
                        disabled={!isHydrated || isRescheduling}
                        className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        {isRescheduling ? "Reprogramando..." : "Guardar nuevas fechas"}
                      </button>
                    </div>
                  </form>
                ) : null}

                {isPanelOpen && activePanel?.kind === "cancel" ? (
                  <form
                    method="post"
                    noValidate
                    data-hydrated={isHydrated ? "true" : "false"}
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!isHydrated || isCancelling) {
                        return;
                      }
                      const formData = new FormData(event.currentTarget);
                      startTransition(() => {
                        cancelAction(formData);
                      });
                    }}
                    className="mt-3 space-y-2.5 rounded-lg border border-rose-200 bg-rose-50/60 p-3"
                  >
                    <input type="hidden" name="reservationId" value={res.id} />
                    <p className="text-xs font-semibold text-rose-900">
                      ¿Confirmas cancelar esta reserva?
                      {res.status === "confirmed"
                        ? " Las fechas ocupadas se liberarán en el calendario."
                        : ""}
                    </p>
                    <div>
                      <label
                        htmlFor={`cancel-reason-${res.id}`}
                        className="block text-[11px] font-medium text-slate-700"
                      >
                        Motivo de cancelación (opcional)
                      </label>
                      <input
                        id={`cancel-reason-${res.id}`}
                        name="reason"
                        type="text"
                        maxLength={500}
                        placeholder="Ej. Solicitud del huésped"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePanel(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        Mantener reserva
                      </button>
                      <button
                        type="submit"
                        disabled={!isHydrated || isCancelling}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isCancelling ? "Cancelando..." : "Sí, cancelar reserva"}
                      </button>
                    </div>
                  </form>
                ) : null}
              </article>
            );
          })
        )}
      </section>
        </>
      )}
    </div>
  );
}
