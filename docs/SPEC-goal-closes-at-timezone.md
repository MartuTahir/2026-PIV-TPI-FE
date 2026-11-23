# Frontend — fecha de cierre de una meta en UTC

Issue de Taiga #11165 (relacionada con la US-9480 y DEC-029). Pantallas: publicar y editar una meta colaborativa del profesor (`/marketplace/manage/:courseId/goals/...`). El backend no se toca.

## Exploración

### Qué hace hoy el backend (tpi-market `develop`)

`closes_at` es un `LocalDateTime` sin zona, y todas las reglas de metas lo leen como **hora UTC**:

- `GoalManageServiceImpl`, `GoalClosureServiceImpl`, `GoalClosingSoonServiceImpl` y `GoalRecoveryServiceImpl` arman el "ahora" con `LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC)`.
- `GoalNotificationDispatchServiceImpl` publica el cierre en Kafka con `closesAt.toInstant(ZoneOffset.UTC)` (`GoalNotificationPayloadDto`: "goal closing deadline in UTC").
- `@Future` de `GoalCreateRequestDto` y `GoalUpdateRequestDto` compara con la zona de la JVM, que en los contenedores es UTC.
- El límite de 2 meses (`GoalProperties.DEFAULT_MAX_DURATION`) también se calcula sobre esa hora.

Por eso la opción 1 de la issue (poner `TZ` o un `Clock` de Argentina) no alcanza: los servicios de metas fijan UTC explícitamente, y cambiarlo rompería el payload de notificaciones. La opción 2 cambia el contrato y toca los dos repos. El equipo eligió una tercera: **el front respeta la convención que el back ya usa**.

### Qué hace hoy el front

