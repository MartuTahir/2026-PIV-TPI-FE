# 07. Controles de selección

Auditoría de cómo la app resuelve "elegir uno o varios valores": listas desplegables, grupos de radio, segmentados, tarjetas de opción, listas de checkbox, interruptores, menús y los controles propios que los duplican.

- Base analizada: worktree `wt-ui-audit`, `develop` en `aa5f9614f`. Alcance: `src/app/features/**` y `src/app/core/layout/**`, sin `*.spec.ts`.
- API del kit verificada en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` (`@2026-p4-fe/ui` 0.10.0). Las referencias `d.ts:NNNN` apuntan a ese archivo. Donde hizo falta saber qué renderiza un componente, se leyó la plantilla compilada en `fesm2022/` del mismo paquete.
- Análisis estático (grep y lectura). No se ejecutó la app ni los tests.
- Agrupación por funcionalidad según `docs/audits/ui-standardization/00-screen-map.md`.
- Todas las rutas son relativas a la raíz del repo.

## 1. Resumen

**Hay 25 formas distintas de resolver 5 problemas de selección**: 8 componentes del kit y 17 implementaciones propias (tabla 1.1). El kit cubre el caso más común: `GenericSelect` aparece **129 veces** en 70 archivos, siempre con `variant` nativo (por defecto). Nadie usa `variant="listbox"`, `groups` ni el input `ariaLabel` (`d.ts:1647`, `d.ts:1659`, `d.ts:1661`). `GenericCombobox` y `GenericFilterChips` tienen **0 usos**.

| Problema | Formas encontradas | La más común | Estándar propuesto |
| --- | --- | --- | --- |
| Elegir 1 de N en una lista desplegable | `GenericSelect` (129), `<select>` nativo (8), `GenericDropdown` usado como selector de valor (3 sitios, 5 usos), menú propio `role="menu"` con check (1), listbox propio (1) | `GenericSelect` | `GenericSelect` con `label` (o `ariaLabel`) |
| Elegir 1 de N con búsqueda | `app-searchable-select` (1 componente, 8 usos vía `app-course-picker`), combobox propio del modal de comisión (2), lista filtrable propia del editor de nodos (1), `GenericSelect` sin búsqueda sobre listas largas (4) | `app-searchable-select` | Faltante del kit (ui-kit#162). Mientras tanto, `app-searchable-select` |
| Elegir varios de N | lista de `GenericCheckbox` (26 checkbox dentro de listas), `app-multi-select-dropdown` (2 usos), multiselección propia de auditoría (1), menú `menuitemcheckbox` (1), checkbox nativos (14 en 3 archivos) | lista de `GenericCheckbox` | `GenericCheckbox` dentro de `fieldset`/`legend`; `GenericFilterChips` con `multiple` para filtros |
| Elegir 1 entre pocas opciones visibles | `GenericSegmented` (30), `GenericRadioGroup` (18), `GenericSelect` con 2 o 3 opciones fijas (50), `GenericOptionCards` (3), radios propios `role="radio"` (2), pills propias (3 grupos), grupos `aria-pressed` propios (2), radios nativos con vista previa (1), checkbox usado como radio (1) | `GenericSelect` (por volumen), `GenericSegmented` entre los visibles | Regla de decisión de la sección 4 |
| Encendido/apagado | `GenericSwitch` (25), `GenericCheckbox` suelto (28), `app-toggle-switch` (definido, sin uso) | `GenericCheckbox` | `GenericSwitch` para efecto inmediato, `GenericCheckbox` para formularios que se envían |

**Estándar propuesto**: `GenericSelect` como control por defecto para 1 de N (es más de la mitad de los usos de 1 de N y el único con label, hint, error, placeholder y grupos), más una **regla de decisión explícita** (sección 4) que manda a `GenericSegmented`, `GenericRadioGroup` u `GenericOptionCards` cuando las opciones son pocas y conviene verlas todas, y a un combobox con búsqueda cuando son muchas. Motivo: hoy el criterio depende del equipo. El mismo dato se elige con controles distintos (dificultad: `GenericSelect` en 5 pantallas; desafíos del pool: `GenericSelect` sin búsqueda en un lado y una lista filtrable propia en otro), y 50 `GenericSelect` esconden detrás de un clic 2 o 3 opciones que cabrían a la vista.

**Hallazgo de accesibilidad (lo que vio axe)**: el `select-name` del `/courses` del docente viene de `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:204`. El `<generic-select>` de orden no tiene `label` ni `ariaLabel`, y el `role="group"` con `aria-label` que lo envuelve (`:203`) nombra al grupo, no al `<select>`. El kit pone `aria-label` en el `<select>` solo desde `ariaLabel` y solo cuando no hay `label` (plantilla de `GenericSelect` en `fesm2022`). **11 de los 129 `GenericSelect` no tienen nombre accesible**: 6 sin nada y 5 con `[attr.aria-label]` en el host, que nunca llega al `<select>` (sección 3, D1).

### 1.1 Las 25 formas

Del kit (8): `GenericSelect`, `GenericSegmented`, `GenericRadioGroup`, `GenericOptionCards`, `GenericMultipleChoice`, `GenericCheckbox`, `GenericSwitch`, `GenericDropdown`.

Propias (17):

1. `<select>` nativo.
2. `app-searchable-select`: combobox con filtro (`src/app/features/admin/ui/searchable-select/searchable-select.component.ts:60`).
3. Combobox propio del modal de comisión (`src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:162`).
4. Lista filtrable del pool de desafíos (`src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:197`).
5. `app-multi-select-dropdown` (`src/app/features/admin/ui/multi-select-dropdown/multi-select-dropdown.component.html:39`).
6. Multiselección propia de auditoría (`src/app/features/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:50`).
7. Listas de checkbox nativos (`course-cohort-form-modal.component.ts:259`).
8. Menú `role="menu"` usado para elegir un valor (`src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:136`).
9. Menú `menuitemcheckbox` (`src/app/features/courses/ui/participant-groups-menu/participant-groups-menu.component.html:16`).
10. Listbox propio del selector de curso del chat (`src/app/features/chat/ui/chat-panel-course-picker/chat-panel-course-picker.component.html:29`).
11. Chips `role="radio"` (`src/app/features/admin/pages/user-role-page/user-role-page.component.html:32`).
12. Tarjetas `role="radio"` (`src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-mode-step.component.html:4`).
13. Radios nativos con vista previa (`src/app/features/challenges/theoretical-challenges/ui/presentation-mode-picker/presentation-mode-picker.component.ts:62`).
14. Pills de botón (`course-cohort-form-modal.component.ts:108`, `:229`, `:654`).
15. Grupos de botones con `aria-pressed` (`src/app/features/chat/ui/teacher-student-picker/teacher-student-picker.component.ts:52`, `src/app/features/challenges/practical-challenges/evidence/ui/evidence-confidence-breakdown/evidence-confidence-breakdown.component.ts:53`).
16. `GenericCheckbox` usado como radio (`src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:140`).
17. `app-toggle-switch` (`src/app/features/challenges/theoretical-challenges/ui/toggle-switch/toggle-switch.component.ts:16`), sin ningún uso.

Fuera del conteo, porque el kit no tiene equivalente (sección 5): selectores visuales de color e ícono (`cohort-color-picker`, `accent-picker`, `item-icon-picker`, íconos en `badges-catalog-page` y `entity-editor-dialog`, HUD de `harbor`), sugerencias de mención del chat y menú contextual del editor práctico. La navegación `role="menuitem"` de `src/app/features/courses/ui/cohort-professor-nav/cohort-professor-nav.component.ts:34` es navegación, no selección, y queda fuera del alcance.

### 1.2 Lo que el kit ofrece (verificado en el `.d.ts`)

| Componente | Línea `d.ts` | Inputs relevantes | Búsqueda | Selección | Nombre accesible |
| --- | --- | --- | --- | --- | --- |
| `GenericSelect` | 1636 | `label`, `ariaLabel`, `placeholder`, `hint`, `error`, `required`, `disabled`, `options`, `groups`, `variant: 'native' \| 'listbox'`, `value` (model). Opción: `value`, `label`, `disabled`, `badge`, `marker` (1621) | No (type-ahead nativo; el listbox tiene type-ahead de una letra) | Simple | `<label for>` visible o `aria-label` desde `ariaLabel` |
| `GenericCombobox` | 3379 | `label` (prefijo), `ariaLabel`, `options` (`value`, `label`), `size: 'sm' \| 'md'`, `disabled`, `value` | No (ui-kit#162) | Simple | `ariaLabel` o `label` |
| `GenericDropdown` | 502 | `label`, `items: GenericMenuItem[]`, `align`, `iconOnly`, salida `itemSelect` | No | Acción, no guarda valor | `label` |
| `GenericRadioGroup` | 1815 | `name` (requerido), `options` (`value`, `label`, `description`, `disabled`), `label`, `error`, `required`, `value`. Sin `disabled` de grupo, sin `hint`, sin orientación | No | Simple | `<legend>` desde `label`; sin `label` no hay nombre |
| `GenericSegmented` | 3087 | `options` (`value`, `label`, `count`, `disabled`), `value`, `label`, `size` | No | Simple | `role="group"` con `aria-label` = `label`; sin label visible |
| `GenericOptionCards` | 3212 | `name`, `label`, `options` (`title`, `description`, `icon`, `item`, `tag`, `color`, `disabled`), `value` | No | Simple | `<legend>` oculta desde `label` |
| `GenericMultipleChoice` | 2638 | `question`, `options` (`id`, `label`, `disabled`), `value`, `disabled`, `showResult`, `correctOptionId` | No | Simple | `aria-labelledby` al texto de `question` |
| `GenericCheckbox` | 1744 | `label`, `description`, `error`, `disabled`, `checked`. Sin `ariaLabel`, sin componente de grupo | No | Booleano | `label` |
| `GenericSwitch` | 1026 | `label`, `hint`, `disabled`, `checked` | No | Booleano | `label` |
| `GenericFilterChips` | 3110 | `label`, `options` (`value`, `label`, `count`, `disabled`), `value: string[]`, `multiple` (3118), `disabled` | No | Simple o múltiple | `label` |
| `GenericPagination` | 2980 | `pageSize` (model), `pageSizeOptions` (2988), `pageSizeLabel` | - | Tamaño de página | `pageSizeLabel` |

## 2. Matriz por pantalla

Columnas: **N° opc.** = cantidad de opciones (número si es fija; "din." si depende de datos); **Búsq.** = permite filtrar escribiendo; **S/M** = simple o múltiple; **Origen** = `fija` (constante del front), `serv.` (llega del backend) o `datos` (sale del contenido que se edita o responde); **Vacío** = cómo se representa "sin valor" o "todos" (`ph` = `placeholder` del kit, `'ALL'`/`''` = opción explícita con ese valor, `-` = no hay); **Label** = `sí` (visible), `aria` (solo `ariaLabel` o `label` de grupo), `NO` (sin nombre accesible), `host` (`aria-label` en el host, que no llega al control). La regla de decisión que define el "desvío" está en la sección 4.

### 2.1 Acceso público, autenticación y onboarding (`auth`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/login` y demás (`AuthStage`) | Tema de color | `GenericSegmented` sm | din. (fija) | no | S | fija | - | aria | - | `src/app/features/auth/ui/auth-prefs/auth-prefs.ts:25` |
| `/login` y demás (`AuthStage`) | Estilo visual | `GenericSegmented` sm | din. (fija) | no | S | fija | - | aria | - | `src/app/features/auth/ui/auth-prefs/auth-prefs.ts:32` |
| `/register` | Aceptar términos | `GenericCheckbox` | 1 | no | booleano | - | - | sí | - | `src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html:11` |

