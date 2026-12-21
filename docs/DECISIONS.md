# FLUXBOOKING

## Registro de decisiones del proyecto

Este documento registra las decisiones
estratégicas, comerciales y técnicas de FluxBooking.

Su objetivo es mantener la coherencia del proyecto
durante todo el ciclo de desarrollo.

---

## DEC-001: Modelo de negocio SaaS

Estado: Aprobada

Decisión:
FluxBooking funcionará como una plataforma
de software por suscripción mensual.

Justificación:
Permitir ingresos recurrentes y ofrecer
una alternativa accesible a propietarios
de alojamientos turísticos.

---

## DEC-002: Plataforma multiempresa

Estado: Aprobada

Decisión:
Una misma aplicación atenderá múltiples negocios.

Cada organización tendrá sus propios datos,
alojamientos, usuarios y reservas.

Justificación:
Evitar desarrollar y mantener una aplicación
independiente para cada cliente.

---

## DEC-003: Sitios web mediante plantillas

Estado: Aprobada

Decisión:
Las páginas de los alojamientos se generarán
mediante plantillas reutilizables.

Cada propietario podrá configurar fotografías,
textos, colores y unidades de alojamiento.

Justificación:
Reducir los costos de implementación
y facilitar el crecimiento del negocio.

---

## DEC-004: Precio inicial

Estado: Sustituida (por DEC-015)

Decisión propuesta:
Plan Emprendedor de $40.000 COP mensuales (precio histórico anterior, sustituido por DEC-015).

Incluye:

- Página web basada en plantilla.
- Hasta dos unidades.
- Calendario.
- Panel administrativo.
- Solicitudes por WhatsApp.

Justificación:
Facilitar la captación inicial de clientes.

Pendiente:
Validar costos operativos, soporte
y rentabilidad.

---

## DEC-005: Arquitectura inicial

Estado: Propuesta técnica

Decisión propuesta:
Utilizar un monolito modular con:

- Next.js
- TypeScript
- PostgreSQL
- Tailwind CSS

Justificación:
Reducir la complejidad inicial y
facilitar el mantenimiento del MVP.

Pendiente:
Evaluación técnica definitiva.

---

## DEC-006: Integraciones externas

Estado: Aprobada para planificación

Decisión:
Las integraciones con Airbnb,
Google Calendar y servicios externos
se desarrollarán después del MVP.

Justificación:
Priorizar un producto inicial funcional,
seguro y sencillo de mantener.

---

## DEC-007: Seguridad

Estado: Aprobada

Decisión:
La plataforma deberá implementar:

- Autenticación.
- Autorización por organización.
- Aislamiento de datos.
- Validaciones del servidor.
- Protección de información sensible.
- Copias de seguridad.
- Registro de operaciones importantes.

---

## DEC-008: Desarrollo asistido por IA

Estado: Aprobada

Decisión:
Antigravity será utilizado como herramienta
de apoyo para el desarrollo.

Todo código generado deberá revisarse,
probarse y documentarse.

La IA no podrá considerar una funcionalidad
como terminada sin evidencias de validación.

---

## DEC-009: Documentación continua

Estado: Aprobada

Decisión:
La documentación del proyecto deberá
actualizarse cuando se implementen cambios
relevantes.

Archivos principales:

- PROJECT_CONTEXT.md
- PROJECT_STATUS.md
- ARCHITECTURE.md
- DATABASE.md
- DECISIONS.md
- ROADMAP.md
- CHANGELOG.md

---

## DEC-010: Alcance del MVP

Estado: Aprobada para planificación

Decisión:
La primera versión priorizará:

1. Registro de propietarios.
2. Administración de alojamientos.
3. Gestión de unidades.
4. Calendario de disponibilidad.
5. Bloqueos manuales.
6. Página web mediante plantilla.
7. Solicitudes por WhatsApp.
8. Panel administrativo.

Las funciones adicionales requerirán
evaluación antes de incorporarse.

---

## Reglas para nuevas decisiones

Cada nueva decisión deberá registrar:

