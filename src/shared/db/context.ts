import { sql } from "drizzle-orm";
import { getDb, type Database } from "./client";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type TenantTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Indica si una cadena tiene formato UUID válido.
 */
export function isValidUuid(value: string): boolean {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * Valida estrictamente que el identificador sea un UUID válido (fail-closed).
 */
export function assertValidUuid(value: string, label = "organizationId"): string {
  if (!isValidUuid(value)) {
    throw new Error(`Invalid UUID provided for ${label}.`);
  }
  return value.trim();
}

/**
 * Ejecuta una operación dentro de una transacción PostgreSQL fijando el contexto RLS
 * (`app.current_organization_id`) mediante `set_config(..., true)` (alcance `LOCAL`).
 */
export async function withTenantContext<T>(
  organizationId: string,
  callback: (tx: TenantTransaction) => Promise<T>
): Promise<T> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const db = getDb();

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_organization_id', ${validOrgId}, true)`
    );
    return callback(tx);
  });
}
