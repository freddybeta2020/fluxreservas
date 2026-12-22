/**
 * Módulo de Organizaciones.
 * Responsabilidad: gestión de tenants (organization_id), slugs, membresías y onboarding.
 */
export const ORGANIZATIONS_MODULE = "organizations" as const;

export {
  RESERVED_SLUGS,
  normalizeSlug,
  validateOrganizationSlug,
  type SlugValidationResult,
} from "./slug";
export {
  createOrganizationForOwner,
  getUserOrganizations,
  requireActiveOwnerOrganization,
  requireOrganizationAccess,
  type CreateOrganizationInput,
  type CreateOrganizationResult,
  type OwnerOrganizationAuthResult,
  type UserOrganization,
} from "./service";
export {
  createOrganizationAction,
  type CreateOrganizationActionState,
} from "./actions";
