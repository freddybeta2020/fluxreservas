"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  updatePasswordAction,
  type AuthActionState,
} from "@/modules/auth/actions";

const initialState: AuthActionState = null;

export function UpdatePasswordForm() {
  const [state, formAction, isPending] = useActionState(
    updatePasswordAction,
    initialState
  );

  return (
    <form action={formAction} className="mt-6 space-y-5" noValidate>
      {state?.error ? (
        <div
          id="new-password-error"
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="new-password"
          className="block text-sm font-medium text-slate-700"
        >
          Nueva contraseña
        </label>
        <input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          aria-invalid={Boolean(state?.error)}
          aria-describedby={
            state?.error
              ? "new-password-hint new-password-error"
              : "new-password-hint"
          }
          placeholder="Mínimo 8 caracteres"
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        <p id="new-password-hint" className="mt-1.5 text-xs text-slate-500">
          Debe tener al menos 8 caracteres.
        </p>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="flex w-full items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Guardando contraseña..." : "Guardar nueva contraseña"}
      </button>

      <p className="text-center text-sm text-slate-600">
        <Link
          href="/login"
          className="font-semibold text-teal-700 hover:text-teal-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
        >
          Volver a iniciar sesión
        </Link>
      </p>
    </form>
  );
}
