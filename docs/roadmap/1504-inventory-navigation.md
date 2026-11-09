# Inventario del alumno: decisiones de Roadmap (#1504)

> **Histórico.** La pantalla independiente del inventario de Roadmap, su HUD, su dock, su tablero, `LivesComponent` y el `InventoryDataPort` se borraron (#2097, #1993): el inventario del alumno vive en la mochila de Economía (`/accounting/inventory`) y `/roadmap/student/inventory` solo redirige ahí. Este documento queda como registro de las decisiones.

## Entrada y regreso

La entrada desde los mundos del curso fue implementada por la PR #1543.
Develop la reemplazó por el inventario integrado en el menú del mundo: se conserva
ese menú y no se vuelve a agregar el enlace a la cabecera. La pantalla independiente
conserva la selección explícita de roadmap/comisión al volver a `/roadmap/play/:courseId`.
Solo se trasladan `course`, `roadmap` y `group`; no se aceptan destinos arbitrarios.
Sin curso o fuera de una sesión de alumno, el regreso lleva a `/courses`.
Los enlaces de entrada y regreso conservan el prefijo `/o/:slug` cuando la ruta
actual pertenece a una organización; las rutas antiguas sin prefijo siguen funcionando.
Al cambiar de comisión, la navegación usa la selección vigente del store, no el
grupo de la URL inicial. El inventario embebido conserva el curso recibido por input.

## Equipamiento y máximo de vidas

Accounting confirmó el contrato en
[la issue #1504](https://github.com/2026-P4-FE/2026-PIV-TPI-FE/issues/1504#issuecomment-6432300214):

- El front puede equipar mediante `PUT /api/accounting/courses/{courseId}/accounts/me/items/equipped`.
  La selección reemplaza todo lo equipado y repetirla es idempotente. Se conserva
  la lectura previa de Accounting y se aplican únicamente las modificaciones del alumno.
- El máximo efectivo de la cohorte se obtiene de `GET .../accounts/me`, campo
  `max_lives`. No se agrega una consulta al parámetro global de Backoffice ni se
  inventa un máximo si Accounting no lo informa.
- Roadmap backend conserva su papel de lector/BFF. No se añade una escritura de
  equipamiento en ese servicio. El filtro por alcance de desafío lo aplica Motor
  al reservar; equipar antes de entrar a un desafío queda como trabajo futuro.

`LivesComponent` exige un máximo explícito. Sus consumidores actuales ya lo
proporcionan; cuando todavía se desconoce, el dock conserva su presentación del
saldo actual sin afirmar un máximo del curso. El adaptador de progreso conserva
saldos superiores a tres y normaliza únicamente números finitos no negativos.

Los valores de fábrica de la demo se identifican como fixtures mediante
`DEMO_LIFE_POLICY`: no son un límite de producción. El banco in-memory permite
configurar una política por curso con `MOCK_COURSE_LIFE_POLICY`; `inventorySeed`
acepta un saldo inicial explícito. La compra del banco lee una sola instantánea
con `take(1)` para no repetir la compra por su propia actualización del observable.

## Caché: decisión y limitación conocida

Se conserva la política descrita en `acuerdos/inventario.md` y `acuerdos/accounting.md`
del cerebro, contrastada con `HttpInventoryClient` e `InventoryService`:

| Capa                  | Vigencia predeterminada              | Uso                                      |
| --------------------- | ------------------------------------ | ---------------------------------------- |
| Resumen de Accounting | `INVENTORY_CACHE_TTL=30s`            | Lectura normal por curso y alumno        |
| Último dato conocido  | `INVENTORY_LAST_KNOWN_RETENTION=24h` | Solo ante indisponibilidad; `stale=true` |

Sí: una nueva lectura del BFF puede mostrar el equipo anterior mientras el resumen
siga vigente, incluso después de equipar desde otra pestaña. No se marca `stale`
por ese retraso normal. `invalidateLives` afecta solo la disponibilidad del Gate.
No se baja el TTL compartido ni se introduce un evento de invalidación sin contrato.

Al guardar, la pantalla muestra la respuesta de Accounting, sin sustituirla por
una lectura inmediata del BFF. Antes de guardar vuelve a leer lo equipado en
Accounting. Esas dos medidas se mantienen: el resumen visual de Roadmap no se
usa como fuente autoritativa para reemplazar la selección completa.

## Cobertura

Las regresiones del front cubren visibilidad de alumno, contexto de entrada y
regreso, reutilización de ruta, máximos diferentes de tres, saldos superiores a
tres y una sola compra por acción en el banco de prueba. En backend,
`equipmentChangeBecomesVisibleWhenSummaryTtlExpires` comprueba el equipo anterior
antes del vencimiento y la lectura del equipo actualizado al alcanzar el TTL.
`InventoryServiceTest` cubre por separado el respaldo y su vencimiento.

La FAQ del backend documenta estas dos cachés y la ruta `/accounts/{studentId}/equip-summary`.
No cambia el contrato HTTP ni la configuración de otros equipos.
