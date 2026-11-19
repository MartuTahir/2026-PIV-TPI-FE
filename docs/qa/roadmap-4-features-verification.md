# Verificación E2E — desbloqueo por XP, grupos, rachas y ranking

**Fecha:** 2026-11-13/14
**Entorno:** `https://aulaquest.marketplace-utn.tech` (Gateway público, servicios desplegados)
**Curso sandbox:** `a000c72b-8b38-46e4-8741-208b5e4d84c3` — “Programación IV - FrontEnd (2026-2027)”
**Método:** sesiones reales con 2FA, API y Playwright contra el frontend del worktree proxeado al Gateway. Sin mocks de negocio. Se crearon grupos, roadmaps y reglas `[QA]` y se limpiaron al final. Las consultas a PostgreSQL/Neo4j fueron de solo lectura.

## Versiones

| Capa                | Versión                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| Backend desplegado  | `tpi-roadmap:a9ffaad6ec652e2a8481a4f04d3240040016f8ef`                                                 |
| Frontend desplegado | `105cb36bde8f77424bf0a3934d8846a25bdfa35b`                                                             |
| Backend auditado    | `98f2b97ab75cde8315ab39fc7114bd0b12dae6f5` (`origin/develop`)                                          |
| Frontend auditado   | `6fbf5f22e77d0c74f9163293012a59f992977f66` (`origin/develop`) + fixes en `fix/roadmap-qa-verification` |

La diferencia entre lo desplegado y `origin/develop` se marca en los hallazgos: el E2E real valida lo desplegado; los fixes y tests validan `develop`.

## Resultado ejecutivo

| Funcionalidad                       | Resultado                                        | Evidencia principal                                                                                                                                   |
| ----------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desbloqueo de nodos/unidades por XP | **PASS**                                         | 0 XP: nodo y Unidad 2 bloqueados con `missing_xp=100`. Intento real aprobado con 100 XP: nodo y Unidad 2 pasan a `enabled`.                           |
| Filtro de roadmaps/nodos por grupos | **PASS**                                         | QA-A ve el roadmap principal; QA-B ve “QA Roadmap B”. `400 group.selection-required` con `available_groups`. Avance por comisión y filtro de ranking. |
| Rachas                              | **PASS (Roadmap) / PARTIAL (Motor)**             | HUD “1 día”, “Racha actual / Mejor racha 1 día”. El bloque de racha del Motor no se muestra porque sus ajustes están deshabilitados.                  |
| Ranking                             | **PASS (tabla y grupos) / PARTIAL (3D y zonas)** | Alumno y staff, filtro por comisión, ranking de grupos, ajustes y preview. Menos de 10 inscriptos: sin P90/P10, comportamiento correcto.              |

### Cadena de XP verificada

1. Regla `min_xp=100` en el nodo `5794b1b3…` y en la unidad `2efeb586…`.
2. Con 0 XP, `GET /progress` devolvió `prerequisite_pending` / `unit_prerequisite_pending` con `missing_xp=100`; la UI mostró los bloqueos.
3. Intento teórico real `8ba5c6c7…` sobre el desafío publicado `9653b5c7…`: 4/4 respuestas objetivas correctas.
4. La respuesta abierta se corrigió como profesor: 20/20; evaluación teórica `FINAL`, nota `100.00`.
5. Motor: `attempt.status=COMPLETED`, `experience=100`.
6. Roadmap: `xp_movement.xp=100`, `status=APPROVED`; `student_course.total_xp=100`.
7. `GET /progress` con 100 XP: nodo `5794b1b3…` y Unidad 2 `enabled`. El nodo de recuperación sigue bloqueado con `lives_available`, que es su política esperada.

El único desvío fue el flujo de inicio del desafío teórico: el 404 de elegibilidad del servicio teórico (F-04) rompía la confirmación de entrada. El intento se creó con el mismo endpoint del Motor que usa la UI (`POST /engine-challenge/challenges/{id}/intentos`) y el resto del flujo se hizo en la pantalla real del intento.

## Hallazgos

### F-01 — El ranking del alumno identificaba a los compañeros (alto, corregido)

La pantalla decía “tus compañeros aparecen con un nombre anónimo”, pero `alumno1` veía “Alumno2 Tpi”. El mapper identificaba cualquier fila con `student_id` cuando `visibility` estaba presente, en vez de identificar solo la fila propia (RF-RNK-03).

