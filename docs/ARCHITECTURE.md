# FLUXBOOKING
## Arquitectura técnica del sistema

**Estado:** Diseño arquitectónico actualizado (no implementado)  
**Versión:** 0.2  
**Enfoque:** SaaS multi-tenant  
**Patrón:** Monolito modular  
**Referencias vigentes:** `docs/DATABASE.md` (v0.2) y decisiones `DEC-011`, `DEC-012`, `DEC-013`, `DEC-014`, `DEC-015` en `docs/DECISIONS.md`

---

## 1. Visión arquitectónica

FluxBooking es una plataforma SaaS multi-tenant diseñada como un **monolito modular** sobre Next.js, TypeScript, Tailwind CSS y PostgreSQL. Una misma aplicación atiende múltiples negocios de alojamiento turístico manteniendo un aislamiento estricto de datos por organización (`organization_id`).

Durante el MVP, cada organización administra un único alojamiento con su sitio web público bajo un subdominio propio (`slug.fluxbooking.com`), gestiona hasta dos unidades bajo el plan inicial *Emprendedor* (\$60.000 COP mensuales propuestos, sujetos a validación financiera), controla su disponibilidad mediante ocupación unificada y recibe consultas de reserva a través de WhatsApp con cálculo estimado de precios.

> **Nota de estado:** Este documento describe la arquitectura objetivo v0.2. No se ha implementado código ni ejecutado pruebas.

---

## 2. Principios de diseño

1. **Simplicidad evolutiva:** Monolito modular con límites internos estrictos por dominio; no se introducen microservicios sin una necesidad técnica justificada.
2. **Seguridad desde el diseño (Defensa en profundidad):** Toda autorización se valida en el servidor y se refuerza en PostgreSQL mediante Row Level Security (RLS) y claves foráneas compuestas.
3. **Aislamiento multi-tenant estricto:** Nunca se confía en identificadores (`organization_id`, `unit_id`, `reservation_id`) enviados desde el navegador sin verificar pertenencia y permisos.
4. **Fuente única de verdad:** `UNIT_OCCUPANCY` es la única fuente de verdad para fechas ocupadas; el servidor es la única autoridad para fechas, capacidad y precios.
5. **Separación de superficies:** Los sitios públicos anónimos están estrictamente aislados de las rutas y datos privados administrativos.
6. **Calidad verificable:** Ninguna funcionalidad se considerará terminada sin pruebas automatizadas aprobadas.

---

## 3. Componentes

La aplicación se estructura en cinco capas lógicas dentro de un único despliegue:

1. **Frontend Público (Sitios de Alojamientos):** Páginas generadas mediante plantillas reutilizables, optimizadas para móviles, con galería, información del alojamiento, calendario de disponibilidad y cotizador de consultas hacia WhatsApp.
2. **Panel Administrativo (Frontend Privado):** Interfaz autenticada para que el propietario gestione su alojamiento, unidades, fotografías, calendario, bloqueos manuales, reservas y configuración del sitio.
3. **Capa de Entrada y API Interna (Next.js Server / Route Handlers / Server Actions):** Enrutamiento por subdominio (`Middleware`), validación de esquemas, rate limiting, verificación de sesión y despacho hacia servicios de dominio.
4. **Servicios de Dominio (Backend Modular):** Lógica de negocio pura organizada por módulos (Identidad, Organizaciones, Alojamientos, Reservas/Disponibilidad, Sitios Públicos, Suscripciones, Auditoría), independiente de la capa HTTP.
5. **Capa de Persistencia y Servicios Gestionados:**
   - **PostgreSQL:** Base de datos relacional compartida con RLS y extensión `btree_gist`.
   - **Proveedor de Autenticación Gestionado:** Por seleccionar tras evaluación de costos y compatibilidad.
   - **Almacenamiento de Objetos:** Servicio externo para fotografías y logotipos.

---

## 4. Módulos

Cada módulo encapsula sus propias reglas de negocio, validaciones y acceso a datos:

