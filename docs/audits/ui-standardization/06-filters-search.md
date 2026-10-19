# 06. Filtros y búsqueda

Auditoría de cómo se buscan y filtran colecciones en `src/app/features/**` y `src/app/core/layout/**`. Agrupada según [`00-screen-map.md`](00-screen-map.md).

- Base: worktree `wt-ui-audit` (`develop`), `@2026-p4-fe/ui` 0.10.0. Tipos verificados en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` (en adelante `d.ts`).
- Análisis estático (grep y lectura). No se ejecutó la app ni los tests.
- Rutas relativas a la raíz del repo. Para abreviar, en las tablas `F/` = `src/app/features/`.
- Reglas de referencia: `docs/skills/list-views/SKILL.md` §2 (reset de página, contador anunciado), §3 (estado "filtrado sin resultados" con "Limpiar filtros") y §4 (orden de la barra: búsqueda, filtros, orden, `GenericViewToggle`; muchos filtros en `GenericDisclosure`, no en un modal).

## 1. Resumen

Encontré **31 búsquedas en 48 pantallas o componentes con filtros**, resueltos con **32 variantes repartidas en 9 dimensiones**:

| Dimensión | Variantes (n.º de pantallas) | Más común |
| --- | --- | --- |
| Componente de búsqueda | `GenericSearchField` (26), `GenericInput` (4), `<input>` nativo (1) | `GenericSearchField` (84 %) |
| Cuándo se aplica la búsqueda | instantánea en cliente (16), servidor en cada tecla sin debounce (3), debounce 300 ms (8), debounce 350 ms (2), botón o Enter (2) | debounce 300 ms entre las que van al servidor |
| Filtro de opción única | `GenericSelect` (18), `GenericSegmented` (8), `GenericTabs` (6), `GenericRadioGroup` (2), `GenericDropdown` envuelto en un menú propio (1), botones `genericButton` propios (1) | `GenericSelect` |
| Filtro de selección múltiple | `app-multi-select-dropdown` (1), desplegable propio inline (1), grupo de `GenericCheckbox` (1). `GenericFilterChips`: 0 | sin mayoría |
| Rango de fechas | par de `GenericInput type="date"` (6), par de `<input type="date">` nativos (2), `GenericInput` fecha + número de hora (1). `GenericDateTimeField`: 0 | `GenericInput type="date"` |
| Ubicación | barra arriba o cabecera (44), `<aside>` lateral (2), panel plegable propio (1), `GenericDisclosure` (1). `GenericDrawer`: 0 | barra arriba |
| Selector de entidad con búsqueda | `app-course-picker`/`app-searchable-select` (3), `GenericSearchField` + lista propia (1). `GenericCombobox`: 0 | propio |
| Estado en la URL | `toSignal(queryParamMap)` (8), `input()` con `withComponentInputBinding` (1), sin URL (39) | sin URL |
| Orden | `GenericSelect` (5), `GenericDropdown` (1), encabezados de tabla propios `tpi-sortable-th` (2) | `GenericSelect` |

**Estándar propuesto**: una barra de filtros arriba de la lista, con `role="search"`, en este orden: `GenericSearchField` (debounce de 300 ms cuando consulta al servidor), `GenericSelect` con etiqueta visible para cada filtro de opción única (`GenericSegmented` si son 2 a 4 opciones), `GenericFilterChips multiple` para selección múltiple, `GenericCheckbox` para booleanos y un par de `GenericInput type="date"` para rangos. Después vienen el orden (`GenericSelect`) y `GenericViewToggle size="control"`. Más de 3 filtros pasan a un `GenericDisclosure` "Filtros (n)". La barra cierra con "Limpiar filtros" (visible solo si hay alguno activo) y un contador visible `role="status"`. En las pantallas ruteadas el estado se refleja en la URL (`q`, filtros, `page` desde 1). Por qué:

- Es lo que ya usa la mayoría. `GenericSearchField` aparece en 26 de 31 búsquedas, `GenericSelect` es el filtro más frecuente (18 pantallas), 300 ms es el debounce de 8 de las 10 búsquedas con debounce y la barra arriba está en 44 de 48 pantallas.
- Cumple `list-views` §3-§4, que hoy solo `wallet-movements`, `users-list-page` y `notifications` cumplen casi completo.
- Usa componentes del kit que hoy no se aprovechan: `GenericFilterChips`, `GenericSearchField.showLabel` y `GenericViewToggle size="control"`.

**Conviene un componente compartido de layout** (`shared/ui/list-filter-bar`) y un helper de estado (`debouncedText` más sincronización con la URL), mientras se pide al kit un `GenericFilterBar` (sección 5). Hoy cada pantalla rearma la barra con su propio CSS, y la lógica de debounce está escrita 8 veces.

**Tres desvíos principales** (detalle en la sección 3):

1. **El filtro solo mira la página actual de una lista paginada en el servidor.** Pasa en `/courses` (vista docente) y en `/settings/calibration/history`. El usuario busca un curso que está en la página 2 y ve "sin resultados".
2. **Búsqueda y filtros sin URL en 39 de 48 pantallas y sin botón "Limpiar filtros" en 34.** Recargar o volver atrás pierde los filtros. Además hay 4 convenciones distintas para el mismo estado (`q` contra `search`, página desde 0 contra desde 1, `search` leído pero nunca escrito).
3. **Cinco controles de filtro propios en lugar del kit**: dos multiselección distintas en el backoffice, un menú de filtro sobre `GenericDropdown`, botones-chip sin `aria-pressed` en el chat y un `<input>` nativo que consulta al servidor en cada tecla. A eso se suman 3 búsquedas al servidor sin debounce.

## 2. Matriz

Columnas: pantalla; búsqueda (componente y cuándo se aplica); filtros (componentes); ubicación; si se refleja en la URL; "Limpiar"; contador de resultados; desvío del estándar; archivo:línea. "SR" = solo para lector de pantalla (región `aria-live`/`role="status"` oculta).

### 2.1 Inicio, cursos y calibración

| Pantalla | Búsqueda | Filtros | Ubicación | En URL | Limpiar | Contador | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/dashboard` (timeline) | `GenericSearchField size="sm"`, instantánea en cliente | 2 `GenericSelect` (tipo, orden) | barra arriba | no | no | no | búsqueda después de los filtros (orden invertido respecto de §4) | `F/dashboard/ui/home-timeline/home-timeline.component.ts:60-78`, `:214` |
| `/courses` (vista docente) | `GenericSearchField`, instantánea en cliente | `GenericTabs` (estado), `GenericSelect` de orden **sin `label` ni `ariaLabel`** | barra arriba | no | no (solo texto en vacío) | no | la búsqueda filtra solo la página cargada, pero la paginación es del servidor; select de orden sin nombre accesible | `F/courses/pages/course-list-page/course-list-page.component.ts:187-208`, `:572-576`, `:274-281` |
| `/courses` (vista alumno) | `GenericSearchField`, instantánea en cliente | `GenericTabs`, `GenericSelect` de orden sin label, `GenericSegmented` como selector de vista | barra arriba | no | no | no | `GenericSegmented` en lugar de `GenericViewToggle` (prohibido por `list-views` §1) | `F/courses/ui/student-courses/student-courses.component.ts:78-104` |
| `/courses/:cohortId/participants` | `GenericSearchField`, instantánea en cliente | 4 `GenericSelect` (orden, rol, grupo, estado) | barra arriba, 2 filas | no | sí, condicional | visible (en la pestaña) | orden duplicado: select y encabezados de tabla propios (`ui-kit#55`) | `F/courses/pages/cohort-participants-page/cohort-participants-page.component.html:12`, `:78-150`; `.ts:482-501`; `F/courses/ui/cohort-participants-table/cohort-participants-table.component.html:9-19` |
| `/courses/:cohortId/invitations` | `GenericInput` (sin `type="search"`), debounce 300 ms | `GenericSelect` (estado) | barra arriba | no | no | visible (resumen) | búsqueda sin ícono ni botón de borrar; paginación propia | `F/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:82-95`, `:190-211`; `.ts:47`, `:247` |
| `/courses/:cohortId/attendance/history` | no | 2 `GenericInput type="date"` y botón "Esta semana" | barra sobre la matriz | no | "Esta semana" hace de reset | SR (anuncio) | ninguno relevante | `F/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:197-212`, `:270` |
| `/courses/:cohortId/attendance/qr/:classId` (alertas) | no | 2 `GenericSelect` con placeholder "Todos" | barra arriba de la lista | no | no | visible ("n ocultas") | ninguno relevante | `F/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:151-163`, `:182-184` |
| `/courses/:cohortId/groups` (miembros) | `GenericSearchField`, **servidor en cada tecla** | no | arriba de la lista | no | botón borrar del campo | no | request por tecla (sin debounce) | `F/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:64-71`, `:354-357`; `F/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:436-440` |
| `/settings/calibration/skills` | `GenericSearchField`, debounce 300 ms | no | arriba | no | botón borrar | no | ninguno relevante | `F/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:8-14`; `.ts:85`; `F/course-calibration/data-access/catalogs.models.ts:87` |
| `/settings/calibration/presets` | `GenericSearchField`, debounce 300 ms | no | arriba | no | botón borrar | no | ninguno relevante | `F/course-calibration/pages/presets-page/presets-page.component.html:8`; `.ts:111` |
| `/settings/calibration/history` | no | `GenericSegmented` | arriba | no | no | visible ("página x de y, total") | el filtro se aplica solo a la página actual; el vacío dice "puede haber en otras páginas" | `F/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:47-68` |