- Identificador único.
- Descripción.
- Estado.
- Justificación.
- Alternativas consideradas.
- Consecuencias.
- Fecha de aprobación.
- Responsable.

Estados permitidos:

- Propuesta
- Aprobada
- Rechazada
- Sustituida

---

## DEC-011: Relación entre organizaciones,

alojamientos y sitios públicos

Estado: Aprobada para el MVP

Decisión:

Durante el MVP, cada organización
podrá administrar un único alojamiento.

Cada alojamiento tendrá una página
web pública identificada mediante
un subdominio único.

Ejemplo:

villacelina.fluxbooking.com

Cada alojamiento podrá contener
múltiples unidades reservables.

El número máximo de unidades
dependerá del plan contratado.

Plan Emprendedor propuesto:
Hasta 2 unidades por $60.000 COP mensuales (actualizado según DEC-015).

Reglas:

1. Una organización representa un negocio.
2. Una organización tendrá un alojamiento
   durante el MVP.
3. Cada alojamiento tendrá un sitio público.
4. Cada unidad tendrá disponibilidad propia.
5. La arquitectura permitirá múltiples
   alojamientos por organización en el futuro.

Justificación:

Simplificar la primera versión sin
impedir la evolución del producto.

Consecuencias:

- La interfaz permitirá crear un solo alojamiento.
- El backend deberá aplicar esta restricción.
- El subdominio identificará el sitio público.
- El modelo de datos deberá mantener
  coherencia con esta decisión.

Estado de implementación:

Pendiente.

---

## DEC-012: Seguridad y aislamiento multi-tenant

Estado: Aprobada para diseño
Implementación: Pendiente

### Decisión

FluxBooking utilizará una base de datos
PostgreSQL compartida entre organizaciones.

Cada organización tendrá un identificador
único llamado organization_id.

Las siguientes tablas incorporarán
organization_id como campo obligatorio:

- PROPERTIES
- UNITS
- RESERVATIONS
- AVAILABILITY_BLOCKS
- MEDIA

Las relaciones entre tablas deberán
utilizar restricciones de integridad
que impidan asociar registros
pertenecientes a organizaciones diferentes.

### Seguridad

Se adoptará una estrategia de defensa
en profundidad:

1. Autenticación segura de usuarios.
2. Verificación de membresía y permisos
   en el servidor.
3. Validación de organization_id.
4. Row Level Security (RLS) en PostgreSQL.
5. Restricciones de integridad referencial.
6. Pruebas automatizadas de aislamiento.

El organization_id nunca se considerará
confiable únicamente por aparecer
en una petición del navegador.

### Row Level Security

Las tablas privadas tendrán políticas RLS.

Las políticas deberán controlar:

- SELECT
- INSERT
- UPDATE
- DELETE

El contexto de organización deberá
establecerse de forma segura.

Las conexiones utilizadas por la aplicación
no deberán eludir las políticas RLS.

### Información pública

Los sitios web podrán mostrar
información pública autorizada.

La información privada de huéspedes,
reservas y administración permanecerá
protegida.

### Pruebas obligatorias

Antes del piloto deberán verificarse:

- Usuario A no puede leer datos de B.
- Usuario A no puede modificar datos de B.
- Usuario A no puede eliminar datos de B.
- No se permiten relaciones entre
  registros de organizaciones diferentes.
- Las consultas sin contexto válido
  no exponen información privada.
- Las políticas funcionan con las
  conexiones reales de la aplicación.

### Justificación

Proteger la información de los clientes
y reducir el riesgo de acceso cruzado
entre organizaciones.

### Consecuencias

- Mayor rigor en el diseño de tablas.
- Necesidad de políticas RLS.
- Validaciones obligatorias en el servidor.
- Pruebas específicas de autorización.
- Mayor complejidad inicial justificada
  por la protección de datos.

### Pendiente

Definir las políticas SQL concretas,
los roles de base de datos y el mecanismo
seguro para establecer el contexto
de organización.

No implementar hasta completar
y revisar el diseño físico.

---

## DEC-013: Prevención de reservas duplicadas

