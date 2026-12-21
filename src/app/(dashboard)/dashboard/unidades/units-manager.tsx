"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  archiveUnitAction,
  createUnitAction,
  updateUnitAction,
  type UnitActionState,
} from "@/modules/units/actions";
import type { UnitRecord } from "@/modules/units/service";
import type { UnitStatus } from "@/modules/units/validation";

interface UnitsManagerProps {
  propertyId: string;
  units: UnitRecord[];
  maxUnits: number;
  planName: string;
  canEdit: boolean;
}

const initialState: UnitActionState = null;

const STATUS_OPTIONS: ReadonlyArray<{ value: UnitStatus; label: string }> = [
  { value: "active", label: "Activa" },
  { value: "inactive", label: "Inactiva" },
  { value: "maintenance", label: "En mantenimiento" },
];

function formatCopPrice(raw: string | null): string {
  if (!raw) {
    return "Sin tarifa base";
  }
  const numeric = Number(raw);
  if (!Number.isFinite(numeric)) {
    return `${raw} COP`;
  }
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(numeric);
}

function getStatusBadgeClass(status: UnitStatus): string {
  switch (status) {
    case "active":
      return "bg-emerald-50 text-emerald-800";
    case "maintenance":
      return "bg-amber-50 text-amber-800";
    case "inactive":
    default:
      return "bg-slate-100 text-slate-700";
  }
}

function getStatusLabel(status: UnitStatus): string {
  return (
    STATUS_OPTIONS.find((option) => option.value === status)?.label ?? "Activa"
  );
}