- Evidencia API: ranking del alumno con `visibility=COMPACT`, dos filas con `student_id` y perfil.
- Fix: `ranking-mapper.ts` usa `toRow(row, own)` para toda la lista; se quitó el atajo de `ranking-page.component.ts`.
- Tests: 29 casos del mapper pasan, incluidos COMPACT y FULL.
- Verificación UI posterior: el compañero aparece como “Widget veloz”; la fila propia sigue identificada.
- Decisión (RF-RNK-03): los compañeros nunca muestran nombre ni avatar. Se retiró la opción “Nombre y avatar” de los ajustes del ranking y el texto de la sección lo aclara; COMPACT/FULL sigue decidiendo cuántas filas ve el alumno, no la identidad.

### F-02 — Claves i18n crudas en la fila oculta del ranking (medio, corregido)

La fila reservada para datos ocultos mostraba `ranking.page.hidden.student` y `ranking.page.hidden.data` en la pantalla del alumno y en la preview del profesor.

- Fix: se agregaron las claves en `es.json`, `en.json` y `pt.json`.
- Verificación: la fila muestra “Estudiante oculto / Datos ocultos”; `check:i18n-keys` no reporta faltantes nuevas (queda una clave ajena, de `course-calibration`).

### F-03 — La pantalla General ocultaba el XP que faltaba (medio, corregido)

El nodo con regla pura de XP mostraba “Te falta completar un nodo previo”; el backend sí enviaba `missing_xp=100`. El detalle de la fila ignoraba `missing.missingXp`.

- Fix: `section-resources-container.component.ts` muestra `unitNodeList.missingXp` cuando el bloqueo es solo por XP.
- Tests: el spec del componente pasa (167 casos junto con el de ranking).

### F-04 — Elegibilidad teórica 404 bloqueaba la confirmación de entrada (alto, frontend corregido; ruta cross-service pendiente)

El intro del desafío teórico llama a `GET /api/theoretical-challenge/contents/by-challenge/{id}/eligibility`; el servicio desplegado responde **404 ROUTE_NOT_FOUND**. La primera corrida mostró “Empezar desafío” deshabilitado. La re-verificación aislada con intercepts (404 real vs 200 simulado) precisó el mecanismo: el botón quedaba habilitado, pero el modal “¿Entrás al desafío?” no abría con 404, así que nunca salía el `POST /intentos`.

- Causa: `notEnabled()` leía `eligibility.value()` sobre un recurso en error y el flujo de `ChallengeAttemptService.open()` se cortaba antes de dejar la confirmación pendiente. La lectura fallida se estaba tratando como bloqueo, aunque el comentario del componente decía lo contrario.
- Fix frontend: `ChallengeAudienceService.getEligibility` captura el error y devuelve `{ eligible: true, reason: null }`; el gate del Motor sigue siendo la autoridad y responde al crear el intento. `notEnabled()` usa `hasValue()` para no leer un recurso errorado.
- Verificación en vivo con el fix: con 404 y con 200 el modal abre y al confirmar sale `POST /intentos` (`{course_id, node_id, attempt_type: NORMAL}`), interceptado para no crear intentos. Tests: `challenge-audience.service.spec.ts` 8/8 y `challenge-intro-page.component.spec.ts` 181/181.
- Pendiente cross-service: desplegar la ruta de elegibilidad en el servicio teórico. El frontend ya degrada sin bloquear, pero la audiencia del desafío no se puede pre-chequear hasta que la ruta exista.

### F-05 — Nodos con desafíos DRAFT mostrados como disponibles (medio, deploy)

Los nodos “Fundamentos de Angular y Reactividad” (`c9ca617f…`) y “Gestión reactiva…” (`83048fcc…`) apuntan a desafíos **DRAFT**. Roadmap los muestra disponibles; el Motor responde 404 al abrir el intro.

- El backend desplegado (`a9ffaad6`) es anterior al fix `4721b78f` de `develop`, que crea los nodos nuevos como no disponibles cuando el desafío es borrador.
- Los nodos existentes siguen stale: hace falta desplegar y/o reconciliar los datos.

### F-06 — 409 de materiales del agente LLM en la pantalla General (bajo, ajeno)

`GET /api/llm/courses/{id}/agent/chat/materials` responde 409 en la pantalla General. Es una función de IA, no una de las cuatro features; queda como error de consola visible.

### F-07 — 401 de refresh al reutilizar cookies exportadas (bajo, harness)

Al reutilizar cookies creadas por API en varios contextos de navegador aparece `USERS_SESSION_CLOSED` en `POST /users/public/auth/refresh`. Con un login hecho dentro del navegador el intento funcionó. No se reprodujo como defecto de usuario; se trata como limitación del harness de sesiones.

