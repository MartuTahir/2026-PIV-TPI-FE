# API keys de LLM y modelos por función: global y por curso

Spec del front para administrar las API keys de los proveedores de IA y elegir qué modelo usa cada
función, tanto para toda la plataforma como para un curso.

- **Back (fuente de verdad del comportamiento):** repo `tpi-llm`.
  - Decisión: `docs/00-gobierno-y-evolucion/adr/ADR-027-api-keys-en-vault-y-configuracion-por-curso.md`.
  - Diseño (endpoints, errores, reglas): `docs/02-arquitectura-y-plataforma/14-api-keys-vault-y-modelos-por-curso.md`.
  - Plan del back por fases (F1…F8): `docs/06-operacion-calidad-y-pruebas/04-estado-de-implementacion/ep-02/plan-api-keys-vault-y-por-curso.md`.
- **Estado (2026-10-14):** en el back están implementadas F1 a F6, en la rama
  `feature/ep02-api-keys-vault-por-curso` de `tpi-llm`: lo global (Proveedores y Funciones) y
  lo del curso (claves y modelos por función). Falta solo activar el evaluador del curso cuando
  aprueba su calibración.

## 1. Qué cambia y por qué

| Hoy                                                                                                                                                             | Después                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `09-llm-providers` y `10-llm-models` llaman a `/api/backoffice/llm/**`. El Gateway manda eso a `backoffice-service`, que **no está desplegado** (responde 503). | Llaman a `llm-service` por el Gateway: `/api/llm/admin/**` y `/api/llm/model-assignments/**`.                                                                                                     |
| La credencial se puede crear y borrar, pero no editar ni rotar.                                                                                                 | Editar (nombre y URL) y **rotar la clave** sin perder los modelos, las asignaciones ni la calibración.                                                                                            |
| Una tabla de credenciales.                                                                                                                                      | Una **tarjeta por proveedor**, con los modelos que usan esa clave adentro (3 como máximo).                                                                                                        |
| Modelos agrupados por modelo.                                                                                                                                   | **Modelos por función:** Tutor (principal y 2 respaldos), Moderador, Evaluador y Embeddings.                                                                                                      |
| Todo es global.                                                                                                                                                 | Lo global lo maneja ADMIN en el Backoffice. Cada curso puede **cargar sus propias keys** y **reemplazar el modelo de cada función**. Lo hace el docente del curso, en la configuración del curso. |

La key se manda una sola vez y nunca vuelve al front: las respuestas traen solo la máscara
(`gsk_…a91f`). El back la guarda en el Vault de la plataforma.

## 2. Llamadas HTTP

**Contrato:** `tpi-llm`, `docs/contracts/equipos/frontend-angular.md` § "Proveedores y modelos LLM
(ADR-027)", con esquemas en `docs/contracts/llm-service.openapi.yaml`. Esta sección lo resume; ante
cualquier diferencia, manda el contrato.

