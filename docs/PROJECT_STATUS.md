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
- [x] Entrega Técnica 3 (Correcciones P0/P1 aplicadas): Gestión de alojamiento único (`DEC-011`), unidades con límite transaccional `max_units = 2`, galería en Supabase Storage (`0003_storage_bucket.sql` + validación de *magic bytes* JPEG/PNG/WebP), organización única por propietario (`ALTO-02`), guard centralizado `requireActiveOwnerOrganization` (`ALTO-03`), auditoría en `audit_logs`, vistas `/dashboard/alojamiento`, `/dashboard/unidades` y `/dashboard/galeria`, pruebas unitarias (`28/28`), integración (`12/12` contra Supabase) y E2E (`18/18`).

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
| Reservas        | No iniciado |
| Calendario      | No iniciado |
| Sitios públicos | No iniciado |
| Administración  | No iniciado |
| Suscripciones   | No iniciado |

---

## 6. Estado de las pruebas

Pruebas unitarias:
Ejecutadas (`npm run test:unit`): 4 archivos de pruebas, 28 pruebas aprobadas (`modules.test.ts`: 1/1; `db-context.test.ts`: 10/10; `organizations-slug.test.ts`: 9/9; `properties-units-validation.test.ts`: 8/8 incluyendo magic bytes y `isValidUuid`).

Pruebas de integración:
Ejecutadas contra Supabase PostgreSQL (`npx dotenv run -f .env.local -- npm run test:integration`): 3 archivos, 12/12 pruebas aprobadas (`rls-and-occupancy.test.ts`: 6/6; `properties-units-quota.test.ts`: 3/3; `security-entrega-3.test.ts`: 3/3 cubriendo concurrencia de organización única, estado suspendido y acceso cruzado).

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
Correcciones de seguridad P0 y P1 de la Entrega Técnica 3 en rama `feat/entrega-3-properties-units-media`.

Resultado:
Implementadas validaciones de *magic bytes* (`ALTO-01`), bloqueo de múltiples organizaciones con `FOR UPDATE` (`ALTO-02`), guard centralizado `requireActiveOwnerOrganization` (`ALTO-03`), visibilidad pública MVP (`MEDIO-01`), revalidación de `/dashboard/galeria` + retorno estructurado de `deleteMediaAction` (`MEDIO-02`) y manejo seguro de UUIDs inválidos (`BAJO-02`).

Evidencia:
`npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:unit` (28/28), `npm run test:integration` (12/12 contra Supabase), `npm run test:e2e` (18/18 en 18.7s) y `npm audit --omit=dev` (0 vulnerabilidades).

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
