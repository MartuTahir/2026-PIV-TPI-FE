# [T02 · Cursos] Pedido: declarar catálogo de parámetros dinámicos y aceptar claves nuevas en la configuración de cohorte

> **Cómo usar este archivo.** Pegá en la issue todo lo que está debajo de la línea `---`. Lo de arriba es para quien la envía.

| Dato                    | Valor                                                       |
| ----------------------- | ----------------------------------------------------------- |
| **Repo destino**        | `2026-P4-BE/tpi-course` (nueva issue)                       |
| **Equipo**              | T02 Cursos                                                  |
| **Etiquetas sugeridas** | `backoffice-integration`, `kafka`, `contract`               |
| **Respuesta esperada**  | **[definir fecha]**                                         |
| **Contrato completo**   | **[enlace a la copia en `tpi-backoffice/docs/Contracts/`]** |

---

## Resumen

El **Backoffice (T12)** va a permitir que un ADMIN cree y ajuste desde la pantalla **parámetros dinámicos** que T02 Cursos realmente aplique, sin desplegar nada. Para que eso funcione necesitamos tres cosas de ustedes:

1. **Declarar su catálogo**: publicar un evento nuevo, `PARAMETER_CATALOG_DECLARED`, con los parámetros que T02 Cursos sabe leer (o va a leer). Va en un topic nuevo, `parameters.catalog.events`.
2. **Leer los parámetros**: escuchar `administration.events`, guardarlos en una caché en memoria y usar un valor de fábrica si no hay dato.
3. **Responder las preguntas** del final de esta issue.

**Lo que NO les pedimos:** no tienen que cambiar el topic donde publican hoy, no tienen que llamar a Backoffice por HTTP en cada pedido de un alumno, no tienen que re-declarar los `PAR-*` que ya existen y no tienen que crear ningún endpoint nuevo.

### Datos de T02 Cursos para este contrato

| Dato                                             | Valor                                                                                                                                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `owner_microservice`                             | `T02_COURSES`                                                                                                                                           |
| Prefijo obligatorio de claves                    | `t02.`                                                                                                                                                  |
| `producer` esperado                              | `tema-02-cursos` (en el código de Backoffice también figura `tema-02-cursos-matricula`; confirmen cuál usan)                                            |
| Su topic de siempre (no se usa para el catálogo) | `courses.events`                                                                                                                                        |
| `PAR-*` que ya les corresponden                  | `PAR-01..05`, `PAR-08`, `PAR-09`, `PAR-12`, `PAR-13`, `PAR-19`, `PAR-20` (tipo `COURSE`, ustedes guardan el override por cohorte) y `PAR-18` (`SYSTEM`) |

## Lo que pedimos a Cursos (T02)

### Lo que ya sabemos de ustedes

- Cursos es **dueño de los overrides por cohorte** (modelo híbrido, `acuerdo-integracion-t02-cursos-parametros.md` v2): Backoffice define el default global y ustedes guardan `DEFAULT` / `OVERRIDDEN` con `based_on_global_version`.
- Backoffice les entrega los `PAR-*` de tipo `COURSE` con `GET /api/backoffice/parameters/course-defaults` y el evento `GLOBAL_CONFIGURATION_CHANGED`.
- Su Kafka usa `snake_case` en el sobre y en el payload (`docs/KAFKA-EVENT-CONTRACTS.md` de `tpi-course`): es el mismo estilo que nuestro canónico.
- Ya hay un hilo abierto sobre la configuración de cohorte: `tpi-course#159`.
- **Ojo:** Backoffice trata la clave Kafka de `courses.events` como id de curso. Por eso el catálogo **no** va en ese topic.

### Pedido 1 — Declarar el catálogo propio de Cursos

Cursos puede tener sus propias constantes que un ADMIN querría ajustar. `PAR-18` (mínimo de respuestas de encuesta) **ya existe** y no se re-declara. Si hay constantes nuevas, declárenlas con el prefijo `t02.` (guía común, secciones 3 y 4).

### Pedido 2 — Aceptar claves dinámicas en la configuración de cohorte (el más importante para Cursos)

Los parámetros que cree el ADMIN **no figuran en ninguna lista fija**. Confirmen y, si hace falta, implementen que su configuración de cohorte:

