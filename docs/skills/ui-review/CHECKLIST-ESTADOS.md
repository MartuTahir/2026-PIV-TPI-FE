# Checklist de estados: carga, vacío y error

Qué revisar en cada pantalla que trae datos del back, para que el usuario nunca vea una pantalla en
blanco o un error técnico sin saber qué hacer (US #9174). Cada ítem tiene un ID para citarlo en los
hallazgos.

Complementa a [`list-views`](../list-views/SKILL.md) §3 (estados de un listado) y a las reglas de
[`rules.md`](./rules.md): acá se aplican a **cualquier** pantalla, no solo a los listados, y se
dice cómo provocar cada estado para revisarlo.

## Qué pantallas entran

Toda pantalla o bloque que muestra datos remotos (`httpResource`, `resource()`, store o servicio
HTTP). Una pantalla con varios bloques independientes (por ejemplo un dashboard) se revisa bloque
por bloque. Quedan afuera las escenas de juego que ya excluye `rules.md` ("Excluded from the
audit").

## Checklist

**Cómo** dice si lo detecta `npm run ui:review -- <feature>` (Automático, con la regla) o hay que
mirarlo a mano (con el chequeo de revisión humana de `rules.md`, si hay uno).

### Carga

| ID   | Qué mirar                                           | Se ve bien                                                                                                         | Cómo                                                        |
| ---- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| E-01 | Hay algo visible mientras carga                     | Nunca una pantalla o un bloque en blanco                                                                           | A mano                                                      |
| E-02 | Pantalla o bloque con forma conocida                | `GenericSkeleton` con la forma de lo que viene (`card`, `text`, `title`, `avatar`), no un spinner de página entera | Automático en listados (UI-060, UI-072); a mano en el resto |
| E-03 | Acción de un botón (guardar, borrar, enviar)        | Botón deshabilitado con el texto cambiado ("Guardando…"); `GenericSpinner` solo en tamaño `sm` y en esperas cortas | A mano (UI-030 solo avisa si se usa `[loading]`)            |
| E-04 | Lo que ya estaba no salta ni desaparece al recargar | Al recargar o filtrar se mantienen los datos anteriores y el contenedor no cambia de tamaño de golpe               | A mano                                                      |
| E-05 | La carga se anuncia                                 | `aria-busy="true"` en el contenedor mientras carga, o el `label` del spinner                                       | A mano                                                      |

### Vacío

| ID   | Qué mirar                        | Se ve bien                                                                               | Cómo                                                |
| ---- | -------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| E-06 | Lista o bloque sin datos         | `GenericEmptyState` con `title` y `description`, no un texto suelto ni el espacio vacío  | Automático en listados (UI-072); a mano en el resto |
| E-07 | El vacío ofrece una salida       | Una acción sugerida: crear, anotarse, ir a otra pantalla. "No hay datos" solo no alcanza | A mano                                              |
| E-08 | Filtro o búsqueda sin resultados | Un texto distinto al del vacío real y el botón "Limpiar filtros"                         | A mano                                              |

### Error

| ID   | Qué mirar                                  | Se ve bien                                                                                                                                                    | Cómo          |
| ---- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| E-09 | La pantalla o el bloque no pudo cargar     | `GenericCallout` `tone="danger"` junto a lo que falló (o `GenericEmptyState` si no hay nada para mostrar), nunca la pantalla en blanco ni un spinner infinito | A mano (H-03) |
| E-10 | Se puede reintentar                        | Botón "Reintentar" que vuelve a pedir los datos (`resource.reload()`) sin recargar toda la página                                                             | A mano        |
| E-11 | Falla una acción puntual (guardar, borrar) | Toast `danger` y el formulario conserva lo que escribió el usuario                                                                                            | A mano (H-03) |
| E-12 | Falta permiso o el recurso no existe       | 403 y 404 tienen su propio mensaje y una salida ("Volver a mis cursos"), no el mismo error genérico                                                           | A mano        |

### Textos

| ID   | Qué mirar                              | Se ve bien                                                                                                                                                                                                     | Cómo                        |
| ---- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| E-13 | El mensaje dice qué pasó y cómo seguir | "No pudimos cargar tus cursos. Revisá tu conexión y probá de nuevo."                                                                                                                                           | A mano (H-04)               |
| E-14 | Nada técnico a la vista                | Sin stack traces, códigos HTTP sueltos ("503"), "Http failure response…", `detail` del back en inglés ni ids. El texto sale de `ERROR_MESSAGES` (`core/models/problem-details.model.ts`) o de una clave propia | A mano                      |
| E-15 | Todo en español y traducible           | Los textos de los tres estados usan el pipe `t`, sin textos fijos en el template                                                                                                                               | Automático (UI-080, UI-081) |

## Cómo provocar cada estado

Con el front levantado (`npm run dev`) y las DevTools del navegador abiertas (F12):

| Estado | Cómo                                                                                                                                                                                                                                                                                          |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Carga  | Network → throttling **Slow 3G** y recargar. Para mirarlo con calma, pausar con un breakpoint de tipo XHR/fetch en la URL `/api/...`.                                                                                                                                                         |
| Vacío  | Un usuario o curso sin datos (por ejemplo un curso nuevo), o un filtro que no coincida con nada. Si no hay forma, **Overrides** de Network con la respuesta vacía (`[]` o `content: []`).                                                                                                     |
| Error  | Sin red: Network → clic derecho en la request → **Block request URL** y recargar. Back caído: apagar el servicio de ese grupo (el proxy responde 5xx). 404: abrir la ruta con un id que no existe. 403: entrar con un usuario de otro rol (ver los usuarios del mock en `npm run mock:auth`). |

Revisar cada estado en las 4 combinaciones de tema (arcade o sobrio × claro u oscuro), como pide
[`GUIA-GRUPOS.md`](./GUIA-GRUPOS.md). Si algo solo falla en una, anotarlo.

## Cómo anotar un hallazgo

Una fila por problema. Si una pantalla cumple todo, una fila con "OK" en **Ítem**.

| Grupo | Pantalla (ruta) | Ítem | Gravedad   | Qué se ve hoy                                     | Qué cambiar                                                      | Captura          |
| ----- | --------------- | ---- | ---------- | ------------------------------------------------- | ---------------------------------------------------------------- | ---------------- |
| G0X   | `/ruta/:id`     | E-14 | Bloqueante | Al fallar el back muestra "Http failure response" | Mensaje en español que diga qué pasó y botón "Reintentar" (E-10) | `ruta-error.png` |

**Gravedad**, para que cada grupo sepa qué arreglar primero:

- **Bloqueante**: el usuario queda trabado o ve algo técnico (pantalla en blanco, spinner infinito,
  error sin salida, E-14).
- **Importante**: falta un estado del kit o una salida, pero el usuario entiende qué pasa.
- **Sugerencia**: mejora de texto, accesibilidad o consistencia.

Los hallazgos de cada grupo se juntan en un solo mensaje o issue para el grupo dueño (US #9174,
CA2).
