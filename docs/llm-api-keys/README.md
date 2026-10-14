# API keys de LLM y modelos por función: global y por curso

Spec del front para administrar las API keys de los proveedores de IA y elegir qué modelo usa cada
función, tanto para toda la plataforma como para un curso.

- **Back (fuente de verdad del comportamiento):** repo `tpi-llm`.
  - Decisión: `docs/00-gobierno-y-evolucion/adr/ADR-027-api-keys-en-vault-y-configuracion-por-curso.md`.
  - Diseño (endpoints, errores, reglas): `docs/02-arquitectura-y-plataforma/14-api-keys-vault-y-modelos-por-curso.md`.
  - Plan del back por fases (F1…F8): `docs/06-operacion-calidad-y-pruebas/04-estado-de-implementacion/ep-02/plan-api-keys-vault-y-por-curso.md`.
- **Estado:** plan (2026-10-14). Cada paso del front se puede empezar cuando la fase del back de la
  que depende esté en `develop` (columna "Depende de"). Antes de eso se trabaja contra el `mock-server`.

## 1. Qué cambia y por qué

| Hoy | Después |
|---|---|
| `09-llm-providers` y `10-llm-models` llaman a `/api/backoffice/llm/**`. El Gateway manda eso a `backoffice-service`, que **no está desplegado** (responde 503). | Llaman a `llm-service` por el Gateway: `/api/llm/admin/**` y `/api/llm/model-assignments/**`. |
| La credencial se puede crear y borrar, pero no editar ni rotar. | Editar (nombre y URL) y **rotar la clave** sin perder los modelos, las asignaciones ni la calibración. |
| Una tabla de credenciales. | Una **tarjeta por proveedor**, con los modelos que usan esa clave adentro (3 como máximo). |
| Modelos agrupados por modelo. | **Modelos por función:** Tutor (principal y 2 respaldos), Moderador, Evaluador y Embeddings. |
| Todo es global. | Lo global lo maneja ADMIN en el Backoffice. Cada curso puede **cargar sus propias keys** y **reemplazar el modelo de cada función**. Lo hace el docente del curso, en la configuración del curso. |

La key se manda una sola vez y nunca vuelve al front: las respuestas traen solo la máscara
(`gsk_…a91f`). El back la guarda en el Vault de la plataforma.

## 2. Llamadas HTTP

