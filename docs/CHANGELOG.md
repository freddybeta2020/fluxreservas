# FLUXBOOKING
## Registro de cambios (Changelog)

Este archivo registra los hitos reales del proyecto conforme a `DEC-009` y las reglas de `docs/ROADMAP.md`.

> **Nota:** El proyecto se encuentra en fase de planificación y diseño. Todavía no existe código implementado ni versiones desplegadas.

---

## [0.1.0 - Planificación y diseño conceptual] (En progreso)

### Documentación y definición de producto
- Definición inicial de la visión del producto, público objetivo y alcance preliminar del MVP.
- Creación de la estructura documental base: `PROJECT_CONTEXT.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md` y `docs/PROJECT_STATUS.md`.

### Decisiones de arquitectura y producto (`DEC-011` a `DEC-015`)
- `DEC-011`: Definición de relación `1 organización = 1 alojamiento = 1 sitio público` para el MVP.
- `DEC-012`: Definición de estrategia multi-tenant de defensa en profundidad con `organization_id` obligatorio y Row Level Security (RLS).
- `DEC-013`: Incorporación de `UNIT_OCCUPANCY` como fuente única de verdad e intervalos semiabiertos `[check_in, check_out)` para reutilización del día de salida.
- `DEC-014`: Definición del flujo público de consultas por WhatsApp, validación de huéspedes (`adults`, `children`), cálculo estimado en COP y restricciones de fechas con zona horaria del alojamiento.
- `DEC-015`: Actualización de la hipótesis comercial del plan *Emprendedor* de \$40.000 COP a \$60.000 COP mensuales (pendiente de validación financiera).

### Diseño técnico v0.2 y consolidación
- Actualización de `docs/DATABASE.md` a v0.2 (claves foráneas compuestas, `UNIT_OCCUPANCY`, `AUDIT_LOGS`, campos comerciales de `DEC-014`, separación público/privado y políticas de borrado).
- Actualización de `docs/ARCHITECTURE.md` a v0.2 (monolito modular, superficies pública/privada, RBAC inicial, motor de reservas y concurrencia, subdominios y caché).
- Consolidación documental: eliminación de duplicación de `DEC-013` en `docs/DECISIONS.md`, creación inicial de `README.md` y `docs/CHANGELOG.md`, y sincronización de `PROJECT_CONTEXT.md`, `docs/ROADMAP.md` y `docs/PROJECT_STATUS.md`.

### Entrega Técnica 0 — Inicialización controlada
- Inicialización del proyecto Next.js (16.5.3, App Router) con TypeScript (`strict: true`), Tailwind CSS v4 y ESLint (`eslint-config-next`).
- Creación de estructura modular base por dominios en `src/modules/` (10 módulos) y `src/shared/`, más página inicial de verificación en `src/app/page.tsx`.
- Validaciones ejecutadas y aprobadas: `npm run typecheck`, `npm run lint` y `npm run build` (sin conexión a base de datos, Auth ni servicios externos).

### Entrega Técnica 0.1 — Calidad, pruebas automatizadas y seguridad
- Configuración de Vitest (`vitest.config.mts`) con resolución de alias `@/*`, cobertura v8 y prueba inicial en `tests/unit/modules.test.ts`.
- Configuración de Playwright (`playwright.config.ts`) para escritorio y móvil con prueba inicial en `tests/e2e/home.spec.ts`.
- Corrección de `src/app/icon.svg` para eliminar el error `404` de favicon detectado por la prueba E2E.
- Refuerzo de `.gitignore` para llaves privadas, `.vercel` y artefactos de cobertura/pruebas.
- Creación de workflow de CI para Pull Requests en `.github/workflows/ci.yml`.
- Auditoría inicial documentada en `docs/AUDIT_ENTREGA_0.md` e informe de entrega en `docs/ENTREGA_0_1_REPORT.md`.