| Lugar                                                | Qué hace con `closesAt`                                                                          | Problema                                                                                                                                                                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ui/goal-form/goal-form.component.ts` (envío)        | Manda el valor del `datetime-local` tal cual (`2026-10-25T20:00`), en hora local.                | El back lo toma como UTC: la meta cierra 3 h antes.                                                                                                                                                          |
| `ui/goal-form/goal-form.component.ts` (edición)      | Precarga con `goal.closesAt.slice(0, 16)`.                                                       | Muestra la hora UTC como si fuera local; al guardar sin tocarla se corre 3 h más.                                                                                                                            |
| `data-access/course-goals-manage-rules.ts`           | `validateGoalCreate` y `validateGoalUpdate` leen `closesAt` y `publishedAt` con `new Date(...)`. | El valor del input es local (bien), pero `publishedAt` y el `closesAt` original vienen en UTC y se leen como locales: el límite de 2 meses y la regla de "no se cambia con aportes" comparan horas corridas. |
| `ui/goal-form/goal-form.component.ts` (`fieldError`) | Ya pone el error del back en el campo (`closes_at`/`closesAt`).                                  | El texto es el mensaje crudo de Bean Validation ("debe ser una fecha futura"), sin decir qué pasó; arriba aparece el genérico "La solicitud contiene campos inválidos.".                                     |
| `data-access/market-api-error.ts`                    | `MarketFieldError` tiene `field` y `message`.                                                    | No lee el `code` que manda el back (`VALIDATION_INVALID_VALUE` para `@Future`, `MARKET_GOAL_DURATION_EXCEEDED` para los 2 meses), así que no se puede traducir.                                              |

Ya existe la pieza para leer las fechas del back: `parseMarketDateTime` (`data-access/offer-publication.ts`) lee un `LocalDateTime` sin zona como UTC y respeta un offset explícito. Las ofertas ya la usan.

### Solapamiento con la issue #11155

La #11155 (PR #825, ya en `develop`) corrige **cómo se muestra** la fecha de cierre en la card, la tabla del listado y la página de detalle, pasando a `parseMarketDateTime`. Esta issue **no toca esas tres pantallas**; se ocupa de lo que el profesor **escribe** (formulario, validaciones y errores). Con las dos en `develop`, toda lectura y escritura de `closesAt` en metas queda en UTC.

### Riesgos

- Jackson acepta un `LocalDateTime` con `Z` final de forma permisiva, pero no es un comportamiento que el contrato garantice. Lo seguro es mandar el mismo formato que el back devuelve: hora UTC sin zona (`2026-10-25T23:00:00`).
- Metas creadas antes del arreglo quedaron guardadas con la hora local como si fuera UTC (cierran 3 h antes de lo que el profesor quiso). El front no puede distinguirlas; queda fuera de esta issue.
- El entorno `herramientas/mock-metas` no valida fechas como el back; la verificación manual del corrimiento se hace contra el ambiente desplegado o con los tests.

## Propuesta

### Intención

Que la hora de cierre que el profesor elige en el formulario sea la hora en la que la meta cierra, y que el front valide con las mismas horas que el back. La regla es una sola: **todo `closesAt` y `publishedAt` que entra o sale de tpi-market está en UTC sin zona**; la hora local existe solo dentro del `datetime-local` del formulario.

### Qué cambia

- **Envío.** El formulario convierte la hora local elegida a UTC y la manda sin zona, en el mismo formato que el back devuelve (`2026-10-25T23:00:00` para las 20:00 en Argentina).
- **Edición.** Al abrir una meta, el campo muestra la hora de cierre convertida a hora local. Si el profesor no toca el campo, se reenvía el `closesAt` original sin pasar por la conversión (así no se pierden los segundos ni se corre nada).
- **Validación en el front.** `validateGoalCreate` y `validateGoalUpdate` leen `closesAt`, `publishedAt` y el `closesAt` original con `parseMarketDateTime`. "Debe ser futura", el límite de 2 meses y la regla de "no se cambia con aportes" comparan los mismos instantes que el back.
- **Error del back en el campo.** `MarketFieldError` suma el `code` opcional que manda tpi-market. Para `closes_at`, `VALIDATION_INVALID_VALUE` se muestra como "La fecha de cierre debe ser posterior a la fecha actual." y `MARKET_GOAL_DURATION_EXCEEDED` como "La fecha de cierre no puede superar los 2 meses desde la fecha de publicación." (claves que ya existen en `marketplace.goals.validation.*`). Con otro código, o sin código, se sigue mostrando el mensaje del back.

### Piezas

| Pieza                                       | Lugar                                                    | Qué hace                                                                                                                 |
| ------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `toMarketDateTime(localValue)`              | `marketplace/data-access/goal-closes-at.ts` (nuevo)      | Valor de `datetime-local` (hora local) → `AAAA-MM-DDTHH:mm:ss` en UTC. `undefined` si el valor está vacío o mal formado. |
| `toLocalDateTimeInput(marketValue)`         | `marketplace/data-access/goal-closes-at.ts`              | `closesAt` del back (UTC, con o sin zona) → `AAAA-MM-DDTHH:mm` en hora local para el input. Usa `parseMarketDateTime`.   |
| `validateGoalCreate` / `validateGoalUpdate` | `marketplace/data-access/course-goals-manage-rules.ts`   | Leen las fechas con `parseMarketDateTime` en lugar de `new Date(...)`.                                                   |
| `MarketFieldError.code`                     | `marketplace/data-access/market-api-error.ts`            | Campo opcional; `marketProblemOf` lo copia si viene.                                                                     |
| `mapGoalApiError`                           | `marketplace/data-access/course-goals-manage.service.ts` | Para `closes_at`, traduce los dos códigos de arriba a la clave i18n; el formulario la muestra con el pipe `t`.           |
| `GoalFormComponent`                         | `marketplace/ui/goal-form/`                              | Precarga con `toLocalDateTimeInput`, arma el request con `toMarketDateTime` (o el original si no cambió).                |

`parseMarketDateTime` queda donde está (`offer-publication.ts`): la #11155 ya la importa desde ahí y moverla generaría conflictos entre las dos ramas.

### Fuera de esta issue

| Tema                                                          | Dónde va                                               |
| ------------------------------------------------------------- | ------------------------------------------------------ |
| Cómo se muestra el cierre en la card, la tabla y el detalle   | Issue #11155 (ya lo cubre)                             |
| Metas viejas guardadas con la hora local como si fuera UTC    | Sin task; se avisa al equipo en el comentario de Taiga |
| Pasar `closes_at` a `Instant`/`OffsetDateTime` en el contrato | Opción 2 de la issue, descartada por ahora             |
| El toast genérico "La solicitud contiene campos inválidos."   | Se mantiene; el detalle va en el campo                 |

### Riesgos y cómo se cubren

- **Horario de verano o zonas sin offset fijo.** La conversión usa `Date` del navegador, que aplica el offset de esa fecha, no el de hoy.
- **Segundos y microsegundos del original.** Se evitan reenviando el valor original cuando el campo no cambió.
- **Choque con la #11155.** No se tocan `goal-card`, `course-goals-manage-page` ni `goal-detail-manage-page`.

### Plan de pruebas (resumen)

- `goal-closes-at.spec.ts`: ida y vuelta local ↔ UTC, valor vacío y mal formado, valor del back con y sin `Z`, cambio de día al convertir (21:30 local → 00:30 UTC del día siguiente).
- `course-goals-manage-rules.spec.ts`: cierre a pocos minutos es válido; el límite de 2 meses se mide con `publishedAt` en UTC; la regla de inmutabilidad compara instantes.
- `market-api-error` / `course-goals-manage.service`: `code` se lee; los dos códigos de `closes_at` se traducen, otros no.
- `goal-form.component.spec.ts`: la precarga muestra la hora local; el request sale en UTC; sin tocar el campo sale el original.

## Especificación

Todos los ejemplos usan un navegador en `America/Argentina/Buenos_Aires` (UTC−3, sin horario de verano). "Valor del back" es el `closes_at`/`published_at` tal como lo serializa tpi-market: `LocalDateTime` en UTC, sin zona.

### R1 — El cierre se manda en UTC

**R1.1 Crear una meta**

- Dado el formulario de una meta nueva
- Cuando el profesor elige `25/10/2026 20:00` y publica
- Entonces el request lleva `closes_at: "2026-10-25T23:00:00"`

**R1.2 El cierre cruza la medianoche al pasar a UTC**

- Cuando el profesor elige `25/10/2026 21:30`
- Entonces el request lleva `closes_at: "2026-10-26T00:30:00"`

**R1.3 Guardar como borrador** sigue la misma regla que publicar.

### R2 — La edición muestra la hora local

**R2.1 Precarga**

- Dada una meta con `closes_at: "2026-10-25T23:00:00"`
- Cuando el profesor abre la edición
- Entonces el campo muestra `25/10/2026 20:00`

**R2.2 Valor con zona explícita**

- Dada una meta con `closes_at: "2026-10-25T23:00:00Z"` o `"2026-10-25T20:00:00-03:00"`
- Entonces el campo muestra `25/10/2026 20:00`

**R2.3 Sin tocar el campo**

- Dada una meta sin aportes con `closes_at: "2026-10-25T23:00:30.123456"`
- Cuando el profesor cambia solo el título y guarda
- Entonces el request lleva el `closes_at` original sin cambios: `"2026-10-25T23:00:30.123456"`

**R2.4 Cambiando el campo**

- Dada la misma meta
- Cuando el profesor pone `26/10/2026 18:00` y guarda
- Entonces el request lleva `closes_at: "2026-10-26T21:00:00"`

**R2.5 Con aportes** el campo sigue deshabilitado y el request no lleva `closes_at`, igual que hoy.

### R3 — El front valida con las mismas horas que el back

**R3.1 Cierre a pocos minutos**

- Dado que son las 15:01 hora local (18:01 UTC)
- Cuando el profesor elige las 15:03 de hoy
- Entonces el formulario no muestra error de fecha

**R3.2 Cierre en el pasado**

- Dado que son las 15:01 hora local
- Cuando el profesor elige las 14:59 de hoy
- Entonces el campo muestra "La fecha de cierre debe ser posterior a la fecha actual."

**R3.3 Límite de 2 meses al editar**

- Dada una meta publicada con `published_at: "2026-10-19T02:00:00"` (18/10 23:00 hora local)
- Cuando el profesor elige `18/12/2026 23:00` hora local (`2026-12-19T02:00:00` UTC)
- Entonces no hay error: es justo el límite
- Y cuando elige `18/12/2026 23:01`, el campo muestra "La fecha de cierre no puede superar los 2 meses desde la fecha de publicación."

**R3.4 Límite de 2 meses al crear** se mide desde ahora, como hoy.

**R3.5 Inmutabilidad con aportes**: un `closes_at` que representa el mismo instante que el original (con o sin zona, con o sin segundos en cero) no se considera un cambio.

**R3.6 Los meses se suman en UTC, como el back**

- Dada una meta con `published_at: "2026-12-01T01:00:00"` (30/11 22:00 hora local)
- Entonces el límite es `2027-02-01T01:00:00` UTC (31/01 22:00 hora local), y no el 30/01 22:00 hora local

### R4 — El error del back sobre la fecha se lee en el campo

**R4.1 `@Future` del back**

- Dado que el back responde 400 con `errors: [{ field: "closesAt", code: "VALIDATION_INVALID_VALUE", message: "debe ser una fecha futura" }]`
- Entonces el campo muestra "La fecha de cierre debe ser posterior a la fecha actual."

**R4.2 Duración excedida**

- Dado `errors: [{ field: "closes_at", code: "MARKET_GOAL_DURATION_EXCEEDED", ... }]`
- Entonces el campo muestra "La fecha de cierre no puede superar los 2 meses desde la fecha de publicación."

**R4.3 Otro código o sin código**

- Dado un error de `closes_at` con otro `code`, o sin `code`
- Entonces el campo muestra el `message` del back, como hoy

**R4.4 Otros campos** no cambian: sus errores se siguen mostrando con el `message` del back.

**R4.5 Idioma**: con la app en inglés, R4.1 y R4.2 se muestran con las claves de `en.json`.

### Fuera de la especificación

- Cómo se muestra el cierre en la card, la tabla y el detalle (#11155).
- El toast o banner genérico de la página: no cambia.

## Diseño

### Dónde vive cada hora

```mermaid
flowchart LR
  input["datetime-local<br/>hora local<br/>2026-10-25T20:00"] -- toMarketDateTime --> payload["request / validación<br/>UTC sin zona<br/>2026-10-25T23:00:00"]
  back["tpi-market<br/>LocalDateTime UTC"] -- toLocalDateTimeInput --> input
  payload --> back
  payload -- parseMarketDateTime --> rules["reglas<br/>Date (instante)"]
