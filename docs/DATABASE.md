# FLUXBOOKING
## Diseño conceptual de la base de datos

**Estado:** Diseño conceptual actualizado (pendiente de diseño físico y migraciones)  
**Versión:** 0.2  
**Motor propuesto:** PostgreSQL (con extensión `btree_gist`)  
**Arquitectura:** SaaS multi-tenant con base de datos compartida y Row Level Security (RLS)  
**Referencias vigentes:** `DEC-011`, `DEC-012`, `DEC-013`, `DEC-014`, `DEC-015` en `docs/DECISIONS.md`

---

## 1. Objetivo

Definir el diseño conceptual de datos v0.2 para FluxBooking en PostgreSQL, garantizando:

- Aislamiento estricto entre organizaciones (multi-tenancy).
- Integridad referencial intra-tenant mediante claves foráneas compuestas.
- Prevención atómica de reservas duplicadas y solapamientos con bloqueos administrativos.
- Soporte completo para el flujo de consultas por WhatsApp, huéspedes, tarifas estimadas y precios acordados.
- Trazabilidad de operaciones críticas y protección de datos personales.
- Capacidad de evolución desde el MVP hacia una plataforma SaaS comercial.

> **Nota de estado:** Este documento es un diseño conceptual. No se han creado tablas reales, no se han ejecutado migraciones y no se han realizado pruebas de base de datos.

---

## 2. Alcance del MVP en el modelo de datos

En coherencia con `DEC-011` a `DEC-014`, el modelo soporta para el MVP:

1. **Una organización por negocio**, con **un único alojamiento (`PROPERTIES`) permitido durante el MVP** (manteniendo la estructura preparada para `1:N` en versiones futuras).
2. **Un sitio web público por organización/alojamiento**, identificado mediante subdominio único (`slug`).
3. **Hasta 2 unidades reservables** bajo el plan inicial *Emprendedor*, sin pasarela de pagos automatizada en el MVP.
4. **Control de ocupación unificado (`UNIT_OCCUPANCY`)** con intervalos semiabiertos `[start_date, end_date)` / `[check_in, check_out)`.
5. **Consultas públicas por WhatsApp** sin escritura en `RESERVATIONS` desde el sitio público; el propietario registra y confirma las reservas manualmente en el panel administrativo.
6. **Roles en el MVP:** Propietario de organización (`owner`), Administrador de plataforma (`platform_admin`) y Visitante público (no autenticado). El rol de Colaborador se pospone para una versión posterior.

---

## 3. Entidades

El modelo conceptual v0.2 se compone de 11 entidades:

1. `USERS`: Usuarios registrados y su vínculo con el proveedor de autenticación gestionado.
2. `ORGANIZATIONS`: Negocios registrados (tenants) y su subdominio (`slug`).
3. `ORGANIZATION_MEMBERS`: Membresía que asocia usuarios con organizaciones y su rol.
4. `PROPERTIES`: Alojamientos turísticos (restringido a 1 activo por organización durante el MVP).
5. `UNITS`: Unidades reservables dentro de un alojamiento (cabaña, habitación, domo, finca completa).
6. `RESERVATIONS`: Reservas registradas y gestionadas desde el panel administrativo.
7. `UNIT_OCCUPANCY`: Fuente única de verdad para intervalos de fechas ocupadas (reservas confirmadas y bloqueos manuales). Reemplaza a `AVAILABILITY_BLOCKS` (cuyo historial conceptual permanece en `DEC-013`).
8. `MEDIA`: Metadatos y referencias a fotografías en almacenamiento de objetos.
9. `SITE_SETTINGS`: Configuración visual y estado de publicación del sitio público.
10. `PLANS`: Catálogo de planes comerciales y sus límites.
11. `SUBSCRIPTIONS`: Suscripción asignada a cada organización para control de límites y estado de cuenta.
12. `AUDIT_LOGS`: Registro inmutable (append-only) de operaciones críticas.

---

## 4. Campos y tipos

Todos los timestamps utilizan `TIMESTAMPTZ` (UTC en almacenamiento).