1. **Identidad y Acceso:** Integración con proveedor de autenticación gestionado, resolución de usuario interno (`USERS`), gestión de sesiones y control de roles (`owner`, `platform_admin`).
2. **Organizaciones:** Registro del negocio, asignación de `slug`, verificación de membresías (`ORGANIZATION_MEMBERS`) y contexto de tenant.
3. **Alojamientos y Medios:** Gestión de `PROPERTIES` (máximo 1 activo por organización en MVP), `UNITS` (sujeto a límite del plan), validación y registro de `MEDIA`.
4. **Reservas y Ocupación:** Motor de disponibilidad sobre `UNIT_OCCUPANCY`, gestión de `RESERVATIONS` (`pending`, `confirmed`, `cancelled`), bloqueos manuales y prevención de conflictos.
5. **Sitios Públicos y Cotizador WhatsApp:** Resolución de subdominio, lectura de `SITE_SETTINGS`, consulta pública de disponibilidad, cálculo estimado de noches/precios y generación de enlace WhatsApp.
6. **Suscripciones (Control de Límites):** Asignación del plan inicial al crear la organización y validación de cuotas (`max_units`) en el servidor. Los cobros automatizados quedan fuera del MVP.
7. **Auditoría:** Registro inmutable en `AUDIT_LOGS` de operaciones críticas de negocio y seguridad.

---

## 5. Arquitectura multi-tenant

En coherencia con `DEC-011` y `DEC-012`:

- **Modelo de tenencia:**
  - Una organización representa un negocio.
  - Durante el MVP, una organización administra **un único alojamiento** (`PROPERTIES`), con una página pública bajo subdominio único (`slug.fluxbooking.com`) y múltiples unidades (`UNITS`, hasta 2 en el plan Emprendedor).
  - La estructura de datos mantiene `organization_id` y `PROPERTIES` separados para permitir múltiples alojamientos por organización en versiones futuras.
- **Resolución segura de organización:**
  - **En el panel administrativo:** La organización activa se resuelve en el servidor a partir de la sesión autenticada del usuario y su registro verificado en `ORGANIZATION_MEMBERS`. Nunca se acepta un `organization_id` del cliente sin comprobar membresía.
  - **En sitios públicos:** El middleware de Next.js inspecciona el header `Host`, extrae el `slug` del subdominio y el servidor resuelve el `organization_id` únicamente si `ORGANIZATIONS.status = 'active'` y `SITE_SETTINGS.published = true`.
- **Aislamiento en base de datos:**
  - Todas las tablas operativas (`PROPERTIES`, `UNITS`, `RESERVATIONS`, `UNIT_OCCUPANCY`, `MEDIA`, `SITE_SETTINGS`, `SUBSCRIPTIONS`, `AUDIT_LOGS`) incluyen `organization_id`.
  - Claves foráneas compuestas (`(organization_id, property_id)`, `(organization_id, unit_id)`, `(organization_id, reservation_id)`) impiden relaciones cruzadas entre tenants.
  - Políticas **RLS (`ENABLE` y `FORCE ROW LEVEL SECURITY`)** sobre todas las tablas privadas, con contexto fijado por transacción (`SET LOCAL app.current_organization_id`) usando un rol de aplicación sin `BYPASSRLS`.

---

## 6. Acceso público y privado

El sistema separa estrictamente dos superficies de acceso:

### Superficie Pública (Visitante anónimo)
- **Permitido:**
  - Consultar alojamientos con sitio publicado (`published = true`).
  - Consultar unidades activas (`UNITS.status = 'active'`) y fotografías públicas (`MEDIA.visibility = 'public'`).
  - Consultar disponibilidad de fechas (leyendo únicamente `unit_id`, `start_date` y `end_date` de ocupaciones activas).
  - Calcular noches, validar capacidad y obtener precio estimado.
  - Generar el enlace de consulta hacia WhatsApp.
- **Prohibido:**
  - Leer datos personales de huéspedes (`guest_name`, `guest_email`, `guest_phone`).
  - Consultar registros de `RESERVATIONS`, notas internas o motivos de bloqueos (`reason`).
  - Crear, modificar o confirmar reservas u ocupaciones desde rutas públicas.
  - Acceder a información de `SUBSCRIPTIONS`, `ORGANIZATION_MEMBERS` o `AUDIT_LOGS`.

### Superficie Privada (Panel Administrativo)
- **Permitido al Propietario autorizado (`owner`):**
  - Configurar datos del alojamiento (`PROPERTIES`) y `SITE_SETTINGS` (plantilla, colores, logo, publicación).
  - Crear, editar y archivar `UNITS` (respetando el límite del plan).
  - Subir, ordenar y eliminar `MEDIA`.
  - Registrar reservas manuales, confirmar reservas, cancelar reservas y modificar fechas.
  - Crear y liberar bloqueos manuales en `UNIT_OCCUPANCY`.
