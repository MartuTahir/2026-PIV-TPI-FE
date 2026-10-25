# [T12 · Backoffice BE] feat(parameters): recibir el catálogo declarado por los microservicios

> **Cómo usar este archivo.** Pegá en la issue todo lo que está debajo de la línea `---`. Lo de arriba es para quien la envía. Es una **issue interna**: se escribe para que la pueda implementar una persona o un agente de IA sin preguntar.

| Dato                    | Valor                                                              |
| ----------------------- | ------------------------------------------------------------------ |
| **Repo destino**        | `2026-P4-BE/tpi-backoffice` (nueva issue)                          |
| **Etiquetas sugeridas** | `feature`, `parameters`, `kafka`, `sl-02`                          |
| **Depende de**          | Plataforma: topic `parameters.catalog.events` (`09-plataforma.md`) |
| **Contrato**            | **[enlace a la copia en `tpi-backoffice/docs/Contracts/`]**        |

---

## Resumen

Hoy ningún microservicio puede decirnos qué parámetros sabe leer. Hay que **recibir** el evento `PARAMETER_CATALOG_DECLARED`, **guardar** las capacidades ofrecidas, **exponerlas** por REST y **marcar** el origen de cada parámetro que se crea.

> **Si sos un agente de IA:** el contrato (secciones 3 a 5 de la guía común de las issues de los micros) es la especificación del evento. Esta issue dice qué construir de nuestro lado. No inventes códigos de rechazo ni límites: están en las tablas de abajo. Si algo no está, preguntalo en la issue.

## Estado actual (verificado en `origin/develop`)

- `POST /api/backoffice/parameters`, `GET /parameters/definitions`, `GET /parameters/definitions/{key}` existen en `ParameterDefinitionController`. El alta guarda `parameter_definition` + `global_parameter` + historial + fila de outbox `PARAMETER_DEFINITION_CREATED` en una transacción.
- La tabla `administration.parameter_definition` (migración `V35`) guarda `owner_microservice` como `VARCHAR(50)` **sin validar** contra ninguna lista.
- Las estrategias de validación (`ParameterValidationStrategy`) cubren `INTEGER`, `DECIMAL`, `BOOLEAN`, `STRING`, `OBJECT` y `ARRAY`.
- **No existe** ningún consumidor, tabla ni endpoint de capacidades declaradas.
- La última migración que vimos es `V45`. Usá la siguiente libre **al abrir el PR** (puede haber cambiado).

## Qué hay que construir

### 1. Migración

Una migración nueva con:

- `administration.parameter_capability`: `owner_microservice`, `param_key`, `name`, `description`, `parameter_type`, `value_type`, `default_value` (JSONB), `validation_rules` (JSONB), `readiness` (`READY` | `PLANNED`), `status` (`OFFERED` | `DEPRECATED`), `drift` (boolean), `catalog_version`. Clave única `(owner_microservice, param_key)`.
- `administration.parameter_catalog_snapshot`: `owner_microservice` (PK), `catalog_version`, `rejected` (JSONB con `{ param_key, code }` de la última foto). Es lo que usa `GET /capabilities` para devolver la última versión **procesada**.
- `administration.parameter_catalog_producer`: `owner_microservice`, `producer`. Semilla con los valores conocidos (tabla de abajo).
- `parameter_definition.origin` (`DECLARED` | `MANUAL`), por defecto `MANUAL` para lo que ya existe.
- Sin columnas de fecha de usuario.

Semilla de `producer` por dueño:

| `owner_microservice` | `producer`                                    |
| -------------------- | --------------------------------------------- |
| `T01_USERS`          | `tema-01-users-service`                       |
| `T02_COURSES`        | `tema-02-cursos`, `tema-02-cursos-matricula`  |
| `T03_CHALLENGES`     | `tema-03-challenges-service`                  |
| `T05_PRACTICES`      | `tema-05-practical-challenge-service`         |
| `T07_LLM`            | `tema-07-llm-service`                         |
| `T08_ACCOUNTING`           | `tema-08-accounting-service`                  |
| `T10_ROADMAP`        | `tema-10-roadmap-service`                     |
| `T09_MARKET`         | _(a confirmar; sin fila hasta que respondan)_ |