### 4.1. `USERS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `auth_provider_id` | `VARCHAR(255)` | Sí | Identificador único en el proveedor de autenticación gestionado. |
| `name` | `VARCHAR(150)` | Sí | Nombre completo del usuario. |
| `email` | `VARCHAR(255)` | Sí | Correo electrónico único. |
| `platform_role` | `VARCHAR(30)` | Sí | Rol global: `'user'` (por defecto) o `'platform_admin'`. |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |
| `deleted_at` | `TIMESTAMPTZ` | No | Borrado lógico. |

*Nota:* No se almacenan contraseñas en texto plano ni credenciales locales.

### 4.2. `ORGANIZATIONS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria (`organization_id` del tenant). |
| `name` | `VARCHAR(200)` | Sí | Nombre comercial del negocio. |
| `slug` | `VARCHAR(63)` | Sí | Subdominio único (formato DNS válido, minúsculas y guiones, sin palabras reservadas). |
| `status` | `VARCHAR(30)` | Sí | `'active'`, `'suspended'`, `'archived'`. |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |
| `deleted_at` | `TIMESTAMPTZ` | No | Borrado lógico. |

### 4.3. `ORGANIZATION_MEMBERS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea a `ORGANIZATIONS`. |
| `user_id` | `UUID` | Sí | Clave foránea a `USERS`. |
| `role` | `VARCHAR(30)` | Sí | En MVP: `'owner'`. (Reservado para V2: `'collaborator'`). |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |

### 4.4. `PROPERTIES`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea a `ORGANIZATIONS`. |
| `name` | `VARCHAR(200)` | Sí | Nombre del alojamiento. |
| `description` | `TEXT` | No | Descripción comercial del alojamiento. |
| `address` | `TEXT` | No | Dirección física o indicaciones. |
| `city` | `VARCHAR(100)` | Sí | Municipio o ciudad. |
| `whatsapp_number` | `VARCHAR(20)` | Sí | Número de contacto en formato E.164 (ej. `573001234567`) para consultas WhatsApp. |
| `timezone` | `VARCHAR(64)` | Sí | Zona horaria IANA del alojamiento (por defecto `'America/Bogota'`). |
| `allow_same_day_booking` | `BOOLEAN` | Sí | Indica si admite solicitudes/entradas para el día actual (por defecto `true`). |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |
| `deleted_at` | `TIMESTAMPTZ` | No | Borrado lógico. |

### 4.5. `UNITS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea a `ORGANIZATIONS` (aislamiento directo). |
| `property_id` | `UUID` | Sí | Clave foránea compuesta `(organization_id, property_id)` a `PROPERTIES`. |
| `name` | `VARCHAR(150)` | Sí | Nombre de la unidad (ej. "Cabaña 2"). |
| `description` | `TEXT` | No | Descripción de la unidad. |
| `capacity` | `INTEGER` | Sí | Capacidad máxima de huéspedes (`> 0`). |
| `base_price` | `DECIMAL(12,2)` | No | Tarifa base por noche (`>= 0`). Nulo si aún no se configura. |
| `currency` | `VARCHAR(3)` | Sí | Moneda de la tarifa (en MVP: `'COP'`). |
| `status` | `VARCHAR(30)` | Sí | `'active'`, `'inactive'`, `'maintenance'`. |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |
| `deleted_at` | `TIMESTAMPTZ` | No | Borrado lógico. |