- **Controles de autorización:** Cada Server Action o endpoint administrativo exige: (1) sesión válida verificada en servidor, (2) pertenencia activa en `ORGANIZATION_MEMBERS` con rol `owner`, (3) contexto RLS fijado a la `organization_id` verificada, y (4) validación de que la entidad objetivo pertenece a dicha organización.

---

## 7. Autenticación y permisos

### Roles del MVP
1. **Propietario (`owner`):** Acceso administrativo completo a los recursos de su propia organización.
2. **Administrador de plataforma (`platform_admin`):** Acceso global restringido para soporte, supervisión de cuentas piloto y gestión de estados de organización/suscripción. Toda acción suya queda registrada en `AUDIT_LOGS`.
3. **Visitante público:** Usuario no autenticado con acceso exclusivo a sitios publicados.

*Nota:* El rol **Colaborador de organización** y los flujos de invitación de equipos se posponen para la V2.

### Autenticación y sesiones
- La autenticación será delegada a un proveedor gestionado (por seleccionar tras evaluar costos de MAU y compatibilidad).
- Los usuarios internos (`USERS`) se vinculan mediante `auth_provider_id`.
- Las sesiones se validan en el servidor en cada petición privada mediante cookies seguras (`HttpOnly`, `Secure`, `SameSite`).

### Matriz de permisos (MVP)

| Recurso / Acción | Visitante Público | Propietario (`owner`, su org) | Admin Plataforma (`platform_admin`) |
| :--- | :---: | :---: | :---: |
| Ver sitio público publicado y disponibilidad | Sí | Sí | Sí |
| Calcular estimado y abrir WhatsApp | Sí | Sí | Sí |
| Gestionar alojamiento, unidades y galería | No | Sí | Soporte auditado |
| Ver/crear/confirmar/cancelar reservas y bloqueos | No | Sí | No (salvo soporte auditado) |
| Ver PII de huéspedes | No | Sí | No (salvo soporte auditado) |
| Gestionar planes y estado de organizaciones | No | No | Sí |

---

## 8. Modelo de reservas

En coherencia con `DEC-013` y `DATABASE.md` v0.2:

- **`RESERVATIONS`** almacena la información comercial y de huéspedes (`guest_name`, `guest_email`, `guest_phone`, `adults`, `children`, `check_in`, `check_out`, `estimated_price`, `agreed_price`, `currency`, `status`).
- **`UNIT_OCCUPANCY`** es la fuente única de verdad de ocupación de fechas (`occupancy_type`: `'reservation'` o `'manual_block'`, `status`: `'active'` o `'released'`).
- **Estados de reserva:**
  - `pending`: Reserva registrada manualmente por el propietario en el panel (pendiente de confirmación/anticipo); **no** bloquea `UNIT_OCCUPANCY`.
  - `confirmed`: Reserva confirmada; exige una fila `'active'` vinculada en `UNIT_OCCUPANCY`.
  - `cancelled`: Reserva cancelada; libera la fila en `UNIT_OCCUPANCY` (`status = 'released'`, `released_at = NOW()`).
- **Transacciones atómicas y concurrencia:**
  - Confirmar una reserva actualiza `RESERVATIONS` e inserta en `UNIT_OCCUPANCY` dentro de la misma transacción.
  - Cancelar una reserva actualiza `RESERVATIONS` y libera `UNIT_OCCUPANCY` dentro de la misma transacción.
  - Modificar fechas de una reserva confirmada actualiza ambos registros en transacción para que PostgreSQL valide el nuevo rango frente a terceros.
  - La restricción `EXCLUDE USING GiST (unit_id WITH =, daterange(start_date, end_date, '[)') WITH &&) WHERE (status = 'active')` (con `btree_gist`) garantiza que ninguna condición de carrera permita doble ocupación.
  - **Manejo de conflictos:** Si PostgreSQL devuelve un error de violación de exclusión (`23P01`), no se reintenta automáticamente la reserva; se revierte la transacción y se notifica al administrador que las fechas ya fueron ocupadas. Los reintentos automáticos aplican únicamente a fallos transitorios de serialización/red en operaciones idempotentes de lectura.

---

## 9. Disponibilidad

- **Intervalos semiabiertos:** Todas las fechas operan bajo `[check_in, check_out)` (`DEC-013`). La fecha de salida está excluida y no cuenta como noche ocupada, permitiendo que una nueva reserva comience el mismo día en que otra termina.
  - Ejemplo válido: Reserva A (`10 al 12 de enero`) y Reserva B (`12 al 14 de enero`) son compatibles.