### F-08 — Pantalla de ajustes de ranking sin spec y sin editor de orden (bajo, deuda)

`ranking-settings-page` no tiene spec y solo edita `visibility` (COMPACT/FULL). El orden XP/SCORE vive en el roadmap principal. La preview funciona, pero mostró el mismo leak de F-01 y las claves de F-02.

### F-09 — Filtro de comisión del staff resuelto en el cliente (info)

El staff filtra las filas en el front y renumera localmente; el backend soporta `?group_id`. Con dos alumnos el resultado visible coincidió. Conviene comparar con cohortes grandes, percentiles y promedios antes de cambiar el diseño.

### F-10 — Dos sistemas de racha (info)

Roadmap muestra la racha de `daily_activity` (HUD y “Mi progreso”). El bloque del Motor (`/engine-challenge/courses/{id}/streaks/me`) no se renderiza porque los ajustes de racha del curso están deshabilitados. No es un flag de Roadmap; son dos fuentes distintas.

### F-11 — Desbloqueos de unidad por XP no generan evento (info, deuda backend)

`recordXpUnlocks` registra `node_unlock` para nodos; los desbloqueos de unidad/section se recalculan al leer. El gate y la UI funcionaron, pero no hay evento `NODE_UNLOCKED` para unidades.

### F-12 — Progress no aplica todas las reglas del Gate (info, conocido)

`NodeProgressService` no aplica restricciones de fecha/grupo ni excepciones por alumno como el Gate. No se ejercitó en este E2E; queda documentado.

### F-13 — Documentación de flags desactualizada (bajo)

- `src/app/features/roadmap/README.md:99` declara `app.features.streak.enabled=${STREAK_ENABLED:false}`; el backend eliminó los flags en `414e148d` y la racha de Roadmap se expone siempre.
- `RankingDtos.java:283,328` documenta `available_groups` como vacío “si el flag está apagado”; no existe tal flag.
- `GateReason.java:9` menciona un “flag de comisiones encendido”; las reglas de comisión están siempre activas.

Ninguna de las cuatro features está detrás de un flag de Roadmap; es deuda de documentación, no un toggle funcional.

## Tests y commits

- `ranking-mapper.spec.ts`: 29/29.
- `ranking-page.component.spec.ts` + `section-resources-container.component.spec.ts`: 167/167.
- `check:i18n-keys`: sin faltantes nuevas.
- Pre-commit `check:fast` (eslint, prettier, ui-kit, i18n): OK en los tres commits.
- No se corrió el `verify` completo del frontend ni `mvn verify` del backend por recursos/tiempo.

Commits en `fix/roadmap-qa-verification`:

- `73a42988ae` — `fix(ranking): anonymize every non-self row in the student view`
- `7c03a41784` — `fix(i18n): add the ranking hidden row labels`
- `cfd37036e7` — `fix(courses): show the missing XP on a blocked course node`

El backend no tuvo cambios de código; se auditó `origin/develop` y se ejecutó el flujo contra lo desplegado.

## Límites de la verificación

- Zonas P90/P10 reales: no se probaron con ≥10 inscriptos (el sandbox tenía 2-3). El comportamiento <10 (sin zonas) sí se verificó.
- Racha multi-día: no se fabricaron días históricos; se verificó la racha actual/máxima y la cadena de actividad del día.
- Restricciones de nodo por comisión vía Courses: se verificó el filtro de roadmaps y de ranking por comisión, no una restricción de sección de Courses.
- Podio 3D: se verificó el acceso y la tabla; no se validó visualmente la escena WebGL.
- `SmokeE2ETest`/`FlujoCompletoE2ETest` del backend: no se ejecutaron (habrían requerido otra sesión de alumno y Kafka para el flujo completo); los endpoints relevantes se ejercitaron directo contra el Gateway.
- El informe no incluye credenciales, códigos 2FA ni cookies.

## Limpieza del sandbox

Se eliminaron: reglas `min_xp`, nodo `[QA]`, “QA Roadmap B” (archivado), ajuste de múltiples roadmaps, grupos QA-A/QA-B, membresías e inscripción de `alumno2`. Se restauró la deadline de inscripción y el roadmap principal quedó visible para todos.

Quedan como evidencia append-only: `alumno1` con `total_xp=100`, `max_streak=1`, el intento `8ba5c6c7…`, la evaluación `2ce28ad5…` y el movimiento `xp_movement` de 100 XP. El nodo `[QA]` quedó soft-deleted; el movimiento conserva su `node_id` histórico.