Estado: Aprobada para diseño
Implementación: Pendiente

### Objetivo

Impedir que una misma unidad tenga
reservas confirmadas o bloqueos
administrativos incompatibles.

### Modelo propuesto

Se utilizarán dos conceptos:

1. RESERVATIONS:
   Información de las reservas.

2. UNIT_OCCUPANCY:
   Intervalos que bloquean disponibilidad.

UNIT_OCCUPANCY será la fuente de verdad
para determinar qué fechas están ocupadas.

### Campos conceptuales de UNIT_OCCUPANCY

- id: UUID.
- organization_id: UUID.
- unit_id: UUID.
- reservation_id: UUID opcional.
- start_date: DATE.
- end_date: DATE.
- occupancy_type: VARCHAR.
- created_at: TIMESTAMPTZ.

Tipos de ocupación:

- reservation
- manual_block

Cada ocupación deberá corresponder
a una unidad de la misma organización.

### Reglas de fechas

Se utilizarán intervalos:

[check_in, check_out)

La fecha de entrada está incluida.

La fecha de salida está excluida.

Ejemplo:

Entrada: 10 de enero.
Salida: 12 de enero.

Noches ocupadas:
10 y 11 de enero.

Una nueva reserva podrá comenzar
el 12 de enero.

### Prevención de conflictos

PostgreSQL deberá impedir que existan
dos intervalos de ocupación solapados
para la misma unidad.

Se propone evaluar una restricción
EXCLUDE USING GiST sobre:

- unit_id
- intervalo de fechas

La implementación concreta deberá
validarse mediante migraciones SQL.

### Transacciones

La confirmación de una reserva
y la creación de su ocupación deberán
realizarse en una misma transacción.

Si ocurre un conflicto:

- No se confirma la reserva.
- No se registra una ocupación incompatible.
- Se informa al administrador.

### Cancelaciones

Al cancelar una reserva:

- Se actualizará su estado.
- Se liberará su ocupación activa.
- Se conservará el historial necesario.

Ambas operaciones deberán ser atómicas.

### Bloqueos manuales

Los bloqueos administrativos utilizarán
la misma estructura UNIT_OCCUPANCY.

No podrán solaparse con ocupaciones
existentes de la misma unidad.

### Unidades independientes

Durante el MVP, cada unidad reservable
tendrá disponibilidad independiente.

No se permitirá combinar la reserva
de una finca completa con reservas
de habitaciones individuales dentro
de esa misma finca.

Este escenario se evaluará
para versiones posteriores.

### Solicitudes pendientes

Las solicitudes pendientes no bloquearán
automáticamente la disponibilidad.

La ocupación se creará cuando
una reserva sea confirmada.

### Pruebas obligatorias

- Dos reservas simultáneas.
- Reserva contra bloqueo manual.
- Bloqueo contra reserva.
- Fechas parcialmente solapadas.
- Fechas completamente solapadas.
- Reservas consecutivas.
- Cancelaciones.
- Errores durante transacciones.
- Intentos de acceso entre organizaciones.

### Pendientes técnicos

- Definir restricciones SQL exactas.
- Definir integridad entre ocupación
  y reserva.
- Definir estrategia de auditoría.
- Definir manejo de errores concurrentes.
- Validar políticas RLS.
- Definir operaciones de modificación
  de reservas existentes.

### Justificación

Garantizar consistencia en la disponibilidad
y reducir el riesgo de reservas duplicadas.

### Estado de implementación

No implementado.

No se han ejecutado pruebas.

### Regla crítica: reutilización del día de salida

Antecedente:

Durante el desarrollo del sistema de reservas
de Villa Celina se identificó un problema:

El sistema consideraba ocupada la fecha
de salida de una reserva e impedía
registrar otra reserva que comenzara
ese mismo día.

Decisión:

FluxBooking utilizará intervalos
de fechas semiabiertos:

[check_in, check_out)

La fecha de salida no se considerará
una noche ocupada.

Ejemplo:

Reserva A:
Entrada: 10 de enero.
Salida: 12 de enero.