### 4.6. `RESERVATIONS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea a `ORGANIZATIONS`. |
| `unit_id` | `UUID` | Sí | Clave foránea compuesta `(organization_id, unit_id)` a `UNITS`. |
| `guest_name` | `VARCHAR(150)` | Sí | Nombre del huésped principal. |
| `guest_email` | `VARCHAR(255)` | No | Correo del huésped (opcional si el contacto fue por WhatsApp). |
| `guest_phone` | `VARCHAR(30)` | Sí | Teléfono del huésped. |
| `adults` | `INTEGER` | Sí | Cantidad de adultos (`>= 1`). |
| `children` | `INTEGER` | Sí | Cantidad de niños (`>= 0`). |
| `check_in` | `DATE` | Sí | Fecha de entrada (incluida). |
| `check_out` | `DATE` | Sí | Fecha de salida (excluida, `check_out > check_in`). |
| `estimated_price` | `DECIMAL(12,2)` | Sí | Valor calculado inicialmente (`noches * base_price`, `>= 0`). |
| `agreed_price` | `DECIMAL(12,2)` | No | Precio final acordado con el huésped al confirmar (`>= 0`). |
| `currency` | `VARCHAR(3)` | Sí | Moneda del valor histórico (en MVP: `'COP'`). |
| `status` | `VARCHAR(30)` | Sí | `'pending'`, `'confirmed'`, `'cancelled'`. |
| `notes` | `TEXT` | No | Notas internas del propietario. |
| `created_by_user_id` | `UUID` | No | Usuario que registró la reserva. |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |

### 4.7. `UNIT_OCCUPANCY`

Fuente de verdad única para fechas ocupadas (`DEC-013`).

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea a `ORGANIZATIONS`. |
| `unit_id` | `UUID` | Sí | Clave foránea compuesta `(organization_id, unit_id)` a `UNITS`. |
| `reservation_id` | `UUID` | No | Clave foránea compuesta `(organization_id, reservation_id)` a `RESERVATIONS` (obligatoria si `occupancy_type = 'reservation'`). |
| `occupancy_type` | `VARCHAR(30)` | Sí | `'reservation'` o `'manual_block'`. |
| `status` | `VARCHAR(20)` | Sí | `'active'` (bloquea disponibilidad) o `'released'` (liberada por cancelación/edición). |
| `start_date` | `DATE` | Sí | Fecha de inicio incluida (`[start_date`). |
| `end_date` | `DATE` | Sí | Fecha de fin excluida (`end_date)`). |
| `reason` | `TEXT` | No | Motivo del bloqueo manual (mantenimiento, uso propio, etc.). |
| `created_by_user_id` | `UUID` | No | Usuario que generó la ocupación o bloqueo. |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `released_at` | `TIMESTAMPTZ` | No | Fecha en que se liberó la ocupación. |

### 4.8. `MEDIA`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea a `ORGANIZATIONS`. |
| `property_id` | `UUID` | Sí | Clave foránea compuesta `(organization_id, property_id)` a `PROPERTIES`. |
| `unit_id` | `UUID` | No | Clave foránea compuesta `(organization_id, unit_id)` a `UNITS` (opcional; si es nula, la foto pertenece al alojamiento general). |
| `storage_path` | `TEXT` | Sí | Ruta o clave en el almacenamiento de objetos. |
| `alt_text` | `VARCHAR(255)` | No | Texto alternativo de accesibilidad. |
| `mime_type` | `VARCHAR(100)` | Sí | Tipo MIME validado (ej. `image/jpeg`, `image/png`, `image/webp`). |
| `size_bytes` | `INTEGER` | Sí | Tamaño del archivo en bytes (`> 0`). |
| `sort_order` | `INTEGER` | Sí | Orden de visualización en galería (`>= 0`). |
| `visibility` | `VARCHAR(20)` | Sí | `'public'` (por defecto para galería) o `'private'`. |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |
| `deleted_at` | `TIMESTAMPTZ` | No | Borrado lógico. |

### 4.9. `SITE_SETTINGS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea única (`1:1`) a `ORGANIZATIONS`. |
| `template_id` | `VARCHAR(100)` | Sí | Identificador de la plantilla activa. |
| `primary_color` | `VARCHAR(20)` | Sí | Color primario en formato hexadecimal validado. |
| `secondary_color` | `VARCHAR(20)` | Sí | Color secundario en formato hexadecimal validado. |
| `logo_path` | `TEXT` | No | Ruta del logotipo en almacenamiento de objetos. |
| `published` | `BOOLEAN` | Sí | Controla si el sitio público es visible (por defecto `false`). |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |

