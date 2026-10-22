# Front del issue tpi-sandbox#576 — Sección de ejecuciones para docentes

Rama: `feature/sandbox-executions-teacher-view` (contra `develop`). **Solo rama local: sin PR hasta la revisión visual de Martín** (lo pide el issue).

## Objetivo

Sección nueva en el área docente con la tabla de ejecuciones del Sandbox: filtros (desafío, estado, rango de fechas), paginación, estados vacío / cargando / error, botón «Volver a corregir» y un resumen de estadísticas.

## Contratos del backend

| Pieza                 | Estado                                 | Contrato                                                                                                                                                                                                                                                                      |
| --------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Re-corrección         | **Real** (PR 574)                      | `POST /api/sandbox/admin/executions/{id}/regrade`, header `Idempotency-Key` obligatorio, `202 {execution_id, status}`. `409` (`SANDBOX_EXECUTION_NOT_REGRADABLE` / `SANDBOX_IDEMPOTENCY_CONFLICT`), `422` sin clave, `429` (`Retry-After`), `403`, `404`.                     |
| Estadísticas          | **Real** (PR 579)                      | `GET /api/sandbox/grading/challenges/statistics?tests_repo&tests_path` → `total_submissions`, `graded_submissions`, `approved_submissions`, `approval_rate` (null sin corregidos), `average_score`, `results_scanned`, `results_window`, `most_failed_tests[]`.               |
| Listado para docentes | **Provisorio** (issue #575, no existe) | `GET /api/sandbox/admin/executions` con `challenge_id` (obligatorio), `status`, `from`, `to`, `attempt_id`, paginado, fecha descendente. Por fila: id, attempt_id, desafío, estado, `queued_at`/`finished_at`, causa del error, `regrade_count`, re-ejecutable. Sin dry-runs. |
| Lista de desafíos     | Existente                              | `GET /engine-challenge/challenges` vía `ChallengesService.getOwnChallenges` (sin endpoint nuevo).                                                                                                                                                                             |

Estados de ejecución (fuente: `ExecutionStatus.java` del Sandbox): `QUEUED`, `RUNNING`, `COMPLETED`, `TIMEOUT`, `MEMORY_LIMIT`, `INTERNAL_ERROR`.

## Decisiones

1. **Un puerto, dos adaptadores.** `SandboxExecutionsPort` (`list`, `regrade`, `statistics`). `HttpSandboxExecutionsAdapter` habla con el backend (regrade y estadísticas son reales; el listado es el contrato propuesto en #575). `InMemorySandboxExecutionsAdapter` simula las tres operaciones de forma coherente (un regrade deja la fila en `QUEUED`). El cambio al adaptador real es **una sola línea** en `sandbox-executions.providers.ts`.
2. **Hoy se enlaza el adaptador en memoria**, porque el listado no existe. La pantalla avisa con un `GenericCallout` que los datos son de ejemplo (`port.isSimulated`), para que nadie lea cifras inventadas como reales.
3. **El modelo vive en `core/models/`** (`sandbox-execution.model.ts`), como pidió la tarea. Solo los campos que el issue nombra; nada inventado. El docente ve **intento** (no alumno): el issue no define un campo de alumno.
4. **Estadísticas por desafío.** El endpoint real se indexa por `tests_repo` + `tests_path`, no por id de desafío. Se obtienen del `repositoryUrl` del desafío práctico (endpoint existente `/practical-challenge/challenges/{id}`) con `buildTestsScope`. Si el desafío no tiene repositorio, el resumen explica que no hay estadísticas disponibles.
5. **Permiso nuevo** `reviewSandboxExecutions: ['PROFESSOR', 'ADMIN']` (el issue pide docente o admin) y `permissionGuard` en el `canMatch` de la entrada de `app.routes.ts`.
6. **Ruta** `/sandbox-executions`, una sola entrada en `app.routes.ts`. **No se agrega entrada al menú** (`core/layout/navigation`): el issue deja la ubicación definitiva sujeta a prototipo y aprobación de Martín.
7. **Confirmación** con `GenericConfirmModal` (acción no destructiva en datos pero sí global: consume cola; `destructive` no aplica: se puede repetir y no pierde datos). `Idempotency-Key` generada una vez por ejecución y reutilizada en los reintentos de esa misma acción hasta que termine; no se abre el modal si la acción ya corre; el foco vuelve al disparador (o al encabezado de resultados si la fila deja de ser re-ejecutable); resultado anunciado con `LiveAnnouncer` y toast.
8. **Errores por código** sin toast global (`SKIP_ERROR_TOAST`): un solo canal, mensaje en la pantalla.
9. Paginación del servidor, 10 por página, `GenericPagination` centrada. Sin `GenericViewToggle` (colección para comparar, no para explorar: decisión 8 del estándar).

## Fuera de alcance

Filtro por `attempt_id` en la UI (el contrato lo admite; el issue lo marca opcional), estado en la URL, entrada de menú, propiedad del desafío (issue aparte).

## Tareas TDD (RED → GREEN)

- [x] T1: capacidad `reviewSandboxExecutions` + spec de permisos.
- [x] T2: modelo en `core/models` + puerto + adaptador en memoria (spec primero).
- [x] T3: adaptador HTTP (spec con `HttpTestingController`: parámetros, cabecera, mapeo).
- [x] T4: errores de re-corrección por código y `Retry-After` + almacén de claves de idempotencia.
- [x] T5: ámbito de tests del desafío + estadísticas (ventana de `most_failed_tests`).
- [x] T6: componentes `ui/` (filtros, tabla, resumen) y página contenedora con sus specs de DOM.
- [x] T7: i18n es/en, rutas y entrada en `app.routes.ts`.
- [x] T8: chequeos (`ui:review`, `ui:review:pr`, scripts del harness, tests) y reporte.

## Provisorio (`TODO(#575): confirmar contrato`)

Todo lo marcado con ese comentario: nombres de campos del listado, forma de la respuesta paginada, formato de la «causa del error», nombres de los parámetros `from`/`to` (instante o fecha) y el adaptador en memoria como enlace por defecto.

## Desvíos respecto del plan inicial

- **Forma de la página.** El listado usa `SandboxExecutionPage` (`items`, `page`, `size`, `totalElements`, `totalPages`, página base 0), la misma forma que el Sandbox ya devuelve en `GET /executions?attempt_id` (`ExecutionPageResponse`), y no el sobre `PaginatedResponse` de otros servicios. Si #575 usa otro sobre, solo cambia el mapeo en `HttpSandboxExecutionsAdapter`.
- **Textos de la causa del error.** Las frases de `sandboxExecutions.causes.*` interpretan los códigos que el Sandbox reporta (issue 555); falta que el equipo del Sandbox confirme el texto.
- **Sin ayuda contextual (`help-hint`).** Las definiciones las escribe la persona, así que no se agregó ninguna.
- **Sin entrada de menú.** La ruta `/sandbox-executions` existe y está protegida, pero no se enlaza desde la navegación hasta que el prototipo y Martín confirmen la ubicación.
- **Hallazgo de ui-review sin resolver.** `UI-058` marca `[title]` de `app-error-state`: es una entrada del componente compartido, no el atributo nativo `title`.
