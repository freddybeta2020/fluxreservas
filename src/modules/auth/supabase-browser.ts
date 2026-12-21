import { createBrowserClient } from "@supabase/ssr";

/**
 * Crea un cliente de Supabase para componentes de navegador.
 */
export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL environment variable for Supabase browser client."
    );
  }

  if (!anonKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY environment variable for Supabase browser client."
    );
  }

  return createBrowserClient(url, anonKey);
}