- **Camino:** Angular → API Gateway → llm-service.
  - Todo va por `HttpGenericService`, con base `environment.apiUrl` = `/api`, sin URLs absolutas
    (AGENTS.md, FORBIDDEN #1).
  - El front manda solo el JWT, que agrega el interceptor. Nunca manda `X-User-*`: el Gateway los
    reemplaza.
- **Autorización:** el Gateway valida el JWT. llm-service exige ADMIN para lo global, y ADMIN o el
  docente del curso para lo del curso.
- **JSON:** todo en `snake_case`.
- **Secretos:** la key viaja una sola vez, en `secrets`. Las respuestas traen solo `mask`.

### 2.1 Global (Backoffice, ADMIN) — ✅ implementado en el back

| Acción en pantalla                        | Llamada                                                                                                                                       | Respuesta                                                                                                                                                       |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cargar Proveedores                        | `GET /llm/admin/provider-credentials`                                                                                                         | `{items: ProviderCredentialCard[]}` con `mask`, `created_at`, `rotated_at`, `models[{id, model_id, kind}]` y `usage[{function, role, deployment_id, model_id}]` |
| Línea "Vault conectado"                   | `GET /llm/admin/secret-store/status`                                                                                                          | `{store: "VAULT", reachable: true}`                                                                                                                             |
| Paso 1 del alta: protocolos y campos      | `GET /llm/admin/providers`                                                                                                                    | `credential_fields[{key, label, secret, required, hint}]` de cada protocolo                                                                                     |
| Probar conexión (antes de guardar)        | `POST /llm/admin/provider-credentials/connection-test` `{provider_key, configuration, secrets}`                                               | `{latency_ms, models[{model_id, display_name, kind}]}`. No guarda nada.                                                                                         |
| Agregar proveedor                         | `POST /llm/admin/provider-credentials` `{provider_key, display_name, configuration, secrets}`                                                 | `ProviderCredentialCard`                                                                                                                                        |
| Menú → Probar conexión                    | `POST /llm/admin/provider-credentials/{id}/connection-test`                                                                                   | Igual que la prueba antes de guardar                                                                                                                            |
| Menú → Editar                             | `PATCH /llm/admin/provider-credentials/{id}` `{display_name?, configuration?}`                                                                | `ProviderCredentialCard`                                                                                                                                        |
| Menú → Probar y rotar                     | `PUT /llm/admin/provider-credentials/{id}/secret` `{secrets}`                                                                                 | `ProviderCredentialCard` con `mask` y `rotated_at` nuevos. Si el proveedor la rechaza (422), sigue la clave actual.                                             |
| Menú → Quitar                             | `DELETE /llm/admin/provider-credentials/{id}`                                                                                                 | 200, o 409 `credential_in_use` con `usages`                                                                                                                     |
| Elegir un modelo no registrado            | `POST /llm/admin/provider-credentials/{id}/models` `{model_id, kind?}`                                                                        | `{id, model_id, kind}` (hasta 3 por proveedor; si ya existía, el mismo `id`)                                                                                    |
| Quitar un modelo que no se usa            | `DELETE /llm/admin/model-deployments/{id}`                                                                                                    | 204, o 409 si una función lo usa                                                                                                                                |
| Guardar Moderador, Evaluador o Embeddings | `PUT /llm/model-assignments/{function}` `{model_deployment_id}` + `Idempotency-Key`                                                           | `{model_deployment_id}`                                                                                                                                         |
| Guardar Tutor                             | `PUT /llm/model-assignments/tutor/candidates` `{principal_model_deployment_id, backups[{model_deployment_id, priority}]}` + `Idempotency-Key` | La cadena guardada                                                                                                                                              |
| Evaluador: candidato y calibración        | `/llm/admin/evaluator-models/**`, que ya existen                                                                                              | —                                                                                                                                                               |

**Cuerpo del alta según el protocolo.** El formulario se arma con `credential_fields`; no asume
OpenAI:

| Protocolo                                                                        | `configuration`            | `secrets`                                |
| -------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------- |
| `openai-compatible` (presets Groq, OpenAI, OpenRouter, DeepSeek, Mistral y Otro) | `{"baseUrl": "https://…"}` | `{"apiKey": "…"}`                        |
| `anthropic`                                                                      | `{}`                       | `{"apiKey": "sk-ant-…"}`                 |
| `gemini`                                                                         | `{}`                       | `{"apiKey": "AIza…"}`                    |
| `onnx-local`                                                                     | —                          | — (viene instalado; "No necesita clave") |

### 2.2 Curso (configuración del curso, docente del curso o ADMIN) — ✅ implementado en el back

`{courseId}` es el `cohortId` de la ruta `/courses/:cohortId`. Mismas formas que las globales.

| Acción en pantalla                      | Llamada                                                                                                                              | Respuesta                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Claves del curso                        | `GET /llm/courses/{courseId}/provider-credentials`                                                                                   | `{items: ProviderCredentialCard[]}` (solo las del curso)                                                                                   |
| Línea del vault y paso 1 del alta       | `GET /llm/courses/{courseId}/secret-store/status` y `GET /llm/courses/{courseId}/providers`                                          | Lo mismo que las globales, para el docente                                                                                                 |
| Probar antes de guardar                 | `POST /llm/courses/{courseId}/provider-credentials/connection-test`                                                                  | `{latency_ms, models}`                                                                                                                     |
| Agregar clave del curso                 | `POST /llm/courses/{courseId}/provider-credentials`                                                                                  | `ProviderCredentialCard`                                                                                                                   |
| Editar / Probar y rotar / Quitar        | `PATCH …/{id}`, `PUT …/{id}/secret`, `DELETE …/{id}`                                                                                 | Igual que lo global. Quitar da 409 si una función del curso la usa.                                                                        |
| Probar una guardada / registrar modelo  | `POST …/{id}/connection-test`, `POST …/{id}/models`                                                                                  | Igual que lo global                                                                                                                        |
| Quitar un modelo de una clave del curso | `DELETE /llm/courses/{courseId}/model-deployments/{id}`                                                                              | 204, o 409                                                                                                                                 |
| Modelos que puede elegir el docente     | `GET /llm/courses/{courseId}/model-deployments`                                                                                      | **Todos** los globales habilitados más los de las claves del curso. No se filtra en el front.                                              |
| Qué usa hoy cada función                | `GET /llm/courses/{courseId}/model-assignments`                                                                                      | `{items: [{function, source: COURSE\|GLOBAL, principal_model_deployment_id, backups[{model_deployment_id, priority}], activation_state}]}` |
| Personalizar una función                | `PUT /llm/courses/{courseId}/model-assignments/{tutor\|moderator\|evaluator\|embedding}` `{principal_model_deployment_id, backups?}` | La función como queda. Los respaldos solo van en `tutor`. Las reglas que no se cumplen dan 400 con el motivo en `detail`.                  |
| Volver a la configuración global        | `DELETE /llm/courses/{courseId}/model-assignments/{function}`                                                                        | La función con `source: GLOBAL`                                                                                                            |
| "N cursos lo personalizan" (Backoffice) | `GET /llm/admin/course-model-overrides`                                                                                              | `{items: [{function, course_cohort_id, activation_state}]}`                                                                                |

**Evaluador del curso:** al personalizarlo queda `activation_state: PENDING_CALIBRATION`. Mientras
tanto rige el anterior, y hay que mostrar "Pendiente de calibración del curso". El paso a `ACTIVE`
cuando se aprueba la calibración del curso todavía no está en el back.

## 3. Pantallas

### 3.1 Backoffice → IA → Proveedores (`/admin/llm/providers`, ADMIN)

- **Línea de estado del vault** arriba. Si `reachable = false`, se bloquean "Agregar proveedor" y
  "Rotar clave" con un aviso que explica qué pasa y qué hacer.
- **Una tarjeta por proveedor configurado:**
  - nombre, protocolo, clave enmascarada y "cargada o rotada el …";
  - menú con Editar, Rotar clave y Quitar.
- **Dentro de la tarjeta:**
  - "Modelos con esta clave · 2 de 3";
  - por cada modelo: la función que cumple (`TUTOR · principal`, `MODERATOR`…) y el botón Probar;
  - "+ Agregar modelo" abre la lista de modelos descubiertos y se desactiva al llegar a 3.
- **"+ Agregar proveedor" en dos pasos:**
  1. Elegir el protocolo instalado, con los datos de `GET /providers`.
  2. Si es "OpenAI compatible", elegir un preset: Groq, OpenAI, OpenRouter, DeepSeek, Mistral u Otro. El preset completa el nombre y la URL base. Después se carga la clave y se prueba.
  - Los presets son una constante del front (`llm-provider-presets.ts`), porque el back no los expone.
  - Groq y OpenAI pueden convivir aunque compartan protocolo.
- **Rotar:** el panel explica que se mantienen los modelos, las funciones y la calibración. Al
  guardar, la tarjeta muestra la versión nueva.
- **Quitar:** si el back responde 409, mostrar qué funciones o cursos lo usan y ofrecer "Ir a
  Funciones".
- Aviso fijo: "Configuración global. Cada curso puede usar sus propias claves desde su configuración."

### 3.2 Backoffice → IA → Funciones (`/admin/llm/models`, ADMIN)

- **Resumen de funciones (`/admin/llm/models`):** una tarjeta por función con su modelo actual, estado de credencial y "N cursos lo personalizan". Al entrar a una función se abre su página `/admin/llm/models/:function`.
- **Moderador de chat:** desde su tarjeta abre un drawer con el mismo layout de modelos (principal y respaldo), muestra la credencial de la organización en solo lectura y no tiene personalización por curso.
- **"Modelos para corregir":** dejó de mostrarse en el resumen general y pasó a su propia pestaña dentro de **Evaluador práctico**.
- **Página de función (`/admin/llm/models/:function`):** tiene las pestañas "Configuración", "Historial", "Cuaderno" (solo **Asistente del cuaderno**) y "Modelos para corregir" (solo **Evaluador práctico**).
  - **Tarjeta "Configuración general":**
    - **"Credencial de API"** en solo lectura con **"Editar"**, que abre un drawer con credencial, fecha de aplicación, respaldo y límite, impacto y motivo; confirma con **"Aplicar"**.
    - **"Modelo":** **Tutor** y **Agente de código** (principal y hasta 2 respaldos de proveedores distintos) muestran un resumen y el botón **"Editar modelos"**, que abre un drawer que guarda directo. Las demás funciones mantienen el editor inline (con barra de cambios sin guardar, Descartar y Revisar y guardar); **Embeddings** solo ofrece modelos de embeddings y avisa la reindexación, y el **Evaluador** conserva su bloque de candidatos y calibración.
  - **Tabla "Cursos":** búsqueda, filtro de configuración, menú `⋮` por fila y acciones masivas **"Personalizar"** / **"Quitar personalización"**. **"Aplicar"** se habilita solo cuando algo cambia, salvo al personalizar un curso que no tenía excepción.
  - **"Historial":** muestra el historial de la organización por defecto y un buscador de cursos para sumar las filas de ese curso; columnas **Fecha**, **Cambio**, **Detalle** (con `"Motivo:"`), **Alcance** y **Autor**.

### 3.3 Curso → Configuración → IA del curso (`/courses/:cohortId/settings`, `cohortProfessorGuard`)

Es una sección nueva dentro de `cohort-settings-page`. Si crece mucho, pasa a una subruta propia
`settings/ai` con el mismo guard.

- **"Claves del curso":** las mismas tarjetas de 3.1, limitadas al curso. Sin claves propias, el
  estado vacío dice: "Este curso usa las claves de la plataforma. Cargá una clave propia si querés
  que el proveedor le cobre a la cuenta del curso."
- **Presupuesto:** todo el consumo del curso cuenta contra su presupuesto de IA, también el que se
  hace con la clave propia. Un texto junto a las claves lo aclara: "El consumo con estas claves
  también descuenta del presupuesto de IA del curso."
- **"Modelos del curso":** las cuatro funciones. Cada una muestra:
  - "Usa la configuración global · <modelo>", con el botón **Personalizar para este curso**; o
  - "Personalizado · <modelo>", con **Volver a la configuración global**.
- Al personalizar, el selector ofrece **todos** los modelos globales habilitados y los que el
  docente cargó con las claves del curso, cada uno marcado con su origen ("Plataforma" o "Este
  curso"). La lista sale de `GET /llm/courses/{courseId}/model-deployments` y no se filtra en el front.
- El Tutor admite respaldos. Si la clave del curso falla, **no** se usa la de la plataforma salvo
  que esté elegida como respaldo, y eso se explica junto al selector.
- **Evaluador:** al personalizarlo queda "Pendiente de calibración del curso" hasta que pase la
  calibración. Hasta entonces se sigue usando el que estaba.

### 3.4 "Mis claves" y "Usar en este curso" (decisiones del 16/10, OpenAPI 3.15.0 y 3.16.0)

Cambia 3.3: las claves ya no son del curso sino **del docente que las cargó**.

- **"Mis claves"** reemplaza a "Claves del curso" en la IA del curso. Usa el mismo panel de 3.1 con
  el alcance `mine` (`/llm/me/**`). Cada docente ve y administra solo las suyas, y las usa en
  cualquier curso donde sea docente activo. Rotar una clave la cambia en todos los cursos.
- **"Usar una clave en este curso"** (botón primario de "Modelos del curso") abre un drawer con la
  clave (solo las mías), el modelo (los registrados y los que ofrece el proveedor) y las funciones
  (Embeddings solo con un modelo de embeddings). Se aplica todo junto con
  `POST /llm/courses/{courseId}/ai-setup`; si algo falla no cambia nada y el drawer dice por qué.
- **"Cargar una clave nueva"** abre, en lugar del drawer, el mismo formulario de alta de 3.1. Al
  confirmar se prueba la clave para conocer sus modelos, pero **no se guarda**: vuelve al drawer ya
  elegida ("Groq personal (nueva, se guarda al aplicar)") y viaja en el mismo `ai-setup`
  (`new_credential`), todo o nada. Cerrar el drawer la descarta. Al aplicar, "Mis claves" se
  recarga y la muestra.
- Cada intento de "Usar en este curso" manda un `Idempotency-Key` (3.16.0): reintentar el mismo
  pedido reusa la clave y el back devuelve la primera respuesta en lugar de cargar otra key.
- Los selectores de cada función muestran mis claves primero y después los modelos de la
  plataforma, nombrados por su clave ("Groq A"), con el `kind` que trae `model-deployments`.
- Cada función personalizada dice **quién la asignó y cuándo** ("Asignado por vos el 16/10/2026"
  o "por otro docente"): gana la última asignación.
- Mientras un evaluador nuevo espera su calibración, el curso sigue con el anterior.

### 3.5 La key personal solo para lo que genera el docente y el tutor (decisión del 21/10, OpenAPI 4.5.0)

Reemplaza a 3.4 en lo que dice de "Usar en este curso" y de los selectores del curso.

- **Curso → Configuración → pestaña "IA"** (al lado de "Ajustes" y "Parámetros del curso") explica
  qué hay y abre la IA del curso (`/courses/:cohortId/settings/ai`).
- **"Tu key en este curso"** (docente): dos filas, "Lo que generás vos" (generador, solo los pedidos de
  ese docente) y "El tutor de tus alumnos" (uno por curso; si otro docente activa su key, reemplaza la
  anterior). Cada fila dice si usa la plataforma, tu key o la de otro docente, deja elegir un modelo de
  chat de mis keys (los registrados y los que ofrece el proveedor; si no está registrado, se registra
  antes) y "Usar mi key" / "Dejar de usar" (o "Volver a la IA de la plataforma" si es de otro docente).
  Llama a `GET`/`PUT`/`DELETE /llm/courses/{courseId}/personal-keys[/{generator|tutor}]`. Si la key
  falló en las últimas 24 h, el dueño ve el aviso (`last_failure_at`).
- **"Mis claves"** sigue en la misma página, plegado en un `GenericDisclosure`, para cargar una key sin
  salir del curso; la key queda en la cuenta. También está en **Perfil → Mis keys de IA**
  (`/profile/ai-keys`, capacidad `managePersonalAiKeys`, enlace en el menú del avatar).
- **"Lo que usan tus alumnos"**: tutor, moderación, evaluador y embeddings, solo lectura, con el origen
  (Plataforma o Elegido para este curso) y el modelo. Si un docente puso su key en el tutor, lo dice.
  Solo un ADMIN ve las tarjetas editables de 3.3 en esta página.
- Ya no existe "Usar una clave en este curso" ni su drawer: el back responde 422 a `ai-setup`, deja de
  listar modelos de keys personales en `model-deployments` y responde 403 al docente que cambia una
  función del curso.

## 4. Errores que la UI tiene que contemplar

| HTTP                           | Quién       | Cuándo                                                           | Qué muestra el front                                        |
| ------------------------------ | ----------- | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| 401                            | Gateway     | JWT ausente o vencido                                            | El interceptor de sesión                                    |
| 429 `rate_limited`             | llm-service | Más de 10 "Probar conexión" del usuario en el último minuto      | "Demasiadas pruebas, esperá un momento" (con `Retry-After`) |
| 403                            | llm-service | No es ADMIN, o no es docente del curso                           | La página de acceso denegado que ya existe                  |
| 404                            | llm-service | El proveedor o el modelo ya no existe                            | Refrescar la lista y avisar con un toast                    |
| 409 `credential_duplicated`    | llm-service | Nombre o URL repetidos en el mismo alcance                       | Error en el campo de `field` (`display_name` o `baseUrl`)   |
| 409 `credential_in_use`        | llm-service | Quitar un proveedor o un modelo en uso                           | Modal con `usages` y "Ir a Funciones"                       |
| 409 `model_limit`              | llm-service | El proveedor ya tiene 3 modelos                                  | Opción deshabilitada: "(límite de 3 del proveedor)"         |
| 422                            | llm-service | El proveedor rechazó la key o la configuración (`provider_code`) | Error en el campo de la clave. No se guardó nada.           |
| 429                            | Gateway     | Límite de tasa                                                   | Reintentar después de `Retry-After`                         |
| 503 `secret_store_unavailable` | llm-service | El Vault no responde                                             | Aviso general y alta y rotación bloqueadas                  |
| 503 / 504                      | Gateway     | llm-service caído o lento                                        | Aviso genérico                                              |

Todos son RFC 7807. El `detail` está pensado para el usuario. `type` y `request_id` no se muestran,
se loguean.

## 5. Paso a paso

Cada paso es un PR desde `develop` (rama `feature/…` en inglés). Antes de tocar cualquier template,
leer [`docs/design/SKILL.md`](../design/SKILL.md): componentes `Generic*` de `@2026-p4-fe/ui`,
WCAG 2.2 AA y teclado. Verificar con `npm run verify`.

| #   | Qué                                                                                                                                                                                                                                                        | Archivos principales                                                                                                                                        | Depende de (back)                          |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1   | **Rutas nuevas.** Cambiar los endpoints a `/llm/admin/**` y `/llm/model-assignments/**`. Tipar `ProviderCredentialCard`, `ProviderConnectionTest`, `ProviderCredentialModel`, `ProviderCredentialUsage` y `ProviderProblem` según el OpenAPI de `tpi-llm`. | `09-llm-providers/data-access/llm-providers.service.ts`, `llm-provider.models.ts`, `10-llm-models/data-access/llm-models.service.ts`, `llm-model.models.ts` | F1 ✅                                      |
| 2   | **Mock.** Rutas `/api/llm/admin/provider-credentials/**`, `/model-assignments/**` y `/courses/:id/**` con un único juego de datos coherente, igual que el consumo de IA.                                                                                   | `mock-server/` (nuevo `llm-keys-api.mjs`), `PROXY.md`                                                                                                       | —                                          |
| 3   | **Tarjetas por proveedor**, alta en dos pasos con presets, y modelos dentro de la tarjeta.                                                                                                                                                                 | `09-llm-providers/pages/…`, `ui/` nuevos: `llm-provider-card`, `llm-add-provider-drawer`, `data-access/llm-provider-presets.ts`                             | F1 ✅                                      |
| 4   | **Editar, rotar y quitar**, línea de estado del vault y manejo de 409 y 503.                                                                                                                                                                               | Ídem 3 y `llm-rotate-key-drawer`                                                                                                                            | F4 ✅                                      |
| 5   | **Modelos por función (global)**, reemplazando la vista por modelo.                                                                                                                                                                                        | `10-llm-models/pages/llm-models-page`, `ui/llm-function-card`                                                                                               | F1 ✅ (F4 ✅ para la regla por credencial) |
| 6   | **IA del curso: claves.**                                                                                                                                                                                                                                  | `features/courses/pages/cohort-settings-page` (o la subruta `settings/ai`), reutilizando los componentes de 3 con un input `scope`                          | F5 ✅                                      |
| 7   | **IA del curso: modelos por función**, con personalizar y volver a la global.                                                                                                                                                                              | Ídem 6, reutilizando `llm-function-card`                                                                                                                    | F6 ✅                                      |
| 8   | **Indicador "N cursos lo personalizan"** en Funciones.                                                                                                                                                                                                     | `10-llm-models`                                                                                                                                             | F6 ✅                                      |

**Reutilización:** las tarjetas de proveedor y de función reciben `scope: 'global' | { courseId }`
y un servicio que arma la URL según el alcance. No hay una copia de los componentes para el curso.

**Tests (Vitest), en cada paso:**

- el servicio arma la URL correcta para cada alcance;
- la key no queda en ningún signal ni estado después de enviarla, y el formulario se limpia;
- los errores 422, 409 y 503 se muestran donde dice §4;
- con teclado se puede completar el alta y la rotación;
- el guard bloquea a un docente de otro curso.

## 6. Referencia visual

La maqueta HTML que se armó al planificar está fuera del repo, en
`~/dev/vault-api-keys/maqueta-abm-api-keys-llm.html` de quien la generó. Cubre 3.1 y 3.2, pero
**no** 3.3 (IA del curso). Es solo una referencia: la implementación usa los componentes del UI kit.