Reserva B:
Entrada: 12 de enero.
Salida: 14 de enero.

Resultado esperado:
Ambas reservas son compatibles.

Reglas obligatorias:

1. Permitir una nueva entrada
   el mismo día de una salida.

2. No permitir reservas con noches
   ocupadas superpuestas.

3. Validar check_out > check_in.

4. Aplicar la misma lógica en:
   - Base de datos.
   - Backend.
   - Calendario visual.
   - Panel administrativo.
   - Sitio público.

5. Diferenciar las noches ocupadas
   de los días de entrada y salida.

6. Considerar los horarios de check-in,
   check-out y preparación del alojamiento
   como reglas operativas independientes.

Pruebas obligatorias:

- Reserva A: 10 al 12.
- Reserva B: 12 al 14.
  Resultado: Permitida.

- Reserva A: 10 al 12.
- Reserva B: 11 al 13.
  Resultado: Rechazada.

- Reserva A: 10 al 12.
- Reserva B: 9 al 10.
  Resultado: Permitida.

- Reserva A: 10 al 12.
- Reserva B: 10 al 12.
  Resultado: Rechazada.

Esta regla deberá verificarse mediante
pruebas automatizadas antes del piloto.

---

## DEC-014: Consultas de reserva con huéspedes,
disponibilidad y precio estimado

Estado: Aprobada para diseño
Implementación: Pendiente
Prioridad: Alta
Alcance: MVP

### 1. Objetivo

Permitir que los visitantes de los sitios
públicos de FluxBooking puedan:

- Seleccionar una unidad de alojamiento.
- Consultar su disponibilidad.
- Seleccionar fechas de entrada y salida.
- Indicar el número de huéspedes.
- Conocer el precio estimado de la estancia.
- Enviar una consulta mediante WhatsApp.

El sistema deberá ofrecer una experiencia
sencilla, clara, segura y adaptable
a dispositivos móviles.

---

### 2. Flujo del visitante

1. Acceder al sitio público del alojamiento.

2. Seleccionar una cabaña, habitación
   o unidad disponible.

3. Seleccionar la fecha de entrada.

4. Seleccionar la fecha de salida.

5. Indicar la cantidad de adultos.

6. Indicar la cantidad de niños.

7. Validar la capacidad máxima.

8. Consultar disponibilidad.

9. Calcular automáticamente las noches.

10. Obtener el precio por noche.

11. Calcular el valor total estimado.

12. Mostrar un resumen de la consulta.

13. Pulsar el botón:
    "Consultar por WhatsApp".

14. Abrir WhatsApp con el mensaje
    de consulta previamente generado.

El envío de la consulta no constituye
una reserva confirmada.

---

### 3. Reglas de fechas

Se utilizarán intervalos semiabiertos:

[check_in, check_out)

La fecha de entrada está incluida.

La fecha de salida está excluida.

Ejemplo:

Reserva A:
Entrada: 10 de enero.
Salida: 12 de enero.

Reserva B:
Entrada: 12 de enero.
Salida: 14 de enero.

Resultado:
Ambas reservas son compatibles.

Reglas obligatorias:

- check_out debe ser posterior a check_in.
- La estancia debe contener al menos una noche.
- No se permitirán fechas inválidas.
- No se permitirán noches superpuestas
  con ocupaciones existentes.
- El día de salida podrá utilizarse
  como fecha de entrada de otra reserva.

Los horarios de entrada, salida
y preparación del alojamiento
se gestionarán como reglas
operativas independientes.

---

### 4. Número de huéspedes

El visitante deberá indicar:

- Cantidad de adultos.
- Cantidad de niños.
- Total de huéspedes.

Reglas:

1. Debe existir al menos un adulto.

2. El número total de huéspedes
   será la suma de adultos y niños.

3. El total no podrá superar
   la capacidad máxima de la unidad.

4. No se permitirán valores negativos.

5. No se permitirán valores decimales.

6. No se permitirán campos obligatorios
   vacíos.

7. El sistema mostrará un mensaje claro
   cuando se supere la capacidad.

