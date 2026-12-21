import type { Metadata } from "next";
import { UpdatePasswordForm } from "./update-password-form";

export const metadata: Metadata = {
  title: "Nueva contraseña | FluxReservas",
  description: "Establece una nueva contraseña para tu cuenta en FluxReservas.",
};

export default function NewPasswordPage() {
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Nueva contraseña
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Elige una contraseña segura para acceder nuevamente a tu cuenta.
        </p>
      </div>

      <UpdatePasswordForm />
    </>
  );
}