```

La hora local existe solo en el signal `closesAt` del formulario. Desde `currentCreatePayload` en adelante (validación, request, eventos `publishGoal`/`saveDraft`/`saveUpdate`) `closesAt` es siempre un valor de mercado: UTC sin zona. Las reglas lo convierten a instante con `parseMarketDateTime`.

### `data-access/goal-closes-at.ts` (nuevo)

Funciones puras, sin `TestBed`.

- `toMarketDateTime(localValue: string): string | undefined` — acepta `AAAA-MM-DDTHH:mm` con segundos opcionales (lo que da el `datetime-local`), arma el instante con `new Date(año, mes - 1, día, hora, min, seg)` (constructor local, que aplica el offset de esa fecha) y lo devuelve como `AAAA-MM-DDTHH:mm:ss` con los componentes `getUTC*`. Vacío o mal formado → `undefined`. No usa `toISOString()` para no mandar milisegundos ni `Z`.
- `toLocalDateTimeInput(marketValue: string | null | undefined): string` — `parseMarketDateTime` y formato `AAAA-MM-DDTHH:mm` con los componentes locales. Sin valor legible → `''`.

### `data-access/course-goals-manage-rules.ts`

- `validateGoalCreate` y `validateGoalUpdate`: `new Date(payload.closesAt)`, `new Date(publishedAt)`, `new Date(original.publishedAt)` y las dos de la regla de inmutabilidad pasan a `parseMarketDateTime(...)`. `undefined` cuenta como inválido, igual que hoy `NaN`. El parámetro `publishedAt?: Date | string | null` de `validateGoalCreate` sigue aceptando `Date` (se usa tal cual).
- `addCalendarMonths`: pasa a `getUTCMonth`/`setUTCMonth`/`setUTCDate`. Java suma los meses sobre la hora UTC; con los métodos locales, una publicación el 30/11 a las 22:00 hora local (01/12 01:00 UTC) da como límite el 31/01 01:00 UTC, y el back da el 01/02 01:00 UTC.

### `data-access/market-api-error.ts`

- `MarketFieldError` suma `code?: string`. El filtro de `fromBody` sigue exigiendo `field` y `message`; `code` se copia solo si es string.

### `data-access/course-goals-manage.service.ts`

- `mapGoalApiError(error, i18n?: I18nPort)`. Con `i18n`, una entrada cuyo campo normaliza a `closes_at` y cuyo `code` está en este mapa usa el texto traducido en lugar del `message`:

  | `code`                          | Clave                                                   |
  | ------------------------------- | ------------------------------------------------------- |
  | `VALIDATION_INVALID_VALUE`      | `marketplace.goals.validation.closesAtMustBeFuture`     |
  | `MARKET_GOAL_DURATION_EXCEEDED` | `marketplace.goals.validation.closesAtDurationExceeded` |

  Sin `i18n`, o con otro campo o código, queda el `message`. Así el cambio no rompe a quien llama sin `i18n`.

- `publish-goal-page` y `edit-goal-page` pasan `this.i18n`.

Se traduce en el mapeo y no en `fieldError` del formulario porque `fieldError` recibe solo textos (`serverFieldErrors: Record<string, string>`); cambiar ese tipo tocaría todos los campos del formulario.

### `ui/goal-form/goal-form.component.ts`

- Nuevo `readonly initialClosesAtInput = computed(() => toLocalDateTimeInput(this.initialGoal()?.closesAt))`.
- La precarga del `effect` pasa de `goal.closesAt.slice(0, 16)` a `toLocalDateTimeInput(goal.closesAt)`.
- Nuevo `readonly closesAtForRequest = computed(...)`: si hay meta inicial y `closesAt()` es igual a `initialClosesAtInput()`, devuelve `initialGoal().closesAt` tal cual; si no, `toMarketDateTime(closesAt())`, o `''` cuando no se puede convertir (así la validación sigue diciendo "obligatoria").
- `currentCreatePayload.closesAt` lee `closesAtForRequest()`. El resto del flujo no cambia: `validationErrors`, `submitCreate` y `submitUpdate` ya toman la fecha del payload.

### Alternativas descartadas

- **Mandar `toISOString()` con `Z`.** Funciona por la deserialización permisiva de Jackson, que no es parte del contrato.
- **Convertir en el servicio HTTP.** Dejaría a la validación del front leyendo una hora distinta de la que se manda.
- **Mover `parseMarketDateTime` a un archivo de fechas común.** Choca con la #11155, que la importa desde `offer-publication.ts`.
- **Traducir por `code` en `fieldError`.** Pide cambiar el tipo de `serverFieldErrors` para todo el formulario.

### Impacto

| Archivo                                             | Cambio                           |
| --------------------------------------------------- | -------------------------------- |
| `data-access/goal-closes-at.ts` + spec              | nuevo                            |
| `data-access/course-goals-manage-rules.ts` + spec   | lectura de fechas y meses en UTC |
| `data-access/market-api-error.ts` + spec            | `code` opcional                  |
| `data-access/course-goals-manage.service.ts` + spec | traducción de los dos códigos    |
| `ui/goal-form/goal-form.component.ts` + spec        | precarga y request               |
| `pages/publish-goal-page`, `pages/edit-goal-page`   | pasan `i18n` a `mapGoalApiError` |

Sin cambios de i18n: las claves ya existen en `es.json` y `en.json`. Estimado: menos de 400 líneas con tests, una sola PR.

## Tareas

Cada tarea arranca con el test en rojo y termina con `npm run verify` en verde. Una tarea, un commit convencional en inglés, sin atribución de IA (`Refs Taiga issue #11165.` en el cuerpo).

