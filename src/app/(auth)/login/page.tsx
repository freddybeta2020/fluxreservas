import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/modules/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Iniciar sesión | FluxReservas",
  description: "Accede a tu panel de gestión de alojamientos en FluxReservas.",
};

interface LoginPageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const user = await getAuthenticatedUser();
  if (user) {
    redirect("/dashboard");
  }

  const params = await searchParams;
  const hasCallbackError = params.error === "callback";

  return (
    <>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Iniciar sesión
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Ingresa con tu correo y contraseña para administrar tu alojamiento.
        </p>
      </div>

      <LoginForm callbackError={hasCallbackError} />
    </>
  );
}