### 2.2 Desafíos e intentos

| Pantalla | Búsqueda | Filtros | Ubicación | En URL | Limpiar | Contador | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/challenges` | `GenericSearchField`, debounce 300 ms (`debouncedText`) | `GenericTabs` (estado); 3 `GenericSelect` y `GenericSwitch` en un panel | barra arriba y panel plegable propio (botón con `aria-expanded` + `[hidden]`) | no (solo `cohortId`/`challenge` de contexto) | sí, con contador "(n)" | visible solo si hay 1 página, más SR | el panel duplica `GenericDisclosure`; comentario `ui-kit#113` desactualizado | `F/challenges/pages/challenge-list-page/challenge-list-page.component.html:23-119`, `:138`; `.ts:160`; `F/challenges/utils/debounced-text.util.ts:4-16` |
| `/challenges/library` | `GenericSearchField`, debounce 300 ms | no | barra arriba | no | solo en el estado vacío | SR | comentario `ui-kit#113` desactualizado | `F/challenges/pages/challenge-library-page/challenge-library-page.component.html:14-46`, `:148`; `.ts:89` |
| `/challenges/marketplace` | `GenericSearchField`, debounce 350 ms, Enter aplica | `GenericSelect` (dificultad) | barra arriba, `role="search"` | no | solo en el estado vacío | SR (total del servidor) | comentarios `ui-kit#113`/`#114` desactualizados | `F/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:19-61`, `:241`; `.ts:79`, `:312-316` |
| `/challenges/:id/attempts` (3 rutas) | `GenericSearchField`, instantánea en cliente | `GenericSelect` de curso con `[attr.aria-label]` (no usa el input `ariaLabel`); `GenericSelect` (estado) | barra arriba, `role="search"` | solo `courseId` | no | SR | `aria-label` puesto sobre el host en lugar del input del kit | `F/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:42-83`; `.ts:249`, `:446`, `:457` |
| `/attempts` | `GenericSearchField`, debounce 300 ms, Enter aplica | 2 `GenericSelect` (tipo, estado) | barra arriba | estado, tipo, página y tamaño sí; búsqueda **se lee pero nunca se escribe**; página desde 0 | solo en el estado vacío | no | etiqueta visible duplicada (`<span>` + `label`) | `F/challenges/pages/my-attempts-page/my-attempts-page.component.html:9-43`, `:76`; `.ts:95`, `:208-275` |
| `/challenges/theoretical/bank` | `GenericInput type="search"` + botón "Buscar" + "Limpiar"; solo Enter o botón | 2 `GenericSelect` (tipo, orden) | barra arriba | no | sí (solo la búsqueda) | visible | `SEARCH_DELAY_MS` y `SEARCH_MIN_LENGTH` declarados y sin uso | `F/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:53-56`, `:121-122`, `:152-186`, `:494-512` |
| `/challenges/theoretical/authoring/:id` (banco) | `GenericSearchField`, debounce 300 ms | `GenericSelect` (tipo) | arriba del panel | no | botón borrar | no | ninguno relevante | `F/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:2-14`; `F/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.ts:153`, `:658-661` |
| `/challenges/theoretical/generator/.../requests/:id` | no | `GenericSegmented` | arriba de la lista | no | no | no | ninguno relevante | `F/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:252-257` |
| `/challenges/practical/attempts/:id/evidence` | no | `GenericSegmented` (presets de rango); rango fecha-hora con `GenericInput type="date"` + `type="number"` dentro de `GenericDisclosure` | arriba del gráfico | no | no | no | rango armado a mano (no hay componente de rango) | `F/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-telemetry.component.html:23-50` |