### 2.2 Inicio (`dashboard`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/dashboard` | Filtrar línea de tiempo | `GenericSelect` | 3 | no | S | fija | `'all'` | sí | Filtro de pocas opciones en select (podría ser segmentado); centinela `'all'` en minúscula | `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:60` |
| `/dashboard` | Ordenar | `GenericSelect` | 2 | no | S | fija | - | sí | 2 opciones en select | `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:66` |

### 2.3 Cursos y comisiones (`courses`, `course-calibration`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/courses` (docente) | Ordenar cursos | `GenericSelect` | 2 | no | S | fija | - | **NO** | Sin `label` ni `ariaLabel`; el `aria-label` va al `role="group"` (`:203`). Es el `select-name` de axe | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:204` |
| `/courses` (estudiante) | Ordenar cursos | `GenericSelect` | 2 | no | S | fija | - | **NO** | Mismo patrón que el docente (`:90`) | `src/app/features/courses/ui/student-courses/student-courses.component.ts:91` |
| `/courses` (estudiante) | Vista tarjetas/lista | `GenericSegmented` sm | 2 | no | S | fija | - | aria | Usa segmentado en vez de `GenericViewToggle` (fuera de alcance, ver auditoría de listados) | `src/app/features/courses/ui/student-courses/student-courses.component.ts:98` |
| Modal crear/editar comisión (`/courses`) | Nueva o clonar | pills `<button class="pill-btn">` | 2 | no | S | fija | - | NO (sin estado) | Propio. Sin `aria-pressed` ni `role="radio"`: el lector no sabe cuál está activa | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:108` |
| Modal comisión | Comisión origen a clonar | combobox propio (`input` + `role="listbox"`) | din. | sí | S | serv. | ph | sí | Duplica `app-searchable-select`; el `input` no tiene `role="combobox"` ni `aria-expanded` | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:133` |
| Modal comisión | Materia base | combobox propio | din. | sí | S | serv. | ph | sí | Ídem | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:388` |
| Modal comisión | Agregar docentes | combobox propio, agrega a una lista | din. | sí | M | serv. | ph | sí | Ídem; opciones con `aria-selected="false"` fijo | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:574` |
| Modal comisión | Heredar configuración: todo / elegir | pills con `aria-pressed` | 2 | no | S | fija | - | aria | Propio; es un radio de 2 opciones | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:229` |
| Modal comisión | Qué heredar | `<input type="checkbox">` nativos | 10 | no | M | fija | - | sí | Duplica `GenericCheckbox` | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:259` |
| Modal comisión | Color | `GenericSelect` | 10 | no | S | fija | - | sí | - (el kit no tiene selector de color con muestra, ver sección 5) | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:451` |
| Modal comisión | IA habilitada | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:467` |
| Modal comisión | Visibilidad | `GenericSelect` | 2 | no | S | fija | - | sí | 2 opciones en select | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:478` |
| Modal comisión | Modalidad | pills en `role="radiogroup"` | 3 | no | S | fija | - | NO (sin estado) | Propio; los botones no tienen `role="radio"` ni `aria-checked`. En `cohort-settings-form.component.ts:147` la misma elección es un `GenericSelect` | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:654` |
| Modal asignar docente | Rol del docente | `GenericRadioGroup` | din. | no | S | fija | - | sí | - | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:126` |
| Modal asignar docente | Elegir candidatos (fila de tabla) | `GenericCheckbox` en celda | 1 por fila | (búsqueda de la tabla) | M | serv. | - | **NO** | Checkbox sin `label`; `GenericCheckbox` no tiene `ariaLabel` | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:86` |
| `/courses/:cohortId/general` | Acciones de sección, agregar contenido, más acciones | `GenericDropdown` (5) | din. | no | acción | fija | - | sí | - | `src/app/features/courses/pages/cohort-general-page/general-section-card.component.html:216`, `:263`, `general-subsection-card.component.ts:102`, `:128`, `cohort-general-page.component.ts:178` |
| `/courses/:cohortId/sections/...` | Agregar recurso | `GenericDropdown` (2) | din. | no | acción | fija | - | sí | - | `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:181`, `:194` |
| Cabecera docente | Menú de administración | `GenericDropdown` | din. | no | acción | fija | - | sí | - | `src/app/features/courses/ui/cohort-professor-header/cohort-professor-header.component.html:16` |
| Editor de sección | Más acciones | `GenericDropdown` | din. | no | acción | fija | - | sí | - | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:96` |
| Editor de sección | Visible, plegable, plegada, descripción, contador | `GenericSwitch` (5) | 1 c/u | no | booleano | - | - | sí | - | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:152`, `:196`, `:202`, `:208`, `:214` |
| Editor de sección | Diseño | `GenericSelect` | 3 | no | S | fija | - | sí | 3 opciones visuales en select (candidato a `GenericOptionCards`) | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:173` |
| Modal de sección | Visible | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:96` |
| Editor de recursos | Tipo de recurso | `GenericSelect` | 3 | no | S | fija | - | sí | 3 opciones en select | `src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:77` |
| Lista de recursos (estudiante) | Marcar como completado | `GenericCheckbox` (2) | 1 | no | booleano | - | - | sí | - | `src/app/features/courses/ui/section-resource-list/section-resource-list.component.ts:56`, `:69` |
| Editor de restricciones | Operador, si no se cumple | `GenericSelect` (2) | 2 c/u | no | S | fija | - | sí | 2 opciones en select | `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:59`, `:66` |
| Editor de restricciones | Grupo, sección requerida | `GenericSelect` (2) | din. | no | S | serv. | ph | sí | - | `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:159`, `:177` |
| `/courses/:cohortId/settings` | Visibilidad | `GenericSelect` | 2 | no | S | fija | - | sí | 2 opciones en select | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:83` |
| `/courses/:cohortId/settings` | Modalidad | `GenericSelect` | 4 | no | S | fija | - | sí | Mismo dato que el modal (pills propias) | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:147` |
| `/courses/:cohortId/settings` | IA habilitada | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:388` |
| `/courses/:cohortId/settings` | Color | `app-cohort-color-picker` (`aria-pressed`) | din. | no | S | fija | - | aria | Propio; el modal usa `GenericSelect` para el mismo color (`:451`). Faltante del kit | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:114` |
| `/courses/:cohortId/participants` | Ordenar, rol, grupo, estado | `GenericSelect` (4) | din. (fija) / din. (grupo, serv.) | no | S | fija/serv. | `''` | sí | Filtros de pocas opciones en select | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:122`, `:128`, `:134`, `:140` |
| `/courses/:cohortId/participants` | Cambiar rol de un participante | menú propio `role="menu"` con check | din. (fija) | no | S | fija | - | aria (botón) | Usa un menú de acciones para guardar un valor; duplica `GenericDropdown`/`GenericSelect` | `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:136` |
| `/courses/:cohortId/participants` | Grupos del participante | menú propio `menuitemcheckbox` | din. | no | M | serv. | - | aria | Propio; check dibujado con "✓" | `src/app/features/courses/ui/participant-groups-menu/participant-groups-menu.component.html:16` |
| Gestor de miembros de grupo | Miembros y candidatos | `GenericCheckbox` en lista (2) | din. | no | M | serv. | - | sí | Lista en `section` con `aria-labelledby`, no `fieldset` | `src/app/features/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:85`, `:133` |
| `/courses/:cohortId/invitations` | Estado | `GenericSelect` | 11 | no | S | fija | `'ALL'` | sí | - | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:89` |
| Archivar comisión | Confirmar archivo anticipado | `GenericCheckbox` | 1 | no | booleano | - | - | sí | - | `src/app/features/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:94` |
| `/courses/:cohortId/attendance/manual` | Modo de carga | `GenericSegmented` | din. (fija) | no | S | fija | - | aria | - | `src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:138` |
| `/courses/:cohortId/attendance/manual` | Estado de asistencia por alumno | `GenericCheckbox` por estado | din. | no | **S** | serv. | - | sí | Checkbox para una elección exclusiva (`[checked]="marks()[row.id] === status.id"`): debería ser radio | `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:140` |
| `/courses/:cohortId/attendance/manual` y `/history` | Seleccionar celda/alumno | botón con `aria-pressed` | - | no | S | - | - | sí (`aria-label`) | Edición de grilla; fuera del estándar de selección | `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:110`, `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:249` |
| `/courses/:cohortId/attendance/qr/:classId` | Filtrar alertas por nivel y red | `GenericSelect` (2) | 3 c/u | no | S | fija | ph como "Todos" | sí | Usa `placeholder` como opción "Todos" (tercera convención de vacío) | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:152`, `:158` |
| `/courses/:cohortId/attendance/settings` | Nivel, tipo de umbral | `GenericSelect` (2) | 3 / 2 | no | S | fija | - | sí | 2 y 3 opciones en select | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:164`, `:186` |
| `/courses/:cohortId/attendance/settings` | Mostrar alerta | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:171` |
| Editor de estados de asistencia | Color, activo | `GenericSelect`, `GenericCheckbox` | 7 / 1 | no | S / booleano | fija | - | sí | Activo es un ajuste inmediato en fila: candidato a `GenericSwitch` | `src/app/features/courses/ui/attendance/attendance-statuses-editor/attendance-statuses-editor.component.ts:82`, `:128` |
| `/courses/:cohortId/settings/calibration` (corridas) | Rúbrica, golden set | `GenericSelect` (2) | din. | no | S | serv. | - | sí | - | `src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:71`, `:76` |
| `/courses/:cohortId/settings/calibration` (corridas) | Desafíos a migrar | `GenericCheckbox` en lista (2) | din. | no | M | serv. | - | sí | - | `src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:334`, `:347` |
| Calibración: golden set, rúbricas | Versión base, plantilla | `GenericSelect` (2) | din. | no | S | serv. | - | sí | - | `src/app/features/course-calibration/pages/course-calibration-page/golden-set-versions-tab/golden-set-versions-tab.component.html:104`, `rubric-versions-tab/rubric-versions-tab.component.html:103` |
| Calibración: caso del golden set | Rol del mensaje | `GenericSelect` | 2 | no | S | fija | - | sí | 2 opciones en select | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:61` |
| Calibración: editor de pack | Golden set | `GenericSelect` | din. | no | S | serv. | - | sí | - | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:197` |
| Calibración: shadow runs | Candidata, fuente, golden set | `GenericSelect` (3) | din. / 2 / din. | no | S | serv./fija | - | sí | Fuente: 2 opciones en select | `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:25`, `:30`, `:37` |
| Calibración: historial | Filtro | `GenericSegmented` | din. (fija) | no | S | fija | - | aria | - | `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:47` |
| Calibración: panel del desafío | Golden set propio | `GenericSelect` | din. | no | S | serv. | ph | sí | - | `src/app/features/course-calibration/pages/challenge-calibration-panel/challenge-calibration-panel.component.html:139` |
| Calibración: importar golden set | Formato | `GenericSegmented` | din. (fija) | no | S | fija | - | aria | - | `src/app/features/course-calibration/ui/golden-set-import-modal/golden-set-import-modal.component.html:11` |
| Calibración: contexto | Habilidades | `GenericCheckbox` en `fieldset` | din. | no | M | serv. | - | sí | - | `src/app/features/course-calibration/ui/calibration-context-panel/calibration-context-panel.component.html:23` |

### 2.4 Desafíos e intentos (`challenges`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/challenges` | Tipo, material, dificultad | `GenericSelect` (3) | 3 / 3 / 4 | no | S | fija | `'ALL'` | sí | Filtros de 3-4 opciones en select | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:70`, `:77`, `:84` |
| `/challenges` | Solo obligatorios | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:91` |
| `/challenges/new`, `/:id/edit` | Tipo, dificultad | `GenericSelect` (2) | 2 / 3 | no | S | fija | - | sí | Tipo (práctico/teórico) cambia el formulario: candidato a `GenericOptionCards` | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:91`, `:101` |
| `/challenges/new`, `/:id/edit` | Configuración avanzada | `GenericCheckbox` | 1 | no | booleano | - | - | sí | La clave de texto se llama `switchLabel` y el efecto es inmediato: es un interruptor dibujado como checkbox | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:198` |
| `/challenges/:challengeId` | Dificultad | `GenericSelect` | 3 | no | S | fija | - | sí | 3 opciones en select | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:101` |
| `/challenges/:challengeId` | Configuración avanzada | `GenericCheckbox` | 1 | no | booleano | - | - | sí | Ídem create | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:163` |
| Panel lateral del desafío | Dificultad, comisión de seguimiento | `GenericSelect` (2) | 3 / din. | no | S | fija/serv. | -/ph | sí | - | `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:83`, `:223` |
| Configuración de desafío | Límite, tardías, modo de nota, redondeo, intento que cuenta, visibilidad de resultados | `GenericSelect` (6) | 3 (×5) y 2 (visibilidad) | no | S | fija | - | sí | Opciones con consecuencias que conviene ver juntas: candidatas a `GenericRadioGroup` con `description` | `src/app/features/challenges/ui/challenge-settings-form/challenge-settings-form.component.html:22`, `:54`, `:109`, `:140`, `:151`, `:397` |
| Configuración de desafío | Umbral inclusivo, variación de calidad, ajuste IA, ítems, LLM | `GenericCheckbox` (5) | 1 c/u | no | booleano | - | - | sí | - | `src/app/features/challenges/ui/challenge-settings-form/challenge-settings-form.component.html:185`, `:250`, `:260`, `:290`, `:367` |
| Configuración de desafío | Efectos de ítems permitidos | `GenericCheckbox` en `fieldset` | din. (fija) | no | M | fija | - | sí | - | `src/app/features/challenges/ui/challenge-settings-form/challenge-settings-form.component.html:321` |
| `/challenges/marketplace` | Dificultad | `GenericSelect` | 4 | no | S | fija | `'ALL'` | sí | - | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:30` |
| `/challenges/:id/attempts` | Curso | `GenericSelect` | din. | no | S | serv. | ph | **host** | `[attr.aria-label]` en el host; el `<select>` queda sin nombre | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:42` |
| `/challenges/:id/attempts` | Estado | `GenericSelect` | 5 | no | S | fija | `'ALL'` | sí | - | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:72` |
| `/attempts` | Tipo, estado | `GenericSelect` (2) | 3 / 8 | no | S | fija | `''` | sí | - | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:22`, `:28` |
| `/challenges/practical/setup/:id` | Lenguaje, tipo, clase de archivo | `<select>` nativo (3) | 1 / din. / 5 | no | S | fija | - | sí (`<label for>`) | Nativo; duplica `GenericSelect`. El de lenguaje tiene 1 sola opción | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:444`, `:450`, `:690` |
| `/challenges/practical/edit/:id` | Plantilla | `GenericSelect` | 4 | no | S | fija | - | sí | - | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:300` |
| `/challenges/practical/edit/:id` | Menú contextual | menú propio `role="menu"` | din. | no | acción | fija | - | aria | Faltante del kit (menú en posición del puntero) | `src/app/features/challenges/practical-challenges/ui/authoring-context-menu/authoring-context-menu.component.ts:25` |
| Editor práctico: claves inline | Modo de respuesta, puntaje, opción correcta | `GenericRadioGroup` (3) | din. | no | S | fija/datos | - | sí | - | `src/app/features/challenges/practical-challenges/ui/inline-key-editor/inline-key-editor.component.ts:111`, `:118`, `:184` |
| Editor de rúbrica | Preset | `GenericSelect` | din. | no | S | serv. | ph | sí | - | `src/app/features/challenges/practical-challenges/ui/rubric-editor/rubric-editor.component.ts:103` |
| Diálogo de estilo de rúbrica | Criterios activos | `GenericCheckbox` en `section` | din. (fija) | no | M | fija | - | sí | Agrupa con `section` + `h3`, no `fieldset` | `src/app/features/challenges/practical-challenges/ui/rubric-style-dialog/rubric-style-dialog.component.html:40` |
| Destino de enseñanza | Comisión | `GenericSelect` | din. | no | S | serv. | ph | sí | Lista de comisiones sin búsqueda | `src/app/features/challenges/practical-challenges/ui/teaching-destination-picker/teaching-destination-picker.component.ts:33` |
| Auto-corrección | Perfil | `GenericSelect` | din. | no | S | serv. | ph | sí | - | `src/app/features/challenges/practical-challenges/auto-grading/ui/execution-limits-form/execution-limits-form.component.html:2` |
| Auto-corrección | Timeout, memoria | `GenericSegmented` (2) | din. (fija) | no | S | fija | - | aria | Sin label visible en un formulario (limitación del kit) | `src/app/features/challenges/practical-challenges/auto-grading/ui/execution-limits-form/execution-limits-form.component.html:25`, `:38` |
| `/challenges/practical/attempts/:id` | Hueco de código (fill-blank) | `GenericSelect` | din. | no | S | datos | ph | sí | - | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:207` |
| Lanzamiento del intento | Terminal, sistema operativo | `GenericSegmented` (2) | din. (fija) | no | S | fija | - | aria | - | `src/app/features/challenges/practical-challenges/ui/launch-flow/launch-flow.component.ts:189`, `src/app/features/challenges/practical-challenges/ui/launch-short-command/launch-short-command.component.ts:57` |
| `/challenges/practical/attempts/:id/evidence` | Rango, vista | `GenericSegmented` (2) | din. (fija) | no | S | fija | - | aria | - | `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-telemetry.component.html:24`, `src/app/features/challenges/practical-challenges/evidence/ui/evidence-telemetry-charts/evidence-telemetry-charts.component.html:15` |
| Evidencia: línea de tiempo | Grupos y tipos de evento | `GenericCheckbox` en `fieldset` (4, con "todos") | din. | no | M | fija | casilla "todos" | sí | Filtro múltiple: candidato a `GenericFilterChips multiple` | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:381`, `:387`, `:415`, `:421` |
| Evidencia: confianza | Filtrar por nivel de confianza | botones con `aria-pressed` | din. (fija) | no | S | fija | volver a pulsar | aria | Propio; duplica `GenericFilterChips` | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-confidence-breakdown/evidence-confidence-breakdown.component.ts:53` |
| Revisión práctica | Archivo entregado | `GenericSelect` | din. | no | S | datos | - | sí | - | `src/app/features/challenges/practical-review/ui/submitted-code/submitted-code.component.html:8` |
| `/challenges/theoretical/questions/new` | Tipo de pregunta | `GenericSelect` | 12 | no | S | fija | - | sí | - | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:66` |
| Formulario de ítem teórico | Lenguaje del código, tipo de variable | `GenericSelect` (2) | 12 / 2 | no | S | fija | - | sí | Tipo de variable: 2 opciones en select | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:86`, `:465` |
| Formulario de ítem teórico | Penalización | `GenericCheckbox` | 1 | no | booleano | - | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:44` |
| Editor de opción múltiple | Cómo se corrige; parcial; penalización | `GenericSelect` + `GenericCheckbox` (2) | din. / 1 | no | S / booleano | fija | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-choice-editor.component.html:5`, `:16`, `:24` |
| Editor cloze | Tipo de respuesta del hueco | `GenericSelect` | din. | no | S | fija | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-cloze-editor.component.html:52` |
| Editor de emparejamiento | Pareja correcta de cada ítem | `<select>` nativo | din. | no | S | datos | `''` con texto | **NO** | Nativo y sin `<label>` asociado (el texto de la izquierda es un `span`) | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-matching-editor.component.html:85` |
| `/challenges/theoretical/generator` | Comisión | `GenericSelect` | din. | no | S | serv. | - | sí | - | `src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:139` |
| Generador: pedido | Material a usar | `GenericCheckbox` en `fieldset` | din. | no | M | serv. | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/generation-request-form/generation-request-form.component.ts:90` |
| Generador: revisión del borrador | Filtro | `GenericSegmented` | din. (fija) | no | S | fija | - | aria | - | `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:252` |
| Generador: pregunta borrador | Opción correcta, V/F | `GenericRadioGroup` (2) | din. / 2 | no | S | datos/fija | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/draft-question-card/draft-question-card.component.ts:136`, `:145` |
| `/challenges/theoretical/bank` | Tipo, orden | `GenericSelect` (2) | 16 / 7 | no | S | fija | `'ALL'` | sí | - | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:172`, `:180` |
| `/challenges/theoretical/authoring/:id` | Modo de juego | tarjetas propias `role="radio"` | din. | no | S | fija | - | sí | Duplica `GenericOptionCards` (las tarjetas llevan imagen 640x360, que el kit no admite) | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-mode-step.component.html:4` |
| `/challenges/theoretical/authoring/:id` | Tipo de pregunta nueva | `GenericOptionCards` | din. | no | S | fija | - | aria | - (uso de referencia) | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:236` |
| Compositor: banco | Tipo; elegir preguntas | `GenericSelect`; `GenericCheckbox` por fila | din. | no | S / M | fija/serv. | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:9`, `:60` |
| Compositor: pie | Navegación | `GenericSelect` | din. | no | S | fija | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-score-footer.component.html:35` |
| Diálogo de modo de presentación | Clásico / arcade | radios nativos con vista previa | 2 | no | S | fija | - | sí (`fieldset`/`legend`) | Propio por la vista previa viva; faltante del kit | `src/app/features/challenges/theoretical-challenges/ui/presentation-mode-picker/presentation-mode-picker.component.ts:62` |
| `/challenges/theoretical/attempts/:id` | Cambiar modo | `GenericSegmented` sm | din. (fija) | no | S | fija | - | aria | - | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:284` |
| Respuesta teórica | Opción múltiple (una) | `GenericMultipleChoice` | din. | no | S | datos | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:127` |
| Respuesta teórica | Opción múltiple calculada | `GenericMultipleChoice` | din. | no | S | datos | - | **NO** | `question=""`: el `radiogroup` apunta con `aria-labelledby` a un párrafo vacío | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:199` |
| Respuesta teórica | Opción múltiple (varias) | `GenericCheckbox` en `div` | din. | no | M | datos | - | sí | Sin `fieldset`/`legend`: las casillas no quedan asociadas al enunciado | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:116` |
| Respuesta teórica | Verdadero/falso | `GenericRadioGroup` | 2 | no | S | fija | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:138` |
| Respuesta teórica | Palabra faltante | `GenericSelect` | din. | no | S | datos | ph | **NO** | Sin `label` ni `ariaLabel` | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:241` |
| Respuesta teórica | Hueco cloze (opción, V/F) | `GenericSelect` (2) | din. / 2 | no | S | datos | ph | **host** | `[attr.aria-label]` en el host | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:259`, `:270` |
| Respuesta teórica | Emparejar | `GenericSelect` por fila | din. | no | S | datos | ph | **NO** | Sin nombre; el ítem de la izquierda es un `span` | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:318` |
| Vista previa teórica | Opción múltiple, calculada | `GenericMultipleChoice` (2) | din. | no | S | datos | - | sí | - | `src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:79`, `:221` |
| Vista previa teórica | Verdadero/falso | `GenericRadioGroup` | 2 | no | S | fija | - | **NO** | Sin `label`: el `fieldset` queda sin `legend`. Además, `GenericRadioGroup` no tiene `disabled` de grupo y es una vista previa | `src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:87` |
| Vista previa teórica | Palabra faltante | `GenericSelect` deshabilitado | din. | no | S | datos | - | **NO** | Sin nombre | `src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:149` |
| Vista previa teórica | Hueco cloze | `GenericSelect` (2) deshabilitados | din. / 2 | no | S | datos | - | **host** | `[attr.aria-label]` en el host | `src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:161`, `:169` |
| `app-toggle-switch` | Interruptor propio | `button role="switch"` | 1 | no | booleano | - | - | - | Duplica `GenericSwitch` y no se usa en ningún lado: código muerto | `src/app/features/challenges/theoretical-challenges/ui/toggle-switch/toggle-switch.component.ts:16` |