### 4.10. `PLANS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `code` | `VARCHAR(50)` | Sí | Identificador único legible (ej. `'emprendedor'`). |
| `name` | `VARCHAR(100)` | Sí | Nombre comercial del plan. |
| `monthly_price` | `DECIMAL(12,2)` | Sí | Precio mensual (`>= 0`). |
| `currency` | `VARCHAR(3)` | Sí | Moneda (`'COP'`). |
| `max_units` | `INTEGER` | Sí | Límite máximo de unidades activas (`> 0`; `2` en Emprendedor). |
| `active` | `BOOLEAN` | Sí | Indica si el plan está disponible para asignación. |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |

### 4.11. `SUBSCRIPTIONS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | Sí | Clave foránea a `ORGANIZATIONS`. |
| `plan_id` | `UUID` | Sí | Clave foránea a `PLANS`. |
| `status` | `VARCHAR(30)` | Sí | `'active'`, `'trial'`, `'past_due'`, `'suspended'`, `'cancelled'`. |
| `start_date` | `DATE` | Sí | Fecha de inicio de vigencia. |
| `end_date` | `DATE` | No | Fecha de finalización (`end_date >= start_date`). |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | Sí | Fecha de última actualización. |

### 4.12. `AUDIT_LOGS`

| Campo | Tipo conceptual | Obligatorio | Descripción / Notas |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Sí | Clave primaria. |
| `organization_id` | `UUID` | No | Organización afectada (nulo solo para eventos globales de plataforma). |
| `actor_user_id` | `UUID` | No | Usuario que ejecutó la acción. |
| `action` | `VARCHAR(100)` | Sí | Acción ejecutada (ej. `reservation.confirmed`, `occupancy.manual_block_created`). |
| `entity_type` | `VARCHAR(50)` | Sí | Entidad afectada (`reservation`, `unit_occupancy`, `unit`, `property`, `site_settings`, `subscription`). |
| `entity_id` | `UUID` | Sí | Identificador del registro afectado. |
| `metadata` | `JSONB` | No | Contexto adicional relevante (sin exponer secretos). |
| `created_at` | `TIMESTAMPTZ` | Sí | Fecha y hora exacta del evento. |

---

## 5. Claves y relaciones

### Cardinalidades principales
- `USERS` `1:N` `ORGANIZATION_MEMBERS`
- `ORGANIZATIONS` `1:N` `ORGANIZATION_MEMBERS`
- `ORGANIZATIONS` `1:1` `PROPERTIES` *(restringido a 1 activo en MVP según `DEC-011`; preparado en esquema para `1:N` futuro)*
- `ORGANIZATIONS` `1:1` `SITE_SETTINGS`
- `ORGANIZATIONS` `1:N` `SUBSCRIPTIONS` *(máximo 1 activa simultánea)*
- `PLANS` `1:N` `SUBSCRIPTIONS`
- `PROPERTIES` `1:N` `UNITS`
- `PROPERTIES` `1:N` `MEDIA`
- `UNITS` `1:N` `MEDIA` *(opcional cuando la foto es específica de una unidad)*
- `UNITS` `1:N` `RESERVATIONS`
- `UNITS` `1:N` `UNIT_OCCUPANCY`
- `RESERVATIONS` `1:N` `UNIT_OCCUPANCY` *(como máximo 1 ocupación `'active'` por reserva)*
- `ORGANIZATIONS` `1:N` `AUDIT_LOGS`

### Claves foráneas compuestas (aislamiento intra-tenant)
Para impedir en el motor de base de datos que un registro de una organización apunte a un recurso de otra:
1. `PROPERTIES` define `UNIQUE (organization_id, id)`.
2. `UNITS` define `UNIQUE (organization_id, id)` y `FOREIGN KEY (organization_id, property_id) REFERENCES PROPERTIES (organization_id, id)`.
3. `RESERVATIONS` define `UNIQUE (organization_id, id)` y `FOREIGN KEY (organization_id, unit_id) REFERENCES UNITS (organization_id, id)`.
4. `UNIT_OCCUPANCY` define:
   - `FOREIGN KEY (organization_id, unit_id) REFERENCES UNITS (organization_id, id)`.
   - `FOREIGN KEY (organization_id, reservation_id) REFERENCES RESERVATIONS (organization_id, id)`.