function UnitCard({ unit, canEdit }: { unit: UnitRecord; canEdit: boolean }) {
  const [updateState, updateFormAction, isUpdating] = useActionState(
    updateUnitAction,
    initialState
  );
  const [archiveState, archiveFormAction, isArchiving] = useActionState(
    archiveUnitAction,
    initialState
  );

  const errorMessage = updateState?.error || archiveState?.error;
  const successMessage = updateState?.success || archiveState?.success;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold text-slate-900">
            {unit.name}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Capacidad: {unit.capacity} huésped{unit.capacity === 1 ? "" : "es"} ·{" "}
            {formatCopPrice(unit.basePrice)}
          </p>
        </div>

        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClass(unit.status)}`}
        >
          {getStatusLabel(unit.status)}
        </span>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {successMessage}
        </div>
      ) : null}

      <form action={updateFormAction} className="mt-4 space-y-4" noValidate>
        <input type="hidden" name="unitId" value={unit.id} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor={`unit-name-${unit.id}`}
              className="block text-sm font-medium text-slate-700"
            >
              Nombre de la unidad
            </label>
            <input
              id={`unit-name-${unit.id}`}
              name="name"
              type="text"
              required
              minLength={2}
              maxLength={150}
              defaultValue={unit.name}
              disabled={!canEdit}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label
              htmlFor={`unit-capacity-${unit.id}`}
              className="block text-sm font-medium text-slate-700"
            >
              Capacidad (huéspedes)
            </label>
            <input
              id={`unit-capacity-${unit.id}`}
              name="capacity"
              type="number"
              required
              min={1}
              max={50}
              step={1}
              defaultValue={unit.capacity}
              disabled={!canEdit}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label
              htmlFor={`unit-price-${unit.id}`}
              className="block text-sm font-medium text-slate-700"
            >
              Tarifa base por noche (COP)
            </label>
            <input
              id={`unit-price-${unit.id}`}
              name="basePrice"
              type="number"
              min={0}
              step="1000"
              defaultValue={unit.basePrice ?? ""}
              disabled={!canEdit}
              placeholder="Ej. 250000"
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`unit-status-${unit.id}`}
              className="block text-sm font-medium text-slate-700"
            >
              Estado
            </label>
            <select
              id={`unit-status-${unit.id}`}
              name="status"
              defaultValue={unit.status}
              disabled={!canEdit}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`unit-description-${unit.id}`}
              className="block text-sm font-medium text-slate-700"
            >
              Descripción (opcional)
            </label>
            <textarea
              id={`unit-description-${unit.id}`}
              name="description"
              rows={3}
              maxLength={5000}
              defaultValue={unit.description ?? ""}
              disabled={!canEdit}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={isUpdating || isArchiving || !canEdit}
            className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isUpdating ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </form>

      {canEdit ? (
        <form
          action={archiveFormAction}
          className="mt-3 flex justify-end border-t border-slate-100 pt-3"
        >
          <input type="hidden" name="unitId" value={unit.id} />
          <button
            type="submit"
            disabled={isArchiving || isUpdating}
            className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isArchiving ? "Archivando..." : "Archivar unidad"}
          </button>
        </form>
      ) : null}
    </article>
  );
}

export function UnitsManager({
  propertyId,
  units,
  maxUnits,
  planName,
  canEdit,
}: UnitsManagerProps) {
  const [createState, createFormAction, isCreating] = useActionState(
    createUnitAction,
    initialState
  );
  const createFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (createState?.success) {
      createFormRef.current?.reset();
    }
  }, [createState?.success]);

  const usedUnits = units.length;
  const quotaReached = usedUnits >= maxUnits;

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Inventario de unidades
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Unidades reservables
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Crea y administra las cabañas, habitaciones o glampings disponibles
              en tu alojamiento.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Cupo {planName}
            </p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">
              {usedUnits} / {maxUnits} unidades
            </p>
          </div>
        </div>

        {!canEdit ? (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            Solo el propietario de la organización puede crear, editar o
            archivar unidades.
          </div>
        ) : null}

        <form
          ref={createFormRef}
          action={createFormAction}
          className="mt-6 space-y-5 border-t border-slate-100 pt-6"
          noValidate
        >
          <input type="hidden" name="propertyId" value={propertyId} />

          <h2 className="text-base font-semibold text-slate-900">
            Nueva unidad
          </h2>

          {createState?.error ? (
            <div
              id="create-unit-error"
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {createState.error}
            </div>
          ) : null}

          {createState?.success ? (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {createState.success}
            </div>
          ) : null}

          {quotaReached ? (
            <div
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              Has alcanzado el límite de {maxUnits} unidad(es) de tu {planName}.
              Puedes editar o archivar una unidad existente para liberar cupo.
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="new-unit-name"
                className="block text-sm font-medium text-slate-700"
              >
                Nombre de la unidad
              </label>
              <input
                id="new-unit-name"
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={150}
                disabled={quotaReached || !canEdit}
                placeholder="Ej. Cabaña Roble"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label
                htmlFor="new-unit-capacity"
                className="block text-sm font-medium text-slate-700"
              >
                Capacidad (huéspedes)
              </label>
              <input
                id="new-unit-capacity"
                name="capacity"
                type="number"
                required
                min={1}
                max={50}
                step={1}
                defaultValue={2}
                disabled={quotaReached || !canEdit}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label
                htmlFor="new-unit-price"
                className="block text-sm font-medium text-slate-700"
              >
                Tarifa base por noche (COP)
              </label>
              <input
                id="new-unit-price"
                name="basePrice"
                type="number"
                min={0}
                step="1000"
                disabled={quotaReached || !canEdit}
                placeholder="Ej. 280000"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-unit-status"
                className="block text-sm font-medium text-slate-700"
              >
                Estado inicial
              </label>
              <select
                id="new-unit-status"
                name="status"
                defaultValue="active"
                disabled={quotaReached || !canEdit}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-unit-description"
                className="block text-sm font-medium text-slate-700"
              >
                Descripción (opcional)
              </label>
              <textarea
                id="new-unit-description"
                name="description"
                rows={3}
                maxLength={5000}
                disabled={quotaReached || !canEdit}
                placeholder="Describe camas, baño privado, vista o comodidades incluidas."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isCreating || quotaReached || !canEdit}
              className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isCreating ? "Creando unidad..." : "Crear unidad"}
            </button>
          </div>
        </form>
      </section>

      <section aria-label="Listado de unidades" className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          Unidades registradas ({usedUnits})
        </h2>

        {units.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-900">
              Aún no has creado unidades
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Usa el formulario superior para registrar tu primera cabaña o
              habitación.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {units.map((unit) => (
              <UnitCard key={unit.id} unit={unit} canEdit={canEdit} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