### Entrega Técnica 1 — Base de datos, RLS y Contexto Multi-Tenant
- Integración de Drizzle ORM (`drizzle-orm`, `postgres`, `drizzle-kit`) con `prepare: false` para Supavisor Transaction pooling.
- Creación y verificación en Supabase de migración SQL `supabase/migrations/0001_init.sql` (12 tablas de `DATABASE.md` v0.2, `btree_gist`, `EXCLUDE USING GiST`, FKs compuestas, `FORCE ROW LEVEL SECURITY`, rol `flux_app`, función pública `get_public_site_by_slug` sin PII y seed del plan `emprendedor` a `$60.000 COP`).
- Implementación de `src/shared/db/` (`schema.ts`, `client.ts`, `context.ts` con `withTenantContext` / `set_config` local).
- Pruebas unitarias (`tests/unit/db-context.test.ts`: 11/11 aprobadas) e integración contra Supabase PostgreSQL (`tests/integration/rls-and-occupancy.test.ts`: 6/6 aprobadas).

### Entrega Técnica 2 — Identidad, Supabase Auth y Organizaciones (En revisión)
- Integración de `@supabase/supabase-js` y `@supabase/ssr` con verificación estricta `supabase.auth.getUser()` en servidor y sincronización en `public.users`.
- Implementación de rutas `/login`, `/registro`, `/recuperar-contrasena`, `/recuperar-contrasena/nueva`, `/auth/callback` (protegido contra Open Redirect), `/onboarding` y `/dashboard`.
- Creación atómica de organización (`organizations`, `organization_members`, `subscriptions` plan `emprendedor`, `site_settings`, `audit_logs`) con `set_config` local y validación de `slug` DNS/reservados.
- Nueva migración `supabase/migrations/0002_user_memberships_fn.sql` (`get_user_organizations` con `SECURITY DEFINER` y `SET search_path = public, pg_temp`).
- Pruebas unitarias ampliadas (`tests/unit/organizations-slug.test.ts`: 20/20 pruebas aprobadas) y suite E2E `tests/e2e/auth-routes.spec.ts`.

### Entrega Técnica 3 — Alojamientos, Unidades, Fotografías y Auditoría (En revisión)
- Implementación de `src/modules/audit/` (`recordAuditEvent` en `audit_logs`), `src/modules/properties/` (alojamiento único `DEC-011`, WhatsApp E.164, zona horaria, `allow_same_day_booking` y galería `media`), y `src/modules/units/` (cuota `max_units = 2` serializada con `FOR UPDATE`, regla `base_price > 0` para activar y bloqueo de archivado si hay ocupaciones futuras).
- Creación de `supabase/migrations/0003_storage_bucket.sql` para el bucket `property-media` (lectura pública, escritura/eliminación exclusiva desde el servidor vía `SUPABASE_SERVICE_ROLE_KEY`).
- Nuevas vistas en `/dashboard/alojamiento`, `/dashboard/unidades` y `/dashboard/galeria`, más resumen real en `/dashboard`.
- Pruebas unitarias (`26/26`), integración contra Supabase (`9/9`) y Playwright E2E (`18/18` en puerto aislado `3100`).
- Correcciones de seguridad P0/P1 de Entrega 3: validación de *magic bytes* (JPEG/PNG/WebP), bloqueo serializado de segunda organización por propietario (`FOR UPDATE`), guard `requireActiveOwnerOrganization` (organización y suscripción activas), visibilidad pública única en MVP, revalidación de `/dashboard/galeria`, retorno estructurado en `deleteMediaAction` y captura segura de UUIDs inválidos (`28/28` unitarias, `12/12` integración contra Supabase, `18/18` E2E, `0` vulnerabilidades en producción).

### Entrega Técnica 4 — Bloque 1: Motor de Fechas y Disponibilidad (En progreso)
- Creación de `src/shared/dates/index.ts` (validación estricta `YYYY-MM-DD`, cálculo de noches, intervalos semiabiertos `[check_in, check_out)`, zona horaria IANA y validación de `allowSameDayBooking`).
- Implementación de `src/modules/availability/service.ts` (`checkUnitAvailability` y `listUnitActiveOccupancies` sobre `unit_occupancy` con `status = 'active'` y `withTenantContext`).
- Pruebas unitarias (`tests/unit/availability-dates.test.ts`: 33/33 totales) e integración contra Supabase (`tests/integration/availability-query.test.ts`: 15/15 totales).