### 2.3 Economía y marketplace

| Pantalla | Búsqueda | Filtros | Ubicación | En URL | Limpiar | Contador | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/accounting` | no | `GenericSegmented size="sm"` (curso) | cabecera | sí (`?course`) | no | no | ninguno relevante | `F/accounting/pages/accounting-page/accounting-page.component.html:20-27`; `.ts:126`, `:253`, `:270` |
| `/accounting` (movimientos) | `GenericSearchField`, instantánea en cliente | 2 `GenericSelect` (recurso, período) y 2 `GenericInput type="date"` si el período es "personalizado" | barra arriba | no | sí, en la barra y en el vacío | visible, `aria-live` | ninguno (referencia más completa del repo) | `F/accounting/ui/wallet-movements/wallet-movements.component.html:11-48`, `:76-78`, `:115`; `.ts:148-149` |
| `/accounting/inventory` | `GenericSearchField size="sm"` por grupo, instantánea en cliente | no | arriba de cada grupo | no | botón borrar | visible (n ítems) | paginación propia por grupo | `F/accounting/ui/economy-inventory/economy-inventory.component.html:200-207`, `:248-275` |
| `/marketplace` (lista de cursos) | no | `GenericSegmented` (alcance) | cabecera | no | no | SR | ninguno relevante | `F/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:93-97` |
| `/marketplace/course/:id/catalog` | `GenericSearchField size="lg"`, instantánea en cliente | `GenericRadioGroup` (tipo), `GenericCheckbox` (me alcanza); orden con `GenericDropdown` | `<aside>` lateral; en ≤ 900 px se apila arriba, sin drawer | no (estado por curso en memoria) | sí | visible, `role="status"` | orden con `GenericDropdown` (único caso); filtros en panel lateral | `F/marketplace/pages/catalog-page/catalog-page.component.ts:283-346`, `:404`, `:606`; `.css:220-232` |
| `/marketplace/course/:id/orders` | `GenericSearchField size="lg"`, instantánea en cliente | `GenericRadioGroup` (estado, con conteos) | `<aside>` lateral | no | no | visible (total) y SR | sin "Limpiar" | `F/marketplace/pages/student-orders-page/student-orders-page.component.ts:129-169`, `:356-357`, `:387-398` |
| `/marketplace/manage/:id` | `GenericSearchField` **sin `clearLabel`**, instantánea en cliente | `GenericTabs` (categoría), `GenericSegmented` (estado) | barra arriba | no | solo en el vacío | SR | `GenericViewToggle` solo con `groupLabel` (las otras etiquetas quedan en el valor por defecto, sin traducir) | `F/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:205-226`, `:240`, `:526` |
| `/marketplace/manage/:id/sales` | tabla de ofertas: `GenericSearchField`, instantánea en cliente | período: 2 `GenericInput type="date"`, debounce 400 ms | cabecera (`fieldset`) | no | sí ("limpiar período") | no | ninguno relevante | `F/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:27`, `:72-86`, `:226`; `F/marketplace/ui/sales-offers-table/sales-offers-table.component.ts:26-32` |
| `/marketplace/manage/:id/goals` | no | `GenericTabs` (estado) | barra arriba | no | no | SR | ninguno relevante | `F/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:119-124`, `:285` |

### 2.4 Gamificación, social y perfil

| Pantalla | Búsqueda | Filtros | Ubicación | En URL | Limpiar | Contador | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ranking`, `/ranking/:courseId` | no | `GenericSelect` (grupo) | cabecera | sí (`?group`) | no | no | ninguno relevante | `F/ranking/pages/ranking-page/ranking-page.component.html:21-28`; `.ts:384-385` |
| `/notifications` | `GenericSearchField`, debounce 300 ms | `GenericSelect` o grupo de `GenericCheckbox` (categorías), 2 `GenericSwitch`, 2 `GenericInput type="date"` | barra arriba (2 filas) | sí (`q`, `categories`, `unread`, `from`, `to`, `page` desde 1) | sí, en la barra y en el vacío | SR | ninguno (referencia de URL) | `F/notifications/ui/notification-filters/notification-filters.component.html:7-83`; `.ts:32`, `:135`; `F/notifications/pages/notifications-page/notifications-page.component.html:39`, `:66`; `.ts:133`, `:147`; `F/notifications/data-access/notification-filters.ts:93-146` |
| Panel de chat (topbar) | `GenericSearchField`, instantánea en cliente | botones `genericButton` como chips, con clase `role-filter-active` y **sin `aria-pressed`** | arriba del panel | no | botón borrar | no | duplica `GenericFilterChips`/`GenericSegmented`; el estado activo solo se ve | `F/chat/pages/chat-panel-page/chat-panel-page.component.html:13-37`; `.ts:150-157` |
| `/profile` (alumnos) | `GenericSearchField`, **servidor en cada tecla** | `GenericSelect` (curso) | barra arriba | no | botón borrar | no | request por tecla | `F/profile/pages/profile-students-panel/profile-students-panel.component.ts:73-88`, `:198-203`, `:238-241` |
| Roadmap, editor de entidad (pool de desafíos) | `GenericSearchField` + lista desplegable propia | no | dentro del modal | no | botón borrar | no | combobox con búsqueda hecho a mano; `<span aria-hidden>` como etiqueta visible en lugar de `showLabel` | `F/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:170-180`; `.ts:360-363` |