### 2. Consumidor de `parameters.catalog.events`

- **Un solo** `@KafkaListener` con **grupo propio** `tema-12-backoffice-catalog-group` y `auto.offset.reset=earliest`.
- Flag `parameters.catalog.consumer.enabled`, **apagado por defecto** e **independiente** de `ingestion.sources.*`.
- **No reutilices** el grupo `tema-12-backoffice-group` (repartiría particiones con la ingesta) **ni** `CourseEventConsumer` y compañía (tratan la clave como id de curso).
- No usa `organization_id`: el catálogo es de la plataforma (no hay `organization_id` en las tablas de parámetros). Si `ProcessedEventRegistry.shouldProcess` exige una organización, usá `OrganizationContext.TUP_ORGANIZATION_ID` **[verificar al implementar]**.
- Aceptá el sobre y el payload en **`snake_case` y `camelCase`** (por ejemplo con `@JsonAlias`). Las claves **dentro** de `validation_rules` son solo `snake_case`.
- Para la DLT usá el mecanismo existente (`DeadLetterPublisher`), que publica en `<topic>.DLT`.

Chequeos **en este orden**:

| #   | Chequeo                                                             | Si falla                                                                   |
| --- | ------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | El mensaje es JSON y trae `event_id` y `event_type`                 | DLT, motivo `malformed envelope`                                           |
| 2   | `event_type` es `PARAMETER_CATALOG_DECLARED`                        | Ignorar                                                                    |
| 3   | El `event_id` no se procesó antes (`ProcessedEventRegistry`)        | Descartar como duplicado                                                   |
| 4   | `producer` está en `parameter_catalog_producer` para ese dueño      | DLT, motivo `producer does not own catalog`                                |
| 5   | `owner_microservice` está en la lista cerrada y es igual a la clave | DLT                                                                        |
| 6   | La foto trae como máximo 100 entradas y 256 KB                      | DLT, motivo `too many entries`                                             |
| 7   | `catalog_version` mayor que la guardada para ese dueño              | Ignorar (log `debug`)                                                      |
| 8   | Cada entrada cumple las reglas                                      | Descartar **solo esa entrada** y registrarla en `rejected`; el resto sigue |

Códigos de rechazo por entrada (los únicos válidos):

| Código                   | Cuándo                                                                 |
| ------------------------ | ---------------------------------------------------------------------- |
| `INVALID_KEY`            | La clave no cumple `^[a-zA-Z0-9_.-]+$` o supera 50 caracteres          |
| `RESERVED_PREFIX`        | Empieza con `PAR-` o `SYS-`                                            |
| `KEY_PREFIX_MISMATCH`    | No empieza con el prefijo del dueño (`t10.` para `T10_ROADMAP`)        |
| `DUPLICATE_KEY`          | La clave aparece dos veces en la foto                                  |
| `INVALID_VALUE_TYPE`     | `value_type` no es uno de los seis                                     |
| `INVALID_PARAMETER_TYPE` | `parameter_type` no es `COURSE` ni `SYSTEM`                            |
| `DEFAULT_VIOLATES_RULES` | `default_value` no cumple su tipo o sus reglas (reusá las estrategias) |
| `RULE_NOT_ALLOWED`       | `validation_rules` usa `rule` o una clave que no está permitida        |
| `FIELD_TOO_LONG`         | `name` supera 100 o `description` supera 500                           |

Claves de `validation_rules` permitidas: `INTEGER`/`DECIMAL`: `min`, `max`. `STRING`: `min_length`, `max_length`, `pattern`, `allow_blank`. `ARRAY`: `min_items`, `max_items`. `OBJECT`: `required_keys`, `min_properties`, `max_properties`, `value_min`, `value_max`. `BOOLEAN`: ninguna.

### 3. Ingesta por reemplazo

- La foto del dueño **reemplaza** a la anterior. Lo que falta pasa a `DEPRECATED`. **Nunca se borra una definición ya creada.**
- Si la clave ya existe en `parameter_definition` con otro `value_type` o `validation_rules`, marcar `drift = true`, registrar un `warn` y **no tocar la definición**.
- Guardar `catalog_version` y `rejected` en `parameter_catalog_snapshot`.