5. `MEDIA` define:
   - `FOREIGN KEY (organization_id, property_id) REFERENCES PROPERTIES (organization_id, id)`.
   - `FOREIGN KEY (organization_id, unit_id) REFERENCES UNITS (organization_id, id)`.

---

## 6. Restricciones

### `PRIMARY KEY`
Todas las tablas utilizan `id UUID` como clave primaria.

### `UNIQUE`
- `USERS`: `UNIQUE (auth_provider_id)`, `UNIQUE (email)` (cuando `deleted_at IS NULL`).
- `ORGANIZATIONS`: `UNIQUE (slug)`.
- `ORGANIZATION_MEMBERS`: `UNIQUE (organization_id, user_id)`.
- `PROPERTIES`: `UNIQUE (organization_id, id)`, y para el MVP índice único parcial `UNIQUE (organization_id) WHERE (deleted_at IS NULL)`.
- `UNITS`: `UNIQUE (organization_id, id)`.
- `RESERVATIONS`: `UNIQUE (organization_id, id)`.
- `UNIT_OCCUPANCY`: índice único parcial `UNIQUE (reservation_id) WHERE (status = 'active' AND reservation_id IS NOT NULL)`.
- `SITE_SETTINGS`: `UNIQUE (organization_id)`.
- `PLANS`: `UNIQUE (code)`.
- `SUBSCRIPTIONS`: índice único parcial `UNIQUE (organization_id) WHERE (status = 'active')`.

### `CHECK`
- `ORGANIZATIONS.slug`: formato DNS válido (`^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$`) y exclusión de palabras reservadas (`www`, `app`, `api`, `admin`, `auth`, `mail`, `static`).
- `UNITS`: `capacity > 0`, `base_price IS NULL OR base_price >= 0`.
- `RESERVATIONS`: `adults >= 1`, `children >= 0`, `check_out > check_in`, `estimated_price >= 0`, `agreed_price IS NULL OR agreed_price >= 0`, `status IN ('pending', 'confirmed', 'cancelled')`.
- `UNIT_OCCUPANCY`: `end_date > start_date`, `occupancy_type IN ('reservation', 'manual_block')`, `status IN ('active', 'released')`, y regla de coherencia:
  `(occupancy_type = 'reservation' AND reservation_id IS NOT NULL) OR (occupancy_type = 'manual_block' AND reservation_id IS NULL)`.
- `MEDIA`: `size_bytes > 0`, `sort_order >= 0`, `visibility IN ('public', 'private')`.
- `SITE_SETTINGS`: `primary_color` y `secondary_color` en formato hexadecimal válido.
- `PLANS`: `monthly_price >= 0`, `max_units > 0`.
- `SUBSCRIPTIONS`: `end_date IS NULL OR end_date >= start_date`.

### `EXCLUDE`
En `UNIT_OCCUPANCY` (requiere extensión `btree_gist`):
- `EXCLUDE USING GiST (unit_id WITH =, daterange(start_date, end_date, '[)') WITH &&) WHERE (status = 'active')`.

---

## 7. Seguridad multi-tenant

En cumplimiento de `DEC-012`, se aplica defensa en profundidad:

1. **Validación en servidor:** Cada petición autenticada resuelve el `user_id` desde la sesión del proveedor de autenticación (nunca desde el cliente) y verifica membresía activa en `ORGANIZATION_MEMBERS` para la organización solicitada.
2. **Row Level Security (RLS):**
   - Todas las tablas con `organization_id` (`ORGANIZATION_MEMBERS`, `PROPERTIES`, `UNITS`, `RESERVATIONS`, `UNIT_OCCUPANCY`, `MEDIA`, `SITE_SETTINGS`, `SUBSCRIPTIONS`, `AUDIT_LOGS`) tendrán `ENABLE ROW LEVEL SECURITY` y `FORCE ROW LEVEL SECURITY`.
   - El rol de base de datos utilizado por la aplicación **no** será superusuario ni tendrá el atributo `BYPASSRLS`.
   - Al inicio de cada transacción administrativa se fijará el contexto de forma segura (ej. `SET LOCAL app.current_organization_id = '<uuid>'`).
   - Las políticas cubrirán explícitamente `SELECT`, `INSERT`, `UPDATE` y `DELETE` verificando coincidencia con `organization_id`.