### 2.5 Economía y marketplace (`accounting`, `marketplace`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/accounting` | Curso | `GenericSegmented` sm | din. | no | S | serv. | - | aria | Segmentado con opciones del servidor: con muchos cursos desborda | `src/app/features/accounting/pages/accounting-page/accounting-page.component.html:20` |
| `/accounting` (movimientos) | Recurso, período | `GenericSelect` (2) | 3 / 4 | no | S | fija | - | sí | Pocas opciones en select | `src/app/features/accounting/ui/wallet-movements/wallet-movements.component.html:24`, `:30` |
| `/marketplace/course/:id/catalog` | Tipo de oferta | `GenericRadioGroup` | din. (fija, con conteo) | no | S | fija | `'ALL'` | sí | Filtro como radio, mientras los demás filtros de la app son select | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:284` |
| `/marketplace/course/:id/catalog` | Solo lo que alcanza | `GenericCheckbox` | 1 | no | booleano | - | - | sí | Filtro inmediato: candidato a `GenericSwitch` (como `/challenges`, `:91`) | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:293` |
| `/marketplace/course/:id/catalog` | Ordenar | `GenericDropdown` | 4 | no | S (guarda valor) | fija | - | sí (el botón muestra el orden) | Menú de acciones usado para un valor; el resto de la app ordena con `GenericSelect` | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:341` |
| `/marketplace/course/:id/orders` | Estado | `GenericRadioGroup` | din. (fija, con conteo) | no | S | fija | `'ALL'` | sí | Ídem tipo de oferta | `src/app/features/marketplace/pages/student-orders-page/student-orders-page.component.ts:129` |
| `/marketplace/manage` | Alcance, estado | `GenericSegmented` (2) | din. (fija) | no | S | fija | - | aria | - | `src/app/features/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:93`, `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:214` |
| Cabecera del marketplace | Cambiar de curso | `GenericDropdown` | din. | no | S (navega) | serv. | - | sí | Selector de contexto con menú; aceptable porque navega | `src/app/features/marketplace/ui/course-market-header/course-market-header.component.ts:54` |
| Formulario de oferta | Plantilla base | `GenericOptionCards` (vía `app-template-picker`) | din. | no | S | fija | - | aria | - (uso de referencia) | `src/app/features/marketplace/ui/template-picker/template-picker.component.ts:39` |
| Formulario de oferta | Ícono del ítem | `app-item-icon-picker` (`aria-pressed`) | din. | no | S | fija | - | aria | Faltante del kit (ui-kit#157) | `src/app/features/marketplace/ui/item-icon-picker/item-icon-picker.component.ts:74` |
| Formulario de oferta | Reiniciar publicación | `GenericRadioGroup` | din. | no | S | fija | - | sí | Espera orientación en línea (ui-kit#152, `:345`) | `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:347` |
| Formulario de oferta | Activa | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:360` |
| Formulario de oferta | Dónde aplica, modo de boost, regla de consumo | `GenericSelect` (3) | 4 / 2 / 2 | no | S | fija | ph | sí | 2 opciones en select (boost, consumo) | `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:492`, `:539`, `:571` |
| Formulario de meta | Tipo de beneficio, modo de aporte | `GenericSegmented` (2) | din. (fija) | no | S | fija | - | aria | Sin label visible en formulario | `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:145`, `:338` |
| Formulario de meta | Origen del ítem, si falla | `GenericRadioGroup` (2) | din. | no | S | fija | - | sí | - | `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:172`, `:429` |
| Formulario de meta | Oferta, plantilla | `GenericSelect` (2) | din. | no | S | serv. | - | sí | - | `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:197`, `:210` |

