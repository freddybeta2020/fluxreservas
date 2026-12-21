import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, users } from "@/shared/db";
import { createSupabaseServerClient, hasSupabaseEnv } from "./supabase-server";

export interface AuthenticatedUser {
  id: string;
  authProviderId: string;
  email: string;
  name: string;
  platformRole: "user" | "platform_admin";
}

function normalizePlatformRole(role: string): "user" | "platform_admin" {
  return role === "platform_admin" ? "platform_admin" : "user";
}

function extractUserName(authUser: SupabaseAuthUser, email: string): string {
  const metadata = authUser.user_metadata;
  const rawName =
    typeof metadata?.full_name === "string"
      ? metadata.full_name
      : typeof metadata?.name === "string"
        ? metadata.name
        : "";

  const trimmed = rawName.trim();
  if (trimmed.length > 0) {
    return trimmed.slice(0, 150);
  }

  const localPart = email.split("@")[0]?.trim() || "Usuario";
  return localPart.slice(0, 150);
}

/**
 * Sincroniza o crea el registro en `public.users` a partir del usuario verificado por Supabase Auth.
 */
export async function syncAuthUserRecord(
  authUser: SupabaseAuthUser
): Promise<AuthenticatedUser | null> {
  const email = authUser.email?.trim().toLowerCase();
  if (!email) {
    return null;
  }

  const db = getDb();
  const [existing] = await db
    .select({
      id: users.id,
      authProviderId: users.authProviderId,
      email: users.email,
      name: users.name,
      platformRole: users.platformRole,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .where(eq(users.authProviderId, authUser.id))
    .limit(1);

  if (existing) {
    if (existing.deletedAt !== null) {
      return null;
    }

    return {
      id: existing.id,
      authProviderId: existing.authProviderId,
      email: existing.email,
      name: existing.name,
      platformRole: normalizePlatformRole(existing.platformRole),
    };
  }

  const name = extractUserName(authUser, email);
  const [inserted] = await db
    .insert(users)
    .values({
      authProviderId: authUser.id,
      email,
      name,
      platformRole: "user",
    })
    .onConflictDoUpdate({
      target: users.authProviderId,
      set: {
        email,
        name,
        updatedAt: new Date(),
      },
    })
    .returning({
      id: users.id,
      authProviderId: users.authProviderId,
      email: users.email,
      name: users.name,
      platformRole: users.platformRole,
      deletedAt: users.deletedAt,
    });

  if (!inserted || inserted.deletedAt !== null) {
    return null;
  }

  return {
    id: inserted.id,
    authProviderId: inserted.authProviderId,
    email: inserted.email,
    name: inserted.name,
    platformRole: normalizePlatformRole(inserted.platformRole),
  };
}

/**
 * Obtiene el usuario autenticado verificando siempre con `supabase.auth.getUser()`
 * y resolviendo su perfil en `public.users`. Retorna `null` si no hay sesión
 * o si el entorno de Supabase no está disponible.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  if (!hasSupabaseEnv()) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      return null;
    }

    return await syncAuthUserRecord(data.user);
  } catch {
    return null;
  }
}

/**
 * Exige un usuario autenticado; si no existe sesión válida, redirige a `/login`.
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}
