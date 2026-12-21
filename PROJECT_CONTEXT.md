# FLUXBOOKING

## Contexto general del proyecto

**Proyecto:** FluxBooking
**Marca impulsora:** Flux Digital
**Fundador y desarrollador:** Jhon Fredy Betancur
**Estado:** Planificación y diseño
**Versión:** 0.1.0 (planificada)

---

## 1. Visión del producto

FluxBooking es una plataforma SaaS orientada a
pequeños y medianos negocios de alojamiento turístico.

Su propósito es permitir que propietarios de fincas,
cabañas, glampings y pequeños hoteles puedan crear
su propia página web y administrar sus reservas
desde una plataforma centralizada.

El producto buscará ofrecer una solución accesible,
fácil de utilizar y preparada para crecer.

---

## 2. Modelo de negocio

FluxBooking funcionará mediante suscripciones mensuales.

### Plan inicial propuesto

Nombre: Emprendedor
Precio: $60.000 COP mensuales (hipótesis comercial sujeta a validación financiera, según DEC-015)

Incluye:

- Una página web basada en plantilla.
- Hasta dos unidades reservables.
- Calendario de disponibilidad.
- Panel administrativo básico.
- Gestión manual de reservas.
- Cotización estimada de estadías.
- Consultas mediante WhatsApp.
- Hosting compartido.
- Subdominio de FluxBooking.
- Soporte básico.

Los precios y características están sujetos
a validación comercial y financiera.

---

## 3. Público objetivo

- Propietarios de fincas turísticas.
- Negocios de cabañas.
- Glampings.
- Hostales.
- Pequeños hoteles.
- Alojamientos rurales.

Mercado inicial propuesto:
Medellín y Antioquia, Colombia.

---

## 4. Arquitectura propuesta

Modelo: SaaS multi-tenant.

Enfoque: Monolito modular.

Tecnologías inicialmente propuestas:

- Next.js
- TypeScript
- Tailwind CSS
- PostgreSQL
- Autenticación gestionada
- Almacenamiento de objetos
- GitHub
- Antigravity

La selección tecnológica deberá validarse
antes de comenzar la implementación.

---

## 5. Componentes principales

### Plataforma comercial

- Presentación del producto.
- Información de planes.
- Registro de propietarios.

### Panel administrativo

- Gestión de alojamientos.
- Gestión de unidades.
- Administración de disponibilidad.
- Registro de reservas.
- Configuración de la página pública.

### Sitios públicos

Cada negocio podrá tener una página
personalizada mediante plantillas reutilizables.

Ejemplo conceptual:

nombrealojamiento.fluxbooking.com

---

## 6. Alcance del MVP

Funcionalidades inicialmente propuestas:

1. Registro e inicio de sesión.
2. Creación de organización y un alojamiento único para el MVP (DEC-011).
3. Administración de hasta dos unidades.
4. Una plantilla web profesional con subdominio propio.
5. Configuración de fotografías y textos.
6. Calendario de disponibilidad con intervalos `[check_in, check_out)` (DEC-013).
7. Bloqueo manual de fechas (`UNIT_OCCUPANCY`).
8. Registro y confirmación manual de reservas en panel administrativo.
9. Consultas públicas por WhatsApp con cálculo estimado de noches, huéspedes y precio (DEC-014).
10. Aislamiento multi-tenant y Row Level Security (DEC-012).

---

## 7. Funcionalidades futuras

- Integración con Airbnb mediante iCal.
- Integración con Google Calendar.
- Suscripciones y pagos automatizados.
- Plantillas adicionales.
- Estadísticas avanzadas.
- Automatizaciones.
- Inteligencia artificial.

Estas funcionalidades no forman parte
del alcance inicial del MVP.

---

## 8. Principios de desarrollo

- Seguridad desde el diseño.
- Aislamiento de datos entre organizaciones.
- Código mantenible y documentado.
- Diseño responsive.
- Accesibilidad.
- Pruebas automatizadas.
- Arquitectura preparada para crecer.
- No inventar resultados de pruebas.
- No implementar funcionalidades fuera
  del alcance aprobado.

---

## 9. Documentación obligatoria

El proyecto mantendrá actualizados:

- PROJECT_CONTEXT.md
- docs/PROJECT_STATUS.md
- docs/ARCHITECTURE.md
- docs/DATABASE.md
- docs/DECISIONS.md
- docs/ROADMAP.md
- docs/CHANGELOG.md

---

## 10. Estado actual

Fase: Definición del producto y diseño técnico conceptual (v0.2).

Completado (a nivel documental, sin código implementado):

- Idea inicial del negocio y propuesta de valor.
- Hipótesis comercial actualizada ($60.000 COP/mes, DEC-015).
- Reglas funcionales y de seguridad del MVP (DEC-011 a DEC-014).
- Diseño conceptual de arquitectura (docs/ARCHITECTURE.md v0.2).
- Diseño conceptual de base de datos (docs/DATABASE.md v0.2).
- Estructura documental completa (incluyendo README.md y docs/CHANGELOG.md).

Pendiente:

- Validación comercial y financiera.
- Selección definitiva de proveedores (Auth, ORM, Storage, Cloud).
- Diseño físico de base de datos (SQL) y migraciones.
- Diseño UX/UI.
- Configuración del entorno.
- Implementación.
- Pruebas.
- Despliegue.

---

## 11. Objetivo empresarial

Construir una plataforma tecnológica
sostenible y escalable que pueda atender
a múltiples negocios de alojamiento.

Meta empresarial a largo plazo:
Alcanzar una facturación anual
de un millón de dólares estadounidenses.

Esta meta es aspiracional y no constituye
una proyección financiera garantizada.
