/**
 * Detecta si un error proviene de una violación de restricción EXCLUDE en PostgreSQL (23P01).
 */
export function isPostgresExclusionViolation(error: unknown): boolean {
  let current: unknown = error;
  let depth = 0;

  while (current && typeof current === "object" && depth < 5) {
    const record = current as { code?: unknown; cause?: unknown };
    if (record.code === "23P01") {
      return true;
    }
    current = record.cause;
    depth += 1;
  }

  return false;
}
