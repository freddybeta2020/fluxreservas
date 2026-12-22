import { createClient } from "@supabase/supabase-js";
import { and, asc, count, eq, isNull, max, sql } from "drizzle-orm";
import { recordAuditEvent } from "@/modules/audit";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/modules/auth";
import {
  assertValidUuid,
  media,
  units,
  withTenantContext,
} from "@/shared/db";

export const ALLOWED_MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];

export const MAX_MEDIA_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_MEDIA_PER_PROPERTY = 12;
export const DEFAULT_STORAGE_BUCKET = "property-media";

const MIME_TO_EXTENSION: Record<AllowedMediaMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export interface MediaFileValidationInput {
  mimeType: string;
  sizeBytes: number;
}

export type MediaFileValidationResult =
  | { valid: true; mimeType: AllowedMediaMimeType }
  | { valid: false; error: string };

export interface PropertyMediaRecord {
  id: string;
  organizationId: string;
  propertyId: string;
  unitId: string | null;
  storagePath: string;
  publicUrl: string;
  altText: string | null;
  mimeType: string;
  sizeBytes: number;
  sortOrder: number;
  visibility: "public" | "private";
  createdAt: Date;
  updatedAt: Date;
}

export interface UploadPropertyMediaInput {
  propertyId: string;
  unitId?: string | null;
  file: File;
  altText?: string | null;
  visibility?: "public" | "private";
}

export type UploadPropertyMediaResult =
  | { ok: true; media: PropertyMediaRecord }
  | { ok: false; error: string };

export type DeletePropertyMediaResult =
  | { ok: true }
  | { ok: false; error: string };

export function getStorageBucketName(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET?.trim() ||
    DEFAULT_STORAGE_BUCKET
  );
}

/**
 * Construye la URL pública del objeto en Supabase Storage (o retorna `storagePath` si no hay entorno).
 */
export function getPublicMediaUrl(storagePath: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!supabaseUrl) {
    return storagePath;
  }

  const bucket = getStorageBucketName();
  const baseUrl = supabaseUrl.replace(/\/+$/, "");
  return `${baseUrl}/storage/v1/object/public/${bucket}/${storagePath}`;
}

async function getStorageClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (url && serviceRoleKey) {
    return createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  if (hasSupabaseEnv()) {
    return createSupabaseServerClient();
  }

  throw new Error(
    "Supabase environment variables are required to access Storage."
  );
}

/**
 * Valida tipo MIME permitido y tamaño (`> 0` y `<= 5 MB`) de una fotografía.
 */
export function validateMediaFile(
  input: MediaFileValidationInput
): MediaFileValidationResult {
  const mimeType = input.mimeType?.trim().toLowerCase();
  if (
    !mimeType ||
    !(ALLOWED_MEDIA_MIME_TYPES as readonly string[]).includes(mimeType)
  ) {
    return {
      valid: false,
      error: "Formato no permitido. Usa imágenes JPG, PNG o WebP.",
    };
  }

  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return {
      valid: false,
      error: "El archivo está vacío o no es válido.",
    };
  }

  if (input.sizeBytes > MAX_MEDIA_SIZE_BYTES) {
    return {
      valid: false,
      error: "La imagen supera el tamaño máximo permitido de 5 MB.",
    };
  }

  return {
    valid: true,
    mimeType: mimeType as AllowedMediaMimeType,
  };
}

/**
 * Detecta el tipo MIME real de una imagen inspeccionando su firma binaria (magic bytes).
 */
export function detectImageMimeFromBytes(
  bytes: Uint8Array
): AllowedMediaMimeType | null {
  // JPEG: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: "RIFF" (0..3) + "WEBP" (8..11)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Valida tanto metadatos (MIME declarado y tamaño) como la firma binaria real del archivo.
 */
export function validateMediaBuffer(
  declaredMimeType: string,
  bytes: Uint8Array
): MediaFileValidationResult {
  const metaValidation = validateMediaFile({
    mimeType: declaredMimeType,
    sizeBytes: bytes.byteLength,
  });
  if (!metaValidation.valid) {
    return metaValidation;
  }

  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime || detectedMime !== metaValidation.mimeType) {
    return {
      valid: false,
      error:
        "El contenido del archivo no corresponde a una imagen JPG, PNG o WebP válida.",
    };
  }

  return {
    valid: true,
    mimeType: detectedMime,
  };
}

