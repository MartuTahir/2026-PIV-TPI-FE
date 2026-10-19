# 03. Paginación

Auditoría de estandarización de UI sobre cómo se pagina cada listado. Complementa el mapa de pantallas [`00-screen-map.md`](./00-screen-map.md) y aplica las reglas de [`docs/skills/list-views/SKILL.md`](../../skills/list-views/SKILL.md) §2 y de `AGENTS.md:92`.

- Base analizada: worktree `wt-ui-audit` (`develop`, commit `aa5f9614f`). `@2026-p4-fe/ui` `^0.10.0` (`package.json:38`). Inputs, valores por defecto y API verificados en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` y en el bundle `fesm2022` de la versión 0.10.0.
- Análisis estático (grep y lectura) de `src/app/features/**` y `src/app/core/layout/**`. No se ejecutó la app ni los tests.
- Todas las rutas son relativas a la raíz del repo.

## 0. Qué ofrece el kit (0.10.0)

| Pieza | API verificada | Valores por defecto (bundle) |
| --- | --- | --- |
| `GenericPagination` (`generic-pagination`) | `page` model (base 0), `total` requerido, `pageSize` model, `pageSizeOptions`, `noun`, `showingLabel`, `ofLabel`, `summaryText`, `pageSizeLabel`, `navLabel`, `previousLabel`, `nextLabel`, `pageLabel`; salidas `pageChange`, `pageSizeChange` (`2026-p4-fe-ui.d.ts:2980-3016`) | `page=0`, `pageSize=10`, `pageSizeOptions=[]` (oculta el select), `noun='registros'`, etiquetas fijas en español (`'Mostrando'`, `'de'`, `'Por página:'`, `'Paginación de'`, `'Página anterior'`, `'Página siguiente'`, `'Página'`). `current` se recorta a la última página y `setPageSize` vuelve a la página 0. No se oculta solo con una página. |
| `paginationSlots(page, pages)` | función exportada (`2026-p4-fe-ui.d.ts:2978`) | Primera, última y actual ±1 visibles; el resto colapsa en `gap`. |
| Paginador interno de `GenericTable` | input `pageSize` ("10 like `generic-pagination`", `2026-p4-fe-ui.d.ts:611-612`); `page` es un `WritableSignal` público, `go(page)`, `pageCount`, `currentPage` (`2026-p4-fe-ui.d.ts:684`, `728-731`, `774`) | `pageSize=10`, página base 1. Cuando `pageCount() > 1` la tabla dibuja su propio `<generic-pagination noun="filas">` sin exponer etiquetas, `page` como input ni `pageChange`. |
| `GenericFitPage` (`[genericFitPage]`) | `itemWidth`, `itemHeight` requeridos, `gap`, `footerHeight`, `maxColumns`; salida `capacityChange: GenericPageCapacity` (`2026-p4-fe-ui.d.ts:3019-3049`) | Mide el área y devuelve `{columns, rows, pageSize}`. "The consumer retains ownership of pagination and data loading". **No se usa en ningún archivo del repo.** |

Contrato de backend del proyecto: `PaginatedResponse<T>` + `PaginationMeta` (`src/app/core/models/api-response.model.ts:15-32`). Lo importan solo 6 archivos de features (`challenges/data-access/my-attempts.models.ts`, `courses/data-access/{cohort-participant.models,professor-assignment.models,roster.facade,roster.models,section.models}.ts`), siempre como destino de un mapeo desde la forma Spring (`content`, `totalElements`, `totalPages`). Hay **36 interfaces de página locales** distintas (por ejemplo `src/app/features/admin/slices/09-llm-providers/data-access/llm-providers.service.ts:27`, `src/app/features/course-calibration/data-access/calibration.models.ts:71`, `src/app/features/challenges/types/challenge-marketplace.ts:25`, `src/app/core/models/auth.model.ts:161`).

## 1. Resumen

- **6 mecanismos de UI distintos** para resolver "ver una lista larga":
  1. `GenericPagination` explícito: **35 instancias en 34 archivos** (el más común).
  2. Paginador interno de `GenericTable` usado como paginador real (cliente, sin traducir): **23 instancias**.
  3. Botones anterior/siguiente propios: **5** (`cohort-invitations-page`, `governance-alerts-page`, `report-results`, `bank-pager`, `economy-inventory`).
  4. "Cargar más": **2** (`notification-bell`, `evidence-timeline`).
  5. Scroll infinito: **1** (`evidence-timeline`, con `cdk-virtual-scroll` y precarga).
  6. Sin paginar (la tabla desactiva su paginador con `pageSize = rows().length` sobre listas no acotadas): **10 tablas**.
- **9 tamaños de página distintos** solo entre los 35 `GenericPagination`: 5 (4 usos), 6 (1, más 6/8 en `llm-providers`), 8 (6), **10 (10, el más común)**, 12 (3), 20 (6), 50 (2), 100 (1) y "lo que entra en pantalla" medido a mano (2).
- **Servidor vs cliente** (sobre los 35): 24 paginan en el servidor, 11 recortan en el cliente con `slice`.
- **Página en la URL**: solo 3 pantallas, con **2 convenciones**: base 1 (`/admin/users`, `/notifications`) y base 0 más `size` (`/attempts`).
- **Etiquetas**: 17 instancias traducen todo, 5 a medias y 13 dejan las etiquetas en el español por defecto del kit (incluido el nombre accesible de la navegación). Solo 4 usan las claves compartidas `common.pagination.*`, que ya existen (`src/assets/i18n/es.json:13174`, `src/assets/i18n/en.json:13155`); el resto duplica claves por feature.
- **Visibilidad con una sola página**: 25 instancias ocultan el pager con un `@if` (6 condiciones distintas) y 10 lo muestran siempre.
- **Estándar propuesto**: `GenericPagination` + paginación en el servidor, `pageSize` 10 en vista lista y 12 en vista tarjetas, `pageSizeOptions=[]` por defecto (`[10, 20, 50]` / `[12, 24, 48]` donde el usuario lo necesite), página en la URL en base 1 (`?page=2`), vuelta a la página 0 al cambiar filtros, total siempre visible y oculto si cabe en una página. **Motivo**: es el mecanismo y el tamaño más usados, coinciden con el valor por defecto del kit (`pageSize=10`) y con `list-views` §2 (`docs/skills/list-views/SKILL.md:75-79`), y la URL en base 1 ya es la convención de 2 de las 3 pantallas que la usan. Las pantallas diseñadas para "no hacer scroll" (`AGENTS.md:92`, catálogo, pedidos) deberían medir con `GenericFitPage` del kit en vez de fijar 6/8 o reimplementar un `ResizeObserver`.
- **3 desvíos principales**: (1) 23 tablas paginan con el paginador interno de `GenericTable`, que no se puede traducir ni controlar (y 2 pantallas tocan su estado interno); (2) 13 `GenericPagination` dejan las etiquetas por defecto en español y la UI en inglés las muestra así; (3) 5 paginadores propios de anterior/siguiente, 2 con texto en español sin `t` (`governance-alerts-page`, `report-results`).

## 2. Matriz por pantalla

Leyenda:
- **Mecanismo**: `GP` = `GenericPagination`; `GT` = paginador interno de `GenericTable`; `propio` = botones anterior/siguiente propios; `cargar más`; `scroll infinito`; `sin paginar`.
- **Server/cliente**: `server` = el request lleva `page`/`size`; `cliente` = trae una lista y la recorta con `slice` (o lo hace `GenericTable`).
- **En URL**: si página/tamaño viajan como `queryParams`.
- **Reset con filtros**: si al cambiar filtro/búsqueda vuelve a la página 0; `n/a` si la pantalla no tiene filtros.
- **Muestra total**: si se ve "Mostrando X–Y de N" o equivalente.
- **Página vacía**: qué pasa si la página actual queda fuera de rango (por ejemplo tras borrar el último elemento). El kit siempre recorta el número que dibuja (`current = min(page, pages-1)`), así que "sin manejo" significa que la lista puede quedar vacía mientras el pager marca otra página.
- **Desvío del estándar**: respecto de la propuesta de la sección 4.

### 2.1 Cursos y comisiones (`courses`, `course-calibration`)

| Pantalla | Mecanismo | Page size | Server/cliente | En URL | Reset con filtros | Muestra total | Página vacía | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/courses` (docente/gestor) | GP | 10 | server | no | sí (pestaña, `cohort.facade.ts:137`) | sí | sin manejo | búsqueda y orden filtran solo la página actual (`course-list-page.component.ts:571-581`); etiquetas por defecto (solo `noun`) | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:275` |
| `/courses` (alumno) | GP | 100 (`STUDENT_COHORTS_PAGE_SIZE`) | server, 1 página de 100 + filtro cliente | no | sí | sí | sin manejo | trae "todo" en una página de 100 y filtra en cliente (`course-list-page.component.ts:65`, `:542`) | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:542` |
| `/courses/:cohortId/participants` | GP (en `cohort-participants-table`) | 10 | cliente sobre `page=0&size=100` | no | sí (`cohort-participants-page.component.ts:695-744`) | no (sin `noun` ni etiquetas; resumen "registros") | sin manejo | trae solo los primeros 100 (`cohort-participants.service.ts:36-37`) y recorta; ninguna etiqueta enlazada | `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:268` |
| `/courses/:cohortId/roster` | GP | 10 (`ROSTER_DEFAULT_PAGE_SIZE`) | server | no | sí (`roster.facade.ts:88`, `:98`) | sí | sin manejo | etiquetas por defecto | `src/app/features/courses/pages/cohort-roster-page/cohort-roster-page.component.ts:167` |
| `/courses/:cohortId/sections` | GP | 50 (`SECTIONS_PAGE_SIZE`) | server | no | sí (`:383`) | sí | vuelve una página al borrar la última (`:553`) | tamaño 50; etiquetas por defecto | `src/app/features/courses/pages/cohort-sections-page/cohort-sections-page.component.ts:186` |
| `/courses/:cohortId/groups` (miembros) | GP (en `cohort-group-members-manager`) | 100 (`PARTICIPANTS_PAGE_SIZE`) | server | no | sí (`cohort-groups-page.component.ts:489`, `:597`) | sí | sin manejo | tamaño 100; etiquetas por defecto | `src/app/features/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:154` |
| `/courses/:cohortId/invitations` | propio (`.pagination-bar`) | 20 | server | no | sí (`cohort-invitations-page.component.ts:239-252`) | sí (`pagination.info`) | botones deshabilitados, sin recorte | paginador propio prohibido por `list-views` §2 | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:191` |
| `/courses/:cohortId/settings/ai` | GP (reusa `llm-providers-panel`) | 6 tarjetas / 8 lista | cliente | no | n/a (recalcula al cambiar vista) | sí | recorta (`llm-providers-panel.component.ts:150-156`) | tamaños 6/8 fijos (regla backoffice) | `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:89` |
| `/courses/:cohortId/settings/calibration/history` | GP (+ `GT` inerte de 20) | 20 | server | no | **no**: el filtro de estado se aplica solo a la página en pantalla (`calibration-history-page.component.ts:37`, `:96`) | sí | sin manejo | filtro local sobre página del servidor; pager siempre visible | `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:90` |
| `/courses/:cohortId/settings/calibration/presets` | GP | 10 (`PRESET_PAGE_SIZE`) | server | no | sí (`presets-page.component.ts:118`) | sí | sin manejo | pager siempre visible; reusa claves de `history` | `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:116` |
| Calibración: asignaciones, corrida, versiones (tabs y modal de importación) | GT por defecto | 10 (default) | cliente | no | n/a | sí, en español ("filas") | recorta (kit) | paginador interno sin traducir | `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:53`, `:96`; `calibration-run-page.component.html:111`; `calibration-runs-tab.component.html:282`; `golden-set-versions-tab.component.html:34`; `rubric-versions-tab.component.html:50`; `golden-set-import-modal.component.html:72` |
| Parámetros de comisión, staff, asignar docente (modal) | GT | 8 / 10 / 6 | cliente | no | n/a | sí, en español | recorta (kit) | paginador interno sin traducir | `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:101`; `cohort-staff-list.component.ts:59`; `professor-assignment-modal.component.ts:81` |
| `/courses/:cohortId/attendance/history` y toma manual | sin paginar | todas las filas | cliente | no | n/a | no | n/a | listas de alumnos/fechas sin tope | `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:160`, `:238`; `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:86`, `:328` |

### 2.2 Desafíos e intentos (`challenges`)

| Pantalla | Mecanismo | Page size | Server/cliente | En URL | Reset con filtros | Muestra total | Página vacía | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/challenges` (catálogo docente) | GP | 5 (`CATALOG_PAGE_SIZE`) | server; con búsqueda trae todas las páginas y pagina en cliente (`challenges.service.ts:59-151`) | no | sí | sí | vuelve a la última (`challenge-list-page.component.ts:302-311`) | tamaño 5; dos modos de paginar en una pantalla | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:291` |
| `/challenges/library` | GP | 8 | server | no | sí (`linkedSignal`, `challenge-library-page.component.ts:91`) | sí | sin manejo | tamaño 8 | `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:161` |
| `/challenges/marketplace` | GP | 12 (`MARKETPLACE_PAGE_SIZE`) | server | no | sí (`:327-344`) | sí | sin manejo | - | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:255` |
| `/challenges/:challengeId/attempts` (y 2 alias) | GP | 5 | cliente (endpoint sin `page`) | solo `courseId` | sí (`:443-459`) | sí | **inconsistente**: los datos vuelven a la página 0 (`challenge-student-attempts-page.component.ts:316-318`) mientras el pager marca la última | tamaño 5; cliente | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:229` |
| `/attempts` | GP con select | 12, opciones `[10, 12, 20]` | server | **sí, base 0** + `size` (`my-attempts-page.component.ts:109-110`, `:265`, `:274`) | sí (`page: null`, `:243`) | sí | estado `outOfRange` (`:128`) | URL en base 0 | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:189` |
| `/challenges/theoretical/quizzes` | GP | 20 | server | no | n/a | no (sin `showingLabel`/`ofLabel` traducidos; resumen por defecto) | sin manejo | etiquetas parciales | `src/app/features/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:105` |
| `/challenges/theoretical/authoring/:id` (banco en el compositor) | GP | 5 (`BANK_PAGE_SIZE`) | server | no | sí (`compose-quiz-page.component.ts:668-681`) | sí | sin manejo | tamaño 5 | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:133` |
| `/challenges/theoretical/bank` | propio (`app-bank-pager`) + `GT` inerte de 50 | 8 (`BANK_LIST_PAGE_SIZE`) | server | no | sí (`theory-bank.service.ts:116-152`) | no (solo "página X de Y") | vuelve a la última (`theory-bank-page.component.ts:458-463`) | componente propio que duplica `GenericPagination` | `src/app/features/challenges/theoretical-challenges/ui/bank-pager/bank-pager.component.ts:12`; uso en `theory-bank-page.component.ts:238` |
| `/challenges/practical/attempts/:intentoId/evidence` | scroll infinito + cargar más | 100 (`EVIDENCE_DEFAULT_LIMIT`) | server por cursor | no | no aplica (consulta nueva por filtro) | no | n/a | caso justificado (línea de tiempo virtualizada) | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:441`, `:580`, `:2121`; `evidence-panel.service.ts:32` |
| `/challenges/:challengeId/tracking` | GT | 20 | cliente | no | n/a | sí, en español | recorta (kit) | paginador interno sin traducir | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:105` |
| Tabla de quizzes, historial de versiones | GT por defecto / sin paginar | 10 / todas | cliente | no | n/a | GT: sí, en español | - | paginador interno; versiones sin tope | `src/app/features/challenges/theoretical-challenges/ui/quiz-list-table/quiz-list-table.component.ts:72`; `src/app/features/challenges/ui/challenge-history-table/challenge-history-table.component.ts:32`, `:77` |

### 2.3 Economía y marketplace (`accounting`, `marketplace`)

| Pantalla | Mecanismo | Page size | Server/cliente | En URL | Reset con filtros | Muestra total | Página vacía | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/accounting` (movimientos) | GP con select | 20, opciones `[10, 20, 50]` | cliente sobre ventanas de 100 (`accounting-page.component.ts:60`, `:214`) | no | sí (`linkedSignal`, `wallet-movements.component.ts:166-169`) | sí | vuelve a 0 | cliente; opciones propias | `src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:198` |
| `/accounting/inventory` | propio compacto por grupo | 10 (`POOL_PAGE_SIZE`) | cliente | no | sí (`economy-inventory.component.ts:365`) | no | recorta (`:227-228`) | propio; el comentario `ui-review` lo justifica por falta de variante compacta (`economy-inventory.component.html:245`) | `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:243` |
| `/marketplace` y `/marketplace/manage` (lista de comisiones) | GP | 10 | server | no | sí (`linkedSignal` por estado, `catalog-manage-list-page.component.ts:325`) | sí (`summaryText` propio) | sin manejo | en modo alumno filtra ACTIVE en cliente sobre la página (`:343`) | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:204` |
| `/marketplace/manage/:courseId` | GP | 6 | cliente | no | sí (`:432-435`) | sí | recorta (`:438-441`) | tamaño 6; etiquetas por defecto | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:248` |
| `/marketplace/course/:courseId/catalog` | GP | medido con `ResizeObserver` (inicial 6) | cliente | no | sí (`:652-656`) | sí | recorta (`:659-662`) | reimplementa `GenericFitPage` (`catalog-page.component.ts:573`, `:739`) | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:435` |
| `/marketplace/course/:courseId/orders` | GP | medido (respaldo 10) | cliente | no | sí (`:432`, `:437`) | sí | recorta (`:371-373`) | reimplementa `GenericFitPage` (`student-orders-page.component.ts:365-370`, `:420`) | `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:263` |
| `/marketplace/manage/:courseId/sales` | GP (en `sales-offers-table`) | 5 | cliente | no | sí (`sales-summary-page.component.ts:196-203`) | sí | vuelve a 0 | tamaño 5 | `src/app/features/marketplace/ui/sales-offers-table/sales-offers-table.component.ts:43` |
| `/marketplace/manage/:courseId/goals` | GP | 12 | server | no | sí (`:391`) | sí | vuelve a la última (`course-goals-manage-page.component.ts:417-425`) | - | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:269` |
| Aportantes de una meta, fallas de ventas | GT | 50 / 10 | cliente | no | n/a | sí, en español | recorta (kit) | paginador interno sin traducir | `src/app/features/marketplace/ui/goal-contributors-table/goal-contributors-table.component.ts:53`, `:75`; `sales-failures-table.component.ts:19` |

### 2.4 Ranking, roadmap, notificaciones, perfil y legales

| Pantalla | Mecanismo | Page size | Server/cliente | En URL | Reset con filtros | Muestra total | Página vacía | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ranking`, `/ranking/:courseId` | GP | 10 | cliente | solo `group` | sí (`ranking-page.component.ts:331`) | sí | vuelve a 0 al recargar | cliente; pager siempre visible; etiquetas por defecto | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:289` |
| `/roadmap/teacher/progress/:id` | sin paginar | todas | cliente | no | n/a | no | n/a | tabla sin tope | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:149`; `src/app/features/roadmap/ui/group-comparison-table/group-comparison-table.component.ts:35` |
| `/notifications` | GP | 20 | server | **sí, base 1** (`notification-filters.ts:123-124`, `:142`) | sí (`notifications-page.component.ts:130-134`) | sí | sin manejo | - | `src/app/features/notifications/pages/notifications-page/notifications-page.component.html:95` |
| Campana de notificaciones (topbar, `core/layout`) | cargar más | 20 (`PANEL_PAGE_SIZE`) | server | no | sí (`notification-bell.component.ts:147`) | no | n/a | caso aceptable en un panel flotante; contradice la letra de `list-views` §2 | `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:107`; montada en `src/app/core/layout/topbar/topbar.component.html` |
| `/profile` (historial de accesos) | GP + tamaño por `GenericDropdown` | 10, opciones `[5, 10, 50]` | server | no | n/a (tamaño sí resetea, `:234`) | sí | `lastPage` conserva la página previa (`access-history-panel.component.ts:157`) | selector de tamaño propio en lugar de `pageSizeOptions`; pager siempre visible | `src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts:104` |
| `/profile` (alumnos) | GP + tamaño por `GenericDropdown` | 10, opciones `[10, 25, 50]` | server | no | sí (`profile-students-panel.component.ts:238-248`) | sí | sin manejo | selector propio; opciones distintas a la otra pestaña; etiquetas parciales | `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:150` |
| `/profile` (términos aceptados, historial de términos) | GP | 10 | server | no | n/a | sí | sin manejo | pager siempre visible; etiquetas por defecto | `src/app/features/auth/ui/my-terms-history/my-terms-history.component.html:24`; `src/app/features/auth/ui/terms-history/terms-history.component.html:34` |
| `/profile/sessions` | GT | 20 | cliente | no | n/a | sí, en español | recorta (kit) | paginador interno | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:83` |
| `/profile` (cursos) | GT por defecto | 10 | cliente | no | n/a | sí, en español | recorta (kit) | paginador interno | `src/app/features/profile/ui/profile-courses-panel/profile-courses-panel.component.ts:50` |

### 2.5 Backoffice y gobierno de IA (`admin`, `ia-governance`)

| Pantalla | Mecanismo | Page size | Server/cliente | En URL | Reset con filtros | Muestra total | Página vacía | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/users` | GP | 8 | cliente | **sí, base 1** (`users-list-page.component.ts:282`, `:358`) | sí (`page: null`) | sí, con resumen propio en español sin `t` (`users-list-page.component.html:213-218`) y `summaryText=" "` | recorta (`:284-288`) | cliente; resumen duplicado fuera del kit | `src/app/features/admin/pages/users-list-page/users-list-page.component.html:221` |
| `/admin/whitelist` | GP | 8; búsqueda trae 100 (`SEARCH_POOL_SIZE`) | server; búsqueda en cliente sobre 100 | no | sí (`:245`, `:449`) | sí, resumen propio en español (`whitelist-admin-page.component.html:174-180`) | vuelve una página (`:286-287`) | resumen fuera del kit; búsqueda truncada a 100 | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:182` |
| `/admin/audit` | GP | 8 (`AUDIT_PAGE_SIZE`) | server por `offset`, total a veces desconocido | no | sí (`admin-audit-page.component.ts:173`) | a veces (sin total: `pagerTotal` inventa una página más, `:133-140`) | sin manejo | `summaryText` y `navLabel` literales en español (`admin-audit-page.component.ts:150`, html `:76`) | `src/app/features/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.html:73` |
| `/admin/llm/providers` | GP | 6 tarjetas / 8 lista | cliente | no | n/a | sí | recorta | referencia de `AGENTS.md:92` | `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:89` |
| `/admin/llm/golden-set/governance` (auditoría y borradores) | GP ×2 (+ `GT` inerte) | 20 | server | no | sí (búsqueda arranca en 0, `calibration-governance-page.component.ts:152-163`, `:225-233`) | sí | sin manejo | etiquetas por defecto; pager siempre visible | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:71`, `:126` |
| `/admin/ai-consumption/timeseries` | GP | 8 (`PERIODS_PER_PAGE`) | cliente | no (filtros sí) | sí (`linkedSignal`, `:401-404`) | sí | recorta (`:661`) | - | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.html:93` |
| `/admin/ai-consumption/users` | GP | 50 | server | no | sí (`:419`, `:429`) | sí | sin manejo | tamaño 50; pager siempre visible | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:121` |
| `/admin/ia-governance/alerts` | propio | 10 | server | no | sí (`:423`) | sí | botones deshabilitados | propio, textos en español sin `t` ("Anterior", "Página X de Y", `aria-label="Paginación de alertas"`) | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:156` |
| `/admin/reports/builder` | propio + `GT` inerte | 50 (`DEFAULT_PAGE_SIZE`, `report-builder.models.ts:22`) | server | no | sí (nueva corrida con `page = 0`, `report-builder.models.ts:77-79`) | sí | botones deshabilitados | propio, textos en español sin `t` | `src/app/features/admin/slices/15-report-builder/ui/report-results/report-results.component.html:25` |
| `/admin/parameters` | GT | 8 | cliente | no | sí, escribiendo el `page` interno de la tabla (`parameter-catalog-page.component.ts:136-139`) | sí, en español | recorta (kit) | depende de estado interno del kit | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:47` |
| `/admin/reports/teacher` | GT | 10 (`STUDENT_PAGE_SIZE`) | cliente | no | sí, con `table()?.go(1)` (`teacher-panel-page.component.ts:396`) | sí, en español | recorta (kit) | depende de método interno del kit | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:153` |
| `/admin/ingestion`, `/admin/llm/golden-set/runs`, `/admin/alerts`, `/admin/ai-consumption/providers` | GT | 8 / 6 / 10 / 20 | cliente | no | n/a | sí, en español | recorta (kit) | paginador interno sin traducir | `src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-events-table/ingestion-events-table.component.ts:58`; `13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:63`; `14-alerts/ui/alert-threshold-table/alert-threshold-table.component.html:12`; `17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:117` |
| `/admin/ai-consumption/domains` (tablas) | sin paginar | todas | cliente | no | n/a | no | n/a | sin tope | `src/app/features/admin/slices/17-ai-consumption/ui/domain-cost-share-chart/domain-cost-share-chart.component.ts:61`; `domain-models-table.component.ts:53`; `domains-ranking-table.component.ts:51` |

### 2.6 Inicio y shell (`dashboard`, `core/layout`)

- `core/layout`: el único listado es la campana de notificaciones (fila "cargar más" en 2.4). No hay `GenericPagination` ni paginación propia en `src/app/core/layout/**`.
- `dashboard/ui/recent-courses`: anterior/siguiente de un carrusel horizontal por scroll (`recent-courses.component.ts:46`, `:58`, `:206-207`). No es paginación de datos; queda fuera del estándar.

### 2.7 Cargas de "todas las páginas" sin pager visible

No son pantallas, pero deciden qué ve el usuario. Hay **8 implementaciones distintas** de "pedir todas las páginas":

| Implementación | Tamaño / tope | Archivo:línea |
| --- | --- | --- |
| `paginateAll` (helper genérico, solo lo usa `student-attempts.service`) | 100 por página, sin tope | `src/app/features/challenges/data-access/paginate-all.ts:18-20` |
| `getCatalogResource(loadAll)` | páginas del filtro | `src/app/features/challenges/data-access/challenges.service.ts:59-151` |
| Recuperar página de vuelta en el catálogo | 100 × 10 páginas | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.ts:80-81`, `:634-663` |
| `teaching-options.service` | 100 por página | `src/app/features/challenges/data-access/teaching-options.service.ts:36`, `:103` |
| `attempt-feedback.service` | 48 × 20 páginas | `src/app/features/challenges/practical-review/data-access/attempt-feedback.service.ts:24-26` |
| `admin-course-catalog.service` | 100 por página | `src/app/features/admin/data-access/admin-course-catalog.service.ts:26-30` |
| `market-header-data.service` | 100 por página | `src/app/features/marketplace/data-access/market-header-data.service.ts:41` |
| Inscripciones del ranking | 100 por página | `src/app/features/ranking/data-access/ranking-http/http-ranking.adapter.ts:71`, `:181` |

Y al menos 12 pedidos de **una sola página fija** que se tratan como lista completa (corte silencioso si hay más): `courses.service.ts:320`, `:354` (100), `:391` (50), `:476` (20); `cohort-participants.service.ts:37` (100); `section-restrictions.service.ts:24` (50); `http-roadmap.adapter.ts:597` (50); `chat-panel-data.service.ts:470` y `chat-desk.component.ts:507` (100); `ranking-page.component.ts:71` (100); `question-generator.service.ts:123` (100); `roadmap-section-nodes.component.ts:652` (100). Todas bajo `src/app/features/`.

## 3. Desvíos ordenados por impacto

| # | Desvío | Pantallas afectadas | ¿Lo ve el usuario? | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | Paginador interno de `GenericTable` como paginador real: resumen "Mostrando X–Y de N filas" y etiquetas accesibles siempre en español, sin `pageChange`, sin reset controlado. Dos pantallas escriben su estado interno. | 23 instancias en ~20 pantallas | Sí (texto en español en la UI en inglés; "filas" en vez del sustantivo) | Sección 2, filas `GT`; `parameter-catalog-page.component.ts:138`, `teacher-panel-page.component.ts:396` |
| 2 | `GenericPagination` con etiquetas por defecto (solo `noun` o nada) | 13 instancias: `/admin/users`, `/admin/whitelist`, governance ×2, términos ×2, roster, secciones, `/courses`, grupos, participantes, `/marketplace/manage/:courseId`, ranking | Sí (inglés) y lector de pantalla | Sección 2 |
| 3 | Paginadores propios anterior/siguiente | 5 pantallas; 2 con texto literal en español | Sí (otro aspecto, sin números de página, sin total en `bank-pager` e inventario) | `cohort-invitations-page.component.html:191`, `governance-alerts-page.component.ts:156`, `report-results.component.html:25`, `bank-pager.component.ts:12`, `economy-inventory.component.html:243` |
| 4 | 9 tamaños de página distintos (5 a 100) y 3 conjuntos de opciones distintos (`[10,20,50]`, `[10,12,20]`, `[5,10,50]`, `[10,25,50]`) | 35 instancias | Sí (densidad distinta en cada pantalla) | Sección 1 |
| 5 | Listas recortadas en cliente sobre una página fija de N del servidor (corte silencioso) | `/courses/:cohortId/participants` (100), `/courses` alumno (100), `/admin/whitelist` búsqueda (100), `/accounting` (ventanas de 100), más los 12 pedidos de 2.7 | Sí cuando hay más de N elementos (faltan sin aviso, salvo `/accounting`) | `cohort-participants.service.ts:37`, `course-list-page.component.ts:65`, `whitelist-admin-page.component.ts:79` |
| 6 | Filtros que solo filtran la página actual del servidor (total y páginas no cambian) | `/courses` (búsqueda), `/courses/:cohortId/settings/calibration/history` (estado), `/marketplace` modo alumno | Sí (páginas vacías o con menos filas, total incorrecto) | `course-list-page.component.ts:571`, `calibration-history-page.component.ts:37`, `catalog-manage-list-page.component.ts:343` |
| 7 | Página vacía sin manejo en listas del servidor | 15 instancias GP (sección 2) | Sí, tras borrar el último elemento de la última página | p. ej. `challenge-library-page`, `presets-page`, `notifications-page` |
| 8 | Página fuera de la URL o con dos convenciones (base 1 vs base 0) | 32 de 35 sin URL; `/attempts` en base 0 | Sí (recargar o volver atrás pierde la página) | `my-attempts-page.component.ts:109`, `notification-filters.ts:124`, `users-list-page.component.ts:282` |
| 9 | Pager visible con una sola página / 6 condiciones distintas para ocultarlo | 10 siempre visibles; 25 con `@if` propio | Sí (pager vacío "1 de 1") | Sección 2 |
| 10 | Medición manual del espacio con `ResizeObserver` en vez de `GenericFitPage` | `/marketplace/course/:courseId/catalog`, `/orders` | No directamente (deuda) | `catalog-page.component.ts:739`, `student-orders-page.component.ts:420` |
| 11 | Selector de tamaño propio con `GenericDropdown` en vez de `pageSizeOptions` | 2 pestañas de `/profile` | Sí (control distinto) | `access-history-panel.component.ts:89`, `profile-students-panel.component.ts:118` |
| 12 | Resumen "Mostrando…" duplicado fuera del kit con `summaryText=" "` para centrar | `/admin/users`, `/admin/whitelist` | Sí (en español sin `t`) | `users-list-page.component.html:220` y `whitelist-admin-page.component.html:181` (comentario "The kit has no centred layout") |
| 13 | Documentación desalineada: `list-views` dice que `common.pagination.*` no existe (`docs/skills/list-views/SKILL.md:49`) y que whitelist/auditoría tienen `.pagination-bar` (`:34`), pero ambas ya usan `GenericPagination`; `AGENTS.md:92` pide 6/8 por página y `list-views` 10/12/20 (`SKILL.md:76`). | - | No | citado |

## 4. Propuesta de estándar

**Componente**: `GenericPagination` del kit, debajo de la lista, dentro de un contenedor centrado (`list-views` §2). Nada de paginadores propios ni del paginador interno de `GenericTable`: la tabla recibe solo la página actual y `[pageSize]` igual al tamaño de esa página.

**Valores por defecto**

| Decisión | Valor |
| --- | --- |
| `pageSize` vista lista / tabla | **10** (el más usado: 10 instancias; default del kit) |
| `pageSize` vista tarjetas | **12** (llena grillas de 2, 3 y 4 columnas) |
| Pantallas "sin scroll" (backoffice de `AGENTS.md:92`, catálogo, pedidos) | `GenericFitPage` del kit decide el tamaño; no números fijos |
| `pageSizeOptions` | `[]` por defecto; si el usuario necesita elegir: `[10, 20, 50]` (lista) o `[12, 24, 48]` (tarjetas). Nunca `GenericDropdown` propio. |
| Dónde se pagina | Servidor (`page`, `size`), mapeado a un tipo compartido en `data-access`. Cliente solo si la colección está acotada y es chica (`list-views`, `SKILL.md:79`). |
| URL | `?page=N` en **base 1**, omitido en la primera página; `?size=` solo si hay `pageSizeOptions` y difiere del default. |
| Filtros | Cualquier cambio de filtro, búsqueda, orden o tamaño vuelve a la página 0 (`linkedSignal` con el filtro como `source`). |
| Total | Siempre visible con el resumen del kit traducido (`common.pagination.*`). Sin total conocido (backend por cursor/offset): pedir variante al kit (sección 5), no inventarlo. |
| Una sola página | Ocultar el pager si `total <= pageSize` y no hay `pageSizeOptions`. |
| Página vacía | Si la página llega vacía con `total > 0`, saltar a la última página existente. |
| "Cargar más" / scroll infinito | Solo en paneles flotantes (campana) y líneas de tiempo virtualizadas (evidencias). Documentarlo como excepción en `list-views`. |

**Helper compartido propuesto** (`src/app/core/pagination/`), para no repetir 35 veces lo mismo:

```ts
// src/app/core/pagination/pagination.ts
import { linkedSignal } from '@angular/core';

/** Rows per page by view; screens that must not scroll measure with GenericFitPage instead. */
export const PAGE_SIZE = { list: 10, cards: 12 } as const;
/** Choices for the "Per page" select, only where the user needs them. */
export const PAGE_SIZE_OPTIONS = { list: [10, 20, 50], cards: [12, 24, 48] } as const;

