# FluxReservas | Contexto de continuidad para Copilot

**Actualizado:** 22 de diciembre de 2026  
**Estado:** Documento de transferencia basado en informes compartidos por Fredy y Antigravity. No equivale a auditoría independiente del repositorio.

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
| 4, Bloque 3B | **Pendiente de implementación**: confirmar, cancelar, reprogramar y controlar concurrencia |
| 4, bloques posteriores | Calendario administrativo y pruebas integrales pendientes |
| 5 | Sitio público, calendario para visitantes, cotizador y WhatsApp pendientes |

## 4. Git y referencias
- `main` después de Entrega 3: merge **`ab99a1d`**, según Antigravity.
- Rama de trabajo Entrega 4: **`feat/entrega-4-availability-reservations`**.
- Bloque 1: **`75967b1`**; Bloque 2: **`1d754b7`**; Bloque 3A: **`70d0ee8`** (último commit reportado para esta rama).
- No consta que Entrega 4 se haya fusionado a `main`.
- GitHub Actions de Entrega 3 se reportó exitoso tras actualizar `actions/checkout` y `actions/setup-node` a v6; el resultado de la ejecución fue reportado por Antigravity.

## 5. Validaciones reportadas más recientes
Bloque 3A: `typecheck`, `lint`, `build` aprobados; **37/37 pruebas unitarias** y **23/23 de integración contra Supabase**. Estas cifras son reportadas, no verificadas independientemente por Copilot.

## 6. Riesgos y verificaciones pendientes
- Antes de piloto: comprobar uso de rol PostgreSQL de mínimo privilegio (`flux_app`) en lugar de rol privilegiado; pruebas E2E autenticadas y respaldo/restauración.
- En Bloque 3B: orden consistente de bloqueos de filas, `FOR UPDATE` en archivado de unidades, manejo de errores `23P01`, transacciones completas y pruebas de concurrencia con datos exclusivamente de prueba.
- No dar por segura la implementación basándose solo en reportes del agente. Revisar cambios y evidencia cuando sea posible.
- Mantener secretos `.env`, tokens y datos personales fuera del repositorio y de los informes.

## 7. Próximo paso autorizado o pendiente
**Última recomendación de Copilot:** continuar con **Entrega 4, Bloque 3B**, mediante implementación incremental de confirmaciones, cancelaciones y reprogramación, sin calendario visual ni fusión a `main` hasta pruebas y revisión. **No hay confirmación de ejecución de Bloque 3B.**

## 8. Método de trabajo
1. Antigravity inspecciona documentación y rama antes de actuar.
2. Implementa únicamente el bloque aprobado y ejecuta pruebas reales.
3. Reporta archivos, resultados, riesgos y commit.
4. Fredy y Copilot revisan antes de autorizar el siguiente bloque.
5. GitHub usa ramas y Pull Requests; no fusionar sin revisión.
6. Mantener mapa conceptual de progreso y modelo relacional actualizados, distinguiendo diseñado, implementado y verificado.

## 9. Documentación fuente en repositorio
`PROJECT_CONTEXT.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/ROADMAP.md`, `docs/PROJECT_STATUS.md`, `docs/CHANGELOG.md`, informes de entregas.

## 10. Regla de actualización
Actualizar este archivo únicamente con autorización de Fredy y después de que la entrega correspondiente haya sido aprobada. Antes de cambiar información existente, revisar y preservar los datos que sigan vigentes.

> **Para retomar en una conversación nueva:** adjunta este archivo y pide: «Continuemos FluxReservas desde el Bloque 3B de la Entrega 4. Primero revisa el estado actual y no modifiques código sin mi autorización». Actualizar este documento después de cada bloque aprobado, únicamente con autorización.
