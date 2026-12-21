# Informe de Entrega Técnica 3 — Alojamientos, Unidades, Fotografías y Auditoría

**Rama:** `feat/entrega-3-properties-units-media`  
**Estado:** COMPLETADA Y VERIFICADA (pendiente de revisión y Pull Request hacia `main`)

---

## 1. Resumen Ejecutivo

Se implementó la **Entrega Técnica 3** de **FluxReservas** mediante el equipo de agentes especializados (`backend-auth-engineer`, `frontend-ui-engineer` y `qa-security-auditor`):
- **Alojamiento único por organización (`DEC-011`):** Alta y edición en `/dashboard/alojamiento` con validación E.164 de WhatsApp, zona horaria IANA (`America/Bogota`) y configuración de reservas para el mismo día (`allow_same_day_booking`).
- **Unidades reservables (`UNITS`):** CRUD en `/dashboard/unidades` con control transaccional de cuota (`SELECT ... FOR UPDATE` sobre `organizations`, límite `max_units = 2` del plan *Emprendedor*), validación `base_price > 0` para unidades activas y bloqueo de archivado si existen ocupaciones activas futuras en `unit_occupancy`.
- **Galería en Supabase Storage (`MEDIA`):** Subida y eliminación en `/dashboard/galeria` con validación de MIME (`jpeg`, `png`, `webp`), tamaño (`<= 5 MB`) y cupo (`<= 12` fotos por alojamiento).
- **Auditoría (`AUDIT_LOGS`):** Registro inmutable de `property.created`, `property.updated`, `unit.created`, `unit.updated`, `unit.archived`, `media.uploaded` y `media.deleted`.

---

## 2. Hallazgo de Seguridad Detectado y Corregido

Durante la auditoría independiente, `qa-security-auditor` detectó que `supabase/migrations/0003_storage_bucket.sql` otorgaba inicialmente políticas `INSERT`/`UPDATE`/`DELETE` al rol `authenticated` sin validar prefijo de organización en el path. Se endureció inmediatamente eliminando esas políticas permisivas y restringiendo toda escritura/eliminación de Storage exclusivamente al servidor mediante `SUPABASE_SERVICE_ROLE_KEY`.

---

## 3. Pruebas Ejecutadas y Resultados Reales

| Comprobación | Comando | Resultado real |
| :--- | :--- | :--- |
| **TypeScript** | `npm run typecheck` | **Aprobado** (código `0`) |
| **ESLint** | `npm run lint` | **Aprobado** (código `0`) |
| **Build producción** | `npm run build` | **Aprobado** (código `0`) |
| **Pruebas unitarias** | `npm run test:unit` | **Aprobado** (`4` archivos, `26/26` pruebas aprobadas) |
| **Pruebas integración (Supabase)** | `npx dotenv run -f .env.local -- npm run test:integration` | **Aprobado** (`2` archivos, `9/9` pruebas aprobadas) |
| **Pruebas E2E Playwright** | `npm run test:e2e` (puerto aislado `3100`) | **Aprobado** (`18/18` pruebas aprobadas en `17.1s`) |
| **Escaneo de secretos** | `git grep` en archivos rastreados | **0 secretos detectados** |

---

## 4. Pasos Previos para Probar la Galería en Vivo

1. Ejecutar `supabase/migrations/0003_storage_bucket.sql` en el **SQL Editor** de Supabase.
2. Añadir `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET="property-media"` y `SUPABASE_SERVICE_ROLE_KEY` (desde **Supabase → Project Settings → API**) en tu `.env.local` local para subir fotografías desde `/dashboard/galeria`.