1. Acepta **cualquier `param_key` con `parameter_type = COURSE`** que aparezca en `GET /api/backoffice/parameters/course-defaults`, y no solo los `PAR-*` que conocían al compilar.
2. **Antes de guardar un override** llama a `POST /api/backoffice/parameters/{key}/validate` (scope `backoffice.parameters.read`) y rechaza el cambio si `valid = false`.
3. Consume `PARAMETER_DEFINITION_CREATED` y `GLOBAL_CONFIGURATION_CHANGED` (solo `parameter_type = COURSE`), descarta versiones menores o iguales y refresca su caché de defaults. Al arrancar reconcilia con `course-defaults`.
4. Su endpoint de configuración efectiva por cohorte devuelve **también las claves dinámicas**, porque T03, T08 y T10 lo usan para leer sus parámetros `COURSE`. El endpoint que asumimos es `GET /api/course/course-cohorts/{courseCohortId}/configuration`, con `parameters: { "<param_key>": { "mode": "DEFAULT" | "OVERRIDDEN", "value": …, "based_on_global_version": … } }`. **Confirmen ruta y forma.**

<!-- cuerpo-comun:inicio -->

## Guía común (igual en todas las issues de catálogo)

> **Si sos un agente de IA:** esta guía es la especificación. Implementá las secciones 3, 4 y 6 en el repo `tpi-course`, en ese orden. **No inventes campos ni valores**: todo lo que se puede enviar y recibir está en las tablas. Si algo no está acá, preguntalo en esta issue antes de asumirlo. La sección 9 lista los errores más probables.

### 1. El problema y la idea

El Backoffice (T12) permite que un ADMIN **cree parámetros nuevos desde la pantalla**, sin tocar código y sin desplegar Backoffice. Pero crear un parámetro no sirve de nada si el microservicio dueño **no lo lee**. Hoy el ADMIN carga todo a mano y puede crear una "perilla desconectada" que nadie usa.

La solución es un **catálogo**: cada microservicio **declara** qué parámetros sabe leer (clave, tipo, rango, valor de fábrica). Backoffice guarda esa lista y el ADMIN elige de ahí. Después Backoffice avisa por Kafka y el micro actualiza su caché.

**Regla de oro:** Backoffice valida, guarda y avisa. **Ejecutar la regla de negocio es del microservicio.** Si un micro no lee una clave, no pasa nada: sigue con su valor de fábrica.

Tres niveles, para entender qué cambia en cada caso:

| Nivel | Qué es                                                             | Quién hace qué                                                                  |
| ----- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| 1     | Cambiar el valor de un parámetro que ya existe                     | Solo datos. Backoffice lo cambia y avisa.                                       |
| 2     | Activar un parámetro nuevo que el micro **ya sabe leer** (`READY`) | Sin código nuevo. El micro lo declaró; el ADMIN lo crea; el micro lo aplica.    |
| 3     | Un parámetro que exige una regla de negocio nueva (`PLANNED`)      | El micro programa la regla y despliega. Mientras tanto usa su valor de fábrica. |

### 2. Flujo completo

```mermaid
sequenceDiagram
    autonumber
    participant M as T02 Cursos
    participant K as Kafka
    participant BO as Backoffice (T12)
    actor A as ADMIN
    M->>K: PARAMETER_CATALOG_DECLARED en parameters.catalog.events (en cada arranque y cuando cambia)
    K->>BO: Backoffice guarda lo que T02 Cursos sabe leer
    A->>BO: elige un parámetro del catálogo y lo crea
    BO->>K: PARAMETER_DEFINITION_CREATED en administration.events
    K->>M: T02 Cursos guarda la clave y su default en su caché
    A->>BO: cambia el valor
    BO->>K: GLOBAL_CONFIGURATION_CHANGED en administration.events
    K->>M: T02 Cursos actualiza la caché y aplica el valor
```

Dos topics, dos sentidos. **Ustedes publican** en `parameters.catalog.events` y **ustedes leen** `administration.events`.

### 3. Paso 1 — Declarar el catálogo (qué enviar)

**Dónde y cuándo**

- Topic: **`parameters.catalog.events`** (y su `.DLT`). Lo provisiona Plataforma: [enlace a la issue de Plataforma, ver 09-plataforma.md].
- Clave Kafka: `T02_COURSES`.
- Se publica **en cada arranque** del servicio y **cada vez que cambia** su lista. Es una **foto completa** (snapshot), no un delta.
- Un evento por publicación, con `event_id` nuevo (UUID v4) cada vez.

**Por qué un topic dedicado y no `courses.events`:** los consumidores de ingesta que ya tiene Backoffice tratan la clave Kafka como id de curso y comparten grupo; un evento ajeno los ensuciaría o les robaría particiones.

**Sobre (envelope)**

Es el sobre de seis campos de la plataforma. Aceptamos **`snake_case` o `camelCase`**, el que ya use su servicio, pero **sin mezclarlos** dentro del mismo mensaje.

