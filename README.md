# FluxBooking

Plataforma SaaS multi-tenant orientada a pequeños y medianos alojamientos turísticos para administrar su disponibilidad, reservas y sitio web público mediante plantillas.

---

## Objetivo

Permitir que propietarios de fincas turísticas, cabañas, glampings, hostales y pequeños hoteles administren su alojamiento, sus unidades reservables y su presencia web desde una plataforma centralizada, accesible y segura.

## Público objetivo

- Propietarios de fincas turísticas.
- Negocios de cabañas y glampings.
- Hostales, pequeños hoteles y alojamientos rurales.
- Mercado inicial propuesto: Medellín y Antioquia, Colombia.

## Alcance del MVP

- **Organización y alojamiento:** Una organización por negocio y un alojamiento por organización en el MVP (`DEC-011`).
- **Unidades:** Hasta 2 unidades reservables bajo el plan inicial *Emprendedor* (\$60.000 COP mensuales propuestos, sujeto a validación financiera según `DEC-015`).
- **Sitio público:** Una plantilla profesional con subdominio propio (`slug.fluxbooking.com`), galería, descripción y disponibilidad en tiempo real.
- **Disponibilidad y reservas:** Intervalos semiabiertos `[check_in, check_out)` sobre `UNIT_OCCUPANCY` (`DEC-013`), bloqueos manuales y gestión manual de reservas en panel administrativo.
- **Consultas por WhatsApp:** Selección de fechas, adultos/niños, validación de capacidad, cálculo estimado de noches y precio en COP, y generación de enlace hacia WhatsApp (`DEC-014`).
- **Seguridad multi-tenant:** Aislamiento por `organization_id`, claves foráneas compuestas y Row Level Security en PostgreSQL (`DEC-012`).

## Arquitectura propuesta

- **Patrón:** Monolito modular SaaS multi-tenant.
- **Stack propuesto (en validación técnica):** Next.js, React, TypeScript, Tailwind CSS, PostgreSQL (con `btree_gist` y RLS), proveedor de autenticación gestionada y almacenamiento de objetos.

## Estado actual

- **Fase:** Planificación y diseño técnico conceptual (Fase 2 en progreso).
- **Código y pruebas:** No se ha iniciado la implementación de la aplicación ni se han ejecutado pruebas.

## Estructura documental

- [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md): Visión general del producto, modelo de negocio y alcance del MVP.
- [docs/DECISIONS.md](./docs/DECISIONS.md): Registro de decisiones estratégicas, comerciales y técnicas (`DEC-001` a `DEC-015`).
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md): Arquitectura técnica conceptual del sistema (v0.2).
- [docs/DATABASE.md](./docs/DATABASE.md): Diseño conceptual de la base de datos en PostgreSQL (v0.2).
- [docs/ROADMAP.md](./docs/ROADMAP.md): Hoja de ruta incremental por fases.
- [docs/PROJECT_STATUS.md](./docs/PROJECT_STATUS.md): Estado actual del proyecto, módulos y riesgos.
- [docs/CHANGELOG.md](./docs/CHANGELOG.md): Historial de cambios documentales y avances del proyecto.

## Cómo consultar la documentación

1. Inicia por [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) para entender la visión y alcance del producto.
2. Revisa [docs/DECISIONS.md](./docs/DECISIONS.md) (especialmente `DEC-011` a `DEC-015`) para conocer las reglas vigentes del MVP.
3. Consulta [docs/DATABASE.md](./docs/DATABASE.md) y [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) para el diseño técnico v0.2.
4. Verifica el avance real y tareas pendientes en [docs/PROJECT_STATUS.md](./docs/PROJECT_STATUS.md) y [docs/ROADMAP.md](./docs/ROADMAP.md).
