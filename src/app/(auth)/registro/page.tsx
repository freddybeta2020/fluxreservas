import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/modules/auth";
import { RegisterForm } from "./register-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Crear cuenta | FluxReservas",
  description:
    "Registra tu cuenta en FluxReservas y configura tu alojamiento turístico.",
};

export default async function RegisterPage() {
  const user = await getAuthenticatedUser();
  if (user) {
    redirect("/dashboard");
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Crear cuenta
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Comienza a gestionar tu alojamiento turístico en minutos.
        </p>
      </div>

      <RegisterForm />
    </>
  );
}
