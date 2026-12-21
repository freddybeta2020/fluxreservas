import { assertValidUuid, auditLogs, type TenantTransaction } from "@/shared/db";

export interface RecordAuditEventInput {
  organizationId: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown> | null;
}

export interface AuditLogRecord {
  id: string;
  organizationId: string | null;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadata: unknown;
  createdAt: Date;
}

/**
 * Registra un evento inmutable en `audit_logs` dentro de la transacción activa.
 */
export async function recordAuditEvent(
  tx: TenantTransaction,
  input: RecordAuditEventInput
): Promise<AuditLogRecord> {
  const organizationId =
    input.organizationId === null
      ? null
      : assertValidUuid(input.organizationId, "organizationId");
  const actorUserId =
    input.actorUserId === null || input.actorUserId === undefined
      ? null
      : assertValidUuid(input.actorUserId, "actorUserId");
  const entityId = assertValidUuid(input.entityId, "entityId");

  const action = input.action.trim();
  const entityType = input.entityType.trim();

  if (!action) {
    throw new Error("Audit event action is required.");
  }

  if (!entityType) {
    throw new Error("Audit event entityType is required.");
  }

  const [created] = await tx
    .insert(auditLogs)
    .values({
      organizationId,
      actorUserId,
      action,
      entityType,
      entityId,
      metadata: input.metadata ?? null,
    })
    .returning({
      id: auditLogs.id,
      organizationId: auditLogs.organizationId,
      actorUserId: auditLogs.actorUserId,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
    });

  if (!created) {
    throw new Error("Failed to insert audit log event.");
  }

  return created;
}