### Entrega Técnica 4 — Bloque 2: Bloqueos Manuales de Disponibilidad (En progreso)
- Creación de `src/modules/availability/validation.ts` (`validateManualBlockInput`, `isPostgresExclusionViolation` para `23P01`) y `src/modules/availability/actions.ts` (`createManualBlockAction`, `releaseManualBlockAction` con `requireActiveOwnerOrganization`).
- Implementación en `src/modules/availability/service.ts` de `createManualBlock` (`FOR UPDATE OF u`, rechazo de unidades inactivas/ajenas, prevención atómica `EXCLUDE USING GiST`) y `releaseManualBlock` (liberación atómica con `status = 'released'` y auditoría en `audit_logs`).
- Pruebas unitarias (`34/34`) e integración contra Supabase (`tests/integration/manual-blocks.test.ts`: `20/20` totales, incluyendo concurrencia simultánea).

### Entrega Técnica 4 - Bloque 3A: Creación de Reservas Manuales Pendientes (en rama `feat/entrega-4-availability-reservations`)
- Implementadas validaciones (`src/modules/reservations/validation.ts`), servicio transaccional (`src/modules/reservations/service.ts`) y Server Action protegida (`src/modules/reservations/actions.ts`) para `createPendingReservation` con estado exclusivo `pending`, sin insertar filas en `UNIT_OCCUPANCY`.
- Recálculo de `estimatedPrice` en servidor (`basePricePerNight * nights`), validación de `agreedPrice >= 0`, capacidad (`adults >= 1`, `children >= 0`, `adults + children <= maxCapacity`), fechas/zona horaria, `FOR UPDATE` sobre la unidad, aislamiento multi-tenant (`withTenantContext`) y auditoría `reservation.created` sin PII en `audit_logs`.
- Pruebas unitarias (`tests/unit/reservations-validation.test.ts`: `37/37` totales) e integración contra Supabase (`tests/integration/pending-reservations.test.ts`: `23/23` totales, verificando creación `pending`, capacidad, aislamiento, ausencia de `UNIT_OCCUPANCY` y múltiples reservas pendientes simultáneas).

### Entrega Técnica 4 - Bloque 3B: Confirmaciones, Cancelaciones y Reprogramación (en rama `feat/entrega-4-availability-reservations`)
- Implementados `confirmReservation`, `cancelReservation`, `rescheduleConfirmedReservation` y sus Server Actions protegidas (`src/modules/reservations/service.ts`, `validation.ts`, `actions.ts`).
- Incorporado bloqueo `FOR UPDATE` en `archiveUnit` (`src/modules/units/service.ts`) y orden consistente de bloqueos (`units` -> `reservations` -> `unit_occupancy`) para evitar deadlocks y carreras entre archivado y confirmación.
- Centralizado `isPostgresExclusionViolation` en `src/shared/db/errors.ts` para manejo atómico de `23P01` (`EXCLUDE USING GiST`) con rollback transaccional y auditoría sin PII (`reservation.confirmed`, `reservation.cancelled`, `reservation.rescheduled`).
- Pruebas unitarias (`tests/unit/reservations-validation.test.ts`: `38/38` totales) e integración contra Supabase (`tests/integration/reservations-lifecycle.test.ts`: `30/30` totales, cubriendo confirmación, duplicados, bloqueos manuales, confirmaciones simultáneas, cancelaciones, liberación de fechas, reprogramación con rollback, aislamiento multi-tenant y carrera `archiveUnit` vs `confirmReservation`).

### Entrega Técnica 4 - Bloque 5A: Calendario Administrativo Visual (en rama `feat/entrega-4-availability-reservations`)
- Implementada ruta protegida `/dashboard/calendario` (`src/app/(dashboard)/dashboard/calendario/page.tsx`, `admin-calendar-view.tsx`) y enlace en `DashboardNav`.
- Implementados helpers puros en `src/modules/availability/calendar.ts` para navegación mensual (`?month=YYYY-MM`), construcción de días y resolución visual de medio día `[check_in, check_out)` para fechas consecutivas sin ambigüedad ni exposición de PII.
- Pruebas unitarias (`tests/unit/calendar-view.test.ts`: `41/41` totales), integración (`30/30`) y E2E (`tests/e2e/dashboard-routes.spec.ts`: `22/22` en escritorio y móvil).