/**
 * Lista las fotografías activas (`deletedAt IS NULL`) de un alojamiento ordenadas por `sortOrder, createdAt`.
 */
export async function listPropertyMedia(
  organizationId: string,
  propertyId: string
): Promise<PropertyMediaRecord[]> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validPropertyId = assertValidUuid(propertyId, "propertyId");

  return withTenantContext(validOrgId, async (tx) => {
    const rows = await tx
      .select({
        id: media.id,
        organizationId: media.organizationId,
        propertyId: media.propertyId,
        unitId: media.unitId,
        storagePath: media.storagePath,
        altText: media.altText,
        mimeType: media.mimeType,
        sizeBytes: media.sizeBytes,
        sortOrder: media.sortOrder,
        visibility: media.visibility,
        createdAt: media.createdAt,
        updatedAt: media.updatedAt,
      })
      .from(media)
      .where(
        and(
          eq(media.organizationId, validOrgId),
          eq(media.propertyId, validPropertyId),
          isNull(media.deletedAt)
        )
      )
      .orderBy(asc(media.sortOrder), asc(media.createdAt));

    return rows.map((row) => ({
      ...row,
      visibility: row.visibility === "private" ? "private" : "public",
      publicUrl: getPublicMediaUrl(row.storagePath),
    }));
  });
}

/**
 * Sube una fotografía a Supabase Storage, registra su metadata en `media` (máximo 12 activas)
 * y guarda el evento `media.uploaded` en `audit_logs`.
 */
export async function uploadPropertyMedia(
  organizationId: string,
  actorUserId: string,
  input: UploadPropertyMediaInput
): Promise<UploadPropertyMediaResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validActorId = assertValidUuid(actorUserId, "actorUserId");
  const validPropertyId = assertValidUuid(input.propertyId, "propertyId");
  const validUnitId =
    input.unitId && input.unitId.trim().length > 0
      ? assertValidUuid(input.unitId, "unitId")
      : null;

  const fileBuffer = await input.file.arrayBuffer();
  const fileBytes = new Uint8Array(fileBuffer);
  const fileValidation = validateMediaBuffer(input.file.type, fileBytes);

  if (!fileValidation.valid) {
    return { ok: false, error: fileValidation.error };
  }

  const ext = MIME_TO_EXTENSION[fileValidation.mimeType];
  const storagePath = `${validOrgId}/${validPropertyId}/${crypto.randomUUID()}.${ext}`;
  const altText =
    typeof input.altText === "string" && input.altText.trim().length > 0
      ? input.altText.trim().slice(0, 255)
      : null;
  // Durante el MVP todas las fotografías se almacenan como públicas (MEDIO-01).
  const visibility = "public" as const;
  const bucket = getStorageBucketName();

  return withTenantContext(validOrgId, async (tx) => {
    const propertyCheck = await tx.execute(sql`
      SELECT id
      FROM properties
      WHERE id = ${validPropertyId}::uuid
        AND organization_id = ${validOrgId}::uuid
        AND deleted_at IS NULL
      FOR UPDATE
    `);

    const propertyRows = propertyCheck as unknown as Array<{ id: string }>;
    if (propertyRows.length === 0) {
      return {
        ok: false,
        error: "El alojamiento no existe o no pertenece a tu organización.",
      };
    }

    if (validUnitId) {
      const [unitRow] = await tx
        .select({ id: units.id })
        .from(units)
        .where(
          and(
            eq(units.id, validUnitId),
            eq(units.organizationId, validOrgId),
            eq(units.propertyId, validPropertyId),
            isNull(units.deletedAt)
          )
        )
        .limit(1);

      if (!unitRow) {
        return {
          ok: false,
          error: "La unidad seleccionada no existe en este alojamiento.",
        };
      }
    }

    const [stats] = await tx
      .select({
        activeCount: count(),
        maxOrder: max(media.sortOrder),
      })
      .from(media)
      .where(
        and(
          eq(media.organizationId, validOrgId),
          eq(media.propertyId, validPropertyId),
          isNull(media.deletedAt)
        )
      );

    const activeCount = Number(stats?.activeCount ?? 0);
    if (activeCount >= MAX_MEDIA_PER_PROPERTY) {
      return {
        ok: false,
        error: `Puedes subir hasta ${MAX_MEDIA_PER_PROPERTY} fotografías por alojamiento.`,
      };
    }

    const nextSortOrder =
      stats?.maxOrder !== null && stats?.maxOrder !== undefined
        ? Number(stats.maxOrder) + 1
        : 0;

    const supabase = await getStorageClient();
    const { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(storagePath, fileBuffer, {
        contentType: fileValidation.mimeType,
        upsert: false,
      });

    if (uploadError) {
      return {
        ok: false,
        error: "No se pudo subir la fotografía al almacenamiento. Intenta de nuevo.",
      };
    }

    try {
      const [inserted] = await tx
        .insert(media)
        .values({
          organizationId: validOrgId,
          propertyId: validPropertyId,
          unitId: validUnitId,
          storagePath,
          altText,
          mimeType: fileValidation.mimeType,
          sizeBytes: input.file.size,
          sortOrder: nextSortOrder,
          visibility,
        })
        .returning({
          id: media.id,
          organizationId: media.organizationId,
          propertyId: media.propertyId,
          unitId: media.unitId,
          storagePath: media.storagePath,
          altText: media.altText,
          mimeType: media.mimeType,
          sizeBytes: media.sizeBytes,
          sortOrder: media.sortOrder,
          visibility: media.visibility,
          createdAt: media.createdAt,
          updatedAt: media.updatedAt,
        });

      if (!inserted) {
        throw new Error("Failed to insert media record.");
      }

      await recordAuditEvent(tx, {
        organizationId: validOrgId,
        actorUserId: validActorId,
        action: "media.uploaded",
        entityType: "media",
        entityId: inserted.id,
        metadata: {
          propertyId: validPropertyId,
          unitId: validUnitId,
          storagePath,
          mimeType: fileValidation.mimeType,
          sizeBytes: input.file.size,
        },
      });

      return {
        ok: true,
        media: {
          ...inserted,
          visibility: inserted.visibility === "private" ? "private" : "public",
          publicUrl: getPublicMediaUrl(inserted.storagePath),
        },
      };
    } catch (error) {
      await supabase.storage.from(bucket).remove([storagePath]).catch(() => undefined);
      throw error;
    }
  });
}