8. La validación deberá realizarse
   tanto en frontend como en backend.

9. El número de huéspedes aparecerá
   en el resumen y en WhatsApp.

---

### 5. Modelo inicial de precios

Durante el MVP se utilizará
una tarifa base por unidad y noche.

Fórmula:

total_estimado =
numero_noches * precio_base_noche

Ejemplo:

Unidad: Cabaña 2

Entrada: 10 de enero.
Salida: 13 de enero.

Noches: 3.

Adultos: 3.
Niños: 2.

Total huéspedes: 5.

Precio por noche:
$180.000 COP.

Total estimado:
$540.000 COP.

Los valores son ilustrativos.

---

### 6. Reglas de precios

1. El precio base será configurado
   por el propietario.

2. El precio deberá obtenerse
   desde el servidor.

3. El cálculo deberá realizarse
   con valores numéricos válidos.

4. No se permitirán precios negativos.

5. El precio se mostrará
   en pesos colombianos (COP)
   durante el MVP.

6. El número de huéspedes no
   modificará automáticamente
   el precio inicial.

7. El valor mostrado será estimado.

8. El propietario deberá confirmar
   el precio final de la reserva.

9. El precio no deberá considerarse
   definitivo hasta su confirmación.

10. El sistema deberá permitir
    incorporar reglas de tarifas
    más avanzadas posteriormente.

---

### 7. Consulta de disponibilidad

La disponibilidad deberá calcularse
considerando:

- Reservas confirmadas.
- Bloqueos administrativos.
- Unidad seleccionada.
- Fecha de entrada.
- Fecha de salida.

La consulta deberá utilizar
las reglas establecidas en DEC-013.

Reglas:

1. La consulta no bloqueará fechas.

2. Una solicitud por WhatsApp
   no creará automáticamente
   una reserva confirmada.

3. El propietario deberá registrar
   y confirmar la reserva desde
   el panel administrativo.

4. Antes de confirmar una reserva,
   el sistema deberá validar nuevamente
   la disponibilidad.

5. La base de datos deberá impedir
   ocupaciones incompatibles.

6. El calendario público deberá
   mostrar información coherente
   con la disponibilidad real.

---

### 8. Resumen de la consulta

Antes de abrir WhatsApp,
el visitante visualizará:

- Nombre del alojamiento.
- Nombre de la unidad.
- Fecha de entrada.
- Fecha de salida.
- Número de noches.
- Cantidad de adultos.
- Cantidad de niños.
- Total de huéspedes.
- Precio por noche.
- Total estimado.

El resumen deberá ser legible
en computadores, tabletas y móviles.

---

### 9. Mensaje de WhatsApp

El sistema generará automáticamente
un mensaje con la información
de la consulta.

Ejemplo:

Hola, quisiera consultar una reserva.

Alojamiento: Villa Celina
Unidad: Cabaña 2

Entrada: 10 de enero
Salida: 13 de enero

Noches: 3

Adultos: 3
Niños: 2
Total de huéspedes: 5

Precio por noche: $180.000 COP
Total estimado: $540.000 COP

¿Podrían confirmarme la disponibilidad
y el precio final de la estancia?

El mensaje deberá generarse
dinámicamente con los datos
de la consulta.

---

### 10. Seguridad y validaciones

El sistema deberá:

- Validar las fechas en el servidor.
- Validar la capacidad máxima.
- Validar el precio configurado.
- Evitar manipulación de precios
  desde el navegador.
- Verificar que la unidad pertenezca
  al alojamiento consultado.
- No exponer datos privados.
- Validar el número de huéspedes.
- Generar correctamente el enlace
  de WhatsApp.
- Codificar adecuadamente el mensaje.
- Aplicar límites razonables
  a las solicitudes públicas.

No se confiará exclusivamente
en las validaciones del frontend.

---

### 11. Alcance del MVP

Incluye:

- Selección de unidad.
- Selección de fechas.
- Número de adultos.
- Número de niños.
- Validación de capacidad.
- Consulta de disponibilidad.
- Cálculo de noches.
- Precio base por noche.
- Total estimado.
- Resumen de consulta.
- Generación de mensaje de WhatsApp.
- Diseño responsive.

