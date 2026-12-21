"use client";

import { useActionState, useState } from "react";
import {
  savePropertyAction,
  type PropertyActionState,
} from "@/modules/properties/actions";
import type { PropertyRecord } from "@/modules/properties/service";
import { DEFAULT_PROPERTY_TIMEZONE } from "@/modules/properties/validation";

interface PropertyFormProps {
  initialProperty: PropertyRecord | null;
  canEdit: boolean;
}

const COMMON_TIMEZONES = [
  { value: "America/Bogota", label: "America/Bogota (Colombia, GMT-5)" },
  { value: "America/Mexico_City", label: "America/Mexico_City (México Centro)" },
  { value: "America/Lima", label: "America/Lima (Perú, GMT-5)" },
  { value: "America/Guayaquil", label: "America/Guayaquil (Ecuador, GMT-5)" },
  { value: "America/Panama", label: "America/Panama (Panamá, GMT-5)" },
  { value: "America/Costa_Rica", label: "America/Costa_Rica (Costa Rica, GMT-6)" },
  { value: "America/Santiago", label: "America/Santiago (Chile)" },
  { value: "America/Argentina/Buenos_Aires", label: "America/Argentina/Buenos_Aires (Argentina)" },
  { value: "America/Caracas", label: "America/Caracas (Venezuela, GMT-4)" },
  { value: "UTC", label: "UTC (Tiempo Universal Coordinado)" },
] as const;

const initialState: PropertyActionState = null;

export function PropertyForm({ initialProperty, canEdit }: PropertyFormProps) {
  const [state, formAction, isPending] = useActionState(
    savePropertyAction,
    initialState
  );
  const [isEditing, setIsEditing] = useState(initialProperty === null);
  const [prevUpdatedAt, setPrevUpdatedAt] = useState<string | null>(
    initialProperty?.updatedAt ? String(initialProperty.updatedAt) : null
  );

  const currentUpdatedAt = initialProperty?.updatedAt
    ? String(initialProperty.updatedAt)
    : null;

  if (currentUpdatedAt !== prevUpdatedAt) {
    setPrevUpdatedAt(currentUpdatedAt);
    if (initialProperty) {
      setIsEditing(false);
    }
  }

  const defaultTimezone =
    initialProperty?.timezone || DEFAULT_PROPERTY_TIMEZONE;
  const hasCustomTimezone = !COMMON_TIMEZONES.some(
    (tz) => tz.value === defaultTimezone
  );

  if (!isEditing && initialProperty) {
    return (
      <div className="mt-6 space-y-6">
        {state?.success ? (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {state.success}
          </div>
        ) : null}

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Nombre del alojamiento
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {initialProperty.name}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Ciudad o municipio
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {initialProperty.city}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
              WhatsApp de contacto
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
              +{initialProperty.whatsappNumber}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Zona horaria
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {initialProperty.timezone}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Dirección
            </dt>
            <dd className="mt-1 text-sm text-slate-800">
              {initialProperty.address || "No especificada"}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Reservas para el mismo día
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {initialProperty.allowSameDayBooking ? "Permitidas" : "No permitidas"}
            </dd>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Descripción del alojamiento
            </dt>
            <dd className="mt-1 whitespace-pre-line text-sm text-slate-800">
              {initialProperty.description || "Sin descripción registrada."}
            </dd>
          </div>
        </dl>

        {canEdit ? (
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              Editar alojamiento
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      {!canEdit ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Solo el propietario de la organización puede modificar la configuración
          del alojamiento.
        </div>
      ) : null}

      {state?.error ? (
        <div
          id="property-form-error"
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      ) : null}

      {state?.success ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {state.success}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="property-name"
            className="block text-sm font-medium text-slate-700"
          >
            Nombre del alojamiento
          </label>
          <input
            id="property-name"
            name="name"
            type="text"
            required
            minLength={2}
            maxLength={150}
            defaultValue={initialProperty?.name ?? ""}
            disabled={!canEdit}
            aria-invalid={Boolean(state?.error)}
            aria-describedby={state?.error ? "property-form-error" : undefined}
            placeholder="Ej. Cabañas del Bosque"
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="property-city"
            className="block text-sm font-medium text-slate-700"
          >
            Ciudad o municipio
          </label>
          <input
            id="property-city"
            name="city"
            type="text"
            required
            maxLength={100}
            defaultValue={initialProperty?.city ?? ""}
            disabled={!canEdit}
            placeholder="Ej. Villa de Leyva"
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="property-address"
            className="block text-sm font-medium text-slate-700"
          >
            Dirección (opcional)
          </label>
          <input
            id="property-address"
            name="address"
            type="text"
            maxLength={250}
            defaultValue={initialProperty?.address ?? ""}
            disabled={!canEdit}
            placeholder="Ej. Vereda El Roble, Km 3"
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>

        <div>
          <label
            htmlFor="property-whatsapp"
            className="block text-sm font-medium text-slate-700"
          >
            WhatsApp de contacto
          </label>
          <input
            id="property-whatsapp"
            name="whatsappNumber"
            type="tel"
            inputMode="numeric"
            required
            defaultValue={initialProperty?.whatsappNumber ?? ""}
            disabled={!canEdit}
            aria-describedby="property-whatsapp-help"
            placeholder="573001234567"
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
          />
          <p id="property-whatsapp-help" className="mt-1.5 text-xs text-slate-500">
            Incluye código de país sin signos ni espacios. Ejemplo:{" "}
            <span className="font-mono font-medium text-slate-700">
              573001234567
            </span>
          </p>
        </div>

        <div>
          <label
            htmlFor="property-timezone"
            className="block text-sm font-medium text-slate-700"
          >
            Zona horaria
          </label>
          <select
            id="property-timezone"
            name="timezone"
            defaultValue={defaultTimezone}
            disabled={!canEdit}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
          >
            {hasCustomTimezone ? (
              <option value={defaultTimezone}>{defaultTimezone}</option>
            ) : null}
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="property-description"
            className="block text-sm font-medium text-slate-700"
          >
            Descripción del alojamiento (opcional)
          </label>
          <textarea
            id="property-description"
            name="description"
            rows={4}
            maxLength={5000}
            defaultValue={initialProperty?.description ?? ""}
            disabled={!canEdit}
            placeholder="Describe el entorno, servicios incluidos, horarios de check-in y qué hace especial a tu alojamiento."
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-start gap-3">
          <input
            id="property-same-day"
            name="allowSameDayBooking"
            type="checkbox"
            defaultChecked={initialProperty?.allowSameDayBooking ?? false}
            disabled={!canEdit}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-2 focus:ring-teal-600 disabled:opacity-60"
          />
          <div>
            <label
              htmlFor="property-same-day"
              className="text-sm font-medium text-slate-900"
            >
              Permitir reservas para el mismo día
            </label>
            <p className="mt-0.5 text-xs text-slate-600">
              Si está activo, los huéspedes podrán solicitar estadías con entrada
              el mismo día en que consultan disponibilidad.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        {initialProperty ? (
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            disabled={isPending}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Cancelar
          </button>
        ) : null}
        <button
          type="submit"
          disabled={isPending || !canEdit}
          className="inline-flex items-center justify-center rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending
            ? "Guardando..."
            : initialProperty
              ? "Guardar cambios"
              : "Guardar alojamiento"}
        </button>
      </div>
    </form>
  );
}