/**
 * Realiza soft-delete de una fotografía en `media`, registra `media.deleted` en `audit_logs`
 * e intenta eliminar el objeto físico en Supabase Storage.
 */
export async function deletePropertyMedia(
  organizationId: string,
  actorUserId: string,
  mediaId: string
): Promise<DeletePropertyMediaResult> {
  const validOrgId = assertValidUuid(organizationId, "organizationId");
  const validActorId = assertValidUuid(actorUserId, "actorUserId");
  const validMediaId = assertValidUuid(mediaId, "mediaId");

  const deletedRecord = await withTenantContext(validOrgId, async (tx) => {
    const [existing] = await tx
      .select({
        id: media.id,
        propertyId: media.propertyId,
        storagePath: media.storagePath,
      })
      .from(media)
      .where(
        and(
          eq(media.id, validMediaId),
          eq(media.organizationId, validOrgId),
          isNull(media.deletedAt)
        )
      )
      .limit(1);

    if (!existing) {
      return null;
    }

    const now = new Date();
    await tx
      .update(media)
      .set({
        deletedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(media.id, validMediaId),
          eq(media.organizationId, validOrgId),
          isNull(media.deletedAt)
        )
      );

    await recordAuditEvent(tx, {
      organizationId: validOrgId,
      actorUserId: validActorId,
      action: "media.deleted",
      entityType: "media",
      entityId: validMediaId,
      metadata: {
        propertyId: existing.propertyId,
        storagePath: existing.storagePath,
      },
    });

    return existing;
  });

  if (!deletedRecord) {
    return {
      ok: false,
      error: "La fotografía no existe o ya fue eliminada.",
    };
  }

  try {
    const supabase = await getStorageClient();
    await supabase.storage
      .from(getStorageBucketName())
      .remove([deletedRecord.storagePath]);
  } catch {
    // El soft-delete y el audit log ya quedaron persistidos; ignorar fallo transitorio en Storage.
  }

  return { ok: true };
}
