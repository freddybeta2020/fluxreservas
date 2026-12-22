/**
 * Módulo de Alojamientos.
 * Responsabilidad: gestión de propiedades y medios asociados (DEC-011).
 */
export const PROPERTIES_MODULE = "properties" as const;

export {
  DEFAULT_PROPERTY_TIMEZONE,
  isValidTimezone,
  normalizeWhatsappNumber,
  validatePropertyInput,
  type PropertyInput,
  type PropertyValidationResult,
  type ValidatedPropertyInput,
} from "./validation";

export {
  getOrganizationProperty,
  upsertOrganizationProperty,
  type PropertyRecord,
  type UpsertPropertyResult,
} from "./service";

export {
  ALLOWED_MEDIA_MIME_TYPES,
  DEFAULT_STORAGE_BUCKET,
  MAX_MEDIA_PER_PROPERTY,
  MAX_MEDIA_SIZE_BYTES,
  deletePropertyMedia,
  detectImageMimeFromBytes,
  getPublicMediaUrl,
  getStorageBucketName,
  listPropertyMedia,
  uploadPropertyMedia,
  validateMediaBuffer,
  validateMediaFile,
  type AllowedMediaMimeType,
  type DeletePropertyMediaResult,
  type MediaFileValidationInput,
  type MediaFileValidationResult,
  type PropertyMediaRecord,
  type UploadPropertyMediaInput,
  type UploadPropertyMediaResult,
} from "./media";

export {
  deleteMediaAction,
  savePropertyAction,
  uploadMediaAction,
  type PropertyActionState,
} from "./actions";