3. **Prevención de accesos cruzados:** Las claves foráneas compuestas impiden a nivel físico asociar unidades, reservas, ocupaciones o fotografías entre organizaciones distintas.
4. **Administrador de plataforma (`platform_admin`):** Cualquier operación administrativa global deberá auditarse en `AUDIT_LOGS` y operar mediante procedimientos explícitos, sin exponer rutas de superadmin al flujo normal de propietarios.

---

## 8. Acceso público

El visitante público no está autenticado y **nunca** puede consultar `RESERVATIONS`, `USERS`, `ORGANIZATION_MEMBERS`, `SUBSCRIPTIONS` ni `AUDIT_LOGS`.

Para habilitar los sitios públicos (`slug.fluxbooking.com`) sin debilitar RLS:
1. El servidor resuelve `ORGANIZATIONS` a partir del `slug` validando `status = 'active'` y `deleted_at IS NULL`, junto con `SITE_SETTINGS.published = true`.
2. Las consultas públicas leerán únicamente datos públicos autorizados (mediante vista/función `SECURITY DEFINER` dedicada o política RLS de solo lectura condicionada a sitio publicado y activo):
   - `SITE_SETTINGS` (plantilla, colores, logo).
   - `PROPERTIES` (nombre, descripción, ciudad, `whatsapp_number`, `timezone`, `allow_same_day_booking`).
   - `UNITS` (`status = 'active'` y `deleted_at IS NULL`).
   - `MEDIA` (`visibility = 'public'` y `deleted_at IS NULL`).
   - `UNIT_OCCUPANCY` (`status = 'active'`, exponiendo **únicamente** `unit_id`, `start_date` y `end_date` para cálculo de calendario, sin `reservation_id` ni `reason`).
3. **Cero PII pública:** Ningún dato de huéspedes (`guest_name`, `guest_email`, `guest_phone`) ni notas internas se exponen en respuestas públicas.

---

## 9. Reservas y concurrencia

1. **Intervalos semiabiertos:** Todas las fechas de reserva y ocupación usan `[start_date, end_date)` (`[check_in, check_out)`), permitiendo que una nueva reserva inicie el mismo día en que otra finaliza.
2. **Disponibilidad por unidad:** Durante el MVP cada unidad es independiente (`DEC-013`). Una fecha está libre si no existe fila `'active'` en `UNIT_OCCUPANCY` cuyo `daterange(start_date, end_date, '[)')` se solape (`&&`) con el rango solicitado.
3. **Confirmación atómica:** Al confirmar una reserva desde el panel administrativo, dentro de una misma transacción se actualiza `RESERVATIONS` (`status = 'confirmed'`, `agreed_price`) y se inserta la fila `'active'` en `UNIT_OCCUPANCY`. Si dos transacciones compiten por fechas solapadas, la restricción `EXCLUDE USING GiST` rechaza la segunda con error de conflicto, revierte la transacción e informa al administrador.
4. **Bloqueos manuales:** Insertan directamente en `UNIT_OCCUPANCY` con `occupancy_type = 'manual_block'`, quedando sujetos a la misma restricción `EXCLUDE USING GiST` contra reservas confirmadas y otros bloqueos.
5. **Cancelaciones:** En una única transacción atómica, se cambia `RESERVATIONS.status = 'cancelled'` y se actualiza `UNIT_OCCUPANCY` a `status = 'released'`, `released_at = NOW()`, liberando las fechas inmediatamente sin perder el registro histórico.
6. **Modificaciones de fechas:** Si se modifican fechas de una reserva confirmada, la transacción actualiza `RESERVATIONS` y actualiza (o libera y recrea) el intervalo en `UNIT_OCCUPANCY`, validando nuevamente contra `EXCLUDE USING GiST` frente a otras ocupaciones activas.
7. **Solicitudes pendientes:** Las consultas por WhatsApp no crean filas en `RESERVATIONS` ni en `UNIT_OCCUPANCY`. Si el propietario registra una reserva manualmente en estado `'pending'` en el panel, tampoco bloquea `UNIT_OCCUPANCY` hasta ser confirmada (`DEC-013`).

