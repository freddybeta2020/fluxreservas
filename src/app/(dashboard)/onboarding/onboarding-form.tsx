"use client";

import { useActionState, useState } from "react";
import {
  createOrganizationAction,
  type CreateOrganizationActionState,
} from "@/modules/organizations/actions";
import { normalizeSlug } from "@/modules/organizations/slug";

const initialState: CreateOrganizationActionState = null;

export function OnboardingForm() {
  const [state, formAction, isPending] = useActionState(
    createOrganizationAction,
    initialState
  );
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  const previewSlug = normalizeSlug(slug) || "tu-alojamiento";

  function handleNameChange(value: string) {
    setName(value);
    if (!slugManuallyEdited) {
      setSlug(normalizeSlug(value));
    }
  }

  function handleSlugChange(value: string) {
    setSlugManuallyEdited(true);
    setSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
  }

  return (
    <form action={formAction} className="mt-6 space-y-6" noValidate>
      {state?.error ? (
        <div
          id="onboarding-error"
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="org-name"
          className="block text-sm font-medium text-slate-700"
        >
          Nombre de tu alojamiento u organización
        </label>
        <input
          id="org-name"
          name="name"
          type="text"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={200}
          value={name}
          onChange={(event) => handleNameChange(event.target.value)}
          aria-invalid={Boolean(state?.error)}
          aria-describedby={state?.error ? "onboarding-error" : undefined}
          placeholder="Ej. Cabañas del Lago"
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
      </div>

      <div>
        <label
          htmlFor="org-slug"
          className="block text-sm font-medium text-slate-700"
        >
          Subdominio público
        </label>
        <div className="mt-1.5 flex rounded-lg border border-slate-300 bg-white focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600/20">
          <input
            id="org-slug"
            name="slug"
            type="text"
            required
            minLength={3}
            maxLength={63}
            value={slug}
            onChange={(event) => handleSlugChange(event.target.value)}
            aria-invalid={Boolean(state?.error)}
            aria-describedby={
              state?.error
                ? "org-slug-preview onboarding-error"
                : "org-slug-preview"
            }
            placeholder="cabanas-del-lago"
            className="min-w-0 flex-1 rounded-l-lg bg-transparent px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <span className="inline-flex shrink-0 items-center rounded-r-lg border-l border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600 sm:text-sm">
            .fluxreservas.com
          </span>
        </div>

        <div
          id="org-slug-preview"
          className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600"
        >
          <span className="font-medium text-slate-700">
            Vista previa de tu sitio:{" "}
          </span>
          <span className="break-all font-mono font-semibold text-teal-700">
            {previewSlug}.fluxreservas.com
          </span>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="flex w-full items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Creando organización..." : "Crear organización y continuar"}
      </button>
    </form>
  );
}