### Entrega Técnica 4 - Rediseño UX/UI Bloque 5A: Calendario Mensual estilo Google Calendar (en rama `feat/entrega-4-availability-reservations`)
- Rediseñado `/dashboard/calendario` (`AdminCalendarView`, `page.tsx`) a calendario mensual tradicional de 7 columnas (Lunes a Domingo), casillas amplias, selector de unidad (`?unit=...`), barras verdes para reservas confirmadas, barras naranjas para bloqueos manuales, día actual destacado y resumen cronológico móvil.
- Añadidos `buildMondayFirstMonthGrid` y `resolveDayOccupancySegments` en `src/modules/availability/calendar.ts` para visualizar entradas, estadías y salidas `[check_in, check_out)` el mismo día sin ambigüedad.
- Ajuste UX/UI compacto en `/dashboard/calendario`: reducción de altura de casillas (~35% en escritorio a `80px`, `72px` en tableta, `56px` en móvil), tarjetas de métricas y espaciado vertical manteniendo las 7 columnas Lun-Dom, selector de unidad, colores y representación `[check_in, check_out)`.
- Corrección responsive Mobile-First en `/dashboard/calendario`: selector de unidad al 100% en móvil (`w-full min-w-0`), barra de navegación de 3 columnas compactas, métricas en tira de 4 columnas, leyenda condensada y verificación visual en 320, 375, 390, 768, 1024 y 1440 px sin desbordamiento horizontal.
- Pruebas unitarias (`tests/unit/calendar-view.test.ts`: `42/42` totales), integración (`30/30`) y E2E (`22/22` en escritorio y móvil, `17.7s`).

### Entrega Técnica 4 - Bloque 5B: Gestión Administrativa de Reservas y Bloqueos (en rama `feat/entrega-4-availability-reservations`)
- Implementada ruta protegida `/dashboard/reservas` (`src/app/(dashboard)/dashboard/reservas/page.tsx`, `reservations-manager.tsx`) y enlace en `DashboardNav`.
- Añadidas consultas multi-tenant `listOrganizationReservations` (`src/modules/reservations/service.ts`) y `listOrganizationActiveManualBlocks` (`src/modules/availability/service.ts`) dentro de `withTenantContext`.
- Integrada selección interactiva de fechas/rangos y gestión de bloqueos manuales (`+ Bloquear fechas` y liberación con confirmación) en `/dashboard/calendario`, reutilizando `createPendingReservationAction`, `confirmReservationAction`, `cancelReservationAction`, `rescheduleConfirmedReservationAction`, `createManualBlockAction` y `releaseManualBlockAction`.
- Pruebas unitarias (`tests/unit/reservations-manager.test.ts`, `reservations-actions.test.ts`: `46/46` totales), integración (`tests/integration/reservations-queries.test.ts`: `32/32` totales), E2E (`24/24`) e inspección visual en `320-1440 px`.
- Corregida recursión en `revalidateReservationPaths` (`src/modules/reservations/actions.ts`) y convertidos a controlados los campos de `+ Nueva reserva` en `reservations-manager.tsx` para conservar datos ante errores de validación.
- Añadida validación previa accesible en cliente (`src/modules/reservations/client-validation.ts`), `noValidate`, resaltado de campos inválidos (`aria-invalid`), notificaciones `role="alert" aria-live="assertive"` y manejo de errores inesperados en `reservations-manager.tsx` (`51/51` unitarias con `reservations-client-validation.test.ts`).
- Eliminado `action={...}` de los formularios `+ Nueva reserva` y `Reprogramar` en `reservations-manager.tsx` usando `onSubmit` + `event.preventDefault()` + `startTransition` para evitar el reinicio automático de React 19 y añadido test de regresión real en Chromium (`tests/e2e/reservations-form-regression.spec.ts`: `26/26` E2E).
- Añadido control de hidratación (`useSyncExternalStore` + `data-hydrated`) y `method="post"` en los formularios de `reservations-manager.tsx` para impedir envíos GET previos a la hidratación, y creada prueba E2E real autenticada contra Next.js + Supabase Auth + PostgreSQL (`tests/e2e/reservations-real-e2e.spec.ts`: `28/28` E2E en escritorio y móvil).

