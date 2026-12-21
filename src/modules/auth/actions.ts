"use server";

import { redirect } from "next/navigation";
import { syncAuthUserRecord } from "./service";
import { createSupabaseServerClient } from "./supabase-server";

export type AuthActionState = {
  error?: string;
  success?: string;
} | null;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

function normalizeEmail(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function getStringField(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : "";
}

/**
 * Inicia sesión con correo y contraseña mediante Supabase Auth y sincroniza `public.users`.
 */
export async function signInAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = normalizeEmail(formData.get("email"));
  const password = getStringField(formData.get("password"));

  if (!EMAIL_REGEX.test(email)) {
    return { error: "Ingresa un correo electrónico válido." };
  }

  if (!password) {
    return { error: "Ingresa tu contraseña." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return { error: "Correo o contraseña incorrectos." };
  }

  await syncAuthUserRecord(data.user);
  redirect("/dashboard");
}

/**
 * Registra un nuevo usuario en Supabase Auth. Si requiere verificación por correo,
 * retorna mensaje informativo; si inicia sesión directa, sincroniza y redirige a `/onboarding`.
 */
export async function signUpAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const name = getStringField(formData.get("name")).trim();
  const email = normalizeEmail(formData.get("email"));
  const password = getStringField(formData.get("password"));

  if (name.length < 2) {
    return { error: "El nombre debe tener al menos 2 caracteres." };
  }

  if (!EMAIL_REGEX.test(email)) {
    return { error: "Ingresa un correo electrónico válido." };
  }

  if (password.length < 8) {
    return { error: "La contraseña debe tener al menos 8 caracteres." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getAppUrl()}/auth/callback`,
      data: {
        full_name: name,
      },
    },
  });

  if (error) {
    console.error("[signUpAction] Supabase signUp error:", error.code, error.message);
    const normalizedMessage = error.message.toLowerCase();
    if (normalizedMessage.includes("already registered")) {
      return { error: "Ya existe una cuenta registrada con este correo electrónico." };
    }
    if (
      normalizedMessage.includes("rate limit") ||
      error.code === "over_email_send_rate_limit"
    ) {
      return {
        error:
          "Se alcanzó el límite temporal de envíos de correo de Supabase. Intenta nuevamente en unos minutos.",
      };
    }
    if (normalizedMessage.includes("password")) {
      return {
        error:
          "La contraseña no cumple con los requisitos de seguridad. Usa letras, números y al menos 8 caracteres.",
      };
    }
    return { error: "No pudimos crear tu cuenta. Verifica tus datos e intenta nuevamente." };
  }

  if (!data.session) {
    return {
      success:
        "Te enviamos un correo de confirmación. Revisa tu bandeja de entrada para activar tu cuenta.",
    };
  }

  if (data.user) {
    await syncAuthUserRecord(data.user);
  }

  redirect("/onboarding");
}

/**
 * Solicita el envío de correo de recuperación de contraseña sin revelar si el correo existe.
 */
export async function requestPasswordResetAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const email = normalizeEmail(formData.get("email"));

  if (!EMAIL_REGEX.test(email)) {
    return { error: "Ingresa un correo electrónico válido." };
  }

  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getAppUrl()}/auth/callback?next=/recuperar-contrasena/nueva`,
  });

  return {
    success:
      "Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.",
  };
}

/**
 * Actualiza la contraseña del usuario autenticado tras verificar su sesión con `getUser()`.
 */
export async function updatePasswordAction(
  _prevState: AuthActionState,
  formData: FormData
): Promise<AuthActionState> {
  const password = getStringField(formData.get("password"));

  if (password.length < 8) {
    return { error: "La contraseña debe tener al menos 8 caracteres." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return { error: "Tu sesión expiró. Solicita un nuevo enlace de recuperación." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: "No pudimos actualizar tu contraseña. Intenta con otra contraseña." };
  }

  redirect("/dashboard");
}

/**
 * Cierra la sesión actual en Supabase Auth y redirige a `/login`.
 */
export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
