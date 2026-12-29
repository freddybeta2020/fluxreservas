# FLUXBOOKING

## Estado actual del proyecto

**Proyecto:** FluxBooking
**Versión:** 0.1.0 (planificada)
**Fase actual:** Arquitectura técnica conceptual (Fase 2 en progreso)
**Estado general:** En planificación y diseño (sin código implementado)
**Responsable:** Jhon Fredy Betancur

---

## 1. Resumen ejecutivo

FluxBooking es una plataforma SaaS orientada
a propietarios de alojamientos turísticos.

Permitirá crear páginas web mediante plantillas
y administrar la disponibilidad de unidades
de alojamiento desde un panel centralizado.

El proyecto se encuentra actualmente
en fase de planificación.

Todavía no se ha iniciado el desarrollo
de la aplicación.

---

## 2. Avances completados

- [x] Definición inicial de la idea de negocio.
- [x] Identificación del público objetivo.
- [x] Propuesta inicial de suscripción mensual.
- [x] Definición preliminar del MVP.
- [x] Creación de la estructura documental.
- [x] Creación de PROJECT_CONTEXT.md.
- [x] Creación de DECISIONS.md.
- [x] Creación de ROADMAP.md.
- [x] Creación de PROJECT_STATUS.md.
- [x] Definición de decisiones DEC-011 a DEC-015.
- [x] Diseño conceptual de base de datos (docs/DATABASE.md v0.2).
- [x] Diseño conceptual de arquitectura (docs/ARCHITECTURE.md v0.2).
- [x] Creación de README.md y docs/CHANGELOG.md.
- [x] Entrega Técnica 0: Inicialización controlada de Next.js (App Router), TypeScript, Tailwind CSS, ESLint, estructura modular en `src/modules/` y página inicial verificada.
- [x] Entrega Técnica 0.1: Configuración de Vitest (cobertura v8), Playwright (desktop y móvil), GitHub Actions CI para Pull Requests, refuerzo de `.gitignore` y corrección de `src/app/icon.svg`.
- [x] Entrega Técnica 1: Migración SQL `0001_init.sql` aplicada en Supabase, esquema Drizzle ORM, `withTenantContext` (`SET LOCAL`), `.env.example` y pruebas unitarias (`11/11`) e integración RLS/GiST (`6/6`) verificadas contra PostgreSQL real.
- [x] Entrega Técnica 2: Autenticación con Supabase Auth SSR (`/login`, `/registro`, `/recuperar-contrasena`, `/auth/callback`), creación atómica de organización en `/onboarding`, `0002_user_memberships_fn.sql` (`get_user_organizations`), `/dashboard` protegido y pruebas unitarias (`20/20`).
- [x] Entrega Técnica 3: Gestión de alojamiento único (`DEC-011`), unidades con límite transaccional `max_units = 2`, galería en Supabase Storage (`0003_storage_bucket.sql` + validación de *magic bytes* JPEG/PNG/WebP), organización única por propietario (`ALTO-02`), guard centralizado `requireActiveOwnerOrganization` (`ALTO-03`), auditoría en `audit_logs`, vistas `/dashboard/alojamiento`, `/dashboard/unidades` y `/dashboard/galeria` (fusionada a `main` en `ab99a1d`).
- [ ] Entrega Técnica 4 — Bloque 2 (Completado en rama `feat/entrega-4-availability-reservations`): Bloqueos manuales de disponibilidad (`createManualBlock`, `releaseManualBlock`, `createManualBlockAction`, `releaseManualBlockAction`) con `FOR UPDATE`, `EXCLUDE USING GiST` (`23P01`), RLS, auditoría y pruebas de concurrencia.
- [ ] Entrega Técnica 4 — Bloque 3A (Completado en rama `feat/entrega-4-availability-reservations`): Creación de reservas manuales en estado `pending` (`createPendingReservation`, `createPendingReservationAction`) sin inserción en `UNIT_OCCUPANCY`, recálculo de `estimatedPrice` en servidor, validación de capacidad/fechas/zona horaria, `FOR UPDATE` sobre unidad, auditoría `reservation.created` sin PII y pruebas unitarias/integración.
- [ ] Entrega Técnica 4 — Bloque 3B (Completado en rama `feat/entrega-4-availability-reservations`): Ciclo de vida de reservas (`confirmReservation`, `cancelReservation`, `rescheduleConfirmedReservation` y Server Actions protegidas) con orden consistente de bloqueos (`units` -> `reservations` -> `unit_occupancy`), `FOR UPDATE` en `archiveUnit`, manejo atómico de `EXCLUDE USING GiST` (`23P01`) con rollback transaccional, auditoría sin PII y pruebas de concurrencia.
- [ ] Entrega Técnica 4 — Bloque 5A (Completado, rediseñado y optimizado responsive en rama `feat/entrega-4-availability-reservations`): Calendario administrativo visual estilo Google Calendar en `/dashboard/calendario` (`AdminCalendarView`, 7 columnas Lunes a Domingo, Mobile-First sin desbordamiento desde 320px, selector de unidad al 100% en móvil, barra compacta de navegación/métricas/leyenda, barras verdes y naranjas con entrada/salida el mismo día `[check_in, check_out)`).
- [ ] Entrega Técnica 4 — Bloque 5B (Completado en rama `feat/entrega-4-availability-reservations`): Gestión administrativa de reservas (`/dashboard/reservas`) con filtros por estado/unidad/fecha, creación manual `pending` (`+ Nueva reserva`), confirmar, cancelar, reprogramar, detalles y bloqueo/liberación manual integrada desde `/dashboard/calendario` con selección de fechas/rangos.
- [ ] Entrega Técnica 4 — Bloque 5C-1 (Completado en rama `feat/entrega-4-availability-reservations`): Edición segura de reservas (`validateUpdateReservationInput`, `updateReservation`, `updateReservationAction`) para estados `pending` y `confirmed` (rechaza `cancelled`) con bloqueo determinístico de unidades (`FOR UPDATE` ordenado por UUID anti-deadlock), actualización atómica de `unit_occupancy` con rollback `23P01` y auditoría `reservation.updated` sin PII.
- [ ] Entrega Técnica 4 — Bloque 5C-2 (Completado en rama `feat/entrega-4-availability-reservations`): Interfaz de edición completa de reservas (`Editar` en filas `pending` y `confirmed`, nunca en `cancelled`) reutilizando `updateReservationAction` y selector visual inteligente de fechas reutilizable (`SmartDateRangePicker` con disponibilidad real vía `getUnitOccupanciesAction`, exclusión de ocupación propia en edición `confirmed`, respeto a `[check_in, check_out)` y reutilización del día de salida).