---

## 10. Precios y huéspedes

1. **Cálculo estimado (`DEC-014`):** `estimated_price = (check_out - check_in) * UNITS.base_price`, calculado siempre en el servidor a partir de la tarifa vigente de la unidad en COP. Nunca se confía en totales enviados desde el navegador.
2. **Valor histórico:** Al confirmar una reserva, `RESERVATIONS` almacena `estimated_price`, `agreed_price` (precio final confirmado por el propietario) y `currency`. Cambios posteriores en `UNITS.base_price` no alteran reservas históricas.
3. **Regla ante precios inválidos o no configurados:** No se permiten precios negativos (`CHECK >= 0`). Si `UNITS.base_price` es `NULL` o `0`, la unidad no podrá mostrar cálculo automático como `$0 COP` en el sitio público (deberá mantenerse oculta/no publicable para cotización automática o mostrar aviso de tarifa no configurada según defina UX).
4. **Huéspedes:**
   - `adults >= 1`, `children >= 0`, valores enteros, `adults + children <= UNITS.capacity`.
   - Validado en frontend y revalidado obligatoriamente en el servidor al consultar disponibilidad pública y al registrar/editar reservas en el panel.
5. **Zonas horarias y día actual:** Para validar `check_in >= hoy` en consultas públicas, el servidor determina "hoy" usando `PROPERTIES.timezone` (ej. `America/Bogota`). La admisión de reservas para el día actual depende de `PROPERTIES.allow_same_day_booking`.

---

## 11. Suscripciones

1. **Control de límites en el MVP sin pagos automatizados:**
   - Al crear una organización, se le asigna una suscripción `'active'` vinculada al plan inicial *Emprendedor* (`max_units = 2`).
   - Al intentar crear o reactivar una unidad en `UNITS`, el servidor verifica en transacción (bloqueando la fila de la organización o suscripción para evitar condiciones de carrera) que la cantidad de unidades con `deleted_at IS NULL` no supere `PLANS.max_units`.
2. **Unicidad de suscripción activa:** El índice único parcial `UNIQUE (organization_id) WHERE (status = 'active')` impide que una organización tenga dos suscripciones activas simultáneas.
3. **Evolución futura:** La estructura `PLANS` + `SUBSCRIPTIONS` queda lista para conectar pasarelas de pago y webhooks en la Fase 8 sin rediseñar el esquema base.

---

## 12. Auditoría

`AUDIT_LOGS` registra de forma inmutable (solo inserción, sin `UPDATE`/`DELETE` desde la aplicación) las siguientes operaciones críticas:
- Creación, confirmación, modificación de fechas y cancelación de reservas (`RESERVATIONS`).
- Creación y liberación de bloqueos manuales (`UNIT_OCCUPANCY`).
- Cambios en propiedades, unidades, precios base y capacidad (`PROPERTIES`, `UNITS`).
- Cambios en configuración y publicación del sitio (`SITE_SETTINGS`).
- Cambios de estado de organización o suscripción (`ORGANIZATIONS`, `SUBSCRIPTIONS`).

---

## 13. Índices