### 2.5 Backoffice y gobierno de IA

| Pantalla | Búsqueda | Filtros | Ubicación | En URL | Limpiar | Contador | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/users` | `GenericSearchField`, debounce 350 ms | 2 `app-multi-select-dropdown` (rol, estado); orden en encabezados propios | barra arriba, `role="search"` | sí (`q`, `role`, `status`, `page`, `sort`, `dir`), leído con `input()` | sí, en la barra y en el vacío | SR | multiselección propia; textos sin i18n | `F/admin/pages/users-list-page/users-list-page.component.html:6-48`, `:100`, `:113-116`; `.ts:48`, `:163-168`, `:346`, `:404-410` |
| `/admin/whitelist` | `GenericSearchField`, instantánea en cliente (pool de 1 request) | `GenericSegmented` (vista) | barra arriba | no | botón borrar | visible y SR | textos sin i18n | `F/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:6-19`, `:165-178`; `.ts:228-231` |
| `/admin/parameters` | `GenericSearchField` **sin `clearLabel`**, instantánea en cliente | no | cabecera | no | no | no | etiquetas sin i18n | `F/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:5-11`; `.ts:223` |
| `/admin/audit` | `GenericSearchField`, se aplica con el botón "Aplicar" | `GenericSelect` (entidad, período), multiselección propia (`<button aria-haspopup="listbox">` con `<input type="checkbox">` nativos), 2 `<input type="date">` nativos | barra arriba (grilla) y subfila de rango | no | sí | no (solo el pager) | 2.ª multiselección propia distinta de `app-multi-select-dropdown`; `aria-haspopup="listbox"` sobre checkboxes; fechas nativas | `F/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:1-150` |
| `/admin/alerts` | `GenericInput type="search"`, instantánea en cliente | `app-course-picker` | barra arriba | no | no | no | búsqueda sin ícono ni botón de borrar | `F/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:8-17`; `.ts:107` |
| `/admin/reports/kpis` | no | `app-course-picker`, 2 `GenericInput type="date"` | cabecera | no | no | no | selector de curso propio | `F/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:15-41` |
| `/admin/reports/teacher[/:courseId]` | `GenericInput type="search"`, en cliente, mínimo 2 letras | 2 `app-teacher-panel-filter-menu` (sobre `GenericDropdown`) | barra arriba | no | no | SR | menú de filtro propio, duplica `GenericCombobox` ("Riesgo: Alto") | `F/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:100-130`, `:175`; `.ts:87`, `:269`; `F/admin/slices/16-teacher-panel/ui/filter-menu/filter-menu.component.html:1` |
| `/admin/llm/golden-set/governance` | consulta auditada: `GenericTextarea` (motivo) + `GenericInput` + "Buscar" | no | panel | no | no | paginación | formulario de consulta (motivo obligatorio), no es un filtro de lista: fuera del estándar con justificación | `F/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:23-48` |
| `/admin/ia-governance/alerts` | `<input type="text">` nativo (ID de curso), **servidor en cada tecla** | no | cabecera | no | no | no | control nativo; obliga a tipear un ID en lugar de elegir un curso; textos sin i18n | `F/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:51-62`, `:374`, `:420-424` |
| `/admin/ai-consumption` | no | `GenericSelect` (mes), `GenericCheckbox` | `fieldset` arriba | no | no | no | ninguno relevante | `F/admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts:57-71` |
| `/admin/ai-consumption/providers` | no | `GenericCheckbox` | barra arriba | sí (`include_non_ai`, `view`) | no | no | ninguno relevante | `F/admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:94`, `:393-399`, `:507-511` |
| `/admin/ai-consumption/domains` | no | 2 `<input type="date">` nativos, `GenericCheckbox` | barra arriba, `role="search"` | sí (`from`, `to`, `include_non_ai`, `view`) | no | no | fechas nativas | `F/admin/slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component.ts:64-100`, `:212-279` |
| `/admin/ai-consumption/timeseries` | no | `GenericSegmented` (granularidad), `GenericSelect`, 2 `GenericInput type="date"`, `GenericCheckbox` | barra arriba | sí | no | no | ninguno relevante | `F/admin/slices/17-ai-consumption/ui/timeseries-filters/timeseries-filters.component.ts:35-75`; `F/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.ts:188`, `:557-567` |
| `/admin/ai-consumption/users` | no | `GenericTabs` (rol), `app-course-picker` | barra arriba | no | no | SR | selector de curso propio | `F/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:72-89` |

### 2.6 Shell (`core/layout`)

No hay filtros propios en `core/layout/**`. El único buscador del shell es el panel de chat que monta `src/app/core/layout/topbar/topbar.component.ts:30` (fila "Panel de chat" en 2.4). `account-preferences` usa `GenericSegmented` para preferencias (tema, idioma), no para filtrar (`src/app/core/layout/account-preferences/account-preferences.component.html:6`).

Fuera de la matriz: `F/chat/pages/admin-support-page/admin-support-page.component.ts:55-59` (búsqueda con `GenericInput`) no tiene ruta ni host (`00-screen-map.md` §5).

## 3. Desvíos ordenados por impacto

| # | Desvío | Pantallas | ¿Lo ve el usuario? | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | **Filtro en cliente sobre una página del servidor.** La búsqueda o el filtro solo recorren la página cargada, así que un resultado de otra página no aparece | 2 (`/courses` vista docente, `/settings/calibration/history`) | sí: "sin resultados" con datos que existen | `F/courses/pages/course-list-page/course-list-page.component.ts:572-576` contra `:274-281`; `F/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:61-68` |
| 2 | **Sin estado en la URL.** Recargar, compartir o volver atrás pierde búsqueda y filtros | 39 de 48 | sí | sección 2, columna "En URL" |
| 3 | **Convenciones de URL incompatibles** donde sí hay URL: `q` (`users`, `notifications`) contra `search` (`my-attempts`); página desde 1 (`users`, `notifications`) contra desde 0 (`my-attempts`); lectura por `input()` (`users`) contra `toSignal(queryParamMap)` (7 pantallas); `my-attempts` lee `search` pero no lo escribe nunca | 9 | sí (enlaces y "atrás" se comportan distinto) | `F/challenges/pages/my-attempts-page/my-attempts-page.component.ts:95`, `:218-232`, `:265`; `F/admin/pages/users-list-page/users-list-page.component.ts:163-168`; `F/notifications/data-access/notification-filters.ts:93-146` |
| 4 | **"Limpiar filtros" ausente o solo en el estado vacío** (§3 de `list-views` lo pide en el estado filtrado; el estándar lo agrega a la barra) | sin botón: 34 (9 de ellas solo tienen la cruz del campo); solo en el vacío: 4 (`library`, `marketplace`, `my-attempts`, `catalog-manage`) | sí | sección 2, columna "Limpiar" |
| 5 | **Controles de filtro propios** en lugar del kit: `app-multi-select-dropdown`, multiselección inline de auditoría, `app-teacher-panel-filter-menu`, botones-chip del chat, `<input>` nativo de gobernanza | 5 | sí (aspecto y teclado distintos); el chat y la auditoría tienen problemas de accesibilidad (sin `aria-pressed`; `aria-haspopup="listbox"` sobre checkboxes) | `F/admin/ui/multi-select-dropdown/multi-select-dropdown.component.ts:20-32`; `F/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:20-90`; `F/admin/slices/16-teacher-panel/ui/filter-menu/filter-menu.component.ts:12-17`; `F/chat/pages/chat-panel-page/chat-panel-page.component.html:23-37`; `F/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:53-61` |
| 6 | **Búsqueda al servidor sin debounce**: un request por tecla | 3 (`groups`, `profile` alumnos, `ia-governance/alerts`) | sí (parpadeo, resultados que llegan desordenados) | `F/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:354-357`; `F/profile/pages/profile-students-panel/profile-students-panel.component.ts:238-241`; `F/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:420-424` |
| 7 | **Cuatro formas de disparar la búsqueda** (instantánea, debounce, Enter, botón "Buscar"/"Aplicar") y **8 definiciones del tiempo de debounce** (300 × 6, 350 × 2), más una constante de 500 sin uso | 10 con debounce, 2 con botón | sí (la misma acción responde distinto) | `F/challenges/utils/debounced-text.util.ts:4`; `F/course-calibration/data-access/catalogs.models.ts:87`; `F/courses/pages/cohort-invitations-page/cohort-invitations-page.component.ts:47`; `F/notifications/ui/notification-filters/notification-filters.component.ts:32`; `F/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.ts:153`; `F/challenges/pages/my-attempts-page/my-attempts-page.component.ts:215`; `F/admin/pages/users-list-page/users-list-page.component.ts:48`; `F/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.ts:79`; `F/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:53` |
| 8 | **Contador de resultados ausente o solo para lector de pantalla** (§3 de `list-views`: "Result count announced") | sin contador: 26; solo SR: 11 | sí | sección 2, columna "Contador" |
| 9 | **Seis formas de filtro de opción única** (`GenericSelect`, `GenericSegmented`, `GenericTabs`, `GenericRadioGroup`, menú sobre `GenericDropdown`, botones propios). `GenericTabs` implementa el patrón ARIA de pestañas (`d.ts:1910-1935`), pensado para alternar paneles, no para filtrar una lista | 6 con `GenericTabs`, 2 con `GenericRadioGroup` | sí | sección 2, columna "Filtros" |
| 10 | **Búsqueda con `GenericInput`** (sin ícono ni botón de borrar; tres con `type="search"` y una sin él) | 4 | sí | `F/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:83-88`; `F/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:154-161`; `F/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:8-15`; `F/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:101-109` |
| 11 | **Rangos de fecha con `<input type="date">` nativo** o fecha + número a mano | 3 | sí (estilo y validación distintos) | `F/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:128-150`; `F/admin/slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component.ts:71-90`; `F/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-telemetry.component.html:32-50` |
| 12 | **Selects sin nombre accesible correcto**: orden sin `label`/`ariaLabel` y `[attr.aria-label]` sobre el host en lugar del input `ariaLabel` (`d.ts:1648`) | 3 | solo con lector de pantalla | `F/courses/pages/course-list-page/course-list-page.component.ts:204-208`; `F/courses/ui/student-courses/student-courses.component.ts:91-95`; `F/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:42-49` |
| 13 | **Comentarios de deuda ya resueltos por el kit 0.10**: `ui-kit#113` (altura del toggle) se resuelve con `GenericViewToggle size="control"` (`d.ts:3134-3140`) y `ui-kit#114` (etiqueta visible) con `GenericSearchField.showLabel` (`d.ts:3064`). Los workarounds siguen en el código: `<span>` con la etiqueta duplicada en `my-attempts` y `entity-editor-dialog` | 5 | parcialmente (desalineación de alturas, etiqueta duplicada) | `F/challenges/pages/challenge-list-page/challenge-list-page.component.html:56`; `F/challenges/pages/challenge-library-page/challenge-library-page.component.html:22`; `F/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:20`, `:38`; `F/challenges/pages/my-attempts-page/my-attempts-page.component.html:11`; `F/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:172` |
| 14 | **Panel de filtros plegable propio** (botón con `aria-expanded` y `[hidden]`) en lugar de `GenericDisclosure` (`d.ts:3159`), que `list-views` §4 indica para "muchos filtros" | 1 | sí | `F/challenges/pages/challenge-list-page/challenge-list-page.component.html:41-101` |
| 15 | **Sin solución móvil para filtros laterales**: el `<aside>` se apila arriba de la lista en ≤ 900 px y empuja los resultados hacia abajo. Ninguna pantalla usa `GenericDrawer` para filtros | 2 | sí, en mobile | `F/marketplace/pages/catalog-page/catalog-page.component.css:220-232`; `F/marketplace/pages/student-orders-page/student-orders-page.component.ts:129-133` |

## 4. Propuesta de estándar

### 4.1 Reglas

| Pieza | Estándar | Valores por defecto | Cuándo no |
| --- | --- | --- | --- |
| Contenedor | `<div class="filter-bar" role="search" [attr.aria-label]>` arriba de la lista, `display: flex; flex-wrap: wrap; gap: var(--space-3)` | etiqueta "Filtros de &lt;entidad&gt;" | listas dentro de un modal o drawer: sin `role="search"` |
| Búsqueda | `GenericSearchField` (`d.ts:3051`) con `label`, `placeholder` y `clearLabel` traducidos | `size="md"`, `showLabel=false` (pasa a `true` si los demás controles muestran etiqueta) | nunca `GenericInput` ni `<input>` para buscar |
| Disparo | lista paginada en el servidor: debounce de **300 ms** con un único helper; Enter aplica de inmediato; vaciar aplica de inmediato. Lista acotada en memoria: instantáneo | 300 ms | consultas auditadas o costosas: botón explícito (caso gobernanza) |
| Opción única | `GenericSelect` (`d.ts:1636`) con `label` visible y primera opción "Todos" (`value: ''`) | `variant="native"` | 2 a 4 opciones cortas y siempre visibles: `GenericSegmented` (`d.ts:3087`). No usar `GenericTabs` ni `GenericRadioGroup` para filtrar |
| Selección múltiple | `GenericFilterChips` (`d.ts:3110`) con `multiple=true` | `count` en cada opción si el backend lo da | más de ~8 opciones: sigue hasta que el kit tenga un multiselect desplegable (sección 5) |
| Booleano | `GenericCheckbox` (`d.ts:1744`) | etiqueta en positivo ("Solo obligatorios") | `GenericSwitch` queda para preferencias que se guardan, no para filtros |
| Rango de fechas | dos `GenericInput type="date"` ("Desde", "Hasta") con `min`/`max` cruzados y `error` en "Hasta" | vacío = sin límite | con hora: dos `GenericDateTimeField` (`d.ts:1535`) |
| Entidad con búsqueda (curso, desafío) | por ahora `app-course-picker`; migrar a `GenericCombobox` (`d.ts:3379`) cuando el kit agregue búsqueda | `size="sm"` en barras | |
| Orden | `GenericSelect` con `label="Ordenar por"` en la barra, o `GenericTable` con columnas `sortable` (`d.ts:550`, `:672`); nunca las dos a la vez | | |
| Vista | `GenericViewToggle size="control"` al final | | |
| Más de 3 filtros | los secundarios van en `GenericDisclosure title="Filtros" [count]="activos"` debajo de la barra | cerrado; se abre si hay filtros secundarios activos | no usar modal. `GenericDrawer side="bottom"` solo si con el disclosure la lista queda debajo del pliegue en 320 px (hoy no hay ningún caso) |
| Limpiar | `GenericButton variant="ghost" size="sm"` "Limpiar filtros (n)" al final de la barra, visible solo con algún filtro activo; el mismo botón en el `GenericEmptyState` de "filtrado sin resultados" | | |
| Contador | `<p class="results-count" role="status">` visible: "n resultados" con el total del servidor | se actualiza al aplicar filtros | |
| URL | pantallas ruteadas: `q`, cada filtro por nombre, `sort`, `page` desde 1 y `size`; leer con `toSignal(route.queryParamMap)`; escribir con `router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true })`; omitir los valores por defecto | | componentes embebidos (paneles, modales, topbar): estado local |
| Paginación | cualquier cambio de búsqueda, filtro, orden o tamaño vuelve a `page = 0` (`list-views` §2); si la lista pagina en el servidor, el filtro también va al servidor | | |

### 4.2 Snippet

```html
<div class="filter-bar" role="search" [attr.aria-label]="'challenges.filters.label' | t">
  <generic-search-field
    class="filter-search"
    [label]="'challenges.filters.search' | t"
    [placeholder]="'challenges.filters.searchPlaceholder' | t"
    [clearLabel]="'common.filters.clearSearch' | t"
    [value]="typedQuery()"
    (valueChange)="typedQuery.set($event)"
    (keydown.enter)="applyQueryNow()"
  />
  <generic-select
    [label]="'challenges.filters.status' | t"
    [options]="statusOptions()"
    [value]="filters().status"
    (valueChange)="setFilter('status', $event)"
  />
  <generic-filter-chips
    [label]="'challenges.filters.difficulty' | t"
    [multiple]="true"
    [options]="difficultyOptions()"
    [value]="filters().difficulty"
    (valueChange)="setFilter('difficulty', $event)"
  />
  <generic-select
    [label]="'common.filters.sortBy' | t"
    [options]="sortOptions()"
    [value]="filters().sort"
    (valueChange)="setFilter('sort', $event)"
  />
  @if (activeFilterCount() > 0) {
    <generic-button variant="ghost" size="sm" (click)="clearFilters()">
      {{ 'common.filters.clear' | t: { n: activeFilterCount() } }}
    </generic-button>
  }
  <generic-view-toggle size="control" [(mode)]="view" ... />
</div>
<p class="results-count" role="status">
  {{ 'common.filters.results' | t: { n: total() } }}
</p>
```

```ts
// Read from the URL, write back without stacking history entries.
private readonly params = toSignal(this.route.queryParamMap, {
  initialValue: this.route.snapshot.queryParamMap,
});
readonly filters = computed(() => readFilters(this.params()));
readonly typedQuery = linkedSignal(() => this.filters().q);
private readonly appliedQuery = debouncedText(() => this.typedQuery()); // 300 ms, shared helper

constructor() {
  effect(() => this.writeParams({ q: this.appliedQuery() || null, page: null }));
}
```

### 4.3 ¿Componente compartido?

Sí, en dos piezas y sin duplicar nada del kit:

1. **`src/app/shared/ui/list-filter-bar/`**: solo layout, con slots (`[search]`, `[filters]`, `[more]` dentro de un `GenericDisclosure`, `[end]` para orden y vista), más el botón "Limpiar filtros (n)" y el contador `role="status"`. Entradas: `label`, `activeCount`, `total`, `clearLabel`, `resultsLabel`; salida `cleared`. Reemplaza el CSS de barra que hoy repite cada pantalla (`.toolbar`, `.filters`, `.filter-bar`, `.toolbar-section`, `.bank-filters`, `.command`, `.param-filters`).
2. **`src/app/shared/util/list-query/`**: mover `debouncedText` desde `F/challenges/utils/debounced-text.util.ts` y agregar `listQueryParams()` (lee y escribe `q`/filtros/`page`/`size`/`sort` con la convención de 4.1). Así se eliminan las 8 constantes de debounce y las 3 convenciones de URL.

En paralelo, abrir el issue de la sección 5 para que el kit absorba la barra (`GenericFilterBar`). Cuando exista, `list-filter-bar` se borra.

## 5. Faltantes del kit (borrador de issue, no publicado)

> **Repo**: `2026-P4-FE/2026-PIV-TPI-UI-KIT`
> **Título**: Filtros de listas: debounce en `GenericSearchField`, `GenericFilterBar`, rango de fechas, multiselect desplegable y combobox con búsqueda
>
> **Contexto**: auditoría de filtros del front (`docs/audits/ui-standardization/06-filters-search.md`, 48 pantallas). Con 0.10.0 cada pantalla rearma la barra de filtros y reimplementa piezas que el kit no ofrece. Resultado: 5 controles de filtro propios y 8 definiciones distintas de debounce.
>
> **Pedidos** (ordenados por impacto):
>
> 1. **`GenericSearchField`: `debounce` (ms) y salida `submitted`**. Hoy solo expone `value` (`model`) sin retardo (`d.ts:3051-3085`); 10 pantallas escriben su propio `setTimeout` y 2 agregan `(keydown.enter)` a mano. Propuesta: `debounce = 0` por defecto, `valueChange` sigue inmediato, y se agregan `debouncedValueChange` y `submitted` (Enter o borrar).
> 2. **`GenericFilterBar`**: contenedor con `role="search"`, slots de búsqueda, filtros, "más filtros" (disclosure) y extremo (orden y vista), botón "Limpiar filtros (n)" y contador con `role="status"`. Entradas: `label`, `activeCount`, `total`, `clearLabel`, `resultsLabel`, `moreLabel`; salida `cleared`. En ≤ 600 px los filtros secundarios se pliegan.
> 3. **`GenericDateRangeField`** (solo fecha): dos campos "Desde/Hasta" con `min`/`max` cruzados, un error común y `value: { from: string; to: string }`. `GenericDateTimeField` (`d.ts:1535`) exige hora. Hoy hay 6 pares de `GenericInput type="date"`, 2 pares nativos y un rango fecha + hora armado con `type="number"`.
> 4. **Multiselect desplegable**: `GenericSelect` con `multiple` o un `GenericMultiSelect` (botón con resumen "Rol: 2 seleccionados", popover con checkboxes, "Seleccionar todos" y "Limpiar"). `GenericFilterChips` (`d.ts:3110`) no escala a listas largas (tipos de evento de auditoría). Hoy hay dos implementaciones propias en el backoffice.
> 5. **`GenericCombobox` con búsqueda**: input `searchable` que filtre las opciones al tipear (sin acentos ni mayúsculas) y `placeholder`. Hoy `GenericCombobox` (`d.ts:3379-3415`) solo abre una lista fija; el front mantiene `app-searchable-select` y un combobox a mano en el editor de roadmap.
> 6. **`GenericSelect`: `size`** (`sm`/`md`) para alinearlo con `GenericCombobox size="sm"` ("compact 32px variant used in filter bars", `d.ts:3388`) y `GenericSearchField size`.
>
> **Criterio de aceptación**: los 6 puntos con ejemplos en el showcase, anuncio de cambios por `aria-live` y navegación por teclado según WAI-ARIA (combobox, listbox y disclosure).

## 6. Tareas de migración por feature

Prerrequisito (S): crear `shared/util/list-query` (mover `debouncedText` y agregar `listQueryParams`) y `shared/ui/list-filter-bar`, más las claves `common.filters.*` en `es.json` y `en.json`.

| Feature | Tareas | Tamaño |
| --- | --- | --- |
| `courses` | `/courses`: llevar la búsqueda al servidor o cargar todo antes de filtrar (desvío 1); dar `label` a los selects de orden; usar `GenericViewToggle` en la vista alumno. `participants`: dejar un solo mecanismo de orden; agregar URL. `invitations`: `GenericSearchField` y `GenericPagination`. `groups`: debounce. URL y "Limpiar" en las cinco listas | L |
| `course-calibration` | `history`: filtrar en el servidor o sobre el conjunto completo. `skills`/`presets`: usar el debounce compartido y agregar contador | S |
| `challenges` | `challenge-list`: reemplazar el panel propio por `GenericDisclosure`; sacar los comentarios `ui-kit#113/#114` y usar `size="control"`/`showLabel` (también en `library`, `marketplace`). `my-attempts`: escribir `search` en la URL como `q`, página desde 1, quitar la etiqueta duplicada. `theory-bank`: `GenericSearchField` con debounce y borrar constantes sin uso. `student-attempts`: input `ariaLabel`, "Limpiar", URL. Contador visible en las seis listas | L |
| `accounting` | `wallet-movements` ya cumple: solo URL. `economy-inventory`: `GenericPagination` en lugar del pager propio (también lo cubre la auditoría de paginación) | S |
| `marketplace` | `catalog`: orden con `GenericSelect`, URL, y en mobile pasar el `<aside>` a `GenericDisclosure`. `orders`: "Limpiar" y lo mismo en mobile. `catalog-manage`: `clearLabel`, etiquetas de `GenericViewToggle`, "Limpiar" en la barra. Reemplazar `GenericTabs` usados como filtro por `GenericSegmented`/`GenericSelect` (`catalog-manage`, `goals-manage`) | M |
| `notifications` | ya es la referencia de URL; solo pasar el contador de SR a visible y migrar a `list-filter-bar` | S |
| `chat` | botones de rol a `GenericFilterChips` (o `GenericSegmented`) con estado accesible | S |
| `profile` | `profile-students-panel`: debounce y URL | S |
| `dashboard` | `home-timeline`: búsqueda primero en la barra (orden §4) | S |
| `roadmap` | `entity-editor-dialog`: `showLabel` en lugar del `<span>`; combobox con búsqueda cuando el kit lo tenga (sección 5, punto 5) | S |
| `admin` | `users-list-page`: `app-multi-select-dropdown` a `GenericFilterChips` (o al multiselect del kit), i18n de textos, URL con `toSignal`. `admin-audit`: reemplazar la multiselección inline y las fechas nativas, contador visible. `teacher-panel` y `alerts`: `GenericSearchField` y `filter-menu` a `GenericSelect`/`GenericCombobox`. `domains-ranking`: fechas con `GenericInput`. `parameters`/`whitelist`: `clearLabel`, i18n y URL | L |
| `ia-governance` | `governance-alerts`: `<input>` nativo a un selector de curso (`app-course-picker` y después `GenericCombobox`) con debounce, más i18n | M |
