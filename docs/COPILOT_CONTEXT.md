# FluxReservas | Contexto de continuidad para Copilot

**Actualizado:** 29 de diciembre de 2026  
**Estado:** Documento de continuidad sincronizado tras fusionar en `main` la Entrega 4 (PR #2, `e3940b5`) y la vista dedicada para crear reservas manuales (PR #3, `98c5fd2`).

## 1. Identidad y objetivo
- **Marca prevista:** FluxReservas (nombre técnico anterior: FluxBooking). Dominio `fluxreservas.com` considerado; compra no confirmada.
- **Proyecto local:** `C:\Users\fredd\Documents\fluxbooking`.
- **Repositorio:** https://github.com/freddybeta2020/fluxreservas
- **Producto:** SaaS multi-tenant para alojamientos turísticos: sitio público configurable, unidades, disponibilidad, reservas y solicitudes de cotización por WhatsApp.
- **MVP:** una organización, un alojamiento y un sitio público por propietario; plan Emprendedor con máximo 2 unidades. Precio comercial propuesto: **60.000 COP/mes**, aún por validar.

## 2. Arquitectura y reglas acordadas
- Next.js App Router, TypeScript, Tailwind CSS, Supabase PostgreSQL/Auth/Storage, Drizzle ORM, Vercel previsto.
- Separación multi-tenant por `organization_id`, políticas RLS, claves foráneas compuestas y `withTenantContext` con contexto local transaccional.
- `UNIT_OCCUPANCY` y exclusión GiST para impedir solapamientos de ocupaciones activas.
- Intervalos semiabiertos **[check_in, check_out)**: una reserva del 10 al 12 y otra del 12 al 14 pueden coexistir; del 11 al 13 se solapa.
- Fechas pasadas deshabilitadas para nuevas estancias, según zona horaria del alojamiento.
- Una solicitud por WhatsApp **no bloquea fechas**. El visitante elige unidad, fechas, adultos/niños, ve precio estimado calculado en servidor y abre WhatsApp. El propietario confirma después.
- Las reservas `pending` no generan ocupación; la confirmación debe ser atómica con la inserción de ocupación.

## 3. Entregas reportadas
| Entrega | Estado según informes |
|---|---|
| 0 y 0.1 | Base Next.js, TypeScript, Tailwind, ESLint, Vitest, Playwright y CI implementados |
| 1 | Migraciones iniciales (12 tablas), RLS, Drizzle y restricciones de ocupación implementadas |
| 2 | Supabase Auth, organizaciones, onboarding y panel protegido implementados |
| 3 | Alojamientos, unidades, galería y correcciones P0/P1; **fusionada a `main`** |
| 4, Bloque 1 | Fechas y consultas de disponibilidad implementadas en rama de desarrollo |
| 4, Bloque 2 | Bloqueos manuales y liberación implementados en rama de desarrollo |
| 4, Bloque 3A | Creación de reservas manuales `pending` implementada en rama de desarrollo |
| 4, Bloque 3B | **Implementado y probado en rama**: confirmar, cancelar, reprogramar, orden `units -> reservations -> unit_occupancy` y `FOR UPDATE` en `archiveUnit` |
| 4, Bloque 5A | **Implementado, rediseñado y probado en rama**: calendario mensual estilo Google Calendar `/dashboard/calendario` (Lun-Dom, selector de unidad, barras verdes/naranjas, `[check_in, check_out)`) |
| 4, Bloque 5C-1 | **Implementado y probado en rama**: edición segura de reservas (`updateReservation`, `updateReservationAction`) con anti-deadlock y rollback `23P01` (`9df1a65`) |
| 4, Bloque 5C-2 | **Implementado y probado en rama**: interfaz de edición de reservas (`Editar` en `pending`/`confirmed`) y selector visual inteligente de fechas (`SmartDateRangePicker` con disponibilidad real y `getUnitOccupanciesAction`) |
| 5 | **Planificado / Pendiente**: sitio público dinámico, calendario para visitantes, cotizador y WhatsApp |

## 4. Git y referencias
- `main` después de Entrega 3: merge **`ab99a1d`**, según Antigravity.
- Rama de trabajo Entrega 4: **`feat/entrega-4-availability-reservations`**.
- Bloque 1: **`75967b1`**; Bloque 2: **`1d754b7`**; Bloque 3A: **`70d0ee8`**; Bloque 3B: **`10ae190`** (doc `93434d2`); Bloque 5A: **`18a5811`**, rediseño **`996759b`**, compacto **`d1e635b`**, responsive **`a7397eb`** (`b52e4b7`); Bloque 5B: **`30b63e2`**, correcciones **`f0bc998`**, **`cab505a`**, **`be06296`**, **`5060ab7`**; Bloque 5C-1: **`9df1a65`**; Bloque 5C-2: **`a6a8594`**; ajustes UX **`72acc3d`**; corrección integral UX y vista dedicada (UX-03) en commit actual sobre esta rama.
- Entrega 4 fusionada en `main` (PR #2, merge `e3940b5`) y mejora UX de vista dedicada para `+ Nueva reserva` fusionada en `main` (PR #3, merge `98c5fd2`, desde `feat/ux-dedicated-create-reservation`, commit `5acb41f`).
- GitHub Actions de Entrega 3 se reportó exitoso tras actualizar `actions/checkout` y `actions/setup-node` a v6.

## 5. Validaciones ejecutadas y resultados verificados
Bloque 5C-2 (ejecutado tras los últimos cambios de código y pruebas):
- `npm run typecheck`: **APROBADO**.
- `npm run lint`: **APROBADO**.
- `npm run test:unit`: **55/55 pruebas aprobadas** en 11 archivos (`reservations-client-validation.test.ts`: 6/6, `smart-date-picker.test.ts`: 2/2).
- `npx dotenv run -f .env.local -- npm run test:integration -- --hookTimeout=30000`: **37/37 pruebas aprobadas** en 9 archivos contra Supabase PostgreSQL (`reservations-update.test.ts`: 5/5).
- `npm run build`: **APROBADO**.
- `npm run test:e2e`: **30/30 pruebas aprobadas** en escritorio y móvil (`44.5s`, incluyendo vistas dedicadas de creación y edición, limpieza de errores persistentes, capacidad con `aria-describedby`, sincronización de calendario, edición con fechas pasadas sin cambio de intervalo y flujo real en `reservations-real-e2e.spec.ts`).
- Inspección visual responsive de vistas dedicadas de creación y edición + `SmartDateRangePicker`: **0 desbordamiento** en `320, 375, 390, 768, 1024 y 1440 px`.

## 6. Riesgos y verificaciones pendientes
- Antes de piloto: comprobar uso de rol PostgreSQL de mínimo privilegio (`flux_app`) en producción/runtime en lugar de rol privilegiado; pruebas E2E autenticadas con sesión real de Supabase y respaldo/restauración.
- Entrega 4 pendiente de Pull Request, revisión y merge hacia `main`.
- Sitios públicos dinámicos, cotizador estimado y flujo de consultas por WhatsApp pendientes para Entrega 5.
- Mantener secretos `.env`, tokens y datos personales fuera del repositorio y de los informes.

## 7. Próximo paso recomendado
Revisar la Pull Request de la **Entrega Técnica 4** en la rama `feat/entrega-4-availability-reservations` y autorizar su merge hacia `main` antes de iniciar la **Entrega Técnica 5** (sitio público dinámico, cotizador estimado y consultas por WhatsApp).

## 8. Método de trabajo
1. Antigravity inspecciona documentación y rama antes de actuar.
2. Implementa únicamente el bloque aprobado y ejecuta pruebas reales.
3. Reporta archivos, resultados, riesgos y commit.
4. Fredy y Copilot revisan antes de autorizar el siguiente bloque.
5. GitHub usa ramas y Pull Requests; no fusionar sin revisión.
6. Mantener mapa conceptual de progreso y modelo relacional actualizados, distinguiendo diseñado, implementado y verificado.

## 9. Documentación fuente en repositorio
`PROJECT_CONTEXT.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/ROADMAP.md`, `docs/PROJECT_STATUS.md`, `docs/CHANGELOG.md`, informes de entregas.

## 10. Regla permanente de actualización
Mantener actualizado este archivo después de cada entrega implementada y verificada (preferiblemente dentro del mismo commit de la entrega). Diferenciar claramente entre **Planificado**, **Implementado**, **Probado** y **Pendiente**; no modificar durante auditorías exclusivamente de solo lectura; no incluir secretos ni datos personales; y preservar las decisiones históricas importantes.

> **Para retomar en una conversación nueva:** adjunta este archivo y pide: «Continuemos FluxReservas desde el estado actual de la Entrega 4 (Bloque 3B completado). Primero revisa `docs/COPILOT_CONTEXT.md` y no modifiques código sin mi autorización».
