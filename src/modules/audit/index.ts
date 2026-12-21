/**
 * Módulo de Auditoría.
 * Responsabilidad: registro inmutable de operaciones críticas en AUDIT_LOGS.
 */
export const AUDIT_MODULE = "audit" as const;

export {
  recordAuditEvent,
  type AuditLogRecord,
  type RecordAuditEventInput,
} from "./service";