| `snake_case` (canónico) | `camelCase` (también se acepta) | Obligatorio | Valor                                                                   |
| ----------------------- | ------------------------------- | :---------: | ----------------------------------------------------------------------- |
| `event_id`              | `eventId`                       |     Sí      | UUID nuevo por publicación.                                             |
| `event_type`            | `eventType`                     |     Sí      | Siempre `PARAMETER_CATALOG_DECLARED`.                                   |
| `event_version`         | `eventVersion`                  |     Sí      | `1`.                                                                    |
| `timestamp`             | `timestamp`                     |     Sí      | ISO-8601 en UTC terminado en `Z`.                                       |
| `producer`              | `producer`                      |     Sí      | `tema-02-cursos`. Tiene que ser el mismo que usan en sus otros eventos. |
| `payload`               | `payload`                       |     Sí      | Ver abajo.                                                              |

**No envíen `organization_id`** (ni como campo ni como header Kafka): el catálogo es de la plataforma, no de una institución. Mantengan los headers que ya agregan a sus eventos (por ejemplo `traceparent` y `X-Request-Id`).

**Payload**

| `snake_case`         | `camelCase`         | Tipo    | Obligatorio | Descripción                                                                      |
| -------------------- | ------------------- | ------- | :---------: | -------------------------------------------------------------------------------- |
| `owner_microservice` | `ownerMicroservice` | string  |     Sí      | `T02_COURSES`. Tiene que ser igual a la clave Kafka.                             |
| `catalog_version`    | `catalogVersion`    | integer |     Sí      | Entero creciente. Backoffice ignora una versión menor o igual a la ya procesada. |
| `parameters`         | `parameters`        | array   |     Sí      | La lista completa. Puede estar vacía (`[]`): significa "no ofrezco ninguno".     |

**Cada entrada de `parameters`**

| `snake_case`       | `camelCase`       | Tipo   | Obligatorio | Descripción                                                                                                 |
| ------------------ | ----------------- | ------ | :---------: | ----------------------------------------------------------------------------------------------------------- |
| `param_key`        | `paramKey`        | string |     Sí      | Ver "Reglas para las claves".                                                                               |
| `name`             | `name`            | string |     Sí      | Nombre legible, **en español**, hasta 100 caracteres. Lo ve el ADMIN.                                       |
| `description`      | `description`     | string |     No      | **En español**, hasta 500 caracteres. Qué controla y qué pasa si se cambia. Lo ve el ADMIN.                 |
| `parameter_type`   | `parameterType`   | string |     Sí      | `COURSE` si una cohorte puede sobrescribirlo; `SYSTEM` si es igual para toda la plataforma.                 |
| `value_type`       | `valueType`       | string |     Sí      | `INTEGER`, `DECIMAL`, `BOOLEAN`, `STRING`, `OBJECT` o `ARRAY`. **No existe `JSON`.**                        |
| `default_value`    | `defaultValue`    | JSON   |     Sí      | Valor de fábrica. **Es el mismo que el micro usa si no recibe nada.** Tiene que cumplir sus propias reglas. |
| `validation_rules` | `validationRules` | object |     No      | Reglas declarativas (tabla siguiente). Las claves de adentro van **siempre en `snake_case`**.               |
| `readiness`        | `readiness`       | string |     Sí      | `READY`: el micro **ya lee** esta clave hoy. `PLANNED`: la tiene comprometida pero todavía no la lee.       |

**Reglas para las claves**

- Formato `<micro>.<área>.<nombre>`, en minúsculas, con `^[a-zA-Z0-9_.-]+$` y **hasta 50 caracteres** (es el límite de la base de Backoffice).
- **Tiene que empezar con `t02.`**, el prefijo de su micro. Una clave con otro prefijo se rechaza.
- **`PAR-` y `SYS-` están reservados** al catálogo del PRD. No los usen.
- **No re-declaren ningún `PAR-*` existente.** Siguen siendo del catálogo del PRD y los administra Backoffice. Este catálogo es solo para claves **nuevas**. Si quieren convertir una constante hardcodeada en parámetro, la declaran con una clave nueva.
- La clave es **estable**: no se renombra. Para reemplazarla, declaren una nueva y retiren la vieja.

**`validation_rules` que Backoffice entiende**

| `value_type`         | Claves permitidas                                                             |
| -------------------- | ----------------------------------------------------------------------------- |
| `INTEGER`, `DECIMAL` | `min`, `max`                                                                  |
| `STRING`             | `min_length`, `max_length`, `pattern`, `allow_blank`                          |
| `ARRAY`              | `min_items`, `max_items`                                                      |
| `OBJECT`             | `required_keys`, `min_properties`, `max_properties`, `value_min`, `value_max` |
| `BOOLEAN`            | ninguna                                                                       |