Se contemplan los siguientes índices conceptuales (a validar en diseño físico):
- `USERS`: `(auth_provider_id)`, `(email)`.
- `ORGANIZATIONS`: `(slug)`, `(status)`.
- `ORGANIZATION_MEMBERS`: `(user_id)`, `(organization_id, user_id)`.
- `PROPERTIES`: `(organization_id)` parcial `WHERE deleted_at IS NULL`.
- `UNITS`: `(organization_id, property_id)` parcial `WHERE deleted_at IS NULL`.
- `RESERVATIONS`: `(organization_id, unit_id, status)`, `(organization_id, check_in, check_out)`.
- `UNIT_OCCUPANCY`: índice GiST de exclusión `(unit_id, daterange(start_date, end_date, '[)')) WHERE (status = 'active')`, e índice `(organization_id, unit_id, status)`.
- `MEDIA`: `(organization_id, property_id, unit_id, sort_order) WHERE (deleted_at IS NULL)`.
- `SUBSCRIPTIONS`: `(organization_id, status)`.
- `AUDIT_LOGS`: `(organization_id, created_at DESC)`.

---

## 14. Políticas de eliminación

1. **Borrado lógico (`deleted_at`):** Aplicado a `USERS`, `ORGANIZATIONS`, `PROPERTIES`, `UNITS` y `MEDIA` para preservar trazabilidad y evitar pérdida accidental de historial comercial o fiscal.
2. **Integridad referencial (`ON DELETE`):**
   - `PROPERTIES`, `UNITS` y `RESERVATIONS` usan `ON DELETE RESTRICT` hacia sus hijos históricos (`RESERVATIONS`, `UNIT_OCCUPANCY`) para impedir eliminar registros con historial de reservas.
   - `ORGANIZATION_MEMBERS` y `SITE_SETTINGS` se mantienen vinculados al ciclo de vida de la organización (`RESTRICT` o archivado conjunto).
   - `AUDIT_LOGS` nunca se elimina por cascada desde entidades operativas.
3. **Privacidad y retención de PII:** Los datos personales en `RESERVATIONS` (`guest_name`, `guest_email`, `guest_phone`) deberán contar con un procedimiento de anonimización ante solicitudes de supresión (Ley 1581 de 2012), conservando los datos estadísticos y financieros de la reserva sin PII.

---

## 15. Decisiones pendientes

Antes de pasar a diseño físico (SQL) y migraciones, quedan por cerrar las siguientes decisiones técnicas:

1. **Proveedor de autenticación gestionada** y formato exacto de `auth_provider_id`.
2. **ORM / constructor de consultas** compatible con `RLS` (`SET LOCAL`) y migraciones SQL nativas para `EXCLUDE USING GiST` y `btree_gist`.
3. **Límites operativos de `MEDIA`:** Tamaño máximo por archivo (MB), cantidad máxima de fotos por unidad/alojamiento y políticas de URLs públicas vs. firmadas para `visibility = 'private'`.
4. **Regla UX ante `base_price` nulo o cero:** Ocultar unidad en sitio público vs. mostrar sin cotizador automático.
5. **Hora límite de corte para `allow_same_day_booking`:** Si basta con el booleano por día calendario en `PROPERTIES.timezone` o se requiere una hora de corte configurable.
6. **Política formal de retención y anonimización de datos de huéspedes** (requerida antes de la Fase 7 Piloto).
7. **Estrategia de copias de seguridad (PITR / snapshots)** y pruebas de restauración.

---

## 16. Criterios de aceptación

El modelo conceptual v0.2 se considerará listo para pasar a diseño físico (SQL) y revisión arquitectónica cuando:

1. Exista coherencia total con `DEC-011`, `DEC-012`, `DEC-013` y `DEC-014` sin contradicciones en `ARCHITECTURE.md`.
2. Todas las tablas operativas incluyan `organization_id` y claves foráneas compuestas intra-tenant.
3. `UNIT_OCCUPANCY` esté definido con `EXCLUDE USING GiST`, `btree_gist`, estados `'active'`/`'released'` y reglas de coherencia con `RESERVATIONS`.
4. El acceso público esté claramente separado del privado sin exponer PII ni debilitar las políticas RLS.
5. Se hayan cerrado las decisiones pendientes críticas de ORM, proveedor de autenticación y reglas de precios/medios.
