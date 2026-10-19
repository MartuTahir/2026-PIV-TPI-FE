# 02. Tablas y listados

Auditoría de estandarización de UI sobre cómo se muestran colecciones (tablas, listas y grillas de cards). Toma como base el mapa de pantallas [`00-screen-map.md`](./00-screen-map.md) y las reglas de [`docs/skills/list-views/SKILL.md`](../../skills/list-views/SKILL.md), [`docs/design/SKILL.md`](../../design/SKILL.md) y `AGENTS.md` (regla 5 de "Design & UI Skills": listas de backoffice y detalle en `GenericDrawer`).

- Base analizada: worktree `wt-ui-audit`, `develop` en el commit `aa5f9614f`. `@2026-p4-fe/ui` `0.10.0`.
- API del kit verificada en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` (instalación `0.10.0` del worktree `wt-g13-modes`), más `kit.css` y `fesm2022/2026-p4-fe-ui.mjs` del mismo paquete cuando el `.d.ts` no alcanza (plantilla interna y valores por defecto).
- Alcance: todo `src/app/features/**` y `src/app/core/layout/**`. `core/layout` solo tiene listas de navegación (`sidebar.component.ts:27`, `bottom-nav.component.ts:18`, `topbar.component.html:95`), que no son colecciones de datos y quedan fuera de esta auditoría.
- Análisis estático (grep y lectura). No se ejecutó la app ni los tests. Rutas relativas a la raíz del repo.

## 1. Resumen

**Inventario.**

| Pieza                                         | Usos                                                                          | Evidencia                                                                                         |
| --------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `GenericTable`                                | 52 instancias en 48 archivos; 47 alcanzables (5 en componentes sin host)      | sección 2 y 3.11                                                                                  |
| `<table>` nativa                              | 7 archivos, 9 tablas de datos (más 5 tablas nativas usadas solo como skeleton) | sección 2                                                                                         |
| `GenericViewToggle`                           | 16 (14 en listados, 2 para el layout de preguntas)                            | sección 3.4                                                                                       |
| `GenericCellName`                             | 1                                                                             | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:153`         |
| `GenericDataList`                             | 2 (1 archivo)                                                                 | `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:101` |
| `GenericListItem`                             | 0                                                                             | grep `<generic-list-item` sin resultados                                                          |
| `GenericTableRowDetail` / filas expandibles   | 0                                                                             | grep `genericTableRowDetail`, `expandedRowKeys`, `expandOnRowClick` sin resultados                |
| `actionsMode`, `compact`, `priority`, `selectedRowKey` de `GenericTable` | 0                                                  | grep sin resultados en `features/**`                                                              |
| `GenericFitPage`                              | 0 (3 pantallas lo reimplementan con `ResizeObserver`)                         | sección 3.9                                                                                       |

**Variantes encontradas.** Hay **8 formas distintas de renderizar un listado** (5 duplican algo que el kit ya trae) y, dentro de ellas, varias formas de resolver cada detalle:

| Problema                    | Formas distintas | Más común                                                     |
| --------------------------- | ---------------- | ------------------------------------------------------------- |
| Contenedor del listado      | 8                | `GenericTable` (47 instancias alcanzables)                    |
| Vista "lista" del toggle    | 4                | `GenericTable` (8 de 14 pantallas con toggle)                 |
| Acciones por fila           | 7                | `genericTableCell="actions"` con `GenericButton` (19 tablas)  |
| Orden                       | 5                | ninguno (la mayoría de los listados no permite ordenar)       |
| Persistencia de la vista    | 4                | `localStorage` propio por pantalla                            |
| Paginación de tablas        | 5                | `GenericPagination` externa                                   |
| Formato de fechas           | 5 mecanismos, 10 formatos | `DatePipe` `'dd/MM/yyyy HH:mm'` (14 usos)            |
| Mobile de tablas            | 1 (scroll horizontal) | ninguna tabla usa `compact` ni `priority: 'secondary'`   |

**Estándar propuesto: `GenericTable` para datos tabulares, `GenericListItem` en `role="list"` para feeds e historiales, y grilla de `GenericCard` para catálogos que se recorren**, con `GenericViewToggle` solo en colecciones que sirven a la vez para explorar y comparar. Motivo:

1. `GenericTable` ya es la forma mayoritaria (47 instancias alcanzables contra 9 tablas nativas), así que estandarizar sobre ella es la migración más chica.
2. Trae resueltas cosas que las tablas propias hacen a mano o no hacen: `<caption>` (`2026-p4-fe-ui.d.ts:629`), `aria-sort` y orden por columna (`d.ts:672-683`), menú de acciones en overlay que no recorta el scroll (`actionsMode`, `d.ts:621`; `GenericDropdown`, `d.ts:502`), columnas secundarias para pantallas angostas (`priority`, `d.ts:557`; `compact`, `d.ts:627`), fila seleccionada (`selectedRowKey`, `d.ts:652`) y celdas de identidad (`GenericCellName`, `d.ts:3469`).
3. Las listas de filas narrativas (inventario, historiales, alertas) hoy son `<ul>` propios con título, meta y badge final: exactamente el contrato de `GenericListItem` (`d.ts:2145`, slot `[trailing]`), que no se usa en ningún lado.
4. Lo que el kit no cubre (modo servidor, filas con objetos, acciones por fila condicionales, filas separadoras, selección múltiple) se pide en un issue (sección 5) en lugar de seguir multiplicando tablas nativas.

## 2. Matriz

Leyenda:

- **Componente de lista**: `GT` = `GenericTable`; `table` = `<table>` nativa; `cards` = grilla de cards (se indica si compone `GenericCard` o es un `<article>` propio); `ul/ol` = filas hechas a mano.
- **Orden**: `-` = sin orden; `cliente col.` = columnas `sortable` de `GT` (ordena en memoria); `select` = `GenericSelect` "Ordenar por"; `th propio` = encabezado con botón e `aria-sort` propio.
- **Mobile**: `scroll-x kit` = scroll horizontal del contenedor `.tpi-table-wrap` del kit (`node_modules/@2026-p4-fe/ui/kit.css:1671-1674`); ninguna `GT` usa `compact`/`priority`.
- **Vista alt.**: `toggle (persistencia)` o `-`.
- **Archivo:línea**: dónde empieza el listado.

### 2.1 Cursos y comisiones (`courses`, `course-calibration`)

| Pantalla | Componente de lista | N° col. | Orden | Acciones por fila | Mobile | Vista alt. | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/courses` (docente) | cards `<article class="tpi-card">` propio; lista = la misma card en modo fila | n/a | select | link en la card | grilla CSS propia | toggle (sin persistencia) | card propia en vez de `GenericCard`; vista lista no es tabla | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:248` (toggle :211, select :205, card `src/app/features/courses/ui/cohort-card/cohort-card.component.html:1-3`) |
| `/courses` (estudiante) | cards propias (`student-course-card`) | n/a | select | link en la card | grilla CSS propia | toggle (sin persistencia) | igual que arriba | `src/app/features/courses/ui/student-courses/student-courses.component.ts:112` (select :92) |
| `/courses/:cohortId/participants` | `table` nativa | 7 | th propio (cliente) + select | íconos `genericButton iconOnly` propios + menú de rol/grupo propio (`role="menu"`) | scroll-x propio (`cohort-participants-table.component.css:12`) | - | tabla nativa; menú propio en vez de `GenericDropdown` | `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:6` (sort :9-61, menú :56, acciones `src/app/features/courses/ui/participant-row-actions/participant-row-actions.component.html:5`) |
| `/courses/:cohortId/invitations` | `table` nativa | 9 | - | `GenericButton` "Reenviar" | scroll-x propio (`cohort-invitations-page.component.css:116`) | - | tabla nativa sin `scope`; paginador propio | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:139` (pager :191-218) |
| `/courses/:cohortId/attendance/manual` y `/qr/:classId` | GT | 3 (dinámicas) | - | `rowClick` + botón en celda | scroll-x kit | - | sin `caption` | `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:82` |
| `/courses/:cohortId/attendance/history` | GT x2 | 3 y matriz dinámica | - | botones en celda | scroll-x kit | - | sin `caption` | `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:156`, `:234` |
| `/courses/:cohortId/attendance/settings` | GT (editor de estados) | 6 | - | botón "quitar" en celda | scroll-x kit | - | sin `caption` | `src/app/features/courses/ui/attendance/attendance-statuses-editor/attendance-statuses-editor.component.ts:70` |
| `/courses/:cohortId/groups` | cards `GenericCard` | n/a | - | botones en la card | lista vertical | - | sin toggle | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:125-127` |
| `/courses/:cohortId/settings` (parámetros) | GT (`searchable`) | 4 | - | kebab propio `app-row-actions-menu` | scroll-x kit | - | kebab propio; nombre accesible con `aria-label` en vez de `caption` | `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:95` (menú :132) |
| Modal asignar docente (layout de comisión) | GT (`searchable`, filtro por columna) | 4 | cliente col. (3) | checkbox en celda + `rowClick` | scroll-x kit | - | selección múltiple armada a mano (sin "seleccionar todo") | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:76-92` |
| `/courses/:cohortId/settings/calibration` (tabs) | GT x3 (versiones de rúbrica, golden set, métricas dentro de `GenericDisclosure`) | 4, 5, 7 | - | 2-3 `GenericButton` ghost por fila | scroll-x kit | - | varias acciones como botones sueltos | `src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.html:50`, `.../golden-set-versions-tab/golden-set-versions-tab.component.html:34`, `.../calibration-runs-tab/calibration-runs-tab.component.html:282` |
| `.../calibration/history` | GT | 7 | - | link en celda `detail` | scroll-x kit | - | - | `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:71` (pager :90) |
| `.../calibration/assignments` | GT x2 | 3 y 5 | - | - | scroll-x kit | - | - | `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:53`, `:96` |
| `.../calibration/runs/:runId` | GT | 8 | - | botón "revisar" en celda | scroll-x kit | - | - | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:111` |
| `.../calibration/golden-sets/:versionId` (modal importar) | GT | 5 | - | - | scroll-x kit | - | - | `src/app/features/course-calibration/ui/golden-set-import-modal/golden-set-import-modal.component.html:72` |
| `.../calibration/skills` | `ul` propio | n/a | - | - | 1 columna | - | filas propias (candidato a `GenericListItem`) | `src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:39` |
| `.../calibration/presets` | `ul` propio | n/a | - | - | 1 columna | - | filas propias | `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:36` (pager :116) |
| `.../calibration/rubric-packs` | `ul` propio (título + badge + meta) | n/a | - | - | 1 columna | - | duplica `GenericListItem` | `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:54` |
| `.../calibration/shadow-runs` | `ul` propio (título + badge + meta) | n/a | cliente (`sortedRuns()`) | - | 1 columna | - | duplica `GenericListItem` | `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:111` |

### 2.2 Desafíos e intentos (`challenges`)

| Pantalla | Componente de lista | N° col. | Orden | Acciones por fila | Mobile | Vista alt. | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/challenges` (docente) | GT / cards `GenericCard` (`teacher-catalog-table`) | 8 | - | kebab propio `app-row-actions-menu` en ambas vistas | scroll-x kit / grilla | toggle (`readPersistedViewMode`, default `list`) | kebab propio; filas "solo id" + `rowFor()`; fit-page propio | `src/app/features/challenges/ui/teacher-catalog-table/teacher-catalog-table.component.html:86` (cards :2, menú :23 y :191, toggle `challenge-list-page.component.html:58`) |
| `/challenges/library` | GT / cards `GenericCard` | 2 | - | `GenericButton` en celda | scroll-x kit / grilla | toggle (`readPersistedViewMode`, default `cards`) | celda de identidad propia; filas "solo id" | `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:101` (cards :65, toggle :23) |
| `/challenges/marketplace` | GT / cards `GenericCard` | 5 | - | 2 `GenericButton` en celda | scroll-x kit / grilla | toggle (`readPersistedViewMode`, default `cards`) | filas "solo id" | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:157` (cards :129, toggle :39) |
| `/attempts` | GT / cards `GenericCard` | 8 | - | `GenericButton` en celda | scroll-x kit / grilla | toggle (`readPersistedViewMode`, default `list`) | - | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:92` (cards :130, toggle :34) |
| `/challenges/:challengeId/tracking` | GT | 4-5 (según permiso) | - | `GenericButton` en celda | scroll-x kit | - | celda de alumno propia (dos líneas) en vez de `GenericCellName`; filas "solo id" | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:100` |
| `/challenges/:challengeId/attempts` (3 rutas) | GT | 6 | - | - | scroll-x kit | - | celda de alumno propia; filas "solo id"; sin `emptyMessage` | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:148` (pager :229) |
| `/challenges/practical/attempts/:intentoId/evidence` | timeline `ul` propio | n/a | cronológico | - | 1 columna | - | "cargar más" en vez de `GenericPagination` | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:580` |
| `/challenges/theoretical/bank` | GT dentro de `GenericCard` | 6 | select | `rowClick` | scroll-x kit | - | paginador propio `app-bank-pager` | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:221` (select :182, pager :238) |
| `/challenges/theoretical/quizzes` | GT dentro de `GenericCard` | 5 | - | `GenericButton` en celda | scroll-x kit | - | filas "solo id"; sin toggle | `src/app/features/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:70` (pager :105) |
| `/challenges/theoretical/generator/:cohortId/requests/:requestId` | cards propias (`app-draft-question-card`) | n/a | - | botones en la card | 1 columna | - | sin toggle | `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:265-267` |
| `/challenges/theoretical/corrections` | `ol` de `GenericCard` | n/a | - | formulario en la card | 1 columna | - | - | `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:215-218` |

### 2.3 Economía y marketplace (`accounting`, `marketplace`)

| Pantalla | Componente de lista | N° col. | Orden | Acciones por fila | Mobile | Vista alt. | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/accounting` (movimientos) | `ul` propio con fila expandible | n/a | cronológico, agrupado | expandir fila | 1 columna | - | filas propias | `src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:126` (pager :198) |
| `/accounting/inventory` | grupos con paginador propio | n/a | - | - | 1 columna | - | prev/next propio (comentario `ui-review` en :244-245) | `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:246` |
| `/marketplace`, `/marketplace/manage` (selector de curso) | cards propias (`app-shop-course-item`) en modo card/fila | n/a | - | link | grilla | toggle (sin persistencia) | vista lista = card en modo fila | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:194-198` (toggle :99) |
| `/marketplace/course/:courseId/catalog` (y vista previa del dashboard) | cards `<article class="tpi-card">` propias (`shop-offer-card`) | n/a | `GenericDropdown` como menú de orden | botón en la card | grilla; filas calculadas con `ResizeObserver` | toggle (sin persistencia) | card propia; fit-page propio | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:411-422` (orden :341, toggle :347, layout :555-575) |
| `/marketplace/course/:courseId/orders` | `ol` de filas propias | n/a | - | cancelar en la fila | 1 columna; altura con `ResizeObserver` | - | fit-page propio; sin toggle | `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:212` (pager :263, observer :417-425) |
| `/marketplace/course/:courseId/inventory` | `ul` propio (nombre + meta + badge) | n/a | - | - | 1 columna | - | duplica `GenericListItem` | `src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:89` |
| `/marketplace/manage/:courseId` | cards `GenericCard` (`catalog-offer`) en modo card/fila | n/a | - | botones en la card | grilla | toggle (sin persistencia) | vista lista = card en modo fila | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:232` (toggle :219) |
| `/marketplace/manage/:courseId/sales` | GT x2 | 3 y 2 | - | - | scroll-x kit | - | - | `src/app/features/marketplace/ui/sales-offers-table/sales-offers-table.component.ts:34`, `src/app/features/marketplace/ui/sales-failures-table/sales-failures-table.component.ts:19` |
| `/marketplace/manage/:courseId/goals` | GT / cards `GenericCard` (`goal-card`) | 8 | - | hasta 5 `GenericButton` en celda | scroll-x kit / grilla | toggle (`localStorage` propio) | 5 botones por fila en vez de menú | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:200` (toggle :125, key :46) |
| `/marketplace/manage/:courseId/goals/:goalId` | GT x2 | 4 y 2 | - | - | scroll-x kit | - | `pageSize` 50 con pager interno | `src/app/features/marketplace/ui/goal-contributors-table/goal-contributors-table.component.ts:46`, `:68` |

### 2.4 Roadmap, ranking, social, perfil

| Pantalla | Componente de lista | N° col. | Orden | Acciones por fila | Mobile | Vista alt. | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/roadmap/teacher` | lista de `GenericCard` | n/a | - | links en la card | 1 columna | - | - | `src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.html:27-28` |
| `/roadmap/teacher/progress/:id` | GT x2 (alumnos y comparación de grupos) | 3 y 6 | - | botón en celda | scroll-x kit | - | único uso de `GenericCellName`; sin `caption` en la de alumnos | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:145`, `src/app/features/roadmap/ui/group-comparison-table/group-comparison-table.component.ts:30` |
| `/roadmap/badges/:id` | grilla de `GenericCard` | n/a | - | - | grilla | - | - | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:169-170` |
| `/roadmap/student/inventory` | `ul` propio | n/a | - | - | grilla | - | filas propias | `src/app/features/roadmap/ui/inventory-hud/inventory-hud.component.html:43` |
| `/ranking`, `/ranking/:courseId` | `table` nativa | 5 a 9 (según rol y zonas) | fijo (posición) | link al detalle (drawer) | scroll-x propio (`ranking-page.component.css:126-127`) | - | tabla nativa sin `scope`; filas separadoras de zona y fila "yo" propias | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:199` (zonas :223-225, fila propia :228, pager :289) |
| `/notifications` | `ul` de cards propias (`notification-card`, `<article>`) | n/a | - | menú de la card | 1 columna o grilla | toggle (`localStorage`, helper propio) | vista lista = clase CSS sobre el mismo `ul` | `src/app/features/notifications/pages/notifications-page/notifications-page.component.html:77-79` (toggle :26) |
| `/surveys` | `ul` con `<pre>{{ item \| json }}</pre>` | n/a | - | - | 1 columna | - | volcado JSON (scaffold) | `src/app/features/surveys/pages/survey-list-page/survey-list-page.component.ts:35-38` |
| `/profile` (cursos) | GT | 3 | - | botón "entrar" en celda | scroll-x kit | - | sin `caption` | `src/app/features/profile/ui/profile-courses-panel/profile-courses-panel.component.ts:50` |
| `/profile` (alumnos, docente) | GT / cards | 3 | - | - | scroll-x kit / grilla | toggle (sin persistencia, default `list`) | sin `caption` | `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:141` (toggle :90, cards :125) |
| `/profile` (historial de accesos) | GT | 3 | - | - | scroll-x kit | - | sin `caption` | `src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts:96` |
| `/profile/sessions` | GT | 5 | cliente col. (4) | `GenericButton` danger en celda | scroll-x kit | - | - | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:79` |

### 2.5 Backoffice y gobierno de IA (`admin`, `ia-governance`)

| Pantalla | Componente de lista | N° col. | Orden | Acciones por fila | Mobile | Vista alt. | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/users` | `table.tpi-data` nativa | 6 | th propio (cliente) | kebab propio `app-row-actions-menu` | scroll-x kit (clase `tpi-table-wrap`) | - | tabla nativa; kebab propio; resumen del pager vaciado con `summaryText=" "` | `src/app/features/admin/pages/users-list-page/users-list-page.component.html:110` (sort :113-164, menú :196, pager :220-230) |
| `/admin/whitelist` | `table.tpi-data` nativa x3 (habilitados, pendientes, resueltos) | 4, 5, 4 | - | `GenericButton` en celda | scroll-x kit (clase) | - | tablas nativas; 3 formatos de fecha en la misma pantalla | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:109`, `:225`, `:312` |
| `/admin/notification-triggers` | `table.tpi-data` nativa con `role="table"` | 6 | - | botón en celda | scroll-x | - | tabla nativa | `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:113` |
| `/admin/audit` | GT (`admin-audit-table`) + skeleton en `table` nativa | 4 | cliente col. (3) sobre una página de servidor | - | scroll-x kit | - | ordena solo la página visible; skeleton con tabla nativa | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-table/admin-audit-table.component.ts:68` (cols :227, skeleton `admin-audit-page.component.html:20`, pager :73) |
| `/admin/parameters` | GT | 4 | - | kebab propio `app-row-actions-menu` | scroll-x kit | - | kebab propio; detalle en drawer | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:42` (menú :70) |
| `/admin/parameters/:key/history` | `ol` propio | n/a | versión desc. | - | 1 columna | - | filas propias | `src/app/features/admin/slices/04-parameter-history/ui/parameter-history-list/parameter-history-list.component.html:1` |
| `/admin/llm/providers` (y `/courses/:cohortId/settings/ai`) | `ul` de cards `<article>` propias en layout card/fila | n/a | - | `GenericDropdown` con texto | grilla / 1 columna | toggle (`localStorage` propio) | card propia; vista lista = card en modo fila | `src/app/features/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:70-81` (toggle :42, dropdown `llm-provider-card.component.html:68`) |
| `/admin/llm/models` | grilla de `GenericCard` | n/a | - | botones en la card | grilla | - | sin toggle | `src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:1` |
| `/admin/llm/golden-set/runs` | GT + detalle en `GenericDrawer` con `GenericDataList` | 4 | - | `GenericButton` en celda | scroll-x kit | - | referencia de `AGENTS.md`; sin `caption` | `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:58` (drawer :80, data-list :101) |
| `/admin/llm/golden-set/governance` | GT x2 | 7 y 6 | - | - | scroll-x kit | - | - | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:63`, `:118` |
| `/admin/ai-consumption/providers` | GT / cards `GenericCard` | 8 | - | botón en celda | scroll-x kit / grilla | toggle (query param `view`) | persistencia por URL, distinta al resto | `src/app/features/admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:113` (toggle :79, modo :398) |
| `/admin/ai-consumption/domains` | GT / cards; más GT de participación | 7 y 3 | - | link en celda | scroll-x kit / grilla | toggle (query param `view`) | persistencia por URL | `src/app/features/admin/slices/17-ai-consumption/ui/domains-ranking-table/domains-ranking-table.component.ts:47` (toggle `domains-ranking-page.component.ts:52`) |
| `/admin/ai-consumption/domains/:domain` | GT | 6 | - | - | scroll-x kit | - | sin `caption` | `src/app/features/admin/slices/17-ai-consumption/ui/domain-models-table/domain-models-table.component.ts:49` |
| `/admin/ai-consumption/users` | GT | 7 | - | - | scroll-x kit | - | celda de usuario propia; sin `caption` | `src/app/features/admin/slices/17-ai-consumption/ui/users-table/users-table.component.ts:36` |
| `/admin/ingestion` | GT | 3 | cliente col. (2) | - | scroll-x kit | - | fecha `yyyy-MM-dd HH:mm:ss` (formato único en el repo) | `src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-events-table/ingestion-events-table.component.ts:58` (formato :27) |
| `/admin/reports/teacher` (y `/:courseId`) | GT con `[actions]` | 4 | - | `actions` del kit (botón "Detalle") | scroll-x kit | - | único uso de `actions`; sin `caption` | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:149` (acciones `teacher-panel.view.ts:298`) |
| `/admin/reports/builder` | GT con columnas dinámicas | dinámico | - | - | scroll-x kit | - | paginador prev/next propio | `src/app/features/admin/slices/15-report-builder/ui/report-results/report-results.component.html:18` (pager :25-46) |
| `/admin/alerts` | GT (umbrales) + lista de `GenericCard` (alertas activas) | 5 | - | kebab propio `app-row-actions-menu` / botones en card | scroll-x kit | - | kebab propio | `src/app/features/admin/slices/14-alerts/ui/alert-threshold-table/alert-threshold-table.component.html:7` (menú :37), `src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:36-37` |
| `/admin/ia-governance/alerts` | `ul` de cards propias | n/a | - | botones en la card | 1 columna | - | paginador prev/next propio | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:102` (pager :156) |

Total: 70 filas de matriz (algunas agrupan rutas que comparten componente).

## 3. Desvíos ordenados por impacto

Orden: primero lo que ve el usuario y afecta más pantallas.

### 3.1 Ninguna tabla se adapta a mobile (visible; 54 tablas)

- Las 47 `GenericTable` alcanzables dependen del scroll horizontal de `.tpi-table-wrap` (`node_modules/@2026-p4-fe/ui/kit.css:1671-1674`). Ninguna marca columnas con `priority: 'secondary'` (`d.ts:557`) ni usa `compact` (`d.ts:627`): grep de `priority:` en `features/**` devuelve 0.
- Las 9 tablas nativas hacen lo mismo con CSS propio (`ranking-page.component.css:126-127`, `cohort-invitations-page.component.css:116`, `cohort-participants-table.component.css:12`) o con la clase `tpi-table-wrap` (`users-list-page.component.html:109`).
- Tablas anchas que en un teléfono quedan casi enteras fuera de pantalla: invitaciones (9 columnas, `cohort-invitations-page.component.html:142-150`), ranking docente (9, `ranking-page.component.html:202-217`), metas (8, `course-goals-manage-page.component.ts:461`), consumo por proveedor (8, `consumption-providers-page.component.ts:413`), catálogo docente (8, `teacher-catalog-table.component.ts:95-104`), métricas de calibración (8, `calibration-run-page.component.ts:212`).
- Límite del kit: `compact` también oculta la columna de acciones (`d.ts:619-621` y `actionsColumnVisible`, `d.ts:723`), así que hoy no sirve para tablas con acciones (ver sección 5).

### 3.2 Siete formas de poner acciones por fila (visible; 30 pantallas)

| Forma | Instancias | Evidencia |
| --- | --- | --- |
| `genericTableCell="actions"` con uno o más `GenericButton` | 19 tablas | p. ej. `course-goals-manage-page.component.ts:200` (5 botones), `golden-set-versions-tab.component.html:34` (3), `rubric-versions-tab.component.html:50` (2) |
| Kebab propio `app-row-actions-menu` (`src/app/core/ui/row-actions-menu/row-actions-menu.component.ts:31-60`, con `role="menu"` y posicionamiento a mano) | 6 usos en 5 pantallas | `users-list-page.component.html:196`, `parameter-catalog-page.component.html:70`, `alert-threshold-table.component.html:37`, `teacher-catalog-table.component.html:23` y `:191`, `cohort-parameters-editor.component.ts:132` |
| `actions` del kit (`d.ts:619`) en modo botones | 1 | `teacher-panel-page.component.html:152` |
| `rowClick` sobre toda la fila | 3 | `theory-bank-page.component.ts:228`, `attendance-manual-table.component.ts:88`, `professor-assignment-modal.component.ts:83` |
| Íconos `genericButton iconOnly` con SVG inline y menú `role="menu"` propio | 1 | `participant-row-actions.component.html:5-37`, `cohort-participants-table.component.html:56` |
| `GenericButton` en celda de tabla nativa | 3 pantallas | `cohort-invitations-page.component.html:170`, `whitelist-admin-page.component.html:133`, `:257-274`, `trigger-catalog-page.component.ts:183` |
| `GenericDropdown` con texto (card) | 1 | `llm-provider-card.component.html:68` |

`actionsMode="menu"` (`d.ts:621`) y `GenericDropdown iconOnly` (`d.ts:518`) cubren el kebab: `app-row-actions-menu` duplica un componente del kit (prohibido por `AGENTS.md`, FORBIDDEN #11).

### 3.3 Orden de servidor mezclado con orden de cliente (visible, resultado incorrecto; 1 pantalla) y cinco mecanismos de orden

- `/admin/audit` pagina en el servidor (`admin-audit-page.component.html:73-82`) pero la tabla recibe solo la página (`[pageSize]="entries().length"`, `admin-audit-table.component.ts:68`) y declara 3 columnas `sortable` (`:227`). `GenericTable` ordena en memoria (`sorted`, `d.ts:727`), así que el usuario ordena solo los registros visibles creyendo ordenar toda la auditoría.
- Mecanismos de orden: columnas `sortable` de `GT` (4 pantallas: `admin-audit-table.component.ts:227`, `ingestion-events-table.component.ts:31-33`, `active-sessions-page.component.ts:106`, `professor-assignment-modal.component.ts:220`); `th` propio con `aria-sort` (`users-list-page.component.html:113`, `cohort-participants-table.component.html:9`); `GenericSelect` "Ordenar por" (`course-list-page.component.ts:205`, `student-courses.component.ts:92`, `theory-bank-page.component.ts:182`, `cohort-participants-page.component.html:123`); `GenericDropdown` como menú de orden (`catalog-page.component.ts:341`); y sin orden en el resto.
- Participantes combina dos controles de orden a la vez (select en `cohort-participants-page.component.html:123` y encabezados en `cohort-participants-table.component.html:9-61`).

### 3.4 Listados sin `GenericViewToggle` y cuatro formas de recordar la vista (visible; ~40 pantallas)

- `list-views` §1 pide el toggle en toda pantalla de colección. Lo tienen 14 pantallas (sección 2); no lo tienen, entre otras, `/admin/users`, `/admin/whitelist`, `/admin/audit`, `/ranking`, participantes, invitaciones, intentos, banco teórico, `/challenges/theoretical/quizzes` y todas las de calibración.
- Persistencia de la vista, cuatro variantes:
  - helper compartido solo dentro de `challenges` (`src/app/features/challenges/utils/persisted-view-mode.util.ts:12`), usado por 4 pantallas;
  - `localStorage` propio por pantalla (`llm-providers-panel.component.ts:56`, `course-goals-manage-page.component.ts:46`, `src/app/features/notifications/data-access/history-view-preference.ts:4`);
  - query param `view` (`consumption-providers-page.component.ts:398`, `domains-ranking-page.component.ts:217`);
  - sin persistencia, el usuario pierde la elección (`course-list-page.component.ts:561`, `student-courses.component.ts:218`, `catalog-manage-list-page.component.ts:295`, `catalog-manage-page.component.ts:375`, `catalog-page.component.ts:607`, `profile-students-panel.component.ts:183`).
- La vista "lista" se implementa de 4 maneras: `GenericTable` (8 pantallas), la misma card en modo fila (`cohort-card.component.html:1`, `shop-offer-card.component.ts:28`, `llm-providers-panel.component.html:81`), una clase CSS sobre el mismo `ul` (`notifications-page.component.html:79`) y `@if` con otro componente (`profile-students-panel.component.ts:125`).
- Ningún toggle usa `size="control"` (`d.ts:3140`) aunque todos están junto a controles de 38px.

### 3.5 Tablas nativas (visible; 9 tablas en 7 archivos, 8 rutas)

`users-list-page.component.html:110`, `whitelist-admin-page.component.html:109`, `:225`, `:312`, `trigger-catalog-page.component.ts:113`, `cohort-participants-table.component.html:6`, `cohort-invitations-page.component.html:139`, `ranking-page.component.html:199`; más 5 tablas nativas usadas solo como skeleton (`admin-audit-page.component.html:20`, `users-list-page.component.html:63`, `whitelist-admin-page.component.html:56`, `:201`, `:293`, `ranking-page.component.html:76`).

- Sin `scope` en los `th`: `ranking-page.component.html:202-217`, `cohort-invitations-page.component.html:142-150` (requisito de `list-views` §5).
- Ícono de orden SVG inline copiado en cada `th` (`users-list-page.component.html:116-118` y 4 más).
- Varias tienen razones que el kit no cubre hoy (filas separadoras de zona y fila "yo" en ranking, edición inline en participantes): ver sección 5.

### 3.6 Paginación: pager interno con texto fijo y cinco paginadores propios (visible; 26 instancias)

- 21 instancias alcanzables de `GT` dependen del pager interno del kit (`pageSize` fijo sin `GenericPagination` externa, o sin `pageSize`, por defecto 10). Ese pager tiene `noun="filas"` fijo y no traducible (`node_modules/@2026-p4-fe/ui/fesm2022/2026-p4-fe-ui.mjs:2670`). Ejemplos: `parameter-catalog-page.component.ts:61` (8), `golden-set-runs-page.component.html:58` (6), `consumption-providers-page.component.ts:113` (20), `goal-contributors-table.component.ts:46` (50), y las 9 sin `pageSize` (`calibration-assignments-page.component.html:53` y `:96`, `calibration-run-page.component.html:111`, `calibration-runs-tab.component.html:282`, `golden-set-versions-tab.component.html:34`, `rubric-versions-tab.component.html:50`, `golden-set-import-modal.component.html:72`, `sales-failures-table.component.ts:19`, `profile-courses-panel.component.ts:50`).
- Paginadores propios en listados: `cohort-invitations-page.component.html:191-218`, `report-results.component.html:25-46`, `governance-alerts-page.component.ts:156`, `app-bank-pager` (`src/app/features/challenges/theoretical-challenges/ui/bank-pager/bank-pager.component.ts:17`), `economy-inventory.component.html:246`; y "cargar más" en `evidence-timeline.component.ts:580`.
- El detalle de paginación corresponde a otra auditoría; aquí se registra porque el pager interno de `GT` y el modo servidor (3.3) están acoplados.

### 3.7 Fechas y números con cinco mecanismos y diez formatos (visible; transversal)

- Fechas: `DatePipe` en 20 archivos con 10 formatos (`'dd/MM/yyyy HH:mm'` 14 usos, `'dd/MM/yyyy'` 7, `'dd/MM HH:mm'` 4, `'short'` 2, `'medium'`, `'dd/MM/yyyy HH:mm:ss'`, `'dd/MM'`, `'HH:mm:ss'`, `'HH:mm'` 1 cada uno, y sin formato 1); `formatDate` de `@angular/common` en 19 archivos (con `'yyyy-MM-dd HH:mm:ss'` en `ingestion-events-table.component.ts:27`); `Intl.DateTimeFormat` en 25 archivos; `toLocale*String` en 19; y 7 helpers propios de feature (`src/app/features/courses/data-access/cohort-participant.models.ts:275`, `src/app/features/profile/data-access/relative-time.ts:11`, `src/app/features/marketplace/data-access/course-inventory.models.ts:86`, `src/app/features/challenges/utils/challenge-authoring.util.ts:23`, `src/app/features/admin/slices/17-ai-consumption/data-access/timeseries-format.ts:75`, `consumption-providers-page.component.ts:521`, `src/app/features/admin/slices/18-system-settings/data-access/system-settings-form.ts:142`). No hay pipe ni helper de fecha en `core/` (solo `t`, `roleLabel`, `visionColor`).
- Una misma pantalla mezcla formatos: `/admin/whitelist` usa `'dd/MM/yyyy'` (`whitelist-admin-page.component.html:130`), `'dd/MM HH:mm'` (`:247`) y `'dd/MM'` (`:251`).
- Números: `| number` en 36 archivos e `Intl.NumberFormat` en 35; porcentaje armado a mano en ranking (`ranking-page.component.html:265`). El literal `'es-AR'` aparece 85 veces en `features/**` en lugar de leer el idioma de `I18nPort`.

### 3.8 Accesibilidad de tablas: 21 `GT` sin `caption` (visible con lector de pantalla)

`caption` (`d.ts:629`) está en 27 de 52 instancias. Faltan, entre las alcanzables: `ingestion-events-table.component.ts:58`, `admin-audit-table.component.ts:68`, `golden-set-runs-page.component.html:58`, `alert-threshold-table.component.html:7`, `report-results.component.html:18`, `teacher-panel-page.component.html:149`, `consumption-providers-page.component.ts:113`, `domain-cost-share-chart.component.ts:57`, `domain-models-table.component.ts:49`, `domains-ranking-table.component.ts:47`, `users-table.component.ts:36`, `attendance-history-page.component.ts:156` y `:234`, `attendance-manual-table.component.ts:82`, `attendance-statuses-editor.component.ts:70`, `professor-assignment-modal.component.ts:76`, `access-history-panel.component.ts:96`, `profile-students-panel.component.ts:141`, `profile-courses-panel.component.ts:50`, `group-progress-page.component.ts:145` y `cohort-parameters-editor.component.ts:95` (este con `aria-label` sobre el host, que no llega a la `<table>`). Además, `emptyMessage` solo se pasa en 20 de 52; el resto muestra el texto por defecto "Sin resultados" (`fesm2022/2026-p4-fe-ui.mjs:2143`) aunque la app esté en inglés.

### 3.9 Componentes del kit reimplementados (visible en parte)

- `GenericCellName` (`d.ts:3469`): 1 uso; al menos 6 celdas de identidad de dos líneas hechas a mano (`challenge-library-page.component.html:111`, `submission-tracking-page.component.html:113`, `challenge-student-attempts-page.component.html:157`, `users-table.component.ts:44`, `teacher-catalog-table.component.html:97`, `users-list-page.component.html:173-181`).
- `GenericListItem` (`d.ts:2145`): 0 usos; filas "título + meta + badge" propias en `course-inventory-page.component.ts:89-103`, `rubric-packs-page.component.html:54-66`, `shadow-runs-page.component.html:111-125`, `governance-alerts-page.component.ts:102-115`, `parameter-history-list.component.html:1-7`.
- `GenericFitPage` (`d.ts:3029`): 0 usos; tres pantallas calculan cuántos ítems entran con `ResizeObserver` propio (`catalog-page.component.ts:555-575` y `:729-735`, `student-orders-page.component.ts:417-425`, `challenge-list-page.component.ts:317-332`).
- `GenericCard`: 5 cards de listado son `<article>` propios con clases `tpi-card` (`cohort-card.component.html:2-3`, `student-course-card.component.html:2-3`, `shop-offer-card.component.ts:25-27`, `notification-card.component.ts:32-34`, `llm-provider-card.component.html:2-3`).
- `selectedRowKey` (`d.ts:652`): el catálogo docente marca la fila abierta con una clase propia (`teacher-catalog-table.component.html:104`).

### 3.10 Grillas de cards con 49 definiciones distintas (visible, menor)

86 declaraciones `repeat(auto-fill|auto-fit, minmax(...))` en 76 archivos, con 49 valores distintos. La del skill (`auto-fill, minmax(min(16rem, 100%), 1fr)`, `list-views` §1) aparece en 5 archivos (los 4 de `challenges` y `course-pools.component.ts`). Incluye grillas que no son listados (stats), pero muestra que no hay una grilla de colección compartida.

### 3.11 Deuda no visible

- Filas "solo id" + búsqueda en un `Map` (`rowFor()`/`rowMap`) en 6 archivos, porque `GenericTableRow` solo admite primitivos (`d.ts:559`): `challenge-library-page.component.ts:105-107`, `challenge-marketplace-page.component.ts:203-206`, `submission-tracking-page.component.ts:160-161`, `teacher-catalog-table.component.ts:93`, `challenge-student-attempts-page.component.ts`, `my-quizzes-page.component.ts`.
- Componentes de tabla sin host (código muerto según grep del selector): `src/app/features/challenges/theoretical-challenges/ui/theory-bank-table/theory-bank-table.component.ts`, `src/app/features/challenges/theoretical-challenges/ui/quiz-list-table/quiz-list-table.component.ts`, `src/app/features/challenges/ui/challenge-history-table/challenge-history-table.component.ts`, `src/app/features/courses/ui/cohort-staff-list/cohort-staff-list.component.ts`, y `src/app/features/courses/ui/roster-table/roster-table.component.ts` (su único host, `cohort-roster-page`, no tiene ruta según `00-screen-map.md` §5).

## 4. Propuesta de estándar

### 4.1 Cuándo tabla, lista o cards

| Usar | Cuando | Componente | Ejemplos actuales que ya encajan |
| --- | --- | --- | --- |
| **Tabla** | Registros con 3 o más atributos comparables, que el usuario escanea o compara entre filas (staff, backoffice, intentos, auditoría). | `GenericTable` + `GenericCellName` + `Generic*Badge`/`GenericStatusLabel` | `/admin/llm/golden-set/runs`, `/profile/sessions`, `/challenges/:id/tracking` |
| **Lista** | Feed, historial o inventario: cada ítem es un título, una línea de meta y como mucho un elemento final (badge, fecha o acción). Orden cronológico o fijo. | `GenericListItem` dentro de un `role="list"` | hoy ninguno; candidatos: inventario de curso, historial de parámetros, rubric packs, shadow runs, alertas de gobierno |
| **Cards** | Catálogo que se recorre para elegir, donde importan la identidad visual y la acción principal (cursos, ofertas, desafíos para el alumno, insignias). | Grilla de `GenericCard` (o card de dominio que compone `GenericCard`) | `/challenges/library`, `/roadmap/badges/:id`, `/admin/llm/models` |
| **Toggle** | Solo si la misma colección sirve para explorar (cards) y para comparar (tabla). La vista lista es siempre `GenericTable` con los mismos datos y acciones. | `GenericViewToggle size="control"` | `/challenges`, `/challenges/library`, `/attempts`, metas |

Esto acota `list-views` §1 ("toda pantalla de colección ofrece dos vistas"): un listado de backoffice denso o un historial no gana nada con cards. Propuesta: modificar el skill para que el toggle sea obligatorio solo en colecciones de exploración y que los listados densos declaren en el JSDoc de la página por qué tienen una sola vista.

### 4.2 Valores por defecto de `GenericTable`

| Input | Valor estándar | Motivo |
| --- | --- | --- |
| `caption` | siempre, traducido con `t` | nombre accesible de la tabla (`d.ts:629`) |
| `emptyMessage` | siempre, traducido | el default "Sin resultados" no se traduce |
| `rowKey` | `'id'` | habilita `selectedRowKey` y detalle |
| `searchable` | `false`; la búsqueda va en la toolbar con `GenericSearchField` (`list-views` §4) | una sola búsqueda por pantalla |
| `pageSize` | `rows().length` cuando pagina el servidor, con `GenericPagination` centrada debajo; pager interno solo para conjuntos acotados del cliente | evita el texto "filas" fijo y el orden sobre una sola página |
| `sortable` | solo si todos los datos están en el cliente; si pagina el servidor, el orden va como `GenericSelect` en la toolbar y viaja en la query | corrige 3.3 |
| `columns[].priority` | `'secondary'` en todo lo que no identifica la fila ni su estado | deja lista la vista angosta cuando el kit resuelva 5.5 |
| `columns[].align` | `'right'` para números y montos | el kit ya usa `tabular-nums` (`kit.css:1684`) |
| Acciones | 1 acción: celda `actions` con un `GenericButton size="sm" variant="ghost"` o `a genericButton` si navega. 2 o más, o alguna destructiva: `[actions]` + `actionsMode="menu"` + `actionsLabelKey` | reemplaza `app-row-actions-menu` y las filas con 3-5 botones |
| Detalle | `GenericDrawer` con `GenericDataList` (regla 5 de `AGENTS.md`) o página propia; `GenericTableRowDetail` no se adopta mientras esa regla siga vigente | consistente con la referencia de golden-set runs |
| Fechas | se formatean al construir la fila (las filas solo aceptan primitivos), con un helper único de `core/i18n` que tome el locale de `I18nPort`; dos formatos: fecha `dd/MM/yyyy` y fecha-hora `dd/MM/yyyy HH:mm`; relativo solo con el exacto en `title` y `<time datetime>` | corrige 3.7 |
| Mobile | scroll horizontal del kit + `priority` marcado; `compact` solo en tablas sin acciones o con `rowClick` a detalle | límite de `compact`, ver 5.5 |

### 4.3 Snippet de ejemplo (tabla de backoffice paginada en el servidor)

```html
<generic-table
  [caption]="'admin.audit.caption' | t"
  [columns]="columns()"
  [rows]="rows()"
  rowKey="id"
  [searchable]="false"
  [pageSize]="rows().length"
  [emptyMessage]="'admin.audit.empty' | t"
  [actions]="actions()"
  actionsMode="menu"
  actionsLabelKey="actor"
  [selectedRowKey]="openId()"
  (actionClick)="onAction($event)"
>
  <ng-template genericTableCell="actor" let-row>
    <generic-cell-name [name]="row['actor']" [sub]="row['actorEmail']" />
  </ng-template>
  <ng-template genericTableCell="status" let-row>
    <generic-badge [tone]="row['statusTone']">{{ row['statusLabel'] }}</generic-badge>
  </ng-template>
</generic-table>

<div class="pagination">
  <generic-pagination
    [(page)]="page"
    [pageSize]="pageSize()"
    [pageSizeOptions]="[]"
    [total]="total()"
    [noun]="'admin.audit.noun' | t"
  />
</div>
```

```ts
readonly columns = computed<GenericTableColumn[]>(() => [
  { key: 'actor', header: this.i18n.t('admin.audit.columns.actor') },
  { key: 'status', header: this.i18n.t('admin.audit.columns.status') },
  { key: 'when', header: this.i18n.t('admin.audit.columns.when'), priority: 'secondary' },
  { key: 'resource', header: this.i18n.t('admin.audit.columns.resource'), priority: 'secondary' },
]);
```

Lista narrativa:

```html
<ul role="list" class="history">
  @for (item of items(); track item.id) {
    <generic-list-item [title]="item.name" [meta]="item.meta" [link]="['/items', item.id]">
      <generic-badge trailing [tone]="item.status.tone">{{ item.status.label }}</generic-badge>
    </generic-list-item>
  }
</ul>
```

## 5. Faltantes del kit: borrador de issue

> Borrador para `2026-P4-FE/2026-PIV-TPI-UI-KIT`. No publicado.

**Título:** `feat(table): server-side mode, rich rows, per-row actions and responsive layout for GenericTable`

**1. Componente / cambio.** Extender `GenericTable`, `GenericPagination` y `GenericListItem` (`0.10.0`).

**2. Caso de uso.** La auditoría de listados del frontend (`docs/audits/ui-standardization/02-tables-lists.md`) encontró 47 `GenericTable` y 9 tablas nativas. Las nativas existen en buena parte por estos faltantes:

| # | Faltante | Dónde lo necesita el frontend | API propuesta |
| --- | --- | --- | --- |
| 5.1 | Modo servidor: hoy `sortKey`/`sortDir` son estado interno (`d.ts:682-683`) y `sorted` ordena en memoria (`d.ts:727`), así que con paginación de servidor se ordena solo la página. | `/admin/audit`, participantes, usuarios | `readonly sortKey = model<string>('')`, `readonly sortDir = model<'asc' \| 'desc'>('asc')`, `readonly serverSide = input(false)` (no ordena, filtra ni pagina en memoria; solo emite `sortChange`). |
| 5.2 | Textos internos fijos: `noun="filas"` del pager (`fesm2022/2026-p4-fe-ui.mjs:2670`), opción "todos" del filtro por columna, defaults "Sin resultados", "Buscar...", "Acciones", "Mostrar detalle" (`mjs:2138-2183`). | toda la app (i18n es/en) | `pageNoun`, `filterAllLabel` y los labels de `GenericPagination` como inputs. |
| 5.3 | Filas solo con primitivos (`GenericTableRow`, `d.ts:559`): obliga a filas "solo id" y a buscar el objeto en un `Map` en 6 pantallas. | desafíos, intentos, seguimiento | Genérico `GenericTable<T>` con `rows: T[]`, `rowKey: keyof T` y `let-row` tipado; `GenericTableColumn<T>` con `value?: (row: T) => string \| number`. |
| 5.4 | Acciones por fila condicionales: `GenericTableAction.hidden` es igual para todas las filas (`d.ts:571`). | metas (5 botones según estado), catálogo docente, usuarios | `readonly actionsFor = input<((row) => GenericTableAction[]) \| null>(null)` y `disabled?: boolean` en `GenericTableAction`. |
| 5.5 | `compact` oculta la columna de acciones (`d.ts:619-627`, `723`); no hay vista apilada para teléfonos. | las 54 tablas | `readonly responsive = input<'scroll' \| 'stack'>('scroll')`: en `stack`, debajo de un ancho dado cada fila se dibuja como card con label-valor de las columnas primarias y el ⋮ de acciones. En `compact`, mantener el ⋮. |
| 5.6 | Selección múltiple. | asignar docente (`professor-assignment-modal.component.ts:85-91`), miembros de grupo | `readonly selectable = input(false)`, `readonly selectedRowKeys = model<string[]>([])`, checkbox de "seleccionar todo" en el encabezado con estado mixto, `isRowSelectable` opcional. |
| 5.7 | Filas separadoras y tono de fila. | ranking: zonas de promoción/riesgo (`ranking-page.component.html:223-225`) y fila del usuario (`:228`) | `readonly groupBy = input<string \| null>(null)` con `groupLabel` y `readonly rowTone = input<((row) => 'default' \| 'highlight' \| 'success' \| 'danger') \| null>(null)`, siempre con texto además del color. |
| 5.8 | `GenericPagination` compacto y centrable: no se puede ocultar el resumen sin el truco `summaryText=" "` (`users-list-page.component.html:220-224`) ni usar solo anterior/siguiente en columnas angostas (`economy-inventory.component.html:244-245`). | usuarios, inventario, banco teórico, reportes | `readonly layout = input<'full' \| 'compact'>('full')` y `readonly align = input<'start' \| 'center'>('start')`. |
| 5.9 | `GenericListItem` solo acepta un ícono de `GenericIconName` al inicio (`d.ts:2151`) y un slot `[trailing]`. | billetera e inventario (íconos de ítem), alertas (texto de varias líneas) | slots `[leading]` (avatar, `generic-item-icon`) y `[detail]` (bloque bajo el meta). |

**3. Estados.** Por defecto, hover de fila, foco visible en encabezados ordenables, fila seleccionada (`aria-selected`), fila resaltada (`aria-current` ya existente), cargando (skeleton de filas con la forma de las columnas, hoy armado con tablas nativas en 5 pantallas), vacío, error.

**4. Accesibilidad.** `aria-sort` también en modo servidor; checkbox de selección con nombre "Seleccionar {actionsLabelKey}"; el header de "seleccionar todo" con `aria-checked="mixed"`; las filas separadoras como `<tr>` con `<th scope="colgroup">`; en `stack`, cada card conserva el nombre de la columna como etiqueta visible; el tono de fila nunca es la única señal.

**5. Por qué los componentes actuales no alcanzan.** Ver la columna "Faltante": cada punto obliga hoy a una tabla nativa, a un componente propio (`app-row-actions-menu`, `app-bank-pager`) o a un rodeo (`rowFor()`, `summaryText=" "`).

## 6. Tareas de migración por feature

Tamaño: S = menos de medio día, M = uno o dos días, L = más (incluye esperar al kit).

| Feature | Tarea | Bloqueada por | Tamaño |
| --- | --- | --- | --- |
| `core` | Reemplazar `src/app/core/ui/row-actions-menu` por `GenericDropdown iconOnly` o `actionsMode="menu"` en sus 6 usos y borrarlo. | 5.4 para las filas con acciones distintas | M |
| `core` | Mover `src/app/features/challenges/utils/persisted-view-mode.util.ts` a `core/` con su par de escritura y usarlo en las 14 pantallas con toggle (incluye decidir query param vs `localStorage` en consumo de IA). | - | S |
| `core` | Helper único de formato de fecha y número que lea el locale de `I18nPort`; reemplazar los 85 `'es-AR'` literales de forma incremental. | - | M |
| `admin` | `/admin/users`: tabla nativa a `GenericTable` (orden por columna en cliente, panel lateral, menú de acciones). | 5.2 | M |
| `admin` | `/admin/whitelist`: 3 tablas nativas y 3 skeletons a `GenericTable`; unificar formato de fecha. | - | M |
| `admin` | `/admin/notification-triggers`: tabla nativa a `GenericTable`. | - | S |
| `admin` | `/admin/audit`: quitar `sortable` de las columnas o pasar el orden al servidor; skeleton con `GenericSkeleton` en lugar de tabla nativa. | 5.1 para ordenar por columna | S |
| `admin` | `/admin/parameters`, `/admin/alerts`: kebab propio a `actionsMode="menu"`. | - | S |
| `admin` | `/admin/reports/builder`: paginador propio a `GenericPagination`. | - | S |
| `admin` | `caption` y `emptyMessage` en las 12 tablas de `admin/slices` que no los tienen (3.8). | - | S |
| `admin` | `/admin/parameters/:key/history` a `GenericListItem`. | 5.9 si necesita el diff bajo cada versión | S |
| `ia-governance` | `/admin/ia-governance/alerts`: cards propias y paginador propio a `GenericListItem` + `GenericPagination`. | 5.9 | M |
| `courses` | Participantes: tabla nativa a `GenericTable`; edición de rol/grupo con `GenericDropdown`; un solo control de orden. | 5.1, 5.4 | L |
| `courses` | Invitaciones: tabla nativa y paginador propio a `GenericTable` + `GenericPagination`; `priority` para las 9 columnas. | - | M |
| `courses` | `cohort-card`/`student-course-card`: componer `GenericCard`; vista lista con `GenericTable`. | - | M |
| `courses` | Asignar docente: selección con el modo del kit. | 5.6 | S |
| `courses` | Borrar `roster-table` y `cohort-staff-list` sin host. | - | S |
| `course-calibration` | `rubric-packs`, `shadow-runs`, `skills`, `presets` a `GenericListItem`; `caption` en las 7 tablas que no lo tienen. | 5.9 parcialmente | M |
| `challenges` | `app-bank-pager` y "cargar más" de evidencia a `GenericPagination`. | 5.8 para el pager compacto | M |
| `challenges` | `GenericCellName` en library, tracking, student attempts y catálogo docente; quitar filas "solo id". | 5.3 para quitar `rowFor()` | M |
| `challenges` | Catálogo docente: `selectedRowKey` en lugar de la clase propia; kebab a `actionsMode="menu"`; fit-page a `GenericFitPage`. | - | M |
| `challenges` | Borrar `theory-bank-table`, `quiz-list-table`, `challenge-history-table` sin host. | - | S |
| `ranking` | Agregar `scope="col"` a los `th` (arreglo inmediato); migrar a `GenericTable`. | 5.7 para la migración | S + L |
| `marketplace` | `shop-offer-card` sobre `GenericCard`; `catalog-page` y `student-orders-page` a `GenericFitPage`; persistir el toggle en las 3 pantallas. | - | M |
| `marketplace` | `course-inventory` a `GenericListItem`; metas con `actionsMode="menu"` en lugar de 5 botones. | 5.4 | M |
| `accounting` | Paginador del inventario a `GenericPagination` compacto; movimientos a `GenericListItem`. | 5.8, 5.9 | M |
| `notifications` | `notification-card` sobre `GenericCard`/`GenericListItem` para que la vista lista no sea solo una clase CSS. | 5.9 | M |
| `profile` | `caption` en las 3 tablas del perfil; persistir el toggle de alumnos. | - | S |
| `roadmap` | `caption` en la tabla de alumnos de progreso. | - | S |
| `surveys` | Reemplazar el volcado JSON por `GenericListItem` o `GenericTable` cuando exista el contrato. | contrato de backend | M |
| `docs` | Ajustar `list-views` §1 con la tabla de 4.1 (toggle solo en colecciones de exploración). | acuerdo del equipo | S |