---

## 3. Trabajo en progreso

Actualmente:

- Base técnica inicializada (Entrega Técnica 0) sin lógica de negocio ni conexiones externas.
- Pendiente selección definitiva de ORM (Drizzle recomendado), proveedor de Auth, Storage y Cloud antes de la Entrega 1.

No hay funcionalidades de negocio implementadas.

---

## 4. Próximas tareas

Prioridad alta:

1. Seleccionar proveedor de autenticación gestionada.
2. Seleccionar ORM compatible con RLS y `EXCLUDE USING GiST`.
3. Seleccionar plataforma cloud (Wildcard SSL) y PostgreSQL gestionado.
4. Seleccionar servicio de almacenamiento de objetos y límites de `MEDIA`.
5. Validar financieramente el plan Emprendedor ($60.000 COP/mes).

Prioridad media:

6. Diseñar las interfaces UX/UI (Fase 3).
7. Definir la primera plantilla.
8. Preparar el entorno de desarrollo (Fase 4).

---

## 5. Estado de los módulos

| Módulo          | Estado      |
| --------------- | ----------- |
| Autenticación   | Implementado (Entrega 2) |
| Organizaciones  | Implementado base/onboarding (Entrega 2) |
| Alojamientos    | Implementado (Entrega 3) |
| Unidades        | Implementado (Entrega 3) |
| Reservas        | Completado en rama (pendiente merge) |
| Calendario      | En progreso (Disponibilidad + Bloqueos manuales Bloques 1-2) |
| Sitios públicos | No iniciado |
| Administración  | No iniciado |
| Suscripciones   | No iniciado |

---

## 6. Estado de las pruebas

Pruebas unitarias:
Ejecutadas (`npm run test:unit`): 11 archivos de pruebas, 55 pruebas aprobadas (`modules.test.ts`: 1/1; `db-context.test.ts`: 10/10; `organizations-slug.test.ts`: 9/9; `properties-units-validation.test.ts`: 8/8; `availability-dates.test.ts`: 6/6; `reservations-validation.test.ts`: 5/5; `calendar-view.test.ts`: 4/4; `reservations-manager.test.ts`: 2/2; `reservations-actions.test.ts`: 2/2; `reservations-client-validation.test.ts`: 6/6; `smart-date-picker.test.ts`: 2/2).

Pruebas de integración:
Ejecutadas contra Supabase PostgreSQL (`npx dotenv run -f .env.local -- npm run test:integration -- --hookTimeout=30000`): 9 archivos, 37/37 pruebas aprobadas (`rls-and-occupancy.test.ts`: 6/6; `properties-units-quota.test.ts`: 3/3; `security-entrega-3.test.ts`: 3/3; `availability-query.test.ts`: 3/3; `manual-blocks.test.ts`: 5/5; `pending-reservations.test.ts`: 3/3; `reservations-lifecycle.test.ts`: 7/7; `reservations-queries.test.ts`: 2/2; `reservations-update.test.ts`: 5/5 cubriendo edición `pending`/`confirmed`, edición de datos con fechas originales pasadas sin cambio de intervalo, rechazo `cancelled`, capacidad, cambio de unidad/fechas con rollback `23P01`, concurrencia cruzada sin deadlock, aislamiento multi-tenant y auditoría sin PII).