No incluye inicialmente:

- Tarifas por temporada.
- Tarifas de festivos.
- Tarifas por huésped adicional.
- Descuentos automáticos.
- Servicios adicionales.
- Pagos en línea.
- Confirmación automática de reservas.
- Integración con Airbnb.
- Integración con Google Calendar.

Estas funcionalidades podrán evaluarse
para versiones posteriores.

---

### 12. Pruebas obligatorias

#### Fechas

- Entrada anterior a salida.
- Entrada igual a salida.
- Salida anterior a entrada.
- Reservas consecutivas.
- Fechas parcialmente superpuestas.
- Fechas completamente superpuestas.
- Fechas bloqueadas.
- Cambio de mes.
- Cambio de año.

#### Huéspedes

- Un adulto.
- Varios adultos.
- Adultos y niños.
- Capacidad máxima.
- Capacidad excedida.
- Cero adultos.
- Valores negativos.
- Valores decimales.
- Campos vacíos.

#### Precios

- Una noche.
- Varias noches.
- Precio cero.
- Precio negativo.
- Precio no configurado.
- Cálculo correcto del total.
- Formato de moneda COP.
- Validación desde el servidor.

#### WhatsApp

- Nombre correcto del alojamiento.
- Unidad correcta.
- Fechas correctas.
- Número correcto de huéspedes.
- Precio por noche correcto.
- Total estimado correcto.
- Codificación del mensaje.
- Apertura desde dispositivos móviles.
- Apertura desde computadores.

#### Seguridad

- Manipulación de fechas.
- Manipulación de huéspedes.
- Manipulación de precios.
- Acceso a unidades de otro alojamiento.
- Consulta de información privada.
- Validación de entradas.

---

### 13. Criterios de aceptación

La funcionalidad se considerará
terminada cuando:

1. El visitante pueda seleccionar
   una unidad y fechas válidas.

2. El sistema calcule correctamente
   las noches.

3. Se valide la capacidad máxima.

4. Se calcule el precio estimado.

5. Se consulte la disponibilidad.

6. Se permita reservar el mismo día
   de salida de otro huésped.

7. El resumen muestre información
   correcta y comprensible.

8. El enlace de WhatsApp incluya
   todos los datos necesarios.

9. La consulta no bloquee fechas.

10. Las pruebas críticas estén
    ejecutadas y aprobadas.

---

### 14. Estado de implementación

No implementado.

No existen pruebas ejecutadas.

La funcionalidad permanece
en fase de diseño.

Su implementación deberá respetar:

- DEC-011: Modelo de organizaciones.
- DEC-012: Seguridad multi-tenant.
- DEC-013: Prevención de reservas duplicadas.

---

## DEC-015: Precio inicial del plan Emprendedor

Estado: Aprobada como hipótesis comercial
Implementación: Pendiente

### Decisión

Actualizar el precio mensual propuesto
del plan Emprendedor de FluxBooking.

Precio anterior:
$40.000 COP mensuales.

Nuevo precio propuesto:
$60.000 COP mensuales.

### Alcance

El plan Emprendedor incluye:

- Una página web basada en plantilla.
- Hasta dos unidades reservables.
- Calendario de disponibilidad.
- Panel administrativo.
- Gestión manual de reservas.
- Cotización estimada de estadías.
- Consultas mediante WhatsApp.
- Hosting compartido.
- Subdominio de FluxBooking.
- Soporte básico.

### Justificación

Mejorar el margen potencial del negocio
y facilitar la sostenibilidad del servicio.

### Validaciones pendientes

- Costos de infraestructura.
- Costos de soporte.
- Rentabilidad por cliente.
- Disposición de pago del mercado.
- Comparación con competidores.
- Costos de adquisición de clientes.

### Regla

El precio de $60.000 COP mensuales
es una hipótesis comercial.

No se considerará definitivo hasta
realizar la validación financiera
y comercial correspondiente.