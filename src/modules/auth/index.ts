/**
 * Módulo de Identidad y Autenticación.
 * Responsabilidad: gestión de sesiones Supabase SSR, sincronización de usuarios y Server Actions.
 */
export const AUTH_MODULE = "auth" as const;

export { createSupabaseBrowserClient } from "./supabase-browser";
export { createSupabaseServerClient, hasSupabaseEnv } from "./supabase-server";
export {
  getAuthenticatedUser,
  requireAuthenticatedUser,
  syncAuthUserRecord,
  type AuthenticatedUser,
} from "./service";
export {
  requestPasswordResetAction,
  signInAction,
  signOutAction,
  signUpAction,
  updatePasswordAction,
  type AuthActionState,
} from "./actions";
