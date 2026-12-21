import type { Metadata } from "next";
import { RequestResetForm } from "./request-reset-form";

export const metadata: Metadata = {
  title: "Recuperar contraseña | FluxReservas",
  description:
    "Solicita un enlace para restablecer tu contraseña en FluxReservas.",
};

export default function RecoverPasswordPage() {
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Recuperar contraseña
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Ingresa tu correo electrónico y te enviaremos un enlace para crear una
          nueva contraseña.
        </p>
      </div>

      <RequestResetForm />
    </>
  );
}
