# FLUXBOOKING

## Hoja de ruta del desarrollo

**Estado general:** Planificación
**Producto:** Plataforma SaaS para alojamientos turísticos
**Metodología:** Desarrollo incremental

---

# FASE 1. DEFINICIÓN DEL PRODUCTO

Estado: Completada (pendiente validación financiera del precio en Fase 7/8)

Objetivo:
Definir las bases comerciales, funcionales
y técnicas de FluxBooking.

Tareas:

- [x] Definir la idea de negocio.
- [x] Identificar el público objetivo.
- [x] Proponer el modelo de suscripción.
- [x] Definir el alcance preliminar del MVP.
- [x] Crear la estructura documental.
- [x] Crear PROJECT_CONTEXT.md.
- [x] Crear DECISIONS.md.
- [x] Crear ROADMAP.md.
- [x] Completar PROJECT_STATUS.md.
- [x] Definir reglas funcionales y de seguridad del MVP (DEC-011 a DEC-015).

Criterio de finalización:
Visión, alcance y requisitos documentados.

---

# FASE 2. ARQUITECTURA

Estado: En progreso

Objetivo:
Diseñar una arquitectura segura,
mantenible y preparada para crecer.

Tareas:

- [ ] Validar las tecnologías (Auth, ORM, Storage, Cloud).
- [x] Definir los módulos (ARCHITECTURE.md v0.2).
- [x] Diseñar la arquitectura multi-tenant (DEC-012, ARCHITECTURE.md v0.2).
- [ ] Definir autenticación y autorización (selección de proveedor).
- [x] Diseñar el modelo de datos conceptual (DATABASE.md v0.2).
- [ ] Definir la estrategia de almacenamiento (límites y proveedor).
- [ ] Diseñar el sistema de subdominios (DNS Wildcard / proveedor).
- [ ] Definir copias de seguridad (PITR / snapshots).
- [x] Documentar ARCHITECTURE.md (v0.2).
- [x] Documentar DATABASE.md (v0.2).

Criterio de finalización:
Arquitectura revisada y documentada.

---

# FASE 3. DISEÑO UX/UI

Estado: Pendiente

Objetivo:
Diseñar interfaces profesionales,
accesibles y adaptables a dispositivos móviles.

Tareas:

- [ ] Definir identidad visual.
- [ ] Diseñar la página comercial.
- [ ] Diseñar el registro de propietarios.
- [ ] Diseñar el panel administrativo.
- [ ] Diseñar el calendario.
- [ ] Diseñar la primera plantilla web.
- [ ] Diseñar la experiencia móvil.
- [ ] Revisar accesibilidad.
- [ ] Validar los flujos de usuario.

Criterio de finalización:
Prototipos revisados antes del desarrollo.

---

# FASE 4. CONFIGURACIÓN DEL PROYECTO

Estado: En progreso (Entrega Técnica 0.1 completada)

Tareas:

- [x] Inicializar el proyecto Next.js.
- [x] Configurar TypeScript.
- [x] Configurar Tailwind CSS.
- [x] Configurar Git.
- [x] Crear repositorio en GitHub.
- [x] Configurar variables de entorno.
- [x] Configurar PostgreSQL.
- [x] Configurar herramientas de pruebas.
- [ ] Configurar reglas para Antigravity.
- [x] Configurar integración continua.

Criterio de finalización:
Proyecto ejecutándose correctamente
en el entorno de desarrollo.

---

# FASE 5. DESARROLLO DEL MVP

Estado: En progreso (Entrega Técnica 4 - Bloque 5C-1 completado en rama; pendiente Bloque 5C-2 y merge a `main`)

## Módulo 1. Usuarios

- [x] Registro.
- [x] Inicio de sesión.
- [x] Recuperación de contraseña.
- [ ] Roles y permisos.

## Módulo 2. Organizaciones

- [x] Crear organización.
- [ ] Editar información.
- [ ] Asociar usuarios.
- [x] Aislamiento de datos.