Todas van por `HttpGenericService` (base `environment.apiUrl` = `/api`), sin URLs absolutas
(AGENTS.md, FORBIDDEN #1). El Gateway valida el JWT del usuario y llm-service controla el rol: ADMIN
para lo global y docente del curso o ADMIN para lo del curso. No hace falta ningún header extra.

### 2.1 Global (Backoffice, ADMIN)

| Acción en pantalla | Llamada | En el back |
|---|---|---|
| Protocolos instalados y campos del formulario | `GET /llm/admin/providers` | existe |
| Listar proveedores configurados | `GET /llm/admin/provider-credentials` | existe; suma `usage`, `secretVersion`, `rotatedAt` (F4) |
| Agregar proveedor | `POST /llm/admin/provider-credentials` | existe |
| Editar nombre o URL | `PATCH /llm/admin/provider-credentials/{id}` | F4 |
| Rotar clave | `PUT /llm/admin/provider-credentials/{id}/secret` + header `Idempotency-Key` | F4 |
| Quitar proveedor | `DELETE /llm/admin/provider-credentials/{id}` | existe; 409 si está en uso (F4) |
| Descubrir y probar modelos | `POST /llm/admin/provider-credentials/{id}/discover-models` · `/test-model` | existe |
| Agregar modelo al proveedor | `POST /llm/admin/provider-credentials/{id}/deployments` | existe |
| Quitar modelo | `DELETE /llm/admin/model-deployments/{id}` | F4 |
| Estado del vault (línea de estado) | `GET /llm/admin/secret-store/status` | F4 |
| Modelo de cada función | `GET/PUT /llm/model-assignments/{function}` y `/{function}/candidates` | existe |
| "N cursos lo personalizan" | `GET /llm/admin/course-model-overrides?function=` | F6 |

### 2.2 Curso (configuración del curso, docente del curso o ADMIN)

`{courseId}` es el `cohortId` de la ruta `/courses/:cohortId`.

| Acción en pantalla | Llamada | En el back |
|---|---|---|
| Keys propias del curso | `GET/POST /llm/courses/{courseId}/provider-credentials` | F5 |
| Editar, rotar o quitar | `PATCH …/{id}`, `PUT …/{id}/secret`, `DELETE …/{id}` | F5 |
| Descubrir, probar y agregar modelos | `POST …/{id}/discover-models` · `/test-model` · `/deployments` | F5 |
| Modelos disponibles para el curso | `GET /llm/courses/{courseId}/model-deployments`: los globales habilitados y los del curso, con `scope` | existe; suma los del curso (F5) |
| Qué usa hoy cada función | `GET /llm/courses/{courseId}/model-assignments`: cada función con `source: GLOBAL \| COURSE` | F6 |
| Personalizar una función | `PUT /llm/courses/{courseId}/model-assignments/{function}` | F6 |
| Volver a la configuración global | `DELETE /llm/courses/{courseId}/model-assignments/{function}` | F6 |

## 3. Pantallas

### 3.1 Backoffice → IA → Proveedores LLM (`/admin/llm/providers`, ADMIN)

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
  Modelos LLM".
- Aviso fijo: "Configuración global. Cada curso puede usar sus propias claves desde su configuración."

### 3.2 Backoffice → IA → Modelos LLM (`/admin/llm/models`, ADMIN)

- **Una tarjeta por función:**
  - **Tutor:** principal y hasta 2 respaldos. Si dos de ellos son del mismo proveedor configurado, no se puede guardar.
  - **Moderador:** un solo modelo.
  - **Evaluador:** el modelo actual y la fecha de calibración. Si se elige otro, queda como candidato hasta calibrarlo, y la pantalla tiene que mostrarlo así.
  - **Embeddings:** solo ofrece modelos de embeddings y avisa que cambiarlo reindexa el material.
- Los selectores agrupan los modelos por proveedor. Cada tarjeta tiene Probar, "Sin guardar",
  Descartar y Guardar.
- Cada tarjeta muestra "N cursos lo personalizan", con el detalle de cuáles.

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

## 4. Errores que la UI tiene que contemplar

| HTTP | Cuándo | Qué muestra el front |
|---|---|---|
| 422 `credential-invalid` | El proveedor rechazó la clave | Error en el campo de la clave. No se guarda nada. |
| 409 `credential-duplicated` | Nombre o URL repetidos en el mismo alcance | Error en el campo correspondiente |
| 409 `credential-in-use` | Quitar un proveedor o un modelo que se está usando | Lista de funciones o cursos, y un enlace para cambiarlos |
| 422 `deployment-out-of-scope` / `tutor-backups-same-credential` | Selección inválida | Error junto al selector |
| 503 `secret-store-unavailable` | Vault caído en un alta o una rotación | Aviso general y acciones bloqueadas hasta que vuelva |
| 403 | No es ADMIN, o no es docente del curso | Página de acceso denegado que ya existe |

Los mensajes que ve el usuario van en español y por i18n (`TPipe`/`I18nPort`). El detalle técnico
(`type` y `requestId`) no se muestra, se loguea.

## 5. Paso a paso

Cada paso es un PR desde `develop` (rama `feature/…` en inglés). Antes de tocar cualquier template,
leer [`docs/design/SKILL.md`](../design/SKILL.md): componentes `Generic*` de `@2026-p4-fe/ui`,
WCAG 2.2 AA y teclado. Verificar con `npm run verify`.

| # | Qué | Archivos principales | Depende de (back) |
|---|---|---|---|
| 1 | **Rutas nuevas.** Cambiar los endpoints a `/llm/admin/**` y `/llm/model-assignments/**`. Ajustar los DTO a la respuesta real de llm-service (`snake_case`: `provider_key`, `display_name`). | `09-llm-providers/data-access/llm-providers.service.ts`, `llm-provider.models.ts`, `10-llm-models/data-access/llm-models.service.ts`, `llm-model.models.ts` | F1 |
| 2 | **Mock.** Rutas `/api/llm/admin/provider-credentials/**`, `/model-assignments/**` y `/courses/:id/**` con un único juego de datos coherente, igual que el consumo de IA. | `mock-server/` (nuevo `llm-keys-api.mjs`), `PROXY.md` | — |
| 3 | **Tarjetas por proveedor**, alta en dos pasos con presets, y modelos dentro de la tarjeta. | `09-llm-providers/pages/…`, `ui/` nuevos: `llm-provider-card`, `llm-add-provider-drawer`, `data-access/llm-provider-presets.ts` | F1 |
| 4 | **Editar, rotar y quitar**, línea de estado del vault y manejo de 409 y 503. | Ídem 3 y `llm-rotate-key-drawer` | F4 |
| 5 | **Modelos por función (global)**, reemplazando la vista por modelo. | `10-llm-models/pages/llm-models-page`, `ui/llm-function-card` | F1 (F4 para la regla por credencial) |
| 6 | **IA del curso: claves.** | `features/courses/pages/cohort-settings-page` (o la subruta `settings/ai`), reutilizando los componentes de 3 con un input `scope` | F5 |
| 7 | **IA del curso: modelos por función**, con personalizar y volver a la global. | Ídem 6, reutilizando `llm-function-card` | F6 |
| 8 | **Indicador "N cursos lo personalizan"** en Modelos LLM. | `10-llm-models` | F6 |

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