/** Spring-style page most backends answer with; mapped once in data-access. */
export interface SpringPage<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Zero-based page that goes back to the first one whenever `resetOn` changes. */
export function pageState(resetOn: () => unknown) {
  return linkedSignal({ source: resetOn, computation: () => 0 });
}

/** Last page that exists for `total` items, to pull back a page left empty. */
export const lastPageIndex = (total: number, size: number): number =>
  Math.max(0, Math.ceil(total / size) - 1);

/** The URL counts pages from 1, as people do; the pager counts from 0. */
export const pageFromQuery = (raw: string | null): number => {
  const page = Number(raw);
  return Number.isInteger(page) && page > 1 ? page - 1 : 0;
};
export const pageToQuery = (page: number): string | null => (page > 0 ? String(page + 1) : null);
```

**Snippet de uso** (lista paginada en el servidor):

```ts
readonly filters = signal<Filters>(DEFAULT_FILTERS);
readonly page = pageState(() => this.filters());
readonly pageSize = PAGE_SIZE.list;
readonly resource = this.service.listResource(() => ({
  ...this.filters(),
  page: this.page(),
  size: this.pageSize,
}));
readonly total = computed(() => this.resource.value()?.totalElements ?? 0);
```

```html
@if (total() > pageSize) {
<div class="pagination">
  <generic-pagination
    [(page)]="page"
    [pageSize]="pageSize"
    [pageSizeOptions]="[]"
    [total]="total()"
    [noun]="'feature.noun' | t"
    [showingLabel]="'common.pagination.showing' | t"
    [ofLabel]="'common.pagination.of' | t"
    [pageSizeLabel]="'common.pagination.pageSize' | t"
    [navLabel]="'common.pagination.nav' | t"
    [previousLabel]="'common.pagination.previous' | t"
    [nextLabel]="'common.pagination.next' | t"
    [pageLabel]="'common.pagination.page' | t"
  />
</div>
}
```

Además: actualizar `docs/skills/list-views/SKILL.md:34`, `:49`, `:76` y `AGENTS.md:92` para que digan lo mismo (10/12, `GenericFitPage` para "sin scroll", claves `common.pagination.*` ya existentes, excepciones de "cargar más").

## 5. Faltantes del kit (borrador de issue, no publicado)

> **Repo**: `2026-P4-FE/2026-PIV-TPI-UI-KIT`
>
> **Título**: Paginación: etiquetas globales, ocultar con una página, variante compacta, total desconocido y control del paginador de `GenericTable`
>
> **Contexto**: auditoría del frontend TPI 2026 sobre `@2026-p4-fe/ui` 0.10.0. Hay 35 `generic-pagination` y 23 tablas que usan el paginador interno de `generic-table`. Cada punto cita el caso del frontend que hoy lo resuelve por fuera del kit.
>
> 1. **Etiquetas por provider (i18n)**. `GenericPagination` trae 8 etiquetas fijas en español. Cada uso debe enlazar las 8; 13 usos no lo hacen y la UI en inglés queda en español. Propuesta: `provideGenericPaginationLabels(() => ({ showing, of, pageSize, nav, previous, next, page }))` (o un `InjectionToken` con signals) usado como valor por defecto.
> 2. **Ocultarse con una página**. Input `hideWhenSinglePage` (por defecto `true` cuando `pageSizeOptions` está vacío). Hoy hay 25 `@if` con 6 condiciones distintas.
> 3. **Layout centrado y resumen**. Input `align: 'start' | 'center' | 'between'`. `/admin/users` y `/admin/whitelist` vacían el resumen con `summaryText=" "` y lo redibujan afuera porque el layout no se centra.
> 4. **Total desconocido** (backends por cursor/offset). Modo `[hasNext]` sin `total`: anterior/siguiente + "Mostrando X–Y" sin "de N". Hoy `/admin/audit` inventa una página más para habilitar "siguiente".
> 5. **Variante compacta** (`variant="compact"`): solo flechas y "Página X de Y", sin resumen ni select, para columnas angostas y drawers. Lo piden el inventario de economía (comentario `ui-review` en `economy-inventory.component.html:245`) y el banco de preguntas (`bank-pager`).
> 6. **`GenericTable` paginado desde afuera**. Hoy la única forma de apagar su paginador es `[pageSize]="rows().length"` (19 usos) y para reiniciarlo hay que escribir su `page` interno o llamar `go(1)`. Propuesta: input `paginated: boolean` (o `pageSize=0` = sin pager), `page` como `model` con `pageChange`, y reenviar `noun` y las etiquetas al `generic-pagination` interno (hoy `noun="filas"` fijo).
> 7. **Opcional: `GenericLoadMore`** con estados cargando/error/reintentar para paneles flotantes y listas virtualizadas (campana de notificaciones y línea de tiempo de evidencias lo arman con `GenericButton` + `GenericSpinner` + `GenericCallout`).
>
> **Criterio de aceptación**: los 7 puntos documentados en el showcase con ejemplo; sin cambios de comportamiento para quien ya enlaza todas las etiquetas.

## 6. Tareas de migración por feature

Tamaño: S = menos de medio día, M = 1-2 días, L = más de 2 días o depende del backend/kit.

| Feature | Tareas | Tamaño |
| --- | --- | --- |
| `core` | Crear `src/app/core/pagination/` (constantes, `SpringPage<T>`, `pageState`, `lastPageIndex`, URL base 1) y migrar las 36 interfaces de página locales a `SpringPage<T>` de a poco. Actualizar `list-views` y `AGENTS.md:92`. | M |
| `courses` | Etiquetas `common.pagination.*` en roster, secciones, `/courses`, grupos y participantes. Reemplazar `.pagination-bar` de invitaciones por `GenericPagination`. Participantes: paginar en el servidor (hoy 100 + `slice`). `/courses`: búsqueda en el servidor o sobre todas las páginas. Tablas de staff, parámetros y modal de asignación: paginar afuera o confirmar que están acotadas. | L |
| `course-calibration` | Filtro de estado del historial en el servidor y reset a 0. Ocultar pager con una página en historial y presets. 7 tablas con paginador interno: decidir si están acotadas (sin pager) o pasar a `GenericPagination`. | M |
| `challenges` | `bank-pager` → `GenericPagination` (o variante compacta del kit). Intentos por desafío: paginar en el servidor y arreglar el desfasaje página/datos. Catálogo docente: tamaño 5 → 10 y un solo modo de paginar. `/attempts`: URL a base 1. Etiquetas de `my-quizzes`. Unificar `paginateAll`, `loadAll` y la recuperación de 10 páginas en el helper de `core`. | L |
| `accounting` | Movimientos: opciones `[10, 20, 50]` ya alineadas; evaluar paginar en el servidor. Inventario: esperar variante compacta del kit (sin cambio hasta entonces). | S |
| `marketplace` | Catálogo y pedidos: reemplazar `ResizeObserver` por `GenericFitPage`. `/marketplace/manage/:courseId`: etiquetas y tamaño 6 → 12. Ventas: tamaño 5 → 10. Modo alumno de la lista de comisiones: filtrar ACTIVE en el servidor. 3 tablas con paginador interno. | M |
| `ranking` | Etiquetas, ocultar con una página, página en la URL. Confirmar si conviene paginar en el servidor. | S |
| `roadmap` | Progreso y comparación de grupos: decidir tope o paginación. | S |
| `notifications` | Ya cumple (servidor, URL base 1, reset). Documentar "cargar más" de la campana como excepción. | S |
| `profile` | Selector de tamaño `GenericDropdown` → `pageSizeOptions` con opciones únicas. Etiquetas completas en alumnos. Ocultar pager con una página en accesos y términos. Sesiones y cursos: paginador interno. | M |
| `auth` | Historiales de términos: etiquetas `common.pagination.*` y ocultar con una página. | S |
| `admin` | `/admin/users` y `/admin/whitelist`: dejar el resumen al kit (tras punto 3 del issue) y traducir; whitelist: búsqueda en el servidor. `/admin/audit`: traducir `summaryText`/`navLabel` y usar el modo sin total (punto 4). Governance: etiquetas. Report builder: paginador propio → `GenericPagination`. Parámetros y panel docente: dejar de tocar el estado interno de `GenericTable` (punto 6). Ingesta, corridas, alertas, proveedores y dominios: paginar afuera o confirmar tope. | L |
| `ia-governance` | Alertas: paginador propio con texto literal → `GenericPagination` traducido. | S |
| `chat` | Participantes del canal (`page=0&size=100`): paginar o cargar todo con el helper. | S |