No usen la clave `rule`: es una lista interna de Backoffice. Una clave que no figure en la tabla **rechaza la entrada**. Si necesitan una regla de dominio propia (por ejemplo "los pesos suman 100"), **la valida su servicio al leer el valor**; Backoffice solo aplica las reglas declarativas.

**Límites**

| Qué                | Límite                                       |
| ------------------ | -------------------------------------------- |
| Entradas por foto  | 100. Más de 100: la foto entera va a la DLT. |
| Tamaño del mensaje | 256 KB.                                      |
| `param_key`        | 50 caracteres.                               |
| `name`             | 100 caracteres.                              |
| `description`      | 500 caracteres.                              |

**Ejemplo completo** (las claves `example` son ilustrativas: **no son un pedido**, sustitúyanlas por las suyas)

```json
{
  "event_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "event_type": "PARAMETER_CATALOG_DECLARED",
  "event_version": 1,
  "timestamp": "2026-10-22T12:00:00Z",
  "producer": "tema-02-cursos",
  "payload": {
    "owner_microservice": "T02_COURSES",
    "catalog_version": 1,
    "parameters": [
      {
        "param_key": "t02.example.max_attempts",
        "name": "Máximo de intentos",
        "description": "Cantidad máxima de intentos permitidos. Subirlo da más oportunidades; bajarlo es más estricto.",
        "parameter_type": "COURSE",
        "value_type": "INTEGER",
        "default_value": 3,
        "validation_rules": { "min": 1, "max": 10 },
        "readiness": "READY"
      },
      {
        "param_key": "t02.example.feature_enabled",
        "name": "Función habilitada",
        "description": "Activa o desactiva la función en toda la plataforma.",
        "parameter_type": "SYSTEM",
        "value_type": "BOOLEAN",
        "default_value": true,
        "readiness": "READY"
      },
      {
        "param_key": "t02.example.weights",
        "name": "Pesos por criterio",
        "description": "Peso de cada criterio de evaluación.",
        "parameter_type": "COURSE",
        "value_type": "OBJECT",
        "default_value": { "quality": 60, "time": 40 },
        "validation_rules": {
          "required_keys": ["quality", "time"],
          "value_min": 0,
          "value_max": 100
        },
        "readiness": "PLANNED"
      }
    ]
  }
}
```

### 4. Paso 2 — Implementarlo en `tpi-course` (cómo)

Adapten nombres y paquetes a su código. Lo que **no cambia** es el contenido del evento (sección 3).

**4.1 Un solo lugar con el catálogo.** Creen una clase `ParameterCatalog` con la lista de parámetros y una constante `CATALOG_VERSION`. **Esa misma lista da el `default_value` que el servicio usa al leer** (sección 6), así el default declarado y el real no pueden diferir.

```java
@Component
public class ParameterCatalog {

    /** Se sube a mano cada vez que cambia la lista de abajo. */
    public static final int CATALOG_VERSION = 1;

    public static final String MAX_ATTEMPTS_KEY = "t02.example.max_attempts";
    public static final int MAX_ATTEMPTS_DEFAULT = 3;

    public List<DeclaredParameter> toDeclaredParameters() {
        return List.of(
                DeclaredParameter.builder()
                        .paramKey(MAX_ATTEMPTS_KEY)
                        .name("Máximo de intentos")
                        .description("Cantidad máxima de intentos permitidos.")
                        .parameterType("COURSE")
                        .valueType("INTEGER")
                        .defaultValue(MAX_ATTEMPTS_DEFAULT)
                        .validationRules(Map.of("min", 1, "max", 10))
                        .readiness("READY")
                        .build());
    }
}
```

`DeclaredParameter` y `ParameterCatalogDeclaredPayload` son clases DTO (con Lombok `@Getter` y `@Builder`) con `@JsonProperty` en `snake_case`. Si su servicio ya serializa en `camelCase`, no hace falta cambiar nada: Backoffice acepta los dos estilos.

**4.2 `CATALOG_VERSION` y un test que obliga a subirla.** Guarden una foto del catálogo en `src/test/resources/parameter-catalog.snapshot.json` (con su `catalog_version`). El test falla si la lista cambió y la versión no subió.

```java
@Test
@DisplayName("catalogVersion_catalogChanged_versionMustIncrease")
void catalogVersion_catalogChanged_versionMustIncrease() throws IOException {
    ParameterCatalogSnapshot saved = snapshotReader.read("parameter-catalog.snapshot.json");
    List<DeclaredParameter> current = parameterCatalog.toDeclaredParameters();

    if (current.equals(saved.getParameters())) {
        assertEquals(saved.getCatalogVersion(), ParameterCatalog.CATALOG_VERSION);
    } else {
        assertTrue(ParameterCatalog.CATALOG_VERSION > saved.getCatalogVersion(),
                "El catálogo cambió: subí CATALOG_VERSION y actualizá el snapshot.");
    }
}
```