- **Unidades independientes:** Durante el MVP cada unidad tiene disponibilidad independiente; no se combinan reservas de propiedad completa con unidades individuales (`DEC-013`).
- **Reglas de fechas en el sitio público (`DEC-014`):**
  1. No se permiten fechas de entrada anteriores al día actual (`check_in < hoy`).
  2. La fecha actual (`hoy`) se calcula en el servidor usando `PROPERTIES.timezone` (ej. `America/Bogota`), nunca confiando en el reloj del dispositivo del visitante.
  3. Se admite `check_in == hoy` únicamente si `PROPERTIES.allow_same_day_booking = true`.
  4. Se exige `check_out > check_in` (mínimo 1 noche).
  5. Si el visitante mantiene el calendario abierto durante un cambio de día (medianoche), el frontend revalida la fecha actual al enfocar la pestaña o enviar la consulta, y el backend rechaza cualquier fecha vencida.
- **Reglas de fechas en el panel administrativo:** El propietario puede consultar historial, gestionar reservas en curso y crear bloqueos o reservas futuras; el registro de reservas históricas pasadas queda deshabilitado por defecto salvo habilitación explícita futura (`DEC-014`).

---

## 10. Consultas WhatsApp

En coherencia con `DEC-014`, el flujo público sigue estos pasos:

1. El visitante selecciona una unidad publicada.
2. Selecciona `check_in` y `check_out` válidos.
3. Indica cantidad de adultos y niños.
4. El cliente/servidor valida capacidad máxima (`adults + children <= capacity`).
5. El servidor consulta `UNIT_OCCUPANCY` y confirma disponibilidad para `[check_in, check_out)`.
6. El servidor calcula `noches = check_out - check_in`.
7. El servidor calcula `total_estimado = noches * UNITS.base_price` en COP.
8. El sitio muestra el resumen completo indicando explícitamente que el precio es **estimado**.
9. El botón *"Consultar por WhatsApp"* construye el enlace `https://wa.me/<whatsapp_number>?text=<mensaje_codificado>` (con número en formato E.164 y `encodeURIComponent`).

**Reglas obligatorias:**
- Consultar disponibilidad o abrir WhatsApp **no** bloquea fechas ni crea registros en `RESERVATIONS`.
- El servidor recalcula precios y valida fechas, pertenencia de la unidad al alojamiento y capacidad antes de generar o validar la consulta.
- El propietario recibe el mensaje, acuerda condiciones por WhatsApp, y registra/confirma manualmente la reserva en el panel, momento en el cual el servidor vuelve a validar disponibilidad en transacción.

---

## 11. Precios y huéspedes

- **Modelo de precios del MVP:** `total_estimado = numero_noches * precio_base_noche` en pesos colombianos (`COP`).
- **Cálculos en servidor:** Los totales se calculan en el servidor usando aritmética entera/decimal exacta (evitando errores de punto flotante) y nunca se aceptan precios enviados desde el navegador.
- **Precio inválido o no configurado:** No se permiten precios negativos. Si `UNITS.base_price` es `NULL` o `0`, no se mostrará `$0 COP` como cotización automática; la unidad deberá permanecer sin cotizador automático o no publicable hasta configurar una tarifa válida.
- **Precio histórico:** Al confirmar la reserva, se persisten `estimated_price`, `agreed_price` (precio final confirmado por el propietario) y `currency` en `RESERVATIONS`, protegiendo el historial ante cambios futuros de `UNITS.base_price`.
- **Fuera del MVP:** Tarifas por temporada, festivos, huésped adicional, descuentos automáticos y servicios adicionales.
- **Reglas de huéspedes:** `adults >= 1` (entero), `children >= 0` (entero), `adults + children <= UNITS.capacity`. Como el visitante podría alterar el texto en WhatsApp antes de enviarlo, el panel administrativo valida nuevamente estos valores al registrar la reserva.

---

## 12. Sitios públicos

- **Subdominios dinámicos:** Cada organización publicada responde en `<slug>.fluxbooking.com`.
- **Resolución y validación:**
  - `ORGANIZATIONS.slug` valida formato DNS (`^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])?$`) y bloquea slugs reservados (`www`, `app`, `api`, `admin`, `auth`, `mail`, `static`).
  - El middleware de Next.js enruta internamente el subdominio hacia el renderizador de sitios públicos.
  - Si el `slug` no existe, la organización está suspendida o `SITE_SETTINGS.published = false`, se responde `404`.
