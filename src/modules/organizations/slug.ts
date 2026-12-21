export const RESERVED_SLUGS = [
  "www",
  "app",
  "api",
  "admin",
  "auth",
  "mail",
  "static",
] as const;

const ORGANIZATION_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$/;

export type SlugValidationResult =
  | { valid: true; slug: string }
  | { valid: false; error: string };

/**
 * Normaliza un texto libre a un candidato de slug compatible con DNS.
 */
export function normalizeSlug(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");
}

/**
 * Valida un slug de organización según las restricciones DNS y palabras reservadas de `0001_init.sql`.
 */
export function validateOrganizationSlug(rawSlug: string): SlugValidationResult {
  const slug = rawSlug.trim().toLowerCase();

  if (!slug) {
    return { valid: false, error: "El subdominio es obligatorio." };
  }

  if (!ORGANIZATION_SLUG_REGEX.test(slug)) {
    return {
      valid: false,
      error:
        "El subdominio debe tener entre 3 y 63 caracteres (o 1 carácter alfanumérico), usar solo minúsculas, números o guiones, y no empezar ni terminar con guion.",
    };
  }

  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) {
    return {
      valid: false,
      error: "Este subdominio está reservado y no puede utilizarse.",
    };
  }

  return { valid: true, slug };
}