## Módulo 3. Alojamientos

- [x] Registrar alojamiento.
- [x] Editar información.
- [x] Registrar unidades.
- [x] Administrar fotografías.

## Módulo 4. Reservas

- [x] Calendario con intervalos `[check_in, check_out)`.
- [x] Bloqueo manual en `UNIT_OCCUPANCY`.
- [x] Registro y confirmación manual de reservas en panel.
- [x] Validación de disponibilidad y capacidad.
- [x] Prevención de reservas incompatibles (`EXCLUDE USING GiST`).

## Módulo 5. Páginas públicas

- [ ] Primera plantilla.
- [ ] Configuración de marca.
- [ ] Galería.
- [ ] Información del alojamiento.
- [ ] Disponibilidad dinámica.
- [ ] Cotizador estimado (noches, huéspedes, COP) y enlace WhatsApp.
- [ ] Subdominios.

## Módulo 6. Administración

- [ ] Dashboard.
- [ ] Configuración general.
- [ ] Gestión de reservas.
- [x] Gestión de unidades.

Criterio de finalización:
Flujos principales funcionando
y pruebas críticas aprobadas.

---

# FASE 6. CALIDAD Y SEGURIDAD

Estado: Pendiente

Tareas:

- [ ] Pruebas unitarias.
- [ ] Pruebas de integración.
- [ ] Pruebas end-to-end.
- [ ] Pruebas de autorización.
- [ ] Pruebas de aislamiento multi-tenant.
- [ ] Pruebas de reservas simultáneas.
- [ ] Pruebas responsive.
- [ ] Pruebas de accesibilidad.
- [ ] Revisión de rendimiento.
- [ ] Revisión de dependencias.
- [ ] Validación de copias de seguridad.

Criterio de finalización:
Sin vulnerabilidades críticas conocidas
y con evidencia de pruebas.

---

# FASE 7. PILOTO

Estado: Pendiente

Objetivo:
Validar el producto con negocios reales.

Tareas:

- [ ] Seleccionar negocios piloto.
- [ ] Obtener autorización.
- [ ] Configurar alojamientos.
- [ ] Capacitar propietarios.
- [ ] Recoger comentarios.
- [ ] Registrar errores.
- [ ] Medir facilidad de uso.
- [ ] Evaluar costos operativos.
- [ ] Validar disposición de pago.

Criterio de finalización:
Producto probado con usuarios reales
y decisiones de mejora documentadas.

---

# FASE 8. LANZAMIENTO COMERCIAL

Estado: Pendiente

Tareas:

- [ ] Validar precios.
- [ ] Definir términos del servicio.
- [ ] Definir política de privacidad.
- [ ] Implementar facturación y cobros.
- [ ] Crear página de precios.
- [ ] Preparar soporte.
- [ ] Configurar monitoreo.
- [ ] Preparar estrategia comercial.
- [ ] Publicar la plataforma.

Criterio de finalización:
Servicio preparado para recibir
clientes de pago.

---

# FASE 9. EVOLUCIÓN

Estado: Futuro

Posibles funcionalidades:

- Integración con Google Calendar.
- Integración con Airbnb mediante iCal.
- Más plantillas.
- Dominios personalizados.
- Pagos de reservas.
- Analítica avanzada.
- Automatizaciones.
- Inteligencia artificial.

Estas funcionalidades requerirán
evaluación técnica y comercial.

---

# REGLAS DEL ROADMAP

1. No marcar tareas como completadas
   sin evidencia verificable.

2. Registrar los cambios relevantes
   en CHANGELOG.md.

3. Actualizar PROJECT_STATUS.md
   después de cada avance significativo.

4. No incorporar nuevas funcionalidades
   sin evaluar su impacto.

5. Priorizar seguridad, funcionalidad
   y experiencia de usuario.

6. Mantener el MVP lo más sencillo posible.

7. Revisar periódicamente las prioridades.