**4.3 Publicar al arrancar.** Usen el productor o el outbox que ya tienen para sus otros eventos. **El arranque no puede quedar bloqueado**: si Kafka no responde, registren un `warn` y reintenten (por ejemplo 3 veces con espera creciente); en el próximo arranque se publica de nuevo.

```java
@Component
@RequiredArgsConstructor
@Slf4j
public class ParameterCatalogPublisher {

    private static final String EVENT_TYPE = "PARAMETER_CATALOG_DECLARED";
    private static final String OWNER = "T02_COURSES";

    private final ParameterCatalog catalog;
    private final EventPublisher eventPublisher; // su productor / outbox existente
    private final ParameterCatalogProperties properties; // topic y producer desde configuración

    @EventListener(ApplicationReadyEvent.class)
    public void publishOnStartup() {
        ParameterCatalogDeclaredPayload payload = ParameterCatalogDeclaredPayload.builder()
                .ownerMicroservice(OWNER)
                .catalogVersion(ParameterCatalog.CATALOG_VERSION)
                .parameters(catalog.toDeclaredParameters())
                .build();
        try {
            // event_id nuevo por publicación; producer = tema-02-cursos; sin organization_id.
            eventPublisher.publish(properties.getTopic(), OWNER, EVENT_TYPE, 1, payload);
        } catch (RuntimeException exception) {
            log.warn("No se pudo publicar el catálogo de parámetros; se reintenta en el próximo arranque", exception);
        }
    }
}
```

**4.4 Configuración.** El topic y el producer van en propiedades, **no hardcodeados**:

```properties
parameters.catalog.topic=${PARAMETERS_CATALOG_TOPIC:parameters.catalog.events}
parameters.catalog.producer=${PARAMETERS_CATALOG_PRODUCER:tema-02-cursos}
```

### 5. Cómo lo recibe Backoffice

Un solo consumidor nuestro lee `parameters.catalog.events` con **grupo propio** (`tema-12-backoffice-catalog-group`, desde `earliest`) y un flag **apagado por defecto**. **Avísennos cuando publiquen en dev y lo prendemos.** Lo que se publique antes de que lo prendamos queda retenido en el topic y se procesa después. Ustedes no configuran nada de nuestro lado.

**Qué chequeamos, en este orden**

| #   | Chequeo                                                            | Si falla                                                                                |
| --- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| 1   | El mensaje es JSON y el sobre trae `event_id` y `event_type`.      | Va a `parameters.catalog.events.DLT` con el motivo `malformed envelope`.                |
| 2   | `event_type` es `PARAMETER_CATALOG_DECLARED`.                      | Se ignora.                                                                              |
| 3   | El `event_id` no se procesó antes.                                 | Se descarta como duplicado.                                                             |
| 4   | `producer` está en la lista acordada para ese dueño.               | DLT con `producer does not own catalog`.                                                |
| 5   | `owner_microservice` es válido y es igual a la clave Kafka.        | DLT con el motivo.                                                                      |
| 6   | La foto trae como máximo 100 entradas.                             | DLT con `too many entries`.                                                             |
| 7   | `catalog_version` es mayor que la última procesada para ese dueño. | Se ignora.                                                                              |
| 8   | Cada entrada cumple las reglas de la sección 3.                    | **Solo esa entrada** se descarta y queda en `rejected`; el resto de la foto se procesa. |

**Códigos de `rejected[].code`**

| Código                   | Cuándo                                                                |
| ------------------------ | --------------------------------------------------------------------- |
| `INVALID_KEY`            | La clave no cumple el formato o supera los 50 caracteres.             |
| `RESERVED_PREFIX`        | Empieza con `PAR-` o `SYS-`.                                          |
| `KEY_PREFIX_MISMATCH`    | No empieza con `t02.`.                                                |
| `DUPLICATE_KEY`          | La clave aparece dos veces en la misma foto.                          |
| `INVALID_VALUE_TYPE`     | `value_type` no es uno de los seis (por ejemplo `JSON`).              |
| `INVALID_PARAMETER_TYPE` | `parameter_type` no es `COURSE` ni `SYSTEM`.                          |
| `DEFAULT_VIOLATES_RULES` | `default_value` no cumple su tipo o sus propias `validation_rules`.   |
| `RULE_NOT_ALLOWED`       | `validation_rules` usa `rule` o una clave que Backoffice no entiende. |
| `FIELD_TOO_LONG`         | `name` o `description` superan el límite.                             |