Los tests que dependen de la zona horaria fijan `process.env.TZ = 'America/Argentina/Buenos_Aires'` o construyen los valores esperados con `new Date(año, mes, ...)`, para que pasen igual en una máquina o un runner de CI en UTC.

### T1 — Conversión local ↔ UTC · `feat(marketplace)`

- [x] `goal-closes-at.spec.ts`: R1.1, R1.2, R2.1, R2.2; vacío y mal formado; con segundos.
- [x] `goal-closes-at.ts`: `toMarketDateTime` y `toLocalDateTimeInput`, con JSDoc en inglés.

### T2 — Reglas en UTC · `fix(marketplace)`

- [x] `course-goals-manage-rules.spec.ts`: R3.1, R3.2, R3.3, R3.4, R3.5, R3.6. Ajustar los casos existentes que hoy escriben `closesAt` como hora local.
- [x] `course-goals-manage-rules.ts`: `parseMarketDateTime` en las cinco lecturas y `addCalendarMonths` con métodos UTC.

### T3 — Error de fecha del back en el campo · `fix(marketplace)`

- [x] `market-api-error.spec.ts`: se copia `code` cuando es string y se ignora cuando no.
- [x] `course-goals-manage.service.spec.ts`: R4.1, R4.2, R4.3, R4.4; sin `i18n` queda el `message`.
- [x] `market-api-error.ts`, `course-goals-manage.service.ts`.
- [x] `publish-goal-page` y `edit-goal-page` pasan `this.i18n`; un caso en cada spec de página para R4.1.

