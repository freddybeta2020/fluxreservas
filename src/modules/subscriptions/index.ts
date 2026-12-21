/**
 * Módulo de Suscripciones.
 * Responsabilidad: asignación de plan Emprendedor y control de límites (max_units).
 */
export const SUBSCRIPTIONS_MODULE = "subscriptions" as const;

export const DEFAULT_PLAN_CODE = "emprendedor" as const;
export const ENTREPRENEUR_MAX_UNITS = 2 as const;