**Cómo verifican que quedó bien.** No hay respuesta por Kafka. Cuando termine la fase 2 de Backoffice van a poder consultar `GET /api/backoffice/parameters/capabilities?owner=T02_COURSES`, que devuelve `{ owner_microservice, catalog_version, parameters[], rejected[] }`: `catalog_version` es la última que **procesamos** y `rejected[]` trae `{ param_key, code }`. Hasta entonces, revisen los logs de su publicador y la DLT del topic.

**Seguridad.** El chequeo de `producer` evita errores de configuración, **no es autenticación**. Que solo ustedes puedan escribir con su `producer` depende de los permisos del broker.

**Si revierten un despliegue**, la `catalog_version` **no baja**: publiquen una mayor que la última que enviaron. Una menor o igual se ignora y quedaría vigente la foto vieja. Cambiar `readiness` de `PLANNED` a `READY` también cuenta como cambio y requiere subir la versión.

### 6. Paso 3 — Consumir los parámetros

**6.1 Qué eventos reciben** (topic `administration.events`, clave Kafka = `param_key`, `event_version` 1, `producer` `tema-12-backoffice-service`, `snake_case`)

| Evento                         | Cuándo                                          | Para qué lo usan                          |
| ------------------------------ | ----------------------------------------------- | ----------------------------------------- |
| `PARAMETER_DEFINITION_CREATED` | El ADMIN crea un parámetro                      | Aprender que existe la clave y su default |
| `GLOBAL_CONFIGURATION_CHANGED` | El ADMIN cambia el valor global de un parámetro | Actualizar la caché                       |

El campo es **`param_key`** (no `paramKey`): es lo que Backoffice publica de verdad. Si su listener hoy lee `paramKey`, léanlo con los dos nombres.

Payload de `PARAMETER_DEFINITION_CREATED` (fixture real de Backoffice):

```json
{
  "param_key": "t10.unit.characters_limit",
  "name": "Límite de caracteres por unidad",
  "description": "Cantidad máxima de caracteres permitidos en el enunciado de la unidad didáctica",
  "owner_microservice": "T10_ROADMAP",
  "parameter_type": "COURSE",
  "value_type": "INTEGER",
  "validation_rules": { "min": 1, "max": 500 },
  "default_value": 250,
  "status": "ACTIVE",
  "version": 1,
  "created_at": "2026-10-16T12:00:00Z",
  "created_by": "user-admin-123"
}
```

Payload de `GLOBAL_CONFIGURATION_CHANGED` (según el acuerdo con Cursos; `parameter_type` **[verificar que ya viaje]**). `old_value` y `new_value` son **texto** JSON:

```json
{
  "param_key": "PAR-12",
  "parameter_type": "COURSE",
  "value": { "initial_lives": 4, "max_lives": 4 },
  "version": 5,
  "old_value": "{\"initial_lives\":3,\"max_lives\":3}",
  "new_value": "{\"initial_lives\":4,\"max_lives\":4}",
  "changed_by": "…",
  "changed_at": "…"
}
```

El evento `GLOBAL_CONFIGURATION_CHANGED` se publica para **todos** los parámetros (PAR y dinámicos), de curso y de sistema. Ustedes procesan solo las claves que les interesan y **ignoran el resto sin fallar**.

**6.2 Lectura bajo demanda** (para arrancar en frío y reconciliar; **no** se llama por cada pedido de un alumno). Requiere un token de servicio con el scope `backoffice.parameters.read`.

| Método | Endpoint                                     | Devuelve                                                                       |
| ------ | -------------------------------------------- | ------------------------------------------------------------------------------ |
| `GET`  | `/api/backoffice/parameters`                 | Todos los valores vigentes: `key`, `value`, `version`, `status`, `value_type`… |
| `GET`  | `/api/backoffice/parameters/definitions`     | Definiciones: tipo, reglas, default y dueño                                    |
| `GET`  | `/api/backoffice/parameters/course-defaults` | Solo los `COURSE`, con valor vigente y `constraints`                           |
| `POST` | `/api/backoffice/parameters/{key}/validate`  | `{ "value": … }` → `{ valid, errors[], global_version }`                       |

**6.3 Reglas del consumidor**

1. **Caché en memoria** (`ConcurrentHashMap` o Caffeine) actualizada por el listener de Kafka. **Prohibido** llamar a Backoffice por HTTP en cada pedido de un alumno.
2. **Idempotencia:** descarten un evento si su `version` es menor o igual a la que ya tienen para esa `param_key`. El orden está garantizado solo por clave.
3. **Fallback en cascada:** valor de la caché y, si no hay, el `default_value` de fábrica (el de su `ParameterCatalog`). Si Backoffice o Kafka están caídos, **siguen funcionando**.
4. **Lector tolerante:** una clave que su versión no usa **no puede lanzar excepción** ni frenar la partición. La guardan o la ignoran. Un mensaje roto va a la DLT.
5. **Validar al leer:** si el valor de la caché no es del tipo que esperan, usan el default y registran un `warn`.
6. **Reconciliar al arrancar** con `GET /api/backoffice/parameters` (o `course-defaults` si solo leen `COURSE`). Si su grupo de consumidores es nuevo, no verá los eventos anteriores: esta lectura los repone.