Pruebas E2E (`npm run test:e2e`):
30/30 aprobadas en escritorio y móvil (`48.8s`), incluyendo protección sin sesión de `/dashboard/calendario` y `/dashboard/reservas`, regresión de interacción en React 19 (`tests/e2e/reservations-form-regression.spec.ts`: vista dedicada de edición, limpieza inmediata de errores obsoletos, capacidad junto a Adultos/Niños con `aria-describedby`, sincronización de `SmartDateRangePicker`, edición con fechas pasadas sin cambio de intervalo, conservación de filtros, descarte con confirmación y anti-doble envío) y prueba E2E real autenticada contra Next.js + Supabase Auth + PostgreSQL (`tests/e2e/reservations-real-e2e.spec.ts`).

Pruebas end-to-end:
Ejecutadas (`npm run test:e2e` en puerto aislado 3100): 18/18 pruebas aprobadas en 18.7s (`desktop-chromium` y `mobile-chromium`).

Pruebas de seguridad:
Ejecutadas (`npm audit --omit=dev`: 0 vulnerabilidades en producción; validación de magic bytes JPEG/PNG/WebP; organización única serializada con `FOR UPDATE`; guard `requireActiveOwnerOrganization`; `FORCE ROW LEVEL SECURITY` verificado contra Supabase).

Pruebas responsive:
Verificadas en `/` mediante Playwright (`mobile-chromium` sin desbordamiento horizontal).

Validaciones estáticas y de compilación:
- `npm run typecheck` (`tsc --noEmit`): Aprobado.
- `npm run lint` (`eslint .`): Aprobado.
- `npm run build` (`next build` 16.5.3 Turbopack): Aprobado.

Motivo de pruebas funcionales pendientes:
La lógica de negocio, autenticación y base de datos se implementarán a partir de la Entrega Técnica 1.

---

## 7. Problemas conocidos

No existen errores de ejecución registrados.

Esto no significa que el sistema esté libre
de errores, sino que todavía no se ha
desarrollado ni probado.

---

## 8. Riesgos identificados

- Rentabilidad del plan de $60.000 COP.
- Complejidad de integraciones externas.
- Seguridad de datos entre organizaciones.
- Prevención de reservas duplicadas.
- Costos de infraestructura.
- Escalabilidad del servicio.
- Dependencia de servicios externos.

---

## 9. Decisiones pendientes

- Confirmación definitiva del stack tecnológico.
- Selección del proveedor de autenticación.
- Selección de infraestructura.
- Diseño de la base de datos.
- Definición del sistema de pagos.
- Validación comercial del precio inicial.

---

## 10. Último avance

Actividad:
Entrega Técnica 4 - Corrección integral UX (Validaciones y Vista Dedicada de Edición, UX-03) en rama `feat/entrega-4-availability-reservations`.

Resultado:
Corregida la persistencia de errores obsoletos (`updateState.error`, `createState.error`, `editInvalidFields`, `invalidFields`) sin duplicación entre cabecera y formulario; diferenciada la edición de datos de huésped/notas con fechas originales pasadas sin cambio de intervalo frente a la reprogramación; reubicada la alerta de capacidad inmediatamente debajo de `Adultos`/`Niños` con `aria-describedby` y `aria-invalid`; sincronizado `SmartDateRangePicker` ante cambios manuales en `checkIn`; e implementada la vista dedicada de edición que oculta listado y filtros, protege cambios pendientes (`Descartar cambios`, `← Volver al listado`, `beforeunload`) y conserva filtros al regresar.

Evidencia:
`npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:unit` (55/55), `npm run test:integration -- --hookTimeout=30000` (37/37 contra Supabase PostgreSQL real), `npm run test:e2e` (30/30 en escritorio y móvil en `48.8s`) e inspección visual responsive sin desbordamiento (`320, 375, 390, 768, 1024 y 1440 px`).

---

## 11. Reglas de actualización

Este archivo deberá actualizarse cuando:

1. Se complete una funcionalidad.
2. Se detecte un problema importante.
3. Se modifique la arquitectura.
4. Se ejecute una batería de pruebas.
5. Se publique una nueva versión.
6. Se tome una decisión relevante.

Cada actualización deberá indicar:

- Fecha.
- Cambio realizado.
- Responsable.
- Estado.
- Evidencia verificable.
- Problemas pendientes.

Nunca se deberán inventar avances
ni resultados de pruebas.