- **Requisitos de red:** La plataforma cloud elegida deberá soportar **Wildcard DNS (`*.fluxbooking.com`)** y emisión automática de **certificados TLS Wildcard**.
- **Plantillas y medios:** En el MVP existe una única plantilla profesional configurable (`SITE_SETTINGS`: logo, colores hexadecimales validados, textos) y optimización de imágenes (compresión, formatos modernos, `next/image` o CDN).
- **Caché e invalidación:** El contenido editorial del sitio (textos, galería, colores, unidades) se cachea mediante ISR / etiquetas de caché de Next.js con invalidación bajo demanda cuando el propietario guarda cambios en el panel. La disponibilidad de fechas se consulta dinámicamente (con caché muy corta o sin caché) para reflejar ocupaciones en tiempo real.

---

## 13. Seguridad

1. **Defensa en profundidad:** Validación de entrada (esquemas estrictos en servidor) + autorización por organización + RLS forzado en PostgreSQL + FKs compuestas.
2. **Protección contra IDOR:** Toda consulta o mutación filtra y verifica pertenencia a `organization_id` derivado de la sesión o del subdominio resuelto, nunca del payload del cliente.
3. **Protección de datos personales (PII):** Datos de huéspedes (`guest_name`, `guest_email`, `guest_phone`) cifrados en tránsito (TLS) y en reposo (PostgreSQL gestionado), inaccesibles desde rutas públicas, y contemplando procedimiento de anonimización (Ley 1581 de 2012) antes del Piloto.
4. **Gestión de secretos:** Variables de entorno seguras en la plataforma de despliegue; cero credenciales en repositorio.
5. **Rate limiting y anti-abuso:** Límite de tasa por IP/subdominio en endpoints públicos de disponibilidad y en endpoints de autenticación.
6. **Validación de archivos (`MEDIA`):** Lista blanca de MIME (`image/jpeg`, `image/png`, `image/webp`), límite máximo de peso y cantidad de archivos por unidad, verificación de contenido en servidor/presigned URLs.
7. **Auditoría (`AUDIT_LOGS`):** Trazabilidad append-only de confirmaciones, cancelaciones, bloqueos y cambios administrativos.
8. **Gestión de errores y respaldos:** Respuestas de error sanitizadas sin exponer stack traces ni detalles SQL al usuario; copias de seguridad automatizadas de PostgreSQL con pruebas periódicas de restauración.

---

## 14. Suscripciones

- **Plan inicial:** *Emprendedor* (\$60.000 COP mensuales propuestos), con límite de **2 unidades activas**.
- **Ciclo en el MVP:** Al registrarse un negocio, el sistema asigna una suscripción `'active'` al plan *Emprendedor*. Los pagos automatizados y pasarelas quedan fuera del MVP (Fase 8).
- **Control de límites en servidor:** Al crear o reactivar una unidad en `UNITS`, el servidor verifica dentro de una transacción el conteo de unidades activas contra `PLANS.max_units`.
- **Estados:** `active`, `trial`, `past_due`, `suspended`, `cancelled`. Si una organización pasa a `suspended`, se bloquea la publicación de su sitio y la creación de nuevas reservas/unidades.

---

## 15. Infraestructura

La selección definitiva de proveedores se completará antes de la Fase 4 evaluando compatibilidad técnica y costos frente al precio objetivo de \$60.000 COP/mes:

- **Aplicación Full Stack:** Plataforma cloud compatible con Next.js App Router, Middleware de subdominios, Wildcard DNS y certificados TLS Wildcard.
- **Base de datos:** PostgreSQL gestionado con soporte para `btree_gist`, `FORCE ROW LEVEL SECURITY`, connection pooling y backups automáticos.
- **Autenticación:** Proveedor gestionado con evaluación de costo por MAU y soporte de sesiones en servidor.
- **Almacenamiento de objetos:** Bucket S3-compatible / CDN para imágenes con costos bajos de transferencia.
- **Acceso a datos (ORM/Query Builder):** Herramienta TypeScript compatible con migraciones SQL nativas (para `EXCLUDE` y políticas `RLS`) y ejecución de `SET LOCAL` por transacción.

---

## 16. Calidad