### Entrega Técnica 4 - Bloque 5C-1: Edición Segura de Reservas (en rama `feat/entrega-4-availability-reservations`)
- Implementados `validateUpdateReservationInput` (`src/modules/reservations/validation.ts`), `updateReservation` (`service.ts`) y `updateReservationAction` (`actions.ts`) para editar reservas `pending` y `confirmed` (rechazando `cancelled`).
- Incorporado bloqueo determinístico `FOR UPDATE` sobre `units` ordenado por UUID para evitar deadlocks en cambios de unidad concurrentes, recálculo de `estimatedPrice` en servidor, actualización atómica de `unit_occupancy` con rollback `23P01` y auditoría `reservation.updated` sin PII.
- Pruebas unitarias (`52/52`) e integración contra Supabase (`tests/integration/reservations-update.test.ts`: `36/36` totales).

### Entrega Técnica 4 - Bloque 5C-2: Edición Visual y Selector Inteligente de Fechas (en rama `feat/entrega-4-availability-reservations`)
- Implementado `SmartDateRangePicker` (`src/app/(dashboard)/dashboard/reservas/smart-date-range-picker.tsx`) con calendario mensual de 7 columnas (Lun-Dom), selección interactiva de entrada y salida, diferenciación visual de ocupaciones por reserva, bloqueos manuales y días de salida disponibles para nueva entrada `[check_in, check_out)`.
- Añadida Server Action protegida `getUnitOccupanciesAction` (`src/modules/availability/actions.ts`) y soporte `excludeReservationId` en `listUnitActiveOccupancies` (`src/modules/availability/service.ts`) sin exponer PII ni `reservationId`.
- Incorporado botón `Editar` y formulario completo de edición para reservas `pending` y `confirmed` en `reservations-manager.tsx` reutilizando `updateReservationAction` y conservando los datos ante errores.
- Pruebas unitarias (`tests/unit/smart-date-picker.test.ts`: `54/54` totales), integración (`36/36`), Playwright E2E (`28/28` con flujo real de creación + edición + persistencia tras recargar) e inspección visual responsive en `320, 375, 390, 768, 1024 y 1440 px` sin desbordamiento horizontal.
- Ajustes finales UX Bloque 5C-2: edición libre de adultos/niños (permite vacío temporal sin forzar `1` y bloquea negativos), validación inmediata de capacidad (`"Esta unidad admite máximo X huéspedes."` con `role="alert"` y `aria-invalid`), bloqueo de acciones simultáneas por fila, confirmación al descartar cambios sin guardar y prevención de doble envío (`30/30` E2E en escritorio y móvil).
- Corrección integral UX (Validaciones y Vista Dedicada de Edición UX-03): limpieza inmediata de errores de servidor/cliente obsoletos sin duplicación; diferenciación entre edición de datos sin cambio de fechas (permitiendo reservas existentes con `check_in` pasado) y reprogramación; alertas de capacidad debajo de `Adultos`/`Niños` con `aria-describedby`; sincronización de `SmartDateRangePicker` con inputs manuales; vista dedicada de edición que oculta listado/filtros, protege cambios pendientes (`beforeunload`, `Descartar cambios`, `← Volver al listado`) y conserva filtros al regresar (`55/55` unitarias, `37/37` integración, `30/30` E2E).
- Mejora UX — Vista dedicada para `+ Nueva reserva` (en rama `feat/ux-dedicated-create-reservation`): oculta listado, filtros y estadísticas al crear reservas manuales, reutilizando el patrón de `Editar reserva` con `SmartDateRangePicker`, botones `Guardar como pendiente`, `Descartar` y `← Volver al listado`, advertencia de cambios sin guardar y conservación de filtros al regresar (`55/55` unitarias, `37/37` integración, `30/30` E2E en `44.5s`).