### T4 — Formulario · `fix(marketplace)`

- [x] `goal-form.component.spec.ts`: R1.1 y R1.3 por `publishGoal`/`saveDraft`; R2.1, R2.3, R2.4, R2.5 por `saveUpdate`; R3.1 sin error en pantalla.
- [x] `goal-form.component.ts`: `initialClosesAtInput`, `closesAtForRequest` y la precarga.

### T5 — Spec y verificación · `docs(marketplace)`

- [x] Este documento: el estado final de lo implementado y la sección de verificación.
- [x] `npm run verify` completo y prueba manual con `herramientas/mock-metas` (el request sale en UTC y la edición precarga en hora local).

Primero va el commit de la spec (`docs(marketplace): spec the goal closing time in UTC`) con lo escrito hasta ahora, como en la #11155.

### Después del código (fuera del repo, con OK de Patricio)

- Taiga #11165: pasar a _In progress_ al empezar T1 y comentar el enfoque elegido y el aviso de metas viejas.
- PR a `develop` como draft, con la plantilla completa y el alcance (qué entra, qué no y dónde va lo de afuera).

## Verificación

Rama rebaseada sobre `develop` con la #825 adentro.

- **Tests:** la suite completa pasa (976 archivos, 13.279 tests). En esta máquina hay que correrla con `maxWorkers: 2`; con más workers se queda sin memoria y un worker muere a mitad de camino.
- **Lint:** ESLint y Stylelint pasan sin errores. `prettier --check` falla solo en `admin/.../system-settings-page.component.ts`, que viene así de `develop` (PR #819) y esta rama no toca.
- **Prueba manual** con `herramientas/mock-metas`, navegador en hora de Argentina:

  | Caso                                     | Resultado                                                                                        |
  | ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
  | Publicar con cierre el 25/10 a las 20:00 | Request con `closes_at: "2026-10-25T23:00:00"`; la card muestra "25 de oct de 2026, 08:00 p. m." |
  | Editar esa meta                          | El campo precarga `2026-10-25T20:00`                                                             |
  | Cambiar solo el título y guardar         | `closes_at` vuelve igual: `"2026-10-25T23:00:00"`                                                |
  | Cierre a 4 minutos (19:35 local)         | Sin error en el formulario; sale `"2026-10-19T22:35:00"`                                         |

- **No cubierto a mano:** el mock no valida fechas, así que el error del back en el campo (R4) queda cubierto por los tests de `course-goals-manage.service` y de las dos páginas, no por una respuesta real de tpi-market.

## Rebase sobre `develop` (2026-10-23)

`develop` sumó, con la #11153, un tope en el selector de fecha y un texto de "2 meses" que nombra la fecha máxima. Lo que cambió en esta rama para convivir con eso:

- `goalMaxClosesAt` lee `publishedAt` como UTC, así el `max` del selector y la fecha del texto salen en la hora local correcta.
- `MARKET_GOAL_DURATION_EXCEEDED` llega al formulario como la clave `closesAtDurationExceeded`, y el formulario la traduce con la fecha máxima: el mismo texto que su propia validación. `mapGoalApiError` no conoce esa fecha.
- Tres tests de la #11153 armaban las fechas como hora local o esperaban el `max` corrido; ahora arman valores de tpi-market (UTC). Lo que verifican no cambia.

Verificación después del rebase: los specs de marketplace pasan (103 archivos, 1834 tests). En la suite completa fallan 3 tests de `challenges` (`challenge-delete-modal`, `challenge-detail-page`; 2026-11-22: that page was removed, challenges are edited in the course node wizard) y el lint marca `ERROR_MESSAGES` sin usar en `challenges/data-access/challenge-error-message.ts`. Vienen de `develop` y esta rama no los toca.