Ninguna funcionalidad se dará por terminada sin evidencia de pruebas automatizadas (`DEC-008`, `DEC-013`, `DEC-014`). *(Nota: ninguna prueba ha sido ejecutada todavía al no existir código).*

Estrategia de pruebas planificada:
- **Unitarias:** Cálculo de noches, intervalos semiabiertos `[check_in, check_out)`, validación de huéspedes, cálculos monetarios en COP, generación y codificación de enlaces WhatsApp.
- **Integración y RLS:** Aislamiento multi-tenant verificando que Usuario A no pueda leer, crear, modificar ni eliminar recursos de Organización B (tanto vía API como vía SQL bajo RLS).
- **Concurrencia y Disponibilidad:**
  - Caso obligatorio: **Reserva A (`10 al 12 de enero`) + Reserva B (`12 al 14 de enero`) -> Ambas deben permitirse.**
  - Solapamientos parciales/totales y bloqueos manuales rechazados.
  - Peticiones simultáneas compitiendo por las mismas fechas: solo una confirma y la otra recibe conflicto controlado.
  - Cancelación liberando `UNIT_OCCUPANCY` y permitiendo nueva reserva.
- **Precios y Huéspedes:** Rechazo en servidor de manipulación de precios, `adults = 0`, negativos, decimales y exceso de capacidad.
- **End-to-End (E2E), Responsive y Accesibilidad:** Flujo completo en sitio público móvil/escritorio y panel administrativo cumpliendo criterios básicos de accesibilidad (contraste, etiquetas, navegación por teclado).

---

## 17. Escalabilidad

- **Monolito modular:** Permite escalar horizontalmente la capa web/stateless de Next.js mientras la lógica de dominio permanece desacoplada y lista para extraer módulos intensivos (ej. sincronización iCal futura) a workers asíncronos si fuera necesario.
- **Caché y consultas:** El uso de ISR con revalidación bajo demanda en páginas públicas evita consultas repetitivas a PostgreSQL por textos e imágenes, dejando únicamente consultas indexadas y ligeras sobre `UNIT_OCCUPANCY`.
- **Conexiones a PostgreSQL:** Uso obligatorio de connection pooling para evitar agotamiento de conexiones en entornos serverless o de múltiples instancias.
- **Imágenes y costos:** Límites de peso/cantidad y optimización automática protegen el ancho de banda y la rentabilidad por cliente.
- **Observabilidad:** Logs estructurados (sin PII ni secretos), monitoreo de errores y métricas de latencia de base de datos antes del lanzamiento comercial.

---

## 18. Riesgos pendientes

1. **Rentabilidad del plan de \$60.000 COP/mes:** No existen cotizaciones validadas de Auth, PostgreSQL, Storage y Hosting Wildcard; un costo fijo o por MAU elevado podría erosionar el margen.
2. **Complejidad operativa de RLS con ORM:** Si el ORM elegido no facilita `SET LOCAL` por transacción o connection pooling en modo transacción, pueden surgir errores de contexto de tenant.
3. **Configuración de Wildcard SSL y DNS en producción:** Dependiente del proveedor cloud seleccionado.
4. **Cumplimiento legal de PII (Ley 1581 de 2012):** Pendiente definir aviso de privacidad y proceso de anonimización antes de iniciar el Piloto (Fase 7).
5. **Desfase en documentos auxiliares:** `ROADMAP.md`, `PROJECT_STATUS.md`, `PROJECT_CONTEXT.md`, `CHANGELOG.md`, `README.md` y la duplicación de `DEC-013` en `DECISIONS.md` siguen pendientes de sincronización.

---

## 19. Decisiones abiertas

1. Selección definitiva de **proveedor de autenticación gestionada**.
2. Selección de **ORM / capa de acceso a datos** compatible con RLS y `EXCLUDE USING GiST`.
3. Selección de **plataforma cloud** (con soporte Wildcard SSL) y **PostgreSQL gestionado**.
4. Selección de **servicio de almacenamiento de objetos** y definición de límites de tamaño/cantidad de fotos.
5. Regla UX ante unidad con **`base_price` nulo o cero** (ocultar unidad vs. mostrar sin cotizador).
6. Definición de **hora límite de corte** para `allow_same_day_booking` (si aplica).
7. Política de **copias de seguridad y restauración**, y **política de privacidad/anonimización** para el Piloto.
8. Validación comercial y financiera del **Plan Emprendedor (\$60.000 COP/mes)**.