### 4. API

| Método | Endpoint                                         | Acceso                                                      | Respuesta                                                                           |
| ------ | ------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `GET`  | `/api/backoffice/parameters/capabilities?owner=` | ADMIN, PROFESSOR, servicio con `backoffice.parameters.read` | `{ owner_microservice, catalog_version, parameters[], rejected[] }` en `snake_case` |

- `POST /parameters` **no cambia de forma**. Si `param_key` coincide con una capacidad `OFFERED` del `owner_microservice`, el origen es `DECLARED` y se exige que `value_type` y `validation_rules` coincidan y que `default_value` las cumpla; si no, `400` con `CAPABILITY_MISMATCH`. Si no hay capacidad, el origen es `MANUAL`.
- `GET /parameters` y `GET /parameters/definitions` suman, en `snake_case`: `owner_microservice`, `origin`, `readiness` (el vigente de la capacidad, o `null`), `dynamic` (`true` si la clave no empieza con `PAR-` ni `SYS-`) y `drift`. **El front los necesita para los chips.**

### 5. Dos arreglos chicos

- Validar `owner_microservice` en `ParameterDefinitionRequestDto` contra la lista cerrada: `T01_USERS`, `T02_COURSES`, `T03_CHALLENGES`, `T05_PRACTICES`, `T07_LLM`, `T08_ACCOUNTING`, `T09_MARKET`, `T10_ROADMAP`, `T12_BACKOFFICE`.
- `ParameterValueRules.INTEGER_KEYS` es una lista fija de claves `PAR-*` para normalizar enteros. Reemplazala por el `value_type` de la definición, para que un entero dinámico (`250.0` → `250`) también se normalice.

### 6. Documentación

Corregir los documentos de `docs/sprint03/` que se contradicen (`V34` contra `V35`, tipo `JSON` contra `OBJECT`/`ARRAY`, overrides por curso en Backoffice contra en Cursos, `COURSE_CONFIGURATION_CHANGED` contra `GLOBAL_CONFIGURATION_CHANGED`). Detalle en la §10 del contrato. Copiar el contrato a `docs/Contracts/`.

## Pruebas

| Caso                                                                          | Esperado                                                                |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Foto válida con 3 parámetros                                                  | 3 capacidades `OFFERED` y **ninguna definición creada**                 |
| Misma foto con el mismo `catalog_version`                                     | Sin cambios                                                             |
| Una entrada con `value_type = "JSON"` y dos válidas                           | Las dos válidas visibles; la otra en `rejected`                         |
| `default_value` fuera de `min`/`max`                                          | Esa entrada en `rejected` con `DEFAULT_VIOLATES_RULES`                  |
| Clave `PAR-30` o con prefijo de otro micro                                    | Esa entrada en `rejected`                                               |
| `producer` fuera de la lista del dueño                                        | DLT                                                                     |
| Sobre sin `event_id`                                                          | DLT                                                                     |
| Sobre en `camelCase` y sobre en `snake_case`                                  | Los dos se procesan igual                                               |
| Una clave declarada ya existe con otro tipo                                   | `drift = true` y la definición no cambia                                |
| `POST /parameters` con la clave de una capacidad pero otro tipo               | `400` `CAPABILITY_MISMATCH`                                             |
| `POST /parameters` sin capacidad                                              | `201` con `origin = MANUAL`                                             |
| Catálogo declarado y sobre de ingesta de `courses.events` en el mismo momento | La ingesta de cursos no ve ningún evento de catálogo (grupos distintos) |
| Foto con `catalog_version` menor (rollback del micro)                         | Se ignora; `GET /capabilities` muestra la última procesada              |

## Criterios de aceptación

A1, A2, A3, A6, A9, A11, A12, A13, A14 y A16 del contrato. Flag apagado por defecto. Sin warnings nuevos de Checkstyle/PMD. Reglas del repo: sin `@Autowired`, sin `var`, DTOs como clases Lombok.

## Fuera de alcance

Overrides por curso (viven en Cursos, T02).