**6.4 Implementación de referencia**

```java
@Component
@RequiredArgsConstructor
public class ParameterEventListener {

    private final ParameterCache cache;
    private final ObjectMapper objectMapper;

    @KafkaListener(topics = "administration.events", groupId = "${spring.application.name}-parameter-consumer")
    public void onAdministrationEvent(ConsumerRecord<String, String> record) throws JsonProcessingException {
        JsonNode envelope = objectMapper.readTree(record.value());
        String eventType = envelope.path("event_type").asText(envelope.path("eventType").asText());
        if (!"PARAMETER_DEFINITION_CREATED".equals(eventType) && !"GLOBAL_CONFIGURATION_CHANGED".equals(eventType)) {
            return; // lector tolerante: cualquier otro evento se ignora
        }
        JsonNode payload = envelope.path("payload");
        String key = payload.path("param_key").asText(payload.path("paramKey").asText());
        JsonNode value = payload.path("value").isMissingNode() ? payload.path("default_value") : payload.path("value");
        cache.update(key, value, payload.path("version").asInt());
    }
}

@Component
public class ParameterCache {

    private final Map<String, CachedParameter> values = new ConcurrentHashMap<>();

    public void update(String key, JsonNode value, int version) {
        values.merge(key, new CachedParameter(value, version),
                (current, incoming) -> incoming.getVersion() > current.getVersion() ? incoming : current);
    }

    public int getInteger(String key, int factoryDefault) {
        CachedParameter cached = values.get(key);
        return cached != null && cached.getValue().isInt() ? cached.getValue().asInt() : factoryDefault;
    }
}
```

`CachedParameter` es una clase Lombok (`@Getter`, `@AllArgsConstructor`). Un `PARAMETER_DEFINITION_CREATED` trae `default_value` y `version = 1`; un `GLOBAL_CONFIGURATION_CHANGED` trae `value` y `version`. Y el servicio reemplaza su constante por una lectura con default:

```java
int maxAttempts = parameterCache.getInteger(ParameterCatalog.MAX_ATTEMPTS_KEY, ParameterCatalog.MAX_ATTEMPTS_DEFAULT);
```

**6.5 `COURSE` contra `SYSTEM`**

| `parameter_type` | Quién guarda el valor por curso                          | Cómo lo lee un micro                                                                    |
| ---------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `COURSE`         | **Cursos (T02)**, por cohorte (`DEFAULT` / `OVERRIDDEN`) | Pide la configuración efectiva de la cohorte a T02. Backoffice solo entrega el default. |
| `SYSTEM`         | Nadie: es igual para toda la plataforma                  | Lee de su caché, alimentada por `GLOBAL_CONFIGURATION_CHANGED`.                         |

Es el modelo híbrido acordado con Cursos. Backoffice **no** expone escritura por curso. El endpoint de configuración efectiva de Cursos está **pendiente de confirmar por T02** (`tpi-course#159`).

### 7. Pruebas mínimas

| Caso                                                                                 | Qué tiene que pasar                                                         |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| El catálogo cumple las reglas (clave, prefijo, `default_value` dentro de las reglas) | Un test unitario sobre `ParameterCatalog` pasa.                             |
| Cambia la lista sin subir `CATALOG_VERSION`                                          | El test del snapshot falla.                                                 |
| Arranca el servicio                                                                  | Se publica un evento con clave `T02_COURSES` y `producer` `tema-02-cursos`. |
| El evento serializado                                                                | Cumple las tablas de la sección 3 (sin `organization_id`).                  |
| Llega un `GLOBAL_CONFIGURATION_CHANGED` con una clave que no usan                    | No lanza excepción y el servicio sigue.                                     |
| Llega una versión menor o igual a la guardada                                        | Se descarta y la caché no cambia.                                           |
| Backoffice y Kafka caídos                                                            | El servicio responde con su default, sin llamadas HTTP.                     |

### 8. Checklist de entrega (definición de terminado)

