/**
 * Utilidades transversales compartidas entre módulos de dominio.
 * Pendiente de implementación de utilidades de fechas y moneda.
 */
export const SHARED_NAMESPACE = "shared" as const;

export * from "./db";
export * from "./dates";