### 2.6 Roadmap, mundos y gamificación (`roadmap`, `harbor`, `ranking`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ranking` | Grupo | `GenericSelect` | din. | no | S | serv. | `''` | sí | - | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:22` |
| `/roadmap/badges/:id` | Tipo, criterio, nodo | `GenericSelect` (3) | 2 / din. / din. | no | S | fija/serv. | ph | sí | Nodo: todos los nodos de todas las secciones con el nombre de la sección como prefijo "porque el kit no tiene grupos" (`badges-catalog-page.component.ts:187`), pero 0.10.0 ya tiene `groups` (`d.ts:1659`) | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:84`, `:94`, `:118` |
| `/roadmap/badges/:id` | Ícono de la insignia | botones `aria-pressed` | din. | no | S | fija | - | aria | Faltante del kit (selector de ícono) | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:64` |
| `/roadmap/teacher/progress/:id` | Grupo | `GenericSelect` | din. | no | S | serv. | ph | sí | - | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:107` |
| `/roadmap/play/:id` | Atmósfera | `GenericSegmented` sm | din. (fija) | no | S | fija | - | aria | - | `src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts:111` |
| `/roadmap/play/:id/:sectionId` | Ajustes | `GenericDropdown` | din. | no | acción | fija | - | sí | - | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:80` |
| Nodos de sección (embed) | Bioma | `GenericSelect` | 11 | no | S | fija | - | sí | - | `src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.html:6` |
| Editor de entidad | Tipo de nodo, bioma, tipo, dificultad, vidas, modo de regla | `GenericSelect` (6) | 4 / 10 / din. / 3 / 3 / 2 | no | S | fija | - | sí | Varios de 2-3 opciones en select | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:27`, `:51`, `:61`, `:243`, `:262`, `:329` |
| Editor de entidad | Material | `GenericSelect` | din. | no | S | serv. | ph | sí | - | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:97` |
| Editor de entidad | Desafío del pool | `GenericSearchField` + lista `role="listbox"` propia | din. | sí | S | serv. | - | sí | Propio (ui-kit#162, `:169`). En el asistente de nodos el mismo pool es un `GenericSelect` sin búsqueda (`node-creation-wizard.component.ts:417`) | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:197` |
| Editor de entidad | Ícono | botones `aria-pressed` | din. | no | S | fija | - | aria | Faltante del kit (ui-kit#164, `:274`) | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:279` |
| Editor de entidad | Obligatorio, disponible; nodos previos de la regla | `GenericCheckbox` (3 + lista) | 1 / din. | no | booleano / M | serv. | - | sí | - | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:109`, `:249`, `:291`, `:318` |
| Asistente de nodo | Clase, tipo | `GenericRadioGroup` (2) | din. | no | S | fija | - | sí | - | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:172`, `:308` |
| Asistente de nodo | Sección, posición, bioma, posición de sección, modo de regla, material, dificultad | `GenericSelect` (7) | din. / din. / 11 / din. / 2 / din. / 3 | no | S | serv./fija | ph (sección, material) | sí | Modo de regla y dificultad: pocas opciones en select | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:199`, `:213`, `:251`, `:262`, `:281`, `:364`, `:426` |
| Asistente de nodo | Desafío del pool | `GenericSelect` | din. | **no** | S | serv. | ph | sí | Lista del servidor sin búsqueda; el editor de entidad tiene búsqueda para el mismo dato | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:417` |
| Asistente de nodo | Nodos previos; obligatorio | `GenericCheckbox` | din. / 1 | no | M / booleano | serv. | - | sí | - | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:273`, `:374`, `:434` |
| Asistente de reglas | Modo raíz y por grupo | `GenericRadioGroup` (2) | din. | no | S | fija | - | sí | En el editor de entidad y el asistente de nodo el mismo dato (Y/O) es un `GenericSelect` | `src/app/features/roadmap/ui/rules-wizard/rules-wizard.component.ts:220`, `:232` |
| Asistente de reglas | Candidatos | `GenericCheckbox` en `fieldset` (2) | din. | no | M | serv. | - | sí | - | `src/app/features/roadmap/ui/rules-wizard/rules-wizard.component.ts:142`, `:168` |
| Panel de avatar | Opciones de apariencia | `GenericSelect` por fila (2) | din. | no | S | fija | - | sí | - | `src/app/features/roadmap/ui/avatar-panel/avatar-panel.component.ts:284`, `:309` |
| Editor de mentor | Peinado; barba; colores | `GenericSegmented`, `GenericSwitch`, `GenericSelect` (2) | din. / 1 / 8 | no | S / booleano | fija | - | sí/aria | Color en select sin muestra (faltante del kit) | `src/app/features/roadmap/ui/mentor-editor/mentor-editor.component.html:25`, `:45`, `:35`, `:55` |
| `/harbor` | Momento del día | `GenericSegmented` sm | din. (fija) | no | S | fija | - | aria | - | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts:143` |
| `/harbor` (HUD de avatar) | Categoría, opción, subcategoría, color | botones `aria-pressed` (4) | din. | no | S | fija | - | aria | Propios; interfaz de juego sin equivalente en el kit | `src/app/features/harbor/ui/hud-category-rail/hud-category-rail.component.ts:30`, `hud-option-carousel/hud-option-carousel.component.ts:44`, `hud-tray-head/hud-tray-head.component.ts:43`, `:60` |

### 2.7 Social, tutor IA y notificaciones (`notifications`, `chat`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/notifications` | Categoría | `GenericSelect` | din. | no | S | serv. | `'ALL'` | sí | - | `src/app/features/notifications/ui/notification-filters/notification-filters.component.html:20` |
| `/notifications` | Solo no leídas | `GenericSwitch` (2) | 1 | no | booleano | - | - | sí | - | `src/app/features/notifications/ui/notification-filters/notification-filters.component.html:28`, `:63` |
| `/notifications` | Categorías (variante múltiple) | `GenericCheckbox` en `fieldset` | din. | no | M | serv. | - | sí | Candidato a `GenericFilterChips multiple` | `src/app/features/notifications/ui/notification-filters/notification-filters.component.html:40` |
| Panel de chat | Curso | botón + `role="listbox"` propio | din. | no | S | serv. | - | aria | Propio (ui-kit#116: badge por opción). 0.10.0 ya tiene `variant="listbox"` con `badge` y `marker` (`d.ts:1621`, `:1661`) | `src/app/features/chat/ui/chat-panel-course-picker/chat-panel-course-picker.component.html:29` |
| Chat docente directo | Comisión | `generic-button` con `aria-pressed` en `role="group"` | din. | no | S | serv. | - | aria | Propio; duplica `GenericSegmented`/`GenericSelect` y sin tope de cantidad | `src/app/features/chat/ui/teacher-student-picker/teacher-student-picker.component.ts:52` |
| Soporte (admin) | Usuario de la lista | botón con `aria-pressed` | din. | no | S | serv. | - | aria | Lista maestro-detalle; fuera del estándar de selección de formulario | `src/app/features/chat/pages/admin-support-page/admin-support-page.component.ts:75` |
| Canal del curso | Sugerencias de mención | `role="listbox"` propio | din. | (escribe en el mensaje) | S | serv. | - | aria | Faltante del kit (autocompletado en texto) | `src/app/features/chat/ui/mention-suggestions/mention-suggestions.component.ts:21` |
| Chat | Silenciar | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/chat/ui/chat-mute-toggle/chat-mute-toggle.component.ts:29` |

### 2.8 Perfil (`profile`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/profile` | Estilo, tema | `GenericSegmented` (2) | din. (fija) | no | S | fija | - | aria | - | `src/app/features/profile/pages/profile-page/profile-page.component.html:151`, `:160` |
| `/profile` | Daltonismo, dislexia | `GenericSwitch` (2) | 1 | no | booleano | - | - | sí | - | `src/app/features/profile/pages/profile-page/profile-page.component.html:175`, `:181` |
| `/profile` | Preferencias de notificación | `GenericSwitch` (3) | 1 | no | booleano | - | - | sí | - | `src/app/features/profile/pages/profile-page/profile-page.component.html:240`, `:249`, `:258` |
| `/profile` | Color de acento | `app-accent-picker` (`aria-pressed`) | din. | no | S | fija | - | aria | Propio; mismo patrón que `cohort-color-picker`, faltante del kit | `src/app/features/profile/ui/accent-picker/accent-picker.component.html:9` |
| `/profile` (datos) | País | `<select>` nativo | 249 | **no** | S | fija | ph | sí | Nativo y sin búsqueda sobre 249 opciones | `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:22` |
| `/profile` (datos) | Zona horaria | `<select>` nativo | todas las de `Intl.supportedValuesOf('timeZone')` (cientos) | **no** | S | fija | ph | sí | Nativo y sin búsqueda; el admin elige entre 12 zonas curadas (`system-settings-form.ts:16`) | `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:52` |
| `/profile` (datos) | Email visible | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:81` |
| `/profile` (TOTP) | Guardé los códigos | `GenericCheckbox` | 1 | no | booleano | - | - | sí | - | `src/app/features/profile/ui/totp-card/totp-card.component.html:118` |
| `/profile` (foto) | Cambiar o quitar foto | `GenericDropdown` | din. | no | acción | fija | - | sí | - | `src/app/features/profile/ui/profile-identity/profile-identity.component.ts:90` |
| `/profile` (historial de accesos) | Tamaño de página | `GenericDropdown` | din. | no | S (guarda valor) | fija | - | sí | Duplica `pageSizeOptions` de `GenericPagination` (`d.ts:2988`), que la misma vista usa (`:104`) | `src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts:88` |
| `/profile` (alumnos) | Curso | `GenericSelect` | din. | no | S | serv. | - | sí | - | `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:82` |
| `/profile` (alumnos) | Tamaño de página | `GenericDropdown` | din. | no | S (guarda valor) | fija | - | sí | Ídem historial (`:150`) | `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:117` |

### 2.9 Backoffice y gobierno de IA (`admin`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/users` | Rol, estado | `app-multi-select-dropdown` (2) | 3-4 / din. | no | M | fija | "Todos" | sí | Propio con checkbox nativos y textos sin i18n ("Seleccionar todos", "Limpiar"); pocas opciones: candidato a `GenericFilterChips multiple` | `src/app/features/admin/pages/users-list-page/users-list-page.component.html:15`, `:22` |
| `/admin/users/new` | Rol | `GenericSelect` | 3 | no | S | fija | - | sí | 3 opciones con consecuencias: candidato a `GenericRadioGroup` | `src/app/features/admin/pages/user-create-page/user-create-page.component.html:57` |
| `/admin/users/:id/role` | Nuevo rol | chips propias `role="radio"` | din. | no | S | fija | - | sí (`aria-labelledby`) | Duplica `GenericRadioGroup`/`GenericSegmented` (las flechas las maneja a mano) | `src/app/features/admin/pages/user-role-page/user-role-page.component.html:32` |
| `/admin/whitelist` | Vista | `GenericSegmented` | din. (fija) | no | S | fija | - | aria | - | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:14` |
| `/admin/notification-triggers` (modal) | Estado, canal | `<select>` nativo (2) | 2 / 1 | no | S | fija | - | sí | Nativo; textos fijos sin i18n; el de canal tiene 1 sola opción | `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:202`, `:226` |
| `/admin/parameters` | Exportar | `GenericDropdown` | din. | no | acción | fija | - | sí | - | `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:15` |
| `/admin/parameters` (editor) | Frecuencia de actualización | `GenericSelect` | din. (fija) | no | S | fija | - | sí (texto fijo) | Label sin i18n | `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-value-editor/parameter-value-editor.component.ts:35` |
| Panel de exportación del dashboard | Reporte, formato | `GenericSelect`, `GenericRadioGroup` | 3 / din. | no | S | fija | - | sí (texto fijo) | Reporte: 3 opciones en select, al lado de un radio para el formato | `src/app/features/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.html:36`, `:54` |
| Dashboard, exportación, alertas, KPI, reportes, profesor, consumo IA | Curso | `app-course-picker` (`app-searchable-select`) | din. | sí | S | serv. | `''` = toda la plataforma | sí | Propio pero bien resuelto (combobox APG); es el patrón a llevar al kit | `src/app/features/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.html:10`, `.../report-export-panel/report-export-panel.component.html:43`, `.../14-alerts/ui/active-alerts-list/active-alerts-list.component.html:17`, `.../14-alerts/ui/alert-threshold-modal/alert-threshold-modal.component.html:38`, `.../15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:15`, `.../15-report-builder/ui/report-config-form/report-config-form.component.html:37`, `.../16-teacher-panel/ui/course-form/course-form.component.ts:21`, `.../17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:83` |
| `/admin/llm/providers` | Protocolo; preset | `GenericOptionCards`; `GenericSegmented` sm | din. | no | S | fija | - | aria | - | `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:11`, `:23` |
| `/admin/llm/providers` | Acciones del proveedor | `GenericDropdown` | din. | no | acción | fija | - | sí | - | `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-card/llm-provider-card.component.html:68` |
| `/courses/:cohortId/settings/ai` | Clave, modelo | `GenericSelect` (2) | din. | no | S | serv. | ph | sí | - | `src/app/features/admin/slices/10-llm-models/ui/llm-course-setup-drawer/llm-course-setup-drawer.component.html:15`, `:33` |
| `/courses/:cohortId/settings/ai` | Funciones | `GenericCheckbox` en `fieldset` | din. | no | M | fija | - | sí | - | `src/app/features/admin/slices/10-llm-models/ui/llm-course-setup-drawer/llm-course-setup-drawer.component.html:49` |
| `/admin/llm/models` | Modelo por función | `GenericSelect` | din. | no | S | serv. | ph | sí | Prefijo "Proveedor ·" en cada etiqueta a la espera de grupos (ui-kit#105, `llm-function-card.component.ts:200`); 0.10.0 ya tiene `groups` | `src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:72` |
| `/admin/audit` | Entidad, período | `GenericSelect` (2) | 2 / 6 | no | S | fija | - | sí | Entidad: 2 opciones en select | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:13`, `:93` |
| `/admin/audit` | Tipos de evento | multiselección propia (`role="listbox"` + checkbox nativos) | din. (agrupada) | sí (`search`) | M | fija | "Todos" | sí | Segunda copia del multiselect de `/admin/users`, con `role="listbox"` que el propio `multi-select-dropdown.component.ts:26` explica que es incorrecto | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:50` |
| `/admin/audit` | Exportar | `GenericDropdown` | din. | no | acción | fija | - | sí | - | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-export/admin-audit-export.component.ts:33` |
| `/admin/alerts` (modal de umbral) | Indicador; habilitado | `GenericSelect`; `GenericSwitch` | 3 / 1 | no | S / booleano | fija | - | sí (texto fijo) | - | `src/app/features/admin/slices/14-alerts/ui/alert-threshold-modal/alert-threshold-modal.component.html:30`, `:71` |
| `/admin/reports/builder` | Plantilla guardada | `GenericSelect` | din. | no | S | serv. | ph | sí (texto fijo) | - | `src/app/features/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:10` |
| `/admin/reports/builder` | Métricas, agrupar, niveles de riesgo; favorita | `GenericCheckbox` en `fieldset` (4) + suelto | din. | no | M / booleano | fija | - | sí | - | `src/app/features/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:96`, `:127`, `:149`, `:163`, `:232` |
| `/admin/reports/teacher` | Riesgo, evolución | `GenericDropdown` (vía `app-teacher-panel-filter-menu`) | din. | no | S (guarda valor) | fija | - | sí (texto fijo) | Filtro con menú de acciones; el resto del backoffice filtra con `GenericSelect` | `src/app/features/admin/slices/16-teacher-panel/ui/filter-menu/filter-menu.component.html:1` (usos en `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:110`, `:116`) |
| `/admin/ai-consumption` | Mes; incluir no-IA | `GenericSelect`; `GenericCheckbox` | din.; 1 | no | S / booleano | fija | - | sí | Incluir no-IA es un filtro inmediato: candidato a `GenericSwitch` | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts:61`, `:66` |
| `/admin/ai-consumption` (serie) | Granularidad; dominio; incluir no-IA | `GenericSegmented`; `GenericSelect`; `GenericCheckbox` | din. | no | S / booleano | fija/serv. | - | sí/aria | Ídem | `src/app/features/admin/slices/17-ai-consumption/ui/timeseries-filters/timeseries-filters.component.ts:35`, `:42`, `:67` |
| `/admin/ai-consumption/providers`, `/domains` | Incluir no-IA | `GenericCheckbox` (2) | 1 | no | booleano | - | - | sí | Ídem | `src/app/features/admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:94`, `src/app/features/admin/slices/17-ai-consumption/pages/domains-ranking-page/domains-ranking-page.component.ts:96` |
| `/admin/legal/terms` | Idioma (2 lugares); rol; requiere aprobación | `GenericSelect` (2); `GenericSegmented`; `GenericCheckbox` | 2 / din. / 1 | no | S / booleano | fija | - | sí/aria | Idioma: 2 opciones en select, al lado de un segmentado para el rol (el comentario de `legal-terms-page.component.ts:437` justifica la diferencia) | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:119`, `:355`, `:349`, `:216` |
| `/admin/settings` | Idioma, zona horaria, formato de fecha, formato numérico | `GenericSelect` (4) | 2 / 12 / 5 / 2 | no | S | fija | - | sí | Idioma y formato numérico: 2 opciones en select | `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:14`, `:24`, `:45`, `:55` |
| Parámetros de curso | Modo del editor | `GenericSegmented` sm | din. (fija) | no | S | fija | - | aria | - | `src/app/features/admin/slices/19-course-parameters/pages/course-parameters-editor/course-parameters-editor.component.ts:174` |
| `/admin/ia-governance` (calibración) | Política habilitada | `GenericSwitch` | 1 | no | booleano | - | - | sí | - | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:199` |

### 2.10 Shell de la aplicación (`core/layout`)

| Pantalla | Propósito | Componente | N° opc. | Búsq. | S/M | Origen | Vacío | Label | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Navbar (todas las pantallas con sesión) | Idioma | `GenericSelect` | 2 | no | S | fija | - | **NO** | Sin `label` ni `ariaLabel`; el `aria-label` va al `role="group"` (`:13`). Lo ve todo usuario | `src/app/core/layout/language-switcher/language-switcher.component.ts:14` |
| Menú de cuenta | Experiencia (estilo) | `GenericSegmented` sm | din. (fija) | no | S | fija | - | aria | - | `src/app/core/layout/account-preferences/account-preferences.component.html:6` |
| Menú de cuenta | Daltonismo, dislexia | `GenericSwitch` (2) | 1 | no | booleano | - | - | sí | - | `src/app/core/layout/account-preferences/account-preferences.component.html:14`, `:19` |

## 3. Desvíos ordenados por impacto

Orden: primero lo que el usuario nota (accesibilidad y comportamiento), después según cuántas pantallas afecta.

| # | Desvío | Pantallas / usos | ¿Lo ve el usuario? | Evidencia |
| --- | --- | --- | --- | --- |
| D1 | **`GenericSelect` sin nombre accesible** (axe `select-name`). 6 sin `label` ni `ariaLabel`; 5 con `[attr.aria-label]` en el host, que el kit no reenvía (la plantilla solo pone `aria-label` en el `<select>` desde `ariaLabel`, `d.ts:1647`). 3 de ellos intentan nombrar el control con un `role="group"` envolvente, que nombra al grupo y no al control | 11 usos: navbar (todas las pantallas), `/courses` docente y estudiante, intentos del desafío, respuesta y vista previa teórica | Sí: el lector anuncia "cuadro combinado" sin nombre | `src/app/core/layout/language-switcher/language-switcher.component.ts:14`; `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:204`; `src/app/features/courses/ui/student-courses/student-courses.component.ts:91`; `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:42`; `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:241`, `:259`, `:270`, `:318`; `src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:149`, `:161`, `:169` |
| D2 | **Otros controles de selección sin nombre o sin estado**: radio group sin `label`, opción múltiple con `question=""`, checkbox de fila sin `label`, `<select>` nativo sin `<label>`, pills sin `aria-pressed`/`role="radio"` | 6 usos en 4 pantallas (vista previa y respuesta teórica, modal asignar docente, editor de emparejamiento, modal de comisión) | Sí (lector de pantalla) | `theory-question-view.component.ts:87`; `theory-question-answer.component.ts:199`; `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:86`; `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-matching-editor.component.html:85`; `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:108`, `:654` |
| D3 | **Listas largas o del servidor sin búsqueda**, y el mismo dato con y sin búsqueda según la pantalla. El pool de desafíos tiene búsqueda en el editor de entidad (lista propia) y no la tiene en el asistente de nodo (`GenericSelect`). País (249) y zona horaria (todas las IANA) son `<select>` nativos | 5 pantallas (perfil, editor de entidad, asistente de nodo, insignias con todos los nodos, destino de enseñanza) | Sí: hay que recorrer cientos de opciones | `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:22`, `:52`; `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:417` frente a `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:197`; `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:118` |
| D4 | **Cuatro implementaciones propias de combobox con búsqueda** con comportamiento distinto: `app-searchable-select` (APG completo), el combobox del modal de comisión (`input` sin `role="combobox"` ni `aria-expanded`, botón "▼" de texto, 3 copias), la lista del pool del editor de entidad y la multiselección filtrable de auditoría | 11 usos en ~10 pantallas (8 del backoffice, modal de comisión, editor de entidad) | Sí: cada una se abre, filtra y cierra distinto | `src/app/features/admin/ui/searchable-select/searchable-select.component.ts:60`; `course-cohort-form-modal.component.ts:133`, `:388`, `:574`; `entity-editor-dialog.component.html:197`; `admin-audit-filters.component.html:50` |
| D5 | **50 `GenericSelect` con 2 o 3 opciones fijas**, que según la regla de la sección 4 van a `GenericSegmented` (filtros y modos) o `GenericRadioGroup` (formularios). 25 tienen 2 opciones y 25 tienen 3. El mismo dato cambia de control: modalidad (pills / select), modo Y/O de reglas (select ×2 / radio), visibilidad (select) | ~25 pantallas | Sí: un clic de más y las alternativas quedan ocultas | Ejemplos: `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:83`; `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:59`, `:66`; `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:329` frente a `src/app/features/roadmap/ui/rules-wizard/rules-wizard.component.ts:220`; `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:14`, `:55` |
| D6 | **Multiselección con tres patrones**: `app-multi-select-dropdown` (textos sin i18n), copia propia en auditoría con `role="listbox"` incorrecto, menú `menuitemcheckbox` con "✓" dibujado, más checkbox nativos en el modal de comisión. `GenericFilterChips` (`d.ts:3110`, `multiple` en `:3118`) no se usa | 5 pantallas (`/admin/users`, `/admin/audit`, participantes, modal de comisión, más los filtros de evidencia y notificaciones que podrían migrar) | Sí | `src/app/features/admin/ui/multi-select-dropdown/multi-select-dropdown.component.html:39`, `:57`; `admin-audit-filters.component.html:50`; `src/app/features/courses/ui/participant-groups-menu/participant-groups-menu.component.html:16`; `course-cohort-form-modal.component.ts:259` |
| D7 | **`GenericDropdown` (menú de acciones) usado para guardar un valor**: orden del catálogo, tamaño de página (que `GenericPagination` ya trae con `pageSizeOptions`, `d.ts:2988`), filtros de riesgo y evolución. El menú no expone el valor elegido (no hay `aria-checked`) | 4 pantallas, 5 usos | Sí | `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:341`; `src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts:88`; `src/app/features/profile/pages/profile-students-panel/profile-students-panel.component.ts:117`; `src/app/features/admin/slices/16-teacher-panel/ui/filter-menu/filter-menu.component.html:1` |
| D8 | **Elegir 1 de N con controles propios**: chips `role="radio"`, tarjetas `role="radio"`, pills, botones `aria-pressed`, menú `role="menu"` con check, listbox del chat, checkbox usado como radio en asistencia | 8 pantallas | Sí: foco, flechas y anuncio distintos en cada una | `src/app/features/admin/pages/user-role-page/user-role-page.component.html:32`; `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-mode-step.component.html:4`; `course-cohort-form-modal.component.ts:229`; `src/app/features/chat/ui/teacher-student-picker/teacher-student-picker.component.ts:52`; `src/app/features/challenges/practical-challenges/evidence/ui/evidence-confidence-breakdown/evidence-confidence-breakdown.component.ts:53`; `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:136`; `src/app/features/chat/ui/chat-panel-course-picker/chat-panel-course-picker.component.html:29`; `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:140` |
| D9 | **Cuatro convenciones para "Todos / sin filtro"**: opción `'ALL'` (challenge-list, marketplace de desafíos, intentos, invitaciones, banco, notificaciones, catálogo, pedidos), opción `''` con texto "Todos" (mis intentos, participantes, ranking, `ALL_COURSES` del course-picker), `placeholder` usado como "Todos" (alertas QR) y `'all'` en minúscula (timeline) | ~14 pantallas | Parcialmente: con `placeholder` la opción "Todos" se ve gris, como si no hubiera valor | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:47`; `src/app/features/notifications/ui/notification-filters/notification-filters.component.ts:35`; `src/app/features/admin/ui/course-picker/course-picker.component.ts:26`; `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:152`; `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:60` |
| D10 | **Booleano con efecto inmediato dibujado como checkbox**: "Configuración avanzada" (su clave de i18n es `switchLabel`), "Solo lo que alcanza" del catálogo y "Incluir no-IA" (4 pantallas), mientras `/challenges` y `/notifications` usan `GenericSwitch` para filtros equivalentes | 7 pantallas | Sí (inconsistencia visual) | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:198`; `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:163`; `src/app/features/marketplace/pages/catalog-page/catalog-page.component.ts:293`; `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts:66` |
| D11 | **`<select>` nativo** fuera del kit (8 en 4 archivos), dos con una sola opción, dos con textos sin i18n | 4 pantallas | Sí (otro estilo de control) | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:444`, `:450`, `:690`; `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:202`, `:226`; `profile-details-card.component.html:22`, `:52`; `theory-matching-editor.component.html:85` |
| D12 | **Workarounds que la versión 0.10.0 ya resuelve**: prefijos de sección/proveedor en las etiquetas "porque el select no tiene grupos" (ui-kit#105) y listbox propio "hasta que el select tenga badge por opción" (ui-kit#116). Hoy existen `groups` (`d.ts:1659`) y `variant="listbox"` con `badge` y `marker` (`d.ts:1621`, `:1661`) | 3 pantallas | Sí (etiquetas largas) | `src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.ts:200`; `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.ts:187`; `src/app/features/chat/ui/chat-panel-course-picker/chat-panel-course-picker.component.ts:25` |
| D13 | **Código muerto**: `app-toggle-switch` duplica `GenericSwitch` y no se importa en ningún lado | 0 pantallas | No | `src/app/features/challenges/theoretical-challenges/ui/toggle-switch/toggle-switch.component.ts:16` |

## 4. Propuesta de estándar

### 4.1 Regla de decisión

Aplicarla en orden; gana la primera que encaje.

1. **¿Es una acción y no un valor?** (exportar, editar, más acciones) → `GenericDropdown`. Nunca para guardar un valor: orden, filtro o tamaño de página van por los puntos siguientes, y el tamaño de página va en `GenericPagination` con `pageSizeOptions`.
2. **¿Es sí/no?**
   - Efecto inmediato (preferencia, filtro, visibilidad) → `GenericSwitch`.
   - Forma parte de un formulario que se envía, o es un consentimiento ("Acepto", "Guardé los códigos") → `GenericCheckbox`.
3. **¿Se pueden elegir varias?**
   - Filtro de hasta ~8 opciones → `GenericFilterChips` con `multiple`.
   - Campo de formulario de hasta ~10 opciones → lista de `GenericCheckbox` dentro de `<fieldset>` con `<legend>`.
   - Más de 10 o del servidor → multiselect con búsqueda: **faltante del kit** (sección 5). Mientras tanto, `app-multi-select-dropdown` con `TODO(ui-kit#NNN)`.
4. **Una sola opción**, según cuántas y cómo:

| Situación | Control | Ejemplos de hoy |
| --- | --- | --- |
| 2 a 4 opciones cortas que cambian una vista, modo o filtro al instante (sin "Enviar") | `GenericSegmented` (`label` siempre; `size="sm"` en barras) | Tema, vista, granularidad, alcance |
| 2 a 5 opciones en un formulario, sobre todo si conviene ver todas o necesitan una línea de explicación | `GenericRadioGroup` (`label`, `name`, `description` cuando aporta) | Visibilidad, operador Y/O, política de tardías, rol al crear usuario |
| 2 a 6 opciones que deciden qué formulario viene después y necesitan un párrafo, ícono o arte | `GenericOptionCards` | Tipo de desafío, tipo de pregunta, protocolo del proveedor, plantilla de oferta |
| Respuesta de una pregunta de cuestionario | `GenericMultipleChoice` (con `question` no vacío) | Intentos teóricos |
| 5 a ~15 opciones, o cualquier cantidad cuando el espacio es chico (barra de filtros, celda, hueco de texto) | `GenericSelect` (`label` visible, o `ariaLabel` si el contexto ya lo muestra) | Estado, período, bioma, tipo de pregunta |
| Opciones categorizadas | `GenericSelect` con `groups` | Nodos por sección, modelos por proveedor |
| Opciones que necesitan un badge o marca | `GenericSelect` `variant="listbox"` con `badge`/`marker` | Curso del chat con no leídos |
| Más de ~15 opciones, o del servidor sin tope (cursos, comisiones, desafíos, países, zonas horarias) | Combobox con búsqueda: **faltante del kit** (ui-kit#162). Mientras tanto, `app-searchable-select` | Course picker, pool de desafíos, país |

Reglas comunes:

- **Nombre accesible siempre**: `label` visible; si el diseño no lo admite, `ariaLabel` (solo `GenericSelect` y `GenericCombobox` lo tienen). Nunca `aria-label` ni `[attr.aria-label]` en el host de un `generic-*`, y nunca un `role="group"` envolvente como único nombre.
- **"Todos / sin filtro"**: opción explícita con valor `''` y texto "Todos los …" al principio de `options`. No usar `placeholder` para eso: `placeholder` se reserva para "Elegí …" en campos obligatorios sin valor inicial.
- **Orden de una lista**: `GenericSelect` con `label` "Ordenar por".
- **Los textos de opciones y labels van por i18n** (hoy hay labels fijos en español en `parameter-value-editor.component.ts:35`, `report-export-panel.component.html:36`, `alert-threshold-modal.component.html:30`, `report-config-form.component.html:10`, `multi-select-dropdown.component.html:44` y `trigger-form-modal.component.ts:202`).

### 4.2 Valores por defecto de `GenericSelect`

| Input | Por defecto | Cuándo cambiarlo |
| --- | --- | --- |
| `label` | obligatorio en la práctica | Solo vacío si se pasa `ariaLabel` |
| `ariaLabel` | `''` | Toolbars y huecos de texto sin label visible |
| `placeholder` | `''` | `'Elegí …'` en campos obligatorios sin valor inicial |
| `variant` | `'native'` | `'listbox'` solo si hay `badge`/`marker` |
| `groups` | `[]` | Cuando las opciones tienen categoría |
| `hint` / `error` / `required` | vacío / vacío / `false` | Formularios |

### 4.3 Snippets

```html
<!-- Barra de filtros: sin label visible, con nombre accesible y "Todos" explícito -->
<generic-select
  [ariaLabel]="'courses.list.sortAria' | t"
  [options]="sortOptions()"
  [value]="sort()"
  (valueChange)="onSortChange($event)"
/>

<!-- Formulario: label visible, placeholder para obligatorio sin valor, grupos -->
<generic-select
  [label]="'badges.catalog.node' | t"
  [placeholder]="'badges.catalog.pickNode' | t"
  [required]="true"
  [groups]="nodeGroups()"
  [error]="nodeError()"
  [(value)]="nodeId"
/>

<!-- 2 a 4 opciones con efecto inmediato -->
<generic-segmented
  size="sm"
  [label]="'admin.aiConsumption.timeseries.filters.granularity' | t"
  [options]="granularityOptions()"
  [(value)]="granularity"
/>

<!-- 2 a 5 opciones en un formulario -->
<generic-radio-group
  name="cohort-visibility"
  [label]="'courses.settingsForm.visibility' | t"
  [options]="visibilityOptions()"
  [(value)]="visibility"
/>

<!-- Varias opciones en un filtro -->
<generic-filter-chips
  [label]="'notifications.filters.categoriesLegend' | t"
  [multiple]="true"
  [options]="categoryChips()"
  [(value)]="categories"
/>
```

```ts
/** "Todos" va primero, con valor vacío; nunca como placeholder. */
readonly statusOptions = computed<GenericSelectOption[]>(() => [
  { value: '', label: this.i18n.t('myAttempts.allStatuses') },
  ...ATTEMPT_STATUSES.map(value => ({ value, label: this.i18n.t(`myAttempts.statuses.${value}`) })),
]);
```

## 5. Faltantes del kit: borrador de issue

> Borrador para `2026-P4-FE/2026-PIV-TPI-UI-KIT`. **No publicado.** Antes de crearlo, revisar si ui-kit#162 ya cubre el punto 1 y sumar los demás ahí o en issues separados.

**Título**: `feat(ui): searchable selection (GenericCombobox filter, multi-select) and missing accessibility inputs on choice controls`

**1. Component / change**

1. `GenericCombobox`: input `searchable` (o un componente `GenericAutocomplete`) que filtre las opciones por texto, sin distinguir mayúsculas ni tildes. Hoy no filtra (`d.ts:3379`; ui-kit#162).
2. `GenericMultiSelect` (o `multiple` en el combobox): disparador con label, panel con casillas, "Seleccionar todo" / "Limpiar", búsqueda opcional y grupos.
3. `GenericCheckbox`: input `ariaLabel`, para casillas sin texto visible (selección de fila en tablas).
4. `GenericRadioGroup`: inputs `disabled` (grupo), `hint` y `orientation: 'vertical' | 'horizontal'` (ui-kit#152).
5. `GenericSegmented`: label visible opcional (`showLabel` o `legend`), para usarlo en formularios.
6. `GenericMultipleChoice`: `ariaLabel` para cuando el enunciado ya está fuera del componente.
7. `GenericOptionCards`: imagen o vista previa por opción (`image` o un slot), además de `icon`/`item` (ui-kit#164).
8. Selector de muestras: `GenericSwatchPicker` para color e ícono, con `role="radiogroup"` y flechas.

**2. Use case**

- Course picker del backoffice: 8 usos de `app-searchable-select` (`src/app/features/admin/ui/course-picker/course-picker.component.ts:54`).
- Comisión origen, materia y docentes en el modal de comisión (`src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:133`, `:388`, `:574`).
- Pool de desafíos del roadmap (`src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:197`, `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:417`).
- País (249) y zona horaria en el perfil (`src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:22`, `:52`).
- Multiselect de `/admin/users` y `/admin/audit` (`src/app/features/admin/ui/multi-select-dropdown/multi-select-dropdown.component.html:39`, `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:50`).
- Selección de fila sin texto (`src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:86`).
- Vista previa deshabilitada de V/F (`src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:87`).
- Tarjetas con imagen del modo de juego (`src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-mode-step.component.html:4`).
- Colores e íconos (`src/app/features/courses/ui/cohort-color-picker/cohort-color-picker.component.html:13`, `src/app/features/profile/ui/accent-picker/accent-picker.component.html:9`, `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:279`).

**3. Proposed API**

```ts
// 1. GenericCombobox
readonly searchable = input(false);
readonly searchPlaceholder = input('');
readonly noResultsLabel = input('Sin resultados');
readonly placeholder = input('');
readonly hint = input('');
readonly error = input('');
readonly required = input(false);

// 2. GenericMultiSelect ("generic-multi-select")
readonly label = input.required<string>();
readonly options = input<GenericSelectOption[]>([]);
readonly groups = input<GenericSelectGroup[]>([]);
readonly value = model<string[]>([]);
readonly searchable = input(false);
readonly emptyLabel = input('Todos');
readonly selectAllLabel = input('Seleccionar todos');
readonly clearLabel = input('Limpiar');
readonly size = input<'sm' | 'md'>('md');

// 3, 6
readonly ariaLabel = input(''); // GenericCheckbox, GenericMultipleChoice

// 4. GenericRadioGroup
readonly disabled = input(false);
readonly hint = input('');
readonly orientation = input<'vertical' | 'horizontal'>('vertical');

// 5. GenericSegmented
readonly showLabel = input(false);

// 7. GenericOptionCard
image?: string; imageAlt?: string;
```

**4. States**: default, hover, focus visible, open, filtrando, sin resultados, cargando (opciones del servidor), deshabilitado, error, requerido sin valor.

**5. Accessibility requirements**

- Combobox según el patrón APG "Combobox with listbox popup": `role="combobox"` en el input, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-autocomplete="list"`; flechas, Enter, Escape (cierra y conserva el valor) y Home/End; el resultado del filtro anunciado en una región `aria-live` ("N resultados").
- Multiselect: disparador con `aria-expanded`; panel como disclosure con casillas nativas (no `listbox`, como explica `src/app/features/admin/ui/multi-select-dropdown/multi-select-dropdown.component.ts:26`); el disparador anuncia cuántas hay elegidas.
- Todos los controles con nombre accesible obligatorio (label visible o `ariaLabel`), y con aviso en modo desarrollo si faltan los dos (D1 de este informe: 11 selects sin nombre).
- `GenericRadioGroup` sin `label` no debe renderizar un `fieldset` sin `legend`.

**6. Why existing components don't cover it**

`GenericSelect` y `GenericCombobox` no filtran por texto. No hay selección múltiple fuera de `GenericFilterChips`, que no sirve para listas largas ni del servidor. `GenericCheckbox` y `GenericMultipleChoice` no aceptan un nombre accesible sin texto visible. `GenericRadioGroup` no se puede deshabilitar como grupo. `GenericOptionCards` solo acepta un ícono del kit o un ítem pixel-art.

## 6. Tareas de migración por feature

Tamaño: **S** = menos de medio día, cambios locales; **M** = 1 a 2 días o varios archivos; **L** = depende del kit o reescribe un componente.

| Feature | Tarea | Desvíos | Tamaño |
| --- | --- | --- | --- |
| `core/layout` | Pasar `[ariaLabel]="'navbar.language' \| t"` al `GenericSelect` del selector de idioma y quitar el `role="group"` | D1 | S |
| `courses` | `ariaLabel` en los selects de orden de `course-list-page.component.ts:204` y `student-courses.component.ts:91` (cierra el `select-name` de axe) | D1 | S |
| `courses` | Modal de comisión: pills de "nueva/clonar", "heredar" y modalidad a `GenericSegmented`/`GenericRadioGroup`; checkbox nativos a `GenericCheckbox`; los 3 combobox propios a `app-searchable-select` (luego al del kit) | D2, D4, D5, D6, D8 | L |
| `courses` | Asistencia manual: casillas por estado a radio por fila (o `GenericSegmented` por fila) | D8 | M |
| `courses` | Participantes: menú de rol a `GenericSelect`; menú de grupos a lista de `GenericCheckbox` o al multiselect del kit | D6, D8 | M |
| `courses` | `ariaLabel` en el checkbox de fila de `professor-assignment-modal.component.ts:86` (requiere el input del kit; mientras tanto, `label` con el nombre del docente) | D2 | S |
| `courses` | Selects de 2-3 opciones (visibilidad, operador, si no se cumple, tipo de umbral, tipo de recurso) a `GenericRadioGroup`; "Todos" de alertas QR como opción `''` | D5, D9 | M |
| `challenges` (teórico) | `ariaLabel` en los `GenericSelect` de huecos y emparejamiento (`theory-question-answer.component.ts:241`, `:259`, `:270`, `:318`; `theory-question-view.component.ts:149`, `:161`, `:169`); `label` al radio V/F de la vista previa; `question` no vacío en la opción múltiple calculada | D1, D2 | S |
| `challenges` (teórico) | Editor de emparejamiento: `<select>` nativo a `GenericSelect` con `label` | D2, D11 | S |
| `challenges` (teórico) | Respuesta de varias opciones: envolver en `fieldset` con `legend` (enunciado); borrar `app-toggle-switch` | D2, D13 | S |
| `challenges` (teórico) | `quiz-mode-step` a `GenericOptionCards` cuando el kit admita imagen | D8 | L |
| `challenges` | `[attr.aria-label]` a `[ariaLabel]` en el select de curso de intentos | D1 | S |
| `challenges` | "Configuración avanzada" a `GenericSwitch` (create y detail); tipo de desafío a `GenericOptionCards`; filtros de 3 opciones de `/challenges` a `GenericSegmented` | D5, D10 | M |
| `challenges` (práctico) | 3 `<select>` nativos de `challenge-content-page` a `GenericSelect` (el de lenguaje con 1 opción puede ser texto) | D11 | S |
| `challenges` (evidencia) | Botones de confianza y casillas de la línea de tiempo a `GenericFilterChips` | D6, D8 | M |
| `roadmap` | Pool de desafíos: el asistente de nodo usa la misma búsqueda que el editor de entidad (`app-searchable-select` o el combobox del kit) | D3, D4 | M |
| `roadmap` | Nodos de insignias y modelos por proveedor (admin) con `groups`; quitar prefijos y cerrar ui-kit#105 | D3, D12 | S |
| `roadmap` | Modo Y/O de reglas: un solo control (`GenericRadioGroup`) en editor, asistente de nodo y asistente de reglas | D5 | S |
| `profile` | País y zona horaria a combobox con búsqueda (depende del kit; mientras tanto, `app-searchable-select`) | D3, D11 | L |
| `profile` | Tamaño de página: quitar los `GenericDropdown` y usar `pageSizeOptions` de `GenericPagination` | D7 | S |
| `marketplace` | Orden del catálogo a `GenericSelect`; "Solo lo que alcanza" a `GenericSwitch` | D7, D10 | S |
| `chat` | Selector de curso a `GenericSelect variant="listbox"` con `badge` (cerrar ui-kit#116); comisiones del chat docente a `GenericSelect` | D8, D12 | M |
| `admin` | Filtros de `/admin/users` a `GenericFilterChips multiple`; multiselect de `/admin/audit` al componente compartido (o al del kit); textos a i18n | D6 | M |
| `admin` | Filtros de riesgo y evolución del panel docente a `GenericSelect` | D7 | S |
| `admin` | Rol de `/admin/users/:id/role` a `GenericRadioGroup`; rol al crear usuario a `GenericRadioGroup` | D5, D8 | S |
| `admin` | `<select>` nativos del modal de disparadores a `GenericSelect` (canal con 1 opción como texto) e i18n | D11 | S |
| `admin` | "Incluir no-IA" a `GenericSwitch` en las 4 pantallas de consumo; idioma y formato numérico (2 opciones) a `GenericSegmented` | D5, D10 | S |
| `admin` | Mover `app-searchable-select` y `app-multi-select-dropdown` de `features/admin/ui` a una ubicación compartida mientras el kit no los tenga, con `TODO(ui-kit#NNN)` | D4, D6 | M |
| `accounting` | Curso en `GenericSegmented` con opciones del servidor a `GenericSelect` cuando haya más de 4 | D5 | S |
| `dashboard` | Filtro de la línea de tiempo con `''` para "Todos"; orden de 2 opciones a `GenericSegmented` | D5, D9 | S |
| Transversal | Unificar "Todos" a la opción `''` en las ~14 pantallas | D9 | M |
| Transversal | Regla de lint o del harness (`check:ui-kit`): `generic-select` sin `label` ni `ariaLabel`, y `[attr.aria-label]` en un host `generic-*`, son error | D1 | M |