- [ ] `ParameterCatalog` con `CATALOG_VERSION` y test del snapshot.
- [ ] Publicación de `PARAMETER_CATALOG_DECLARED` en cada arranque, con `producer` `tema-02-cursos` y clave `T02_COURSES`, sin `organization_id`.
- [ ] Topic y producer en propiedades de configuración, no hardcodeados.
- [ ] Todas las claves empiezan con `t02.` y ninguna con `PAR-` ni `SYS-`.
- [ ] Listener de `administration.events` con grupo propio, caché en memoria, versión y fallback al default.
- [ ] Una clave desconocida no rompe nada.
- [ ] Ninguna llamada HTTP a Backoffice por pedido de un alumno.
- [ ] Respondida cada pregunta de esta issue.

### 9. Qué NO hacer

- **No** publiquen el catálogo en su topic de siempre (`courses.events`): va en `parameters.catalog.events`.
- **No** re-declaren `PAR-*` ni `SYS-*`.
- **No** envíen `organization_id`.
- **No** usen `value_type: "JSON"`: los tipos son `INTEGER`, `DECIMAL`, `BOOLEAN`, `STRING`, `OBJECT` y `ARRAY`.
- **No** usen la clave `rule` en `validation_rules`.
- **No** declaren "por las dudas": solo lo que leen o tienen comprometido.
- **No** hardcodeen un `default_value` distinto del que usa el código al leer.
- **No** bajen `catalog_version` (ni siquiera al revertir un despliegue).
- **No** consulten Backoffice por HTTP en cada pedido.
- **No** lancen excepciones ante una clave desconocida.
- **No** mezclen `snake_case` y `camelCase` dentro del mismo mensaje.

### 10. Preguntas frecuentes

**¿Si no declaro nada, pasa algo?** No. Los parámetros que el ADMIN cree para su micro salen con el aviso "Sin respaldo del micro" y su servicio sigue usando sus valores de fábrica.

**¿Puedo declarar un parámetro que todavía no leo?** Sí, con `readiness: "PLANNED"`. Backoffice lo muestra como "Pendiente en T02 Cursos" y el ADMIN puede dejar el valor cargado para cuando ustedes desplieguen.

**¿Qué pasa con los parámetros que ya existen (`PAR-*`)?** Siguen como hoy. Este catálogo es solo para claves nuevas.

**¿Backoffice cambia el valor y mi servicio lo aplica solo?** Su servicio recibe el evento, actualiza la caché y **su código** lee ese valor. Backoffice no ejecuta ninguna regla de negocio por ustedes.

**¿Qué pasa si publico una clave con un error?** Solo esa entrada se rechaza y queda en `rejected` con su código; el resto de la foto se procesa. Corrigen, suben `catalog_version` y vuelven a publicar.

<!-- cuerpo-comun:fin -->

## Preguntas para T02 Cursos

Respondan en un comentario de esta issue, una línea por pregunta, con este formato:

```text
P1: SÍ / NO / CON CAMBIOS — <detalle>
P2: <lista de parámetros candidatos: clave, tipo, rango, valor de fábrica>
...
```

1. ¿Aceptan publicar `PARAMETER_CATALOG_DECLARED` en `parameters.catalog.events` con el formato de la sección 3? ¿Qué cambiarían?
2. ¿Qué constantes hardcodeadas tiene T02 Cursos que un ADMIN querría ajustar? Para cada una: clave sugerida (con prefijo `t02.`), tipo, rango y valor de fábrica.
3. ¿Cuál es el `producer` exacto que van a usar en el catálogo? (Esperamos `tema-02-cursos` (en el código de Backoffice también figura `tema-02-cursos-matricula`; confirmen cuál usan).)
4. ¿Su listener de `administration.events` ignora las claves desconocidas sin fallar? ¿Con qué grupo de consumidores se suscriben?
5. ¿Su servicio ya tiene el scope `backoffice.parameters.read` para leer `GET /api/backoffice/parameters` en frío? Si no, ¿qué necesitan para tenerlo?
6. ¿Pueden publicar con una **clave Kafka explícita** (`T02_COURSES`) con su productor u outbox, o su outbox deriva la clave de otro campo?
7. ¿Para cuándo tendrían el catálogo publicado en dev?
8. ¿Su configuración de cohorte acepta hoy claves `COURSE` que no conocía al compilar? Si no, ¿qué cambia?
9. ¿Qué hacen si llega un override con una clave que **ya no figura** en `course-defaults`: lo rechazan o lo conservan?
10. Confirmen la ruta y la forma del endpoint de configuración efectiva por cohorte (Pedido 2, punto 4).

**Respuesta esperada: [definir fecha].** Si no hay respuesta, **no declaramos nada de T02 Cursos**: los parámetros que el ADMIN cree para ustedes salen con el aviso "Sin respaldo del micro" y su servicio sigue usando sus valores de fábrica. No les rompemos nada.
