# 12. Badges, estados y navegación secundaria

Auditoría de estandarización de UI sobre cómo se muestra un estado (badges, etiquetas de estado, íconos de estado) y cómo se navega dentro de una sección (pestañas, migas de pan, "volver", pasos). Complementa el mapa de pantallas [`00-screen-map.md`](./00-screen-map.md), la auditoría de filtros [`06-filters-search.md`](./06-filters-search.md) (pestañas usadas como filtro) y la revisión de daltonismo [`docs/accessibility/color-blindness-review.md`](../../accessibility/color-blindness-review.md). Aplica `AGENTS.md` (FORBIDDEN #11 y #13), `docs/design/SKILL.md` §2 y `docs/skills/accessibility/SKILL.md` §1.2-1.4 (regla "nunca transmitir información solo por color", `docs/skills/accessibility/SKILL.md:46`).

- Base analizada: worktree `wt-ui-audit` (`develop`, commit `aa5f9614f`). `@2026-p4-fe/ui` `^0.10.0`. Inputs, valores por defecto y plantillas verificados en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` (citado como `d.ts:N`) y en el bundle `node_modules/@2026-p4-fe/ui/fesm2022/2026-p4-fe-ui.mjs` (citado como `mjs:N`) de la versión 0.10.0.
- Análisis estático (grep, lectura y un escaneo de las etiquetas `<generic-*>` de las plantillas `.html` y de las plantillas en línea de los `.ts`) sobre `src/app/features/**` y `src/app/core/layout/**`, sin specs. No se ejecutó la app ni los tests.
- Todas las rutas de archivo son relativas a la raíz del repo.

## 0. Qué ofrece el kit (0.10.0)

### 0.1 Estados

| Pieza | API verificada | Valores por defecto y comportamiento (bundle) |
| --- | --- | --- |
| `GenericBadge` (`generic-badge`) | `tone: Tone` (acepta también `LegacyTone`), `appearance: 'soft' \| 'outline'` (acepta `'solid'` deprecado), `size: 'sm' \| 'md'`, `explanation: string`; contenido proyectado (`d.ts:913-930`) | `tone='primary'`, `appearance='soft'`, `size='md'`, `explanation=''` (`mjs:1119-1130`). `solid` se dibuja como `soft` (`d.ts:913`, `toAppearance` en `mjs:1112`). Con `explanation` el badge pasa a ser un botón con `GenericTooltip`. No tiene input de ícono: el ícono se proyecta. |
| `Tone` | `'primary' \| 'secondary' \| 'gold' \| 'success' \| 'danger' \| 'neutral'` (`d.ts:16`) | `LegacyTone` `'cyan' \| 'magenta' \| 'green' \| 'red'` está deprecado y se mapea a `primary`/`secondary`/`success`/`danger` (`d.ts:17-24`, `toTone` en `d.ts:34`). No existe `warning` ni `info`: la advertencia es `gold`. |
| `GenericStatusLabel` (`generic-status-label`) | `label` requerido, `tone: GenericStatusTone`, `detail` (`d.ts:3497-3507`) | `tone='info'`; dibuja `GenericStatusIcon` (glifo) + texto + línea de detalle opcional (`mjs:7294-7320`). Es el único componente de estado del kit que garantiza un glifo además del color. **0 usos en el repo.** |
| `GenericStatusIcon` (`generic-status-icon`) | `tone: GenericStatusTone` requerido, `size: number` (`d.ts:806-817`) | "Internal building block" de callout y toast (`d.ts:808-809`). 4 usos directos en el repo. |
| `GenericStatusTone` | `'info' \| 'success' \| 'warning' \| 'danger'` (`d.ts:803`) | Es un **segundo vocabulario de tonos**, distinto de `Tone`: el mismo "advertencia" se llama `gold` en un badge y `warning` en una etiqueta de estado, callout o toast. |
| `GenericCourseStatusBadge` | `status: 'draft' \| 'published' \| 'archived'`, `size` (`d.ts:2731`, `:2765-2777`) | `draft → neutral` (outline), `published → success`, `archived → danger`; etiquetas fijas en español "Borrador/Publicado/Archivado" sin input para traducir (`mjs:6116-6125`). **0 usos.** |
| `GenericActivityStatusBadge` | `status: 'not-started' \| 'in-progress' \| 'completed' \| 'overdue'`, `size` (`d.ts:2729`, `:2737-2749`) | `not-started → neutral` (outline), `in-progress → primary`, `completed → success`, `overdue → danger`; etiquetas fijas en español (`mjs:6046-6057`). **0 usos.** |
| `GenericActivityKindBadge`, `GenericCourseMetaBadges` | `kind` / `difficulty`, `durationLabel`, `status` (`d.ts:2751-2763`, `:2793-2800`) | Mismo patrón: tono y etiqueta fijos (`mjs:6080-6093`). **0 usos.** |
| `GenericGradeBadge` | `score` requerido, `passingThreshold`, `size` (`d.ts:2779-2791`) | `passingThreshold=60`; `success` si aprueba, `gold` desde el 70 % del umbral, `danger` debajo; muestra solo `score%` y un `aria-label` fijo "Calificación N%" (`mjs:6149-6175`). La banda aprobado/cerca/desaprobado se comunica **solo por color**. 1 uso. |
| `GenericLevelBadge` | `level` requerido, `size: ArcadeSize`, `tone`, `levelLabel` (`d.ts:2871-2885`) | `tone='gold'`, `levelLabel='Nivel'` (`mjs:6284-6300`). 1 uso (traducido). |
| Badges de dominio | (común a los 4) | Todos envuelven `GenericBadge` con `appearance = tone === 'neutral' ? 'outline' : 'soft'` (`mjs:6077`, `:6113`, `:6145`): esa es la convención del propio kit para los estados neutros. |

### 0.2 Navegación secundaria

| Pieza | API verificada | Valores por defecto y comportamiento (bundle) |
| --- | --- | --- |
| `GenericTabs` (`generic-tabs`) | `tabs: GenericTabItem[]`, `activeId` (model), `align`, `idPrefix`; salida `tabChange`; métodos `panelId(id)` y `tabId(id)` (`d.ts:1899-1934`) | Patrón ARIA de pestañas: `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls=panelId(id)`, una sola parada de tabulación y flechas/Home/End (`mjs:4513-4594`). El panel lo dibuja el consumidor. `count` existe "por compatibilidad: el estándar del kit es sin contador" (`d.ts:1904-1905`). No cambia la URL. |
| `GenericNavTabs` + `GenericNavTabLink` | `items: GenericNavTabItem[]` (con `href`), `activeId`, `navLabel` **requerido**, `align`; plantilla opcional `ng-template[genericNavTabLink]` con contexto `{ $implicit, active }` (`d.ts:1936-1966`) | `<nav aria-label>` con enlaces reales y `aria-current="page"` (`mjs:4614-4634`). Sin plantilla propia dibuja `<a [href]>` (navegación completa, recarga la app); para usar el router hay que pasar la plantilla `genericNavTabLink` con `routerLink`. **0 usos.** |
| `GenericBreadcrumb` | `items: GenericBreadcrumbItem[]` (`id`, `label`, `href?`, `icon?`), `showHome`, `navLabel`, `homeLabel`; salidas `itemClick`, `homeClick` (`d.ts:2215-2250`) | `navLabel='Miga de pan'`, `homeLabel='Inicio'`, `showHome=false` (`mjs:5173-5182`). Un ítem sin `href` se dibuja como `<button>`, con `href` como `<a [href]>`; `select()` emite sin `preventDefault` (`mjs:5195-5199`, plantilla en `mjs:5209`), así que un ítem con `href` recarga la app aunque el consumidor navegue con el router. |
| `GenericBackLink` | `link` (valores de `routerLink`), `href`, `label` requerido (`d.ts:3221-3238`) | "Pass `link` for in-app navigation ... or `href` for a plain URL" (`d.ts:3227-3228`). `href` es una navegación completa del navegador. |
| `GenericStepper` | `steps: GenericStep[]` (`id`, `label`, `locked?`), `currentIndex`, `orientation`; salida `stepClick` (`d.ts:933-954`) | Estados `done`/`active`/`todo` derivados del índice (`d.ts:948`); cada paso es siempre un `<button>` (`mjs:2888`), aunque la pantalla no escuche `stepClick`. No hay estado "bloqueado" ni "con error", ni modo de solo lectura. |

## 1. Resumen

- **18 variantes distintas** para dos problemas:
  - **Mostrar un estado: 7 formas.** (1) `GenericBadge` con tono fijo en la plantilla, (2) `GenericBadge` con el tono calculado por un ternario en la plantilla o por un mapa/función en el `.ts`, (3) 7 componentes envoltorio propios sobre `GenericBadge` (`attempt-status-badge`, `calibration-verdict`, `calibration-verdict-badge`, `alert-severity-badge`, `freshness-header-badge`, `source-health-badge`, `confidence-label`), (4) `GenericBadge` con un `<generic-icon>` proyectado (18 instancias), (5) `GenericStatusIcon` + texto armado a mano (3), (6) chips y textos de estado propios (`.tpi-offer-state`, `.block-state`, `.state`, `.course-status`, puntos de "no leído"), (7) estado indicado solo por color (2 barras de pestañas propias y `GenericGradeBadge`).
  - **Navegación secundaria: 11 formas.** Pestañas: `GenericTabs` con paneles (16), `GenericTabs` como filtro (6), `GenericTabs` para cambiar de ruta (1), `role="tablist"` propio (3), barra de enlaces propia con `routerLinkActive` (3); `GenericNavTabs` no se usa nunca. Volver: `GenericBackLink` (21), `<a routerLink>` con "←" (5), `generic-button`/`a genericButton` que vuelve (6). Migas: `GenericBreadcrumb` (13). Pasos: `GenericStepper` (7) y un stepper propio (1).
- **Censo de estados**: `GenericBadge` tiene **288 instancias en 151 archivos** (el más usado por lejos); `GenericStatusLabel`, `GenericCourseStatusBadge`, `GenericActivityStatusBadge`, `GenericActivityKindBadge` y `GenericCourseMetaBadges` tienen **0 usos**; `GenericStatusIcon` 4, `GenericGradeBadge` 1, `GenericLevelBadge` 1. En los 288 badges conviven **10 nombres de tono** (los 6 de `Tone` y los 4 legacy): 125 calculados por estado y, entre los fijos, `neutral` 51, `primary` 29 (3 por defecto), `gold` 23, `success` 17, `secondary` 13, `danger` 9, `cyan` 12, `red` 5, `green` 3, `magenta` 1. Tamaño: `sm` 195, `md` 93 (81 por defecto). Apariencia: por defecto `soft` 181, `outline` 56, `solid` (deprecado) 23, `soft` explícito 16, por estado 12. `explanation` no se usa nunca.
- **Diccionario estado → tono**: **15 estados** aparecen con tonos distintos según la feature (sección 2.A.2). Los peores: "borrador" en 3 tonos (`neutral`, `secondary`, `gold`), "pendiente" en 3 (`gold`, `neutral`, `primary`), "en cola" en 3 (`neutral`, `secondary`, `gold`), "en curso" en 3 (`primary`, `gold`, `secondary`), y "disponible"/"equipado" del inventario **invertidos** entre `marketplace` y `roadmap` para el mismo enum del backend.
- **WCAG 1.4.1**: los 288 `GenericBadge` llevan texto visible, así que ninguno depende solo del color. Sí dependen solo del color: la banda de `GenericGradeBadge` (`src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:237`) y la pestaña activa de las barras propias de `resolution-space` y `workspace-diff-viewer`, que además no exponen `aria-selected`. Las navegaciones propias marcan la sección activa con color y subrayado, pero sin `aria-current`.
- **Estándar propuesto (estados)**: `GenericBadge` con **un único mapa estado → tono compartido** (sección 4.1): `success` = terminado bien o vigente, `primary` = en curso, `gold` = requiere atención, `danger` = falló o es crítico, `neutral` + `outline` = inactivo, borrador, archivado o terminado sin acción; `secondary` solo para categorías, nunca para estados. `size="sm"` en tablas, listas y tarjetas, `md` solo en encabezados de página; nunca tonos legacy ni `solid`; texto siempre y, para la familia del estado, un ícono proyectado (`check`, `clock`, `alert`, `close`, `lock`). `GenericStatusLabel` para el estado de una página o un panel cuando hace falta una línea de explicación. **Motivo**: `GenericBadge` es la forma de 288 de 288 badges, el `neutral`/`outline` para estados inactivos ya es la convención del kit (`mjs:6077`) y del repo (56 `outline`, casi todos `neutral`), y el mapa único elimina los 15 conflictos sin tocar el kit.
- **Estándar propuesto (navegación)**: regla única para pestañas: **si cambia la URL, `GenericNavTabs`** (con `genericNavTabLink` + `routerLink`); **si alterna paneles de la misma página, `GenericTabs`** con el panel enlazado por `panelId()`/`tabId()`; **si filtra una lista, no es una pestaña** (`GenericSegmented` o `GenericSelect`, como ya propone `06-filters-search.md:152`). Volver siempre con `GenericBackLink [link]` (nunca `href` para rutas internas). Migas con `GenericBreadcrumb` sin `href` en los ítems hasta que el kit acepte `link`.
- **3 desvíos principales**: (1) 15 estados con tonos distintos entre features, en 53 archivos y visibles para todos los roles; (2) 16 de los 21 `GenericBackLink` usan `href` y recargan la aplicación completa al volver (12 de ellos en la calibración del curso); (3) la navegación entre secciones no tiene un patrón: `GenericTabs` para cambiar de ruta en todo `/admin` (30 rutas), una barra propia con `role="menubar"` y sin `aria-current` en las 27 rutas de `/courses/:cohortId/*`, y `GenericNavTabs` sin ningún uso.

## 2. Matriz

### 2.A Estados

#### 2.A.1 Formas de mostrar un estado

| Forma | Instancias | Ejemplos (archivo:línea) | Clasificación |
| --- | --- | --- | --- |
| `GenericBadge` con tono fijo | 163 | `src/app/features/profile/ui/totp-card/totp-card.component.html:15`, `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:271` | (a) uso del kit |
| `GenericBadge` con tono por estado (ternario en plantilla o mapa en `.ts`) | 125 | `src/app/features/courses/ui/roster-table/roster-table.component.ts:18-23` (mapa), `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:332-340` (ternario anidado) | (a) uso del kit, con el mapa duplicado en cada feature |
| Envoltorio propio sobre `GenericBadge` | 7 | `src/app/features/challenges/practical-challenges/ui/attempt-status-badge/attempt-status-badge.component.ts:15`, `src/app/features/ia-governance/ui/alert-severity-badge/alert-severity-badge.component.ts:14-30`, `src/app/features/admin/slices/13-golden-set-runs/ui/calibration-verdict-badge/calibration-verdict-badge.component.ts:32-58` | (a) composición válida, pero cada uno trae su propio mapa |
| `GenericBadge` + `<generic-icon>` proyectado | 18 | `src/app/features/courses/ui/cohort-card/cohort-card.component.html:28`, `src/app/features/profile/ui/profile-identity/profile-identity.component.ts:123` | (a) uso del kit; (c) el kit no tiene input `icon` |
| `GenericStatusIcon` + texto propio | 3 | `src/app/features/marketplace/ui/order-status/order-status.component.ts:31-36`, `src/app/features/admin/slices/17-ai-consumption/ui/ceiling-usage/ceiling-usage.component.ts:72-74`, `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:244` | (b) duplica `GenericStatusLabel` (el primero y el segundo); el tercero marca correcto/incorrecto en una lista |
| Chip o texto de estado propio | 6 | `src/app/features/marketplace/ui/catalog-offer/catalog-offer.component.ts:121` (`.tpi-offer-state`), `src/app/features/challenges/practical-challenges/ui/sokoban-side-panel/sokoban-side-panel.component.html:57` (`.block-state`), `src/app/features/challenges/practical-review/ui/dimension-breakdown/dimension-breakdown.component.html:7` (`.state`), `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:127` (`.course-status`), `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:110` (punto "sin leer"), `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:90` (punto "no leído") | (b) duplican `GenericBadge` o `GenericStatusLabel` (los dos puntos de "no leído" son (c): el kit no tiene indicador de no leído) |
| Estado solo por color | 3 | `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:86-93`, `src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:47-55`, `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:237` | (b) las dos barras propias; (c) `GenericGradeBadge` |
| Componentes de estado del kit sin uso | 0 | `GenericStatusLabel`, `GenericCourseStatusBadge`, `GenericActivityStatusBadge`, `GenericActivityKindBadge`, `GenericCourseMetaBadges` | (c) los 4 de dominio tienen etiquetas fijas en español y su `archived → danger` contradice el uso del repo |

#### 2.A.2 Diccionario estado → tono por feature

Los tonos legacy se muestran con su equivalente (`green` = `success`, `red` = `danger`, `cyan` = `primary`, `magenta` = `secondary`). **Conflicto** = el mismo estado se ve con colores distintos según la pantalla.

| Estado (valores del backend) | Tonos encontrados | Dónde (archivo:línea) | Conflicto | Propuesta |
| --- | --- | --- | --- | --- |
| Activo / vigente / habilitado (`ACTIVE`, `ACTIVO`, `enabled`, cohorte activa, QR abierto) | `success` y `green` (mismo color, dos nombres); `danger` para "alerta activa" | `success`: `src/app/features/admin/pages/users-list-page/users-list-page.component.ts:85`, `src/app/features/challenges/practical-challenges/evidence/ui/evidence-summary-header/evidence-summary-header.component.ts:220-221`, `src/app/features/marketplace/ui/vitrina-card/vitrina-card.component.ts:46`, `src/app/features/harbor/ui/harbor-course-card/harbor-course-card.component.ts:52`, `src/app/features/courses/ui/student-course-card/student-course-card.component.html:14`, `src/app/features/admin/slices/14-alerts/ui/alert-threshold-table/alert-threshold-table.component.html:29`, `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:174`, `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:141`. `green`: `src/app/features/courses/ui/cohort-card/cohort-card.component.ts:35-38`, `src/app/features/courses/ui/cohort-professor-header/cohort-professor-header.component.ts:43`, `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:782`, `src/app/features/courses/ui/student-course-card/student-course-card.component.html:114`, `src/app/features/courses/data-access/cohort-participant.models.ts:346-350`, `src/app/features/marketplace/data-access/offer-publication.ts:19`, `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:159`, `src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.ts:126-127`, `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:171`. `danger`: `src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:52-53` | sí (nombre; y "activa" con significado opuesto en alertas) | `success`. Una alerta activa no es un estado "activo": usa el tono de su severidad |
| Inactivo / desactivado / cerrado (`INACTIVE`, `DEACTIVATED`, `DROPPED`, deshabilitado) | `neutral`; `danger` (`red`) | `neutral`: `src/app/features/admin/pages/users-list-page/users-list-page.component.ts:88` (outline), `src/app/features/courses/data-access/cohort-participant.models.ts:357-362`, `src/app/features/admin/slices/14-alerts/ui/alert-threshold-table/alert-threshold-table.component.html:31`, `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:159`. `red`: `src/app/features/marketplace/data-access/offer-publication.ts:20` | sí | `neutral` + `outline` |
| Borrador (`DRAFT`) | `neutral`, `secondary`, `gold` | `neutral`: `src/app/features/marketplace/ui/goal-card/goal-card.component.ts:21`, `src/app/features/chat/ui/course-channel-view/course-channel-view.component.ts:458-459`, `src/app/features/challenges/utils/challenge-authoring.util.ts:43-44`, `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:59`. `secondary`: `src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.ts:35-36`, `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:10`, `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:7`. `gold`: `src/app/features/courses/ui/cohort-card/cohort-card.component.ts:40-43`, `src/app/features/courses/ui/cohort-professor-header/cohort-professor-header.component.ts:48`, `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:784`, `src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.ts:128-129` | sí (3 tonos) | `neutral` + `outline`, igual que `GenericCourseStatusBadge` (`mjs:6116-6118`) |
| Publicado (`PUBLISHED`) | `success` | `src/app/features/challenges/utils/challenge-authoring.util.ts:44`, `src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.ts:36`, `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:7`, `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:12` | no | `success` |
| Archivado (`ARCHIVED`) | `neutral` en el repo; `danger` en el kit | `src/app/features/courses/ui/cohort-card/cohort-card.component.ts:45-48`, `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:783`, `src/app/features/courses/ui/student-course-card/student-course-card.component.html:14`, `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:12` (outline si `ARCHIVED`, `src/app/features/challenges/ui/teacher-catalog-table/teacher-catalog-table.component.html:214`); kit: `mjs:6116-6119` | sí, con el kit | `neutral` + `outline` (y pedir al kit el cambio, sección 5) |
| Pendiente / en revisión / esperando a una persona (`PENDING`, `PENDING_EMAIL`, `REQUESTED`, `AWAITING_CORRECTION`, `PENDING_SEND`, `pending`) | `gold`, `neutral`, `primary` (`cyan`) | `gold`: `src/app/features/courses/data-access/cohort-participant.models.ts:351-353`, `src/app/features/admin/pages/users-list-page/users-list-page.component.ts:86-87`, `src/app/features/courses/ui/roster-table/roster-table.component.ts:19`, `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:325`, `src/app/features/admin/slices/13-golden-set-runs/ui/calibration-verdict-badge/calibration-verdict-badge.component.ts:53-56`, `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts:514-515`, `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.ts:207-208`, `src/app/features/ranking/ui/ranking-detail/ranking-detail.component.ts:219`, `src/app/features/courses/data-access/cohort-invitations.models.ts:101`, `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:32`. `neutral`: `src/app/features/challenges/theoretical-challenges/ui/draft-question-card/draft-question-card.component.ts:50`, `src/app/features/challenges/theoretical-challenges/ui/generation-request-list/generation-request-list.component.ts:27`, `src/app/features/roadmap/ui/node-detail/node-detail.component.ts:47`. `cyan`: `src/app/features/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.ts:35`, `src/app/features/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:49` | sí (3 tonos) | `gold` si espera una acción de una persona; si espera al sistema, es "en cola" |
| En cola (`QUEUED`) | `neutral`, `secondary`, `gold` | `neutral`: `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.ts:59`. `secondary`: `src/app/features/course-calibration/data-access/calibration.models.ts:205-206`. `gold`: `src/app/features/admin/slices/13-golden-set-runs/ui/calibration-verdict-badge/calibration-verdict-badge.component.ts:55-56`, `src/app/features/courses/data-access/cohort-invitations.models.ts:102` | sí (3 tonos) | `neutral` + `outline` (como `not-started` del kit, `mjs:6047`) |
| En curso / procesando (`RUNNING`, `IN_PROGRESS`, `PROCESSING`, `GENERATING`, `EN_PROCESO`, `PROVISIONING`, `solving`) | `primary` (`cyan`), `gold`, `secondary` | `primary`: `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.ts:60`, `src/app/features/course-calibration/data-access/calibration.models.ts:203-204`, `src/app/features/challenges/theoretical-challenges/ui/generation-request-list/generation-request-list.component.ts:28`, `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.ts:204-206`, `src/app/features/admin/slices/10-llm-models/data-access/calibration-verdict.models.ts:71` (`cyan`). `gold`: `src/app/features/admin/slices/13-golden-set-runs/ui/calibration-verdict-badge/calibration-verdict-badge.component.ts:54-56`, `src/app/features/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.ts:36`, `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:27`. `secondary`: `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts:517` | sí (3 tonos) | `primary`, igual que `in-progress` del kit (`mjs:6048`) |
| Completado / listo / aprobado (`COMPLETED`, `READY`, `PASSED`, `APPROVED`, `VALIDATED`, `ENROLLED`, `WITHIN_TOLERANCE`, `APROBADA`) | `success` (`green`); `primary` para `APPROVED` en el padrón | `success`: `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.ts:61`, `src/app/features/challenges/theoretical-challenges/ui/generation-request-list/generation-request-list.component.ts:29`, `src/app/features/challenges/theoretical-challenges/ui/draft-question-card/draft-question-card.component.ts:51`, `src/app/features/admin/slices/13-golden-set-runs/ui/calibration-verdict-badge/calibration-verdict-badge.component.ts:46-48`, `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:320-321`, `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:334-335`. `green`: `src/app/features/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.ts:37`, `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:28`. `primary`: `src/app/features/courses/ui/roster-table/roster-table.component.ts:20` | sí (`APPROVED`) | `success`; un estado intermedio de un flujo (aprobado pero no inscripto) es "en curso": `primary` |
| Rechazado / fallido / no superado (`REJECTED`, `FAILED`, `NOT_PASSED`, `ERROR`, `BOUNCED`, `DISCARDED`, `OUT_OF_TOLERANCE`) | `danger` (`red`); `neutral` para `REJECTED` en participantes | `danger`: `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:322-323`, `src/app/features/course-calibration/data-access/calibration.models.ts:201-202`, `src/app/features/challenges/theoretical-challenges/ui/generation-request-list/generation-request-list.component.ts:30`, `src/app/features/marketplace/ui/goal-card/goal-card.component.ts:26`, `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts:512-513`. `red`: `src/app/features/courses/data-access/cohort-invitations.models.ts:104-105`, `src/app/features/admin/slices/10-llm-models/data-access/calibration-verdict.models.ts:70`. `neutral`: `src/app/features/courses/data-access/cohort-participant.models.ts:354-355` | sí | `danger` |
| Vencido / expirado (`EXPIRED`) | `neutral`; `gold` | `neutral`: `src/app/features/courses/ui/roster-table/roster-table.component.ts:22`, `src/app/features/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.ts:38`, `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:340` (outline). `gold`: `src/app/features/marketplace/data-access/offer-publication.ts:21`, `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:159`, `src/app/features/challenges/practical-challenges/evidence/ui/evidence-summary-header/evidence-summary-header.component.ts:224-225` | sí | `neutral` + `outline` (estado terminal); `gold` solo para "por vencer" |
| Cancelado (`CANCELLED`, `cancelled`) | `neutral`; `danger` | `neutral`: `src/app/features/marketplace/ui/goal-card/goal-card.component.ts:27`. `danger`: `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.ts:211-213` | sí | `neutral` + `outline` (lo canceló alguien, no falló) |
| Sin calibrar (`NOT_CALIBRATED`, `NO_CALIBRADA`) | `neutral`; `danger` (`red`) | `neutral`: `src/app/features/admin/slices/10-llm-models/data-access/calibration-verdict.models.ts:72`. `red`: `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:26` | sí | `gold` (requiere atención antes de usar el modelo) |
| Severidad baja / informativa (`LOW`, `INFO`, desconocida) | `neutral`, `primary` (`cyan`) | `neutral`: `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:591`. `primary`: `src/app/features/challenges/practical-review/ui/findings-list/findings-list.component.ts:31`, `src/app/features/admin/slices/17-ai-consumption/ui/ceiling-usage/ceiling-usage.component.ts:27`. `cyan`: `src/app/features/chat/ui/appeal-card/appeal-card.component.ts:398` | sí | `neutral` |
| Severidad media / advertencia (`MEDIUM`, `WARNING`, `ADVERTENCIA`, `YELLOW`) | `gold` | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:591`, `src/app/features/challenges/practical-review/ui/findings-list/findings-list.component.ts:30`, `src/app/features/ia-governance/ui/alert-severity-badge/alert-severity-badge.component.ts:15`, `src/app/features/admin/slices/16-teacher-panel/data-access/teacher-panel.view.ts:65`, `src/app/features/chat/ui/appeal-card/appeal-card.component.ts:396` | no | `gold` |
| Severidad alta / crítica (`HIGH`, `ERROR`, `CRITICA`, `RED`) | `danger` (`red`) | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:591`, `src/app/features/challenges/practical-review/ui/findings-list/findings-list.component.ts:29`, `src/app/features/ia-governance/ui/alert-severity-badge/alert-severity-badge.component.ts:16`, `src/app/features/admin/slices/16-teacher-panel/data-access/teacher-panel.view.ts:64`, `src/app/features/chat/ui/appeal-card/appeal-card.component.ts:393` | no (solo nombre) | `danger` |
| Ítem disponible (`AVAILABLE`, mismo enum `BackendItemStatus`) | `success` (`green`); `primary` | `green`: `src/app/features/marketplace/data-access/course-inventory.models.ts:10`. `primary`: `src/app/features/roadmap/ui/inventory-item-card/inventory-item-card.component.ts:13` | sí | `success` |
| Ítem equipado (`EQUIPPED`) | `primary` (`cyan`); `success` | `cyan`: `src/app/features/marketplace/data-access/course-inventory.models.ts:11`. `success`: `src/app/features/roadmap/ui/inventory-item-card/inventory-item-card.component.ts:14` | sí (invertido con el anterior) | `primary` (en uso) |
| Ítem reservado / consumido (`RESERVED`, `CONSUMED`) | `gold` / `neutral` | `src/app/features/marketplace/data-access/course-inventory.models.ts:12-13`, `src/app/features/roadmap/ui/inventory-item-card/inventory-item-card.component.ts:15-16` | no | `gold` / `neutral` + `outline` |
| Contador de no leídos | `danger` (`red`); `secondary` | `danger`: `src/app/core/layout/topbar/topbar.component.html:21`; `red`: `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:16`; `secondary` para contadores simples: `src/app/features/profile/pages/profile-page/profile-page.component.html:95`, `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:71` | sí (nombre) | `danger` para no leídos, `neutral` para conteos |

#### 2.A.3 Matriz por componente (`GenericBadge`)

Una fila por archivo con badges, agrupada como el mapa de pantallas. "Por estado" = tono calculado; "Señal además del color" = lo que distingue el estado sin percibir el color (todos tienen texto; algunos suman ícono). "Desvío del estándar" respecto de la sección 4. Los números de línea de la última columna son los de cada `<generic-badge>`.

#### 2.1 Acceso público y autenticación

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `my-terms-history` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/auth/ui/my-terms-history/my-terms-history.component.html:12` |

#### 2.3 Inicio

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `home-timeline` | 2 | neutral; 1 por estado | sm ×2 | soft (defecto) ×2 | texto | - | `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:101, 104` |

#### 2.4 Cursos y comisiones

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `calibration-assignments-page` | 3 | success, neutral, gold | sm ×3 | soft (defecto) ×3 | texto | - | `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:65, 69, 104` |
| `calibration-history-page` | 1 | 1 por estado | sm | soft (defecto) | texto | QUEUED en `secondary` (`calibration.models.ts:205-206`) | `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:80` |
| `calibration-run-page` | 2 | 2 por estado | md (defecto), sm | soft (defecto) ×2 | texto | - | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:7, 120` |
| `challenge-calibration-panel` | 4 | success, neutral, primary; 1 por estado | md (defecto) ×4 | soft (defecto) ×4 | texto | - | `src/app/features/course-calibration/pages/challenge-calibration-panel/challenge-calibration-panel.component.html:45, 50, 172, 199` |
| `calibration-runs-tab` | 7 | success ×2; 5 por estado | md (defecto) ×5, sm ×2 | soft (defecto) ×6, outline | texto | QUEUED en `secondary` (`calibration.models.ts:205-206`) | `src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:16, 28, 44, 193, 197, 213, 289` |
| `golden-set-versions-tab` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/course-calibration/pages/course-calibration-page/golden-set-versions-tab/golden-set-versions-tab.component.html:41` |
| `rubric-versions-tab` | 1 | 1 por estado | sm | soft (defecto) | texto | DRAFT en `secondary` (`rubric-versions-tab.component.ts:35-36`) | `src/app/features/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.html:57` |
| `golden-set-editor-page` | 2 | 2 por estado | md (defecto) ×2 | soft (defecto) ×2 | texto | DRAFT en `secondary` (:10) | `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:10, 89` |
| `presets-page` | 1 | neutral | sm | outline | texto | - | `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:41` |
| `rubric-editor-page` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | DRAFT en `secondary` (:7) | `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:7` |
| `rubric-pack-editor-page` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | - | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:7` |
| `rubric-packs-page` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:59` |
| `shadow-runs-page` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | QUEUED en `neutral` (`shadow-runs-page.component.ts:59`) | `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:116` |
| `skill-catalog-page` | 1 | neutral | sm | outline | texto | - | `src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:45` |
| `token-estimate` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | - | `src/app/features/course-calibration/ui/token-estimate/token-estimate.component.html:4` |
| `attendance-qr-page` | 2 | 2 por estado | md (defecto), sm | soft (defecto) ×2 | texto | - | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:141, 198` |
| `general-section-card` | 3 | neutral, gold; 1 por estado | sm ×3 | soft (defecto) ×2, outline | texto + icono | - | `src/app/features/courses/pages/cohort-general-page/general-section-card.component.html:20, 124, 129` |
| `general-subsection-card` | 2 | neutral; 1 por estado | sm ×2 | soft (defecto) ×2 | texto + icono | - | `src/app/features/courses/pages/cohort-general-page/general-subsection-card.component.ts:53, 60` |
| `cohort-groups-page` | 3 | neutral, cyan, primary | sm ×3 | soft (defecto) ×2, outline | texto | tono legacy `cyan` (:193) | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:135, 193, 197` |
| `cohort-invitations-page` | 2 | 2 por estado | sm ×2 | solid ×2 | texto | mapa con legacy `gold/cyan/red/green/magenta` (`cohort-invitations.models.ts:100-109`); QUEUED en `gold`; `appearance="solid"` deprecado (:52); `appearance="solid"` deprecado (:161) | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:52, 161` |
| `cohort-section-detail-page` | 1 | 1 por estado | sm | soft | texto + icono | - | `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:121` |
| `cohort-settings-page` | 1 | 1 por estado | sm | solid | texto | DRAFT en `gold`, ACTIVE en `green` (`:780-785`); `appearance="solid"` deprecado (:167) | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:167` |
| `pending-requests-page` | 1 | 1 por estado | sm | outline | texto | todo estado desconocido cae en `gold` (`:318-326`) | `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:115` |
| `attendance-manual-table` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/courses/ui/attendance/attendance-manual-table/attendance-manual-table.component.ts:128` |
| `cohort-card` | 2 | 2 por estado | sm ×2 | solid ×2 | texto + icono | DRAFT en `gold` (`cohort-card.component.ts:40-42`), ACTIVE en `green` (`:35-37`); `appearance="solid"` deprecado (:28); `appearance="solid"` deprecado (:144) | `src/app/features/courses/ui/cohort-card/cohort-card.component.html:28, 144` |
| `cohort-group-members-manager` | 3 | cyan, neutral ×2 | sm ×3 | outline, soft (defecto) ×2 | texto | tono legacy `cyan` (:58) | `src/app/features/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:58, 79, 125` |
| `cohort-parameters-editor` | 2 | 2 por estado | sm ×2 | soft ×2 | texto | - | `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:117, 174` |
| `cohort-participants-table` | 3 | 3 por estado | md (defecto) ×3 | soft (defecto) ×3 | texto | REJECTED en `neutral` y PENDING en `gold` (`cohort-participant.models.ts:340-366`); tonos legacy `green`/`cyan` en el mapa; `md` en una tabla | `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:108, 155, 239` |
| `cohort-professor-header` | 2 | 2 por estado | sm ×2 | soft, outline | texto + icono | DRAFT en `gold`, ACTIVE en `green` (`cohort-professor-header.component.ts:43-53`); tono legacy `cyan` (:47) | `src/app/features/courses/ui/cohort-professor-header/cohort-professor-header.component.html:35, 47` |
| `course-cohort-form-modal` | 1 | primary | sm | solid | texto | `appearance="solid"` deprecado (:531) | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:531` |
| `professor-assignment-modal` | 3 | neutral, green, cyan | sm ×3 | soft (defecto) ×3 | texto | tono legacy `green` (:100); tono legacy `cyan` (:104) | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:96, 100, 104` |
| `roster-table` | 2 | 2 por estado | sm ×2 | outline ×2 | texto | APPROVED en `primary` y EXPIRED en `neutral` (`:18-23`) | `src/app/features/courses/ui/roster-table/roster-table.component.ts:62, 67` |
| `section-card` | 1 | 1 por estado | sm | solid | texto + icono | `appearance="solid"` deprecado (:47) | `src/app/features/courses/ui/section-card/section-card.component.ts:47` |
| `section-restriction-editor` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:125` |
| `student-course-card` | 4 | primary ×2; 2 por estado | sm ×4 | soft (defecto) ×3, solid | texto + icono | el mismo estado "activo" en `success` (:14) y en `green` (:114) dentro del mismo componente; tono legacy `green` (:114); `appearance="solid"` deprecado (:114) | `src/app/features/courses/ui/student-course-card/student-course-card.component.html:14, 23, 114, 126` |

#### 2.5 Desafíos e intentos

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `challenge-detail-page` | 2 | neutral; 1 por estado | md (defecto) ×2 | outline, soft (defecto) | texto | - | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:8, 12` |
| `challenge-library-page` | 2 | 2 por estado | md (defecto) ×2 | soft (defecto) ×2 | texto | `secondary`/`primary` para el tipo (categoría, correcto) | `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:74, 113` |
| `challenge-student-attempts-page` | 3 | neutral, gold; 1 por estado | sm ×3 | outline ×2, por estado | texto | PROVISIONING en `secondary`, en curso en `primary` (`challenge-student-attempts-page.component.ts:508-520`) | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:20, 180, 190` |
| `my-attempts-page` | 2 | neutral ×2 | md (defecto) ×2 | soft (defecto) ×2 | texto | - | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:100, 136` |
| `submission-tracking-page` | 3 | neutral; 2 por estado | md (defecto) ×3 | outline, soft (defecto), por estado | texto | `cancelled` en `danger` (`submission-tracking-page.component.ts:211-213`) | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:21, 24, 135` |
| `confidence-label` | 1 | 1 por estado | sm | outline | texto | mapa con legacy `green` (:24) | `src/app/features/challenges/practical-challenges/evidence/ui/confidence-label/confidence-label.component.ts:42` |
| `evidence-flags-panel` | 1 | neutral | md (defecto) | soft (defecto) | texto | - | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-flags-panel/evidence-flags-panel.component.ts:53` |
| `evidence-summary-header` | 4 | 4 por estado | sm ×4 | soft (defecto) ×4 | texto | EXPIRED en `gold` (:224-225) | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-summary-header/evidence-summary-header.component.ts:35, 50, 95, 106` |
| `attempt-launch-page` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | - | `src/app/features/challenges/practical-challenges/pages/attempt-launch-page/attempt-launch-page.component.ts:168` |
| `attempt-launch-brief` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | - | `src/app/features/challenges/practical-challenges/ui/attempt-launch-brief/attempt-launch-brief.component.ts:37` |
| `attempt-status-badge` | 1 | 1 por estado | sm | outline | texto | envoltorio propio de `GenericBadge` con mapa propio | `src/app/features/challenges/practical-challenges/ui/attempt-status-badge/attempt-status-badge.component.ts:15` |
| `practical-review-page` | 2 | neutral, gold | md (defecto) ×2 | soft (defecto) ×2 | texto | - | `src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:24, 27` |
| `attempt-timeline` | 1 | neutral | sm | soft (defecto) | texto | - | `src/app/features/challenges/practical-review/ui/attempt-timeline/attempt-timeline.component.html:37` |
| `findings-list` | 1 | 1 por estado | sm | soft (defecto) | texto | INFO en `primary` (`findings-list.component.ts:31`) | `src/app/features/challenges/practical-review/ui/findings-list/findings-list.component.html:10` |
| `rubric-used` | 1 | neutral | sm | soft (defecto) | texto | - | `src/app/features/challenges/practical-review/ui/rubric-used/rubric-used.component.html:3` |
| `attempt-page` | 1 | 1 por estado | md (defecto) | outline | texto | - | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:254` |
| `attempt-review-page` | 1 | 1 por estado | sm | soft (defecto) | texto + glifo | mapa con legacy `green/red/cyan` (:45-49); `pending` en `cyan` | `src/app/features/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:172` |
| `manual-correction-page` | 5 | cyan ×2, gold ×2, neutral | md (defecto), sm ×4 | outline ×4, soft | texto | tono legacy `cyan` (:176); tono legacy `cyan` (:341) | `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:176, 224, 229, 237, 341` |
| `question-editor-page` | 1 | cyan | sm | outline | texto | tono legacy `cyan` (:20) | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:20` |
| `theory-bank-page` | 1 | cyan | md (defecto) | outline | texto | tono legacy `cyan` (:119) | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:119` |
| `attempt-timer` | 1 | 1 por estado | md (defecto) | outline | texto | - | `src/app/features/challenges/theoretical-challenges/ui/attempt-timer/attempt-timer.component.ts:55` |
| `draft-question-card` | 1 | 1 por estado | sm | outline | texto | PENDING en `neutral` (:50) | `src/app/features/challenges/theoretical-challenges/ui/draft-question-card/draft-question-card.component.ts:98` |
| `generation-request-list` | 1 | 1 por estado | sm | outline | texto | PENDING en `neutral` (:27) | `src/app/features/challenges/theoretical-challenges/ui/generation-request-list/generation-request-list.component.ts:59` |
| `quiz-question-row` | 2 | primary, secondary | sm ×2 | outline, soft | texto | - | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-question-row.component.html:9, 13` |
| `rosco-creator` | 1 | 1 por estado | md | solid | texto | `appearance="solid"` deprecado (:12) | `src/app/features/challenges/theoretical-challenges/ui/rosco-creator/rosco-creator.component.html:12` |
| `theory-choice-editor` | 4 | green, red ×2, neutral | md ×4 | solid ×3, outline | texto | tono legacy `green` (:33); `appearance="solid"` deprecado (:33); tono legacy `red` (:37); `appearance="solid"` deprecado (:37); tono legacy `red` (:41); `appearance="solid"` deprecado (:41) | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-choice-editor.component.html:33, 37, 41, 46` |
| `theory-cloze-editor` | 2 | green, red | md ×2 | solid ×2 | texto | tono legacy `green` (:32); `appearance="solid"` deprecado (:32); tono legacy `red` (:36); `appearance="solid"` deprecado (:36) | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-cloze-editor.component.html:32, 36` |
| `theory-question-answer` | 3 | cyan ×2, gold | sm ×3 | outline ×3 | texto | tono legacy `cyan` (:86); tono legacy `cyan` (:103) | `src/app/features/challenges/theoretical-challenges/ui/theory-question-answer/theory-question-answer.component.ts:86, 89, 103` |
| `theory-question-view` | 4 | cyan ×3, gold | sm ×4 | outline ×4 | texto | tono legacy `cyan` (:65); tono legacy `cyan` (:207); tono legacy `cyan` (:215) | `src/app/features/challenges/theoretical-challenges/ui/theory-question-view/theory-question-view.component.ts:65, 69, 207, 215` |
| `challenge-history-table` | 1 | 1 por estado | md (defecto) | por estado | texto | `appearance="solid"` deprecado (:37) | `src/app/features/challenges/ui/challenge-history-table/challenge-history-table.component.ts:37` |
| `challenge-marketplace-card` | 2 | secondary, primary (defecto) | md (defecto) ×2 | soft (defecto), outline | texto | - | `src/app/features/challenges/ui/challenge-marketplace-card/challenge-marketplace-card.component.html:11, 12` |
| `challenge-marketplace-preview` | 3 | secondary, primary (defecto) ×2 | md (defecto) ×3 | soft (defecto), outline ×2 | texto | - | `src/app/features/challenges/ui/challenge-marketplace-preview/challenge-marketplace-preview.component.html:3, 4, 86` |
| `challenge-side-panel` | 4 | neutral; 3 por estado | sm ×4 | soft (defecto) ×3, por estado | texto | el tipo `THEORETICAL` en `success` (:32) cuando la biblioteca lo pinta `secondary` (`challenge-library-page.component.html:74`) | `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:32, 38, 45, 275` |
| `teacher-catalog-table` | 5 | secondary ×2; 3 por estado | sm ×4, md (defecto) | soft (defecto) ×2, soft ×2, por estado | texto | el tipo `THEORETICAL` en `success` (:31, :125), igual que arriba | `src/app/features/challenges/ui/teacher-catalog-table/teacher-catalog-table.component.html:31, 39, 113, 125, 214` |

#### 2.6 Economía y marketplace

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `economy-inventory` | 2 | 2 por estado | sm ×2 | por estado ×2 | texto | - | `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:29, 189` |
| `equip-summary` | 1 | 1 por estado | sm | por estado | texto | - | `src/app/features/accounting/ui/equip-summary/equip-summary.component.ts:53` |
| `wallet-inventory-panel` | 2 | neutral; 1 por estado | sm ×2 | outline, por estado | texto | - | `src/app/features/accounting/ui/wallet-inventory-panel/wallet-inventory-panel.component.ts:50, 62` |
| `course-inventory-page` | 1 | 1 por estado | sm | soft | texto | AVAILABLE `green` / EQUIPPED `cyan` (`course-inventory.models.ts:10-11`), invertido respecto de `roadmap` | `src/app/features/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:101` |
| `goal-detail-manage-page` | 4 | neutral ×3; 1 por estado | md (defecto) ×4 | soft (defecto), outline ×3 | texto | - | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:138, 141, 144, 150` |
| `catalog-offer` | 1 | 1 por estado | sm | soft | texto | el estado de la oferta va aparte en un chip propio `.tpi-offer-state` (:121) | `src/app/features/marketplace/ui/catalog-offer/catalog-offer.component.ts:117` |
| `goal-card` | 3 | neutral ×2; 1 por estado | md (defecto) ×3 | soft (defecto), outline ×2 | texto | CANCELLED en `neutral` (:27) | `src/app/features/marketplace/ui/goal-card/goal-card.component.ts:50, 53, 56` |
| `market-section-card` | 1 | gold | md | soft | texto | - | `src/app/features/marketplace/ui/market-section-card/market-section-card.component.ts:22` |
| `offer-detail-modal` | 1 | 1 por estado | sm | soft | texto | - | `src/app/features/marketplace/ui/offer-detail-modal/offer-detail-modal.component.ts:78` |
| `offer-detail` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | - | `src/app/features/marketplace/ui/offer-detail/offer-detail.component.ts:39` |
| `offer-preview` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/marketplace/ui/offer-preview/offer-preview.component.ts:93` |
| `offer-status-toggle` | 1 | 1 por estado | sm | outline | texto | expirada en `gold`, activa en `green` (:158-160) | `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:65` |
| `order-status` | 1 | 1 por estado | sm | outline | texto + icono (`GenericStatusIcon`) | estado compacto armado a mano con `GenericStatusIcon` + texto (:31-36): duplica `GenericStatusLabel` | `src/app/features/marketplace/ui/order-status/order-status.component.ts:45` |
| `shop-offer-card` | 3 | danger, gold; 1 por estado | md ×3 | soft (defecto) ×2, soft | texto | - | `src/app/features/marketplace/ui/shop-offer-card/shop-offer-card.component.ts:39, 47, 51` |
| `vitrina-card` | 2 | neutral; 1 por estado | sm ×2 | por estado, outline | texto + icono | - | `src/app/features/marketplace/ui/vitrina-card/vitrina-card.component.ts:46, 54` |

#### 2.7 Roadmap, mundos y gamificación

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `harbor-course-card` | 3 | primary ×2; 1 por estado | sm ×3 | soft (defecto) ×3 | texto + icono | - | `src/app/features/harbor/ui/harbor-course-card/harbor-course-card.component.ts:47, 52, 59` |
| `harbor-course-sidebar` | 2 | gold, neutral | sm ×2 | soft (defecto) ×2 | texto | - | `src/app/features/harbor/ui/harbor-course-sidebar/harbor-course-sidebar.component.ts:63, 66` |
| `ranking-page` | 3 | primary, success, danger | sm ×3 | soft (defecto) ×3 | texto | - | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:140, 271, 275` |
| `ranking-detail` | 7 | neutral ×2, success, danger; 3 por estado | md (defecto) ×4, sm ×3 | soft (defecto) ×7 | texto | - | `src/app/features/ranking/ui/ranking-detail/ranking-detail.component.html:53, 55, 57, 59, 70, 81, 94` |
| `roadmap-section-nodes` | 2 | neutral, danger | sm ×2 | soft (defecto) ×2 | texto | - | `src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.html:18, 84` |
| `badges-catalog-page` | 4 | gold ×2, neutral ×2 | sm ×4 | soft (defecto) ×2, outline ×2 | texto | - | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:75, 178, 181, 185` |
| `course-editor-page` | 3 | primary ×3 | md (defecto) ×3 | soft (defecto) ×3 | texto | - | `src/app/features/roadmap/pages/course-editor-page/course-editor-page.component.html:14, 17, 20` |
| `course-map-page` | 3 | neutral, danger, gold | sm ×3 | outline ×2, soft (defecto) | texto | - | `src/app/features/roadmap/pages/course-map-page/course-map-page.component.html:154, 164, 169` |
| `teacher-home-page` | 1 | 1 por estado | sm | solid | texto | DRAFT en `gold`, ACTIVE en `green` (`teacher-home-page.component.ts:124-131`); `appearance="solid"` deprecado (:55) | `src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.html:55` |
| `entity-editor-dialog` | 1 | primary | sm | soft | texto | - | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:218` |
| `inventory-item-card` | 1 | 1 por estado | sm | outline | texto | AVAILABLE `primary` / EQUIPPED `success` (:13-14), invertido respecto de `marketplace` | `src/app/features/roadmap/ui/inventory-item-card/inventory-item-card.component.ts:30` |
| `island-dock-card` | 4 | neutral, success, primary ×2 | sm ×4 | soft (defecto) ×4 | texto | - | `src/app/features/roadmap/ui/island-card/island-dock-card.component.ts:21, 23, 30, 44` |
| `island-hover-card` | 2 | gold, success | sm ×2 | soft (defecto) ×2 | texto | - | `src/app/features/roadmap/ui/island-card/island-hover-card.component.ts:26, 28` |
| `market-access` | 1 | gold | sm | soft (defecto) | texto | - | `src/app/features/roadmap/ui/market-access/market-access.component.ts:28` |
| `material-access` | 1 | primary | sm | soft (defecto) | texto | - | `src/app/features/roadmap/ui/material-access/material-access.component.ts:120` |
| `node-detail` | 2 | primary; 1 por estado | sm ×2 | soft (defecto) ×2 | texto | pendiente de lectura en `neutral` (:47) | `src/app/features/roadmap/ui/node-detail/node-detail.component.ts:43, 47` |
| `shop-interior` | 1 | gold | sm | soft (defecto) | texto | - | `src/app/features/roadmap/ui/shop-interior/shop-interior.component.ts:58` |
| `unit-node-list` | 2 | 2 por estado | sm ×2 | soft (defecto) ×2 | texto | - | `src/app/features/roadmap/ui/unit-node-list/unit-node-list.component.ts:111, 132` |

#### 2.8 Social, tutor IA y encuestas

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `admin-support-page` | 1 | neutral | sm | soft (defecto) | texto | - | `src/app/features/chat/pages/admin-support-page/admin-support-page.component.ts:84` |
| `chat-desk` | 1 | red | sm | soft (defecto) | texto | tono legacy `red` (:85) | `src/app/features/chat/pages/chat-desk/chat-desk.component.ts:85` |
| `appeal-card` | 2 | magenta; 1 por estado | sm ×2 | outline, solid | texto | severidad baja en `cyan` (:398), alta en `red` (:393); tono legacy `magenta` (:36); `appearance="solid"` deprecado (:39) | `src/app/features/chat/ui/appeal-card/appeal-card.component.ts:36, 39` |
| `channel-message-item` | 1 | gold | sm | soft | texto | - | `src/app/features/chat/ui/channel-message-item/channel-message-item.component.ts:76` |
| `chat-panel-course-picker` | 2 | neutral, primary | sm ×2 | soft (defecto) ×2 | texto | - | `src/app/features/chat/ui/chat-panel-course-picker/chat-panel-course-picker.component.html:21, 49` |
| `chat-panel-list` | 4 | neutral ×2, primary ×2 | sm ×4 | soft (defecto) ×4 | texto + icono | - | `src/app/features/chat/ui/chat-panel-list/chat-panel-list.component.html:60, 66, 109, 120` |
| `course-channel-view` | 1 | 1 por estado | sm | soft | texto | DRAFT en `neutral`, READ_ONLY en `gold` (:456-461) | `src/app/features/chat/ui/course-channel-view/course-channel-view.component.ts:92` |
| `institutional-message-badge` | 1 | gold | sm | outline | texto | - | `src/app/features/chat/ui/institutional-message-badge/institutional-message-badge.component.ts:17` |
| `notification-bell` | 1 | red | sm | soft (defecto) | texto | contador en `red`; el mismo contador del topbar usa `danger`; tono legacy `red` (:16) | `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:16` |
| `notification-card` | 3 | primary, neutral; 1 por estado | sm ×3 | solid, outline ×2 | texto | `appearance="solid"` deprecado (:59) | `src/app/features/notifications/ui/notification-card/notification-card.component.ts:59, 65, 71` |

#### 2.9 Perfil

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `active-sessions-page` | 2 | success, secondary | md (defecto), sm | soft (defecto) ×2 | texto | contador en `secondary` | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:51, 71` |
| `profile-page` | 2 | secondary ×2 | sm ×2 | soft (defecto) ×2 | texto | contador en `secondary` | `src/app/features/profile/pages/profile-page/profile-page.component.html:95, 103` |
| `public-profile-page` | 2 | secondary; 1 por estado | sm ×2 | soft (defecto) ×2 | texto + icono | - | `src/app/features/profile/pages/public-profile-page/public-profile-page.component.html:43, 74` |
| `google-account-card` | 1 | success | md (defecto) | soft (defecto) | texto | - | `src/app/features/profile/ui/google-account-card/google-account-card.component.html:7` |
| `profile-identity` | 2 | secondary; 1 por estado | sm ×2 | soft (defecto) ×2 | texto + icono | - | `src/app/features/profile/ui/profile-identity/profile-identity.component.ts:113, 123` |
| `secondary-email-card` | 2 | success, gold | md (defecto) ×2 | soft (defecto) ×2 | texto | - | `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:29, 32` |
| `totp-card` | 2 | success, gold | md (defecto) ×2 | soft (defecto) ×2 | texto | - | `src/app/features/profile/ui/totp-card/totp-card.component.html:15, 39` |

#### 2.10 Backoffice y gobierno de IA

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `trigger-catalog-page` | 2 | gold; 1 por estado | sm ×2 | solid ×2 | texto | muestra el enum crudo del backend (`{{ trigger.status }}`, :171); `appearance="solid"` deprecado (:156); texto fijo sin `t` "Protegido" (:156); tono legacy `green` (:171); `appearance="solid"` deprecado (:171) | `src/app/features/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:156, 171` |
| `users-list-page` | 1 | 1 por estado | md | por estado | texto | etiquetas en español fijas en el mapa (`users-list-page.component.ts:85-88`); `md` en una tabla | `src/app/features/admin/pages/users-list-page/users-list-page.component.html:188` |
| `whitelist-admin-page` | 2 | gold; 1 por estado | sm ×2 | soft (defecto), por estado | texto | tono resuelto con ternario anidado en plantilla (:332-340); EXPIRED `neutral` outline | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:250, 332` |
| `parameter-history-page` | 1 | secondary | sm | soft (defecto) | texto | - | `src/app/features/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.html:9` |
| `parameter-history-list` | 1 | 1 por estado | sm | soft (defecto) | texto | "Vigente" fijo en español junto al badge (:9) | `src/app/features/admin/slices/04-parameter-history/ui/parameter-history-list/parameter-history-list.component.html:5` |
| `freshness-header-badge` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | envoltorio propio de `GenericBadge`; mapa con legacy `green` (:63) | `src/app/features/admin/slices/06-ingestion-monitor/ui/freshness-header-badge/freshness-header-badge.component.ts:128` |
| `source-health-badge` | 1 | 1 por estado | sm | soft (defecto) | texto | envoltorio propio de `GenericBadge` | `src/app/features/admin/slices/06-ingestion-monitor/ui/source-health-badge/source-health-badge.component.ts:112` |
| `attention-queue` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/admin/slices/07-admin-dashboard-shell/ui/attention-queue/attention-queue.component.ts:31` |
| `report-export-panel` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | PENDING `cyan`, PROCESSING `gold`, etiquetas en español fijas (`report-export-panel.component.ts:34-40`) | `src/app/features/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.html:98` |
| `llm-provider-card` | 2 | primary; 1 por estado | sm, md (defecto) | soft (defecto) ×2 | texto | - | `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-card/llm-provider-card.component.html:32, 65` |
| `llm-provider-drawer` | 2 | success, danger | md (defecto) ×2 | soft (defecto) ×2 | texto | - | `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:139, 142` |
| `calibration-verdict` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | NOT_CALIBRATED `neutral`, IN_PROGRESS `cyan` (`calibration-verdict.models.ts:69-72`); título fijo en español (:18) | `src/app/features/admin/slices/10-llm-models/ui/calibration-verdict/calibration-verdict.component.ts:19` |
| `llm-function-card` | 2 | 2 por estado | md (defecto) ×2 | soft (defecto) ×2 | texto | - | `src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:8, 100` |
| `admin-audit-table` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-table/admin-audit-table.component.ts:76` |
| `calibration-verdict-badge` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | envoltorio propio; PENDING/RUNNING/QUEUED en `gold` (:53-56) | `src/app/features/admin/slices/13-golden-set-runs/ui/calibration-verdict-badge/calibration-verdict-badge.component.ts:32` |
| `active-alerts-list` | 4 | primary, neutral ×2, danger | sm ×4 | soft (defecto) ×4 | texto | ACTIVE en `danger` (alerta activa), opuesto al ACTIVE `success` del resto; texto fijo sin `t` "Global" (:48); texto fijo sin `t` "Activa" (:53); texto fijo sin `t` "Resuelta" (:55) | `src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:46, 48, 53, 55` |
| `alert-notify-modal` | 3 | primary, neutral; 1 por estado | sm ×3 | soft (defecto) ×3 | texto | texto fijo sin `t` "Global" (:24) | `src/app/features/admin/slices/14-alerts/ui/alert-notify-modal/alert-notify-modal.component.html:20, 24, 47` |
| `alert-threshold-table` | 4 | primary, neutral ×2, success | sm ×4 | soft (defecto) ×4 | texto | texto fijo sin `t` "Global (plataforma)" (:23); texto fijo sin `t` "Activo" (:29); texto fijo sin `t` "Deshabilitado" (:31) | `src/app/features/admin/slices/14-alerts/ui/alert-threshold-table/alert-threshold-table.component.html:21, 23, 29, 31` |
| `teacher-panel-page` | 1 | neutral | md (defecto) | soft (defecto) | texto | texto fijo sin `t` "Frescura no informada" (:16) | `src/app/features/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:16` |
| `student-detail` | 3 | success, danger; 1 por estado | md (defecto) ×3 | soft (defecto) ×3 | texto + icono | - | `src/app/features/admin/slices/16-teacher-panel/ui/student-detail/student-detail.component.html:47, 51, 63` |
| `consumption-providers-page` | 4 | success ×2, neutral ×2 | sm ×4 | soft (defecto) ×4 | texto | - | `src/app/features/admin/slices/17-ai-consumption/pages/consumption-providers-page/consumption-providers-page.component.ts:128, 132, 171, 175` |
| `domains-ranking-cards` | 1 | primary | md (defecto) | soft (defecto) | texto | - | `src/app/features/admin/slices/17-ai-consumption/ui/domains-ranking-cards/domains-ranking-cards.component.ts:28` |
| `month-metrics` | 1 | 1 por estado | md (defecto) | soft (defecto) | texto | - | `src/app/features/admin/slices/17-ai-consumption/ui/month-metrics/month-metrics.component.ts:28` |
| `legal-terms-page` | 2 | secondary ×2 | sm ×2 | soft (defecto) ×2 | texto | - | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:50, 88` |
| `course-parameters-editor` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/admin/slices/19-course-parameters/pages/course-parameters-editor/course-parameters-editor.component.ts:141` |
| `calibration-governance-page` | 1 | 1 por estado | sm | soft (defecto) | texto | - | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:174` |
| `trigger-status-dialog` | 2 | 2 por estado | sm ×2 | solid ×2 | texto | muestra el enum crudo del backend (:83, :92); tono legacy `green` (:83); `appearance="solid"` deprecado (:83); tono legacy `green` (:92); `appearance="solid"` deprecado (:92) | `src/app/features/admin/ui/trigger-status-dialog/trigger-status-dialog.component.ts:83, 92` |
| `course-calibration-page` (ia-governance) | 1 | 1 por estado | sm | solid | texto | NO_CALIBRADA `red`, EN_PROCESO `gold` (:25-29): el mismo concepto en `admin/10` es `neutral`/`cyan`; `appearance="solid"` deprecado (:119); `aria-label` fijo en español (:123) | `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:119` |
| `alert-severity-badge` | 1 | 1 por estado | sm | solid | texto | envoltorio propio de `GenericBadge`; legacy `red` (:16); `appearance="solid"` deprecado (:30) | `src/app/features/ia-governance/ui/alert-severity-badge/alert-severity-badge.component.ts:30` |

#### 2.11 Shell de la aplicación

| Componente | Badges | Tonos (fijos / por estado) | Tamaño | Apariencia | Señal además del color | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `topbar` | 1 | danger | sm | soft (defecto) | texto | - | `src/app/core/layout/topbar/topbar.component.html:21` |

#### 2.A.4 Otros componentes de estado del kit e implementaciones propias

| Componente | Qué muestra | Señal además del color | Clasificación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- |
| `practical-attempt-page` | `GenericGradeBadge` con la calidad del intento | número; la banda aprobado/cerca/desaprobado, **solo color** | (c) | el texto vecino ("Calidad: N") no dice si aprobó | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:237-238` |
| `practical-attempt-page` | `GenericStatusIcon` correcto/incorrecto por ítem | glifo distinto por tono | (a) | - | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:244` |
| `level-hud` | `GenericLevelBadge` | texto "Nivel N" traducido | (a) | - | `src/app/features/roadmap/ui/level-hud/level-hud.component.ts:22-26` |
| `order-status` (compacto) | `GenericStatusIcon` + etiqueta en `<span>` | glifo + texto | (b) duplica `GenericStatusLabel` | - | `src/app/features/marketplace/ui/order-status/order-status.component.ts:31-36` |
| `ceiling-usage` | `GenericStatusIcon` + `<strong>` | glifo + texto | (b) duplica `GenericStatusLabel` | dos mapas de tono para el mismo nivel, uno en `Tone` (`gold`) y otro en `GenericStatusTone` (`warning`) (:23-36) | `src/app/features/admin/slices/17-ai-consumption/ui/ceiling-usage/ceiling-usage.component.ts:72-74` |
| `offer-detail-modal` | `GenericStatusIcon` de 44 px para el resultado de la compra | glifo + título | (a) | - | `src/app/features/marketplace/ui/offer-detail-modal/offer-detail-modal.component.ts:64` |
| `catalog-offer` | chip `.tpi-offer-state` (activa/pausada) | texto | (b) duplica `GenericBadge` | - | `src/app/features/marketplace/ui/catalog-offer/catalog-offer.component.ts:121` |
| `sokoban-side-panel` | texto `.block-state` resuelto/pendiente | ícono `check`/`lock` + texto | (b) | - | `src/app/features/challenges/practical-challenges/ui/sokoban-side-panel/sokoban-side-panel.component.html:50-59` |
| `dimension-breakdown` | texto `.state` por dimensión | texto | (b) duplica `GenericBadge` | - | `src/app/features/challenges/practical-review/ui/dimension-breakdown/dimension-breakdown.component.html:7` |
| `course-calibration-page` (ia-governance) | texto `.course-status` junto al badge | texto | (b) | - | `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:127` |
| `governance-alerts-page` | punto "sin leer" | presencia del punto; nombre en `aria-label` sobre un `<span>` sin rol | (c) | un `aria-label` en un `span` sin rol no se anuncia de forma fiable (WCAG 4.1.2) | `src/app/features/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:110` |
| `notification-bell` | punto "no leído" | presencia del punto + texto `tpi-sr-only` | (c) | - | `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:89-91` |
| `presence-dot` | en línea / desconectado | relleno vs contorno + etiqueta (visible u oculta) | (b) | - | `src/app/features/chat/ui/presence-dot/presence-dot.component.html:1-12`, `src/app/features/chat/ui/presence-dot/presence-dot.component.css:23-31` |
| `resolution-space` | pestaña de archivo activa | **solo color de fondo y borde** (`resolution-space.component.ts:216-220`), sin `aria-selected` | (b) | WCAG 1.4.1 y 4.1.2 | `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:86-93` |
| `workspace-diff-viewer` | pestaña de archivo activa | **solo clase de color**, sin `role="tab"` ni `aria-selected` | (b) | WCAG 1.4.1 y 4.1.2 | `src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:47-55` |

#### 2.A.5 Verificación WCAG 1.4.1 (uso del color)

- **Cumplen**: los 288 `GenericBadge` muestran texto visible que nombra el estado; 18 suman un ícono proyectado (por ejemplo `src/app/features/courses/ui/cohort-card/cohort-card.component.html:28`, `src/app/features/profile/ui/profile-identity/profile-identity.component.ts:123`) y 1 un glifo `✓/✗` (`src/app/features/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:172`). Los badges de versión que distinguen la vigente solo con `primary` vs `neutral` llevan al lado el texto "Vigente"/"Actual" (`src/app/features/admin/slices/04-parameter-history/ui/parameter-history-list/parameter-history-list.component.html:5-9`, `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:275-279`).
- **No cumplen**:
  1. `GenericGradeBadge`: aprobado, cerca y desaprobado solo se distinguen por el color (`mjs:6160-6168`), y la pantalla no lo dice en texto (`src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:237-238`).
  2. Pestañas propias de archivos: la activa solo cambia de color (`src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:216-220`, `src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:47-55`) y no exponen `aria-selected`.
- **Riesgo de consistencia (heurística 4, no 1.4.1)**: como el mismo estado cambia de color entre pantallas (sección 2.A.2), quien aprende "verde = activo" en cursos lee "rojo = activa" en alertas (`src/app/features/admin/slices/14-alerts/ui/active-alerts-list/active-alerts-list.component.html:52-53`) e "inactiva" en rojo en el marketplace (`src/app/features/marketplace/data-access/offer-publication.ts:20`).
- **Estado de la sección activa sin `aria-current`**: `cohort-professor-nav` y `theory-nav` marcan el enlace activo con color + subrayado (visible sin color), pero no exponen `aria-current`, así que un lector de pantalla no sabe en qué sección está (`src/app/features/courses/ui/cohort-professor-nav/cohort-professor-nav.component.ts:36-37`, `:122-126`; `src/app/features/challenges/theoretical-challenges/ui/theory-nav/theory-nav.component.ts:20-31`, `:62-65`).
- Los 13 casos de `docs/accessibility/color-blindness-review.md:14-28` ya están resueltos o derivados al kit (`ui-kit#172`); no se repiten aquí.

### 2.B Navegación secundaria

Leyenda: **Cambia URL** = `ruta` (cada opción es otra ruta), `?tab` (escribe un query param), `lee ?tab` (solo lo lee al entrar), `no`. **Panel enlazado** = el panel tiene `role="tabpanel"` con el `id`/`aria-labelledby` que `GenericTabs` referencia; `API` = usa `panelId()`/`tabId()`, `a mano` = arma los ids con el prefijo, `aria-label` = panel con nombre pero sin el `id` que apunta `aria-controls`, `no` = sin panel.

#### 2.B.1 Pestañas

| Pantalla | Componente | Uso | Cambia URL | Panel enlazado | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/admin` (layout, 30 rutas) | `GenericTabs` | navegar entre secciones | ruta (`router.navigateByUrl`) | API | **pestañas ARIA para cambiar de página**: debería ser `GenericNavTabs` (enlaces reales, "abrir en otra pestaña", `aria-current`) | `src/app/features/admin/slices/08-resilience-error-api/backoffice-shell.component.ts:70-75`, `:258-262` |
| `/admin/ia-governance/alerts` | `GenericTabs` | paneles | no | a mano | - | `src/app/features/admin/slices/14-alerts/pages/alerts-page/alerts-page.component.html:30-42` |
| `/admin/reports/builder` | `GenericTabs` | paneles (constructor / exportar) | no | no | `aria-controls` apunta a un id inexistente | `src/app/features/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.html:8-12` |
| `/admin/reports/builder` (formulario) | `GenericTabs` | paneles | no | `aria-label` | panel sin `id`; leyenda fija en español (`:93`) | `src/app/features/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:87-89` |
| `/admin/ai-consumption/users` | `GenericTabs` | **filtro por rol** | no | no | filtro con pestañas (ver `06-filters-search.md:135`) | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-users-page/ai-consumption-users-page.component.ts:74-79` |
| `/admin/llm/golden-set/governance` | `GenericTabs` | paneles | no | a mano | - | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:7-19` |
| `/register` | `GenericTabs` | paneles (rol) | no | API | - | `src/app/features/auth/pages/register-page/register-page.component.html:2-14` |
| `/challenges` | `GenericTabs` | **filtro por estado** | no | a mano | filtro con pestañas | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:24-30`, `:151-155` |
| `/challenges/practical/edit/:challengeId` | `GenericTabs` | paneles | no | API | - | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:155-190` |
| chat (panel lateral) | `GenericTabs` | paneles | no | API (con respaldo a mano) | - | `src/app/features/chat/ui/chat-panel-list/chat-panel-list.component.html:4-15`, `src/app/features/chat/ui/chat-panel-list/chat-panel-list.component.ts:169-173` |
| `/courses/:cohortId/settings/calibration` | `GenericTabs` | paneles | `?tab` | API | - (referencia) | `src/app/features/course-calibration/pages/course-calibration-page/course-calibration-page.component.html:12-23`, `src/app/features/course-calibration/pages/course-calibration-page/course-calibration-page.component.ts:78-81` |
| `/courses/:cohortId/attendance/qr/:classId` | `GenericTabs` | paneles | no | `aria-label` | panel sin `id` | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:112`, `:123-127`, `:272` |
| `/courses/:cohortId/settings` | `GenericTabs` dentro de `<nav>` | paneles | no | no | tablist dentro de un landmark de navegación; sin panel | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:250-256` |
| `/courses` (docente) | `GenericTabs` dentro de `<nav>` | **filtro por estado** | no | no | filtro con pestañas dentro de `<nav>` | `src/app/features/courses/pages/course-list-page/course-list-page.component.ts:185-192`, `:530-536` |
| `/courses` (alumno) | `GenericTabs` dentro de `<nav>` | **filtro** (en curso / historial) | no | no | igual que arriba | `src/app/features/courses/ui/student-courses/student-courses.component.ts:78-79` |
| padrón, modal de carga | `GenericTabs` | paneles (canal) | no | no | sin panel | `src/app/features/courses/ui/roster-upload-modal/roster-upload-modal.component.ts:78-82` |
| ajustes de sección | `GenericTabs` | paneles | no | no | sin panel | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:91-95` |
| `/marketplace/manage/:courseId` | `GenericTabs` | **filtro por categoría** | no | no | filtro con pestañas | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:205` |
| `/marketplace/manage/:courseId/goals` | `GenericTabs` | **filtro por estado** | no | no | filtro con pestañas | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:120-124` |
| meta, aportantes | `GenericTabs` | paneles | no | no | sin panel | `src/app/features/marketplace/ui/goal-contributors-table/goal-contributors-table.component.ts:40` |
| `/profile` | `GenericTabs` | paneles | lee `?tab` | `aria-label` | panel sin `id`; el `TODO(ui-kit#34)` quedó viejo: el kit ya expone `tabId()`/`panelId()` (`d.ts:1920-1922`) | `src/app/features/profile/pages/profile-page/profile-page.component.html:51-54`, `src/app/features/profile/pages/profile-page/profile-page.component.ts:331-336` |
| `/roadmap/teacher/course/:id` | `GenericTabs` | paneles | `?tab` | a mano | - | `src/app/features/roadmap/pages/course-editor-page/course-editor-page.component.html:31-37`, `:51-64`, `src/app/features/roadmap/pages/course-editor-page/course-editor-page.component.ts:104-107` |
| avatar | `GenericTabs` | paneles | no | API | - | `src/app/features/roadmap/ui/avatar-panel/avatar-panel.component.ts:253-267` |
| `/courses/:cohortId/participants` | `role="tablist"` propio con `generic-button role="tab"` | paneles | lee `?tab` | no | duplica `GenericTabs`: sin flechas ni panel; el `role="tab"` queda en el host y no en el `<button>` enfocable | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:3-24`, `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts:336` |
| intento práctico, archivos | `role="tablist"` propio con `<button>` | paneles (archivo) | no | no | duplica `GenericTabs`; sin `role="tab"` ni `aria-selected`; activo solo por color | `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:86-93` |
| intento práctico, diff | `role="tablist"` propio con `<button>` | paneles (archivo) | no | no | igual que arriba | `src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:47-55` |
| `/challenges/theoretical/*` (rosco) | `role="tablist"` propio | selector de letra | no | - | widget de dominio; fuera del estándar de pestañas | `src/app/features/challenges/theoretical-challenges/ui/rosco-letter-wheel/rosco-letter-wheel.component.html:10-16` |
| `/courses/:cohortId/*` (27 rutas) | `<nav>` propio con `role="menubar"`/`menuitem` y `routerLinkActive` | navegar entre secciones | ruta | - | duplica `GenericNavTabs`; `menubar` sin manejo de flechas (0 `keydown`); sin `aria-current` | `src/app/features/courses/ui/cohort-professor-nav/cohort-professor-nav.component.ts:27-49`, usado en `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:102` |
| `/courses/:cohortId/attendance/*` (5 rutas) | `<nav>` propio con `<a genericButton variant="quiet" routerLinkActive ariaCurrentWhenActive>` | navegar entre secciones | ruta | - | duplica `GenericNavTabs` (sí expone `aria-current`) | `src/app/features/courses/pages/attendance/attendance-layout-page/attendance-layout-page.component.ts:40-52` |
| `/challenges/theoretical/*` (5 páginas) | `<nav>` propio con `routerLinkActive` | navegar entre secciones | ruta | - | duplica `GenericNavTabs`; sin `aria-current` | `src/app/features/challenges/theoretical-challenges/ui/theory-nav/theory-nav.component.ts:19-32` |

#### 2.B.2 Volver y migas de pan

| Pantalla | Componente | Destino | Cómo navega | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- |
| `/courses/:cohortId/settings/calibration` y 11 subpáginas (`/assignments`, `/history`, `/runs/:runId`, `/presets`, `/packs`, `/packs/:id`, `/shadow`, `/skills`, editores de rúbrica y golden set, caso) | `GenericBackLink [href]` | página padre | `href`: **recarga la app** | usar `[link]` | `src/app/features/course-calibration/pages/course-calibration-page/course-calibration-page.component.html:3`, `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:3`, `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:3`, `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:3`, `src/app/features/course-calibration/pages/presets-page/presets-page.component.html:3`, `src/app/features/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:3`, `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:3`, `src/app/features/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:3`, `src/app/features/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:3`, `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:3`, `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:3`, `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:3` |
| `/courses/:cohortId/settings/ai` | `GenericBackLink [href]` | ajustes | `href`: recarga | usar `[link]` | `src/app/features/courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.html:3` |
| `/challenges/theoretical/attempts/:attemptId/review` | `GenericBackLink [href]` | origen | `href`: recarga | usar `[link]` | `src/app/features/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:115` |
| `/challenges/theoretical/generator/:cohortId/requests/:requestId` | `GenericBackLink href` | generador | `href`: recarga | usar `[link]`; además repite `theory-nav` | `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:93` |
| `/challenges/theoretical/generator` | `GenericBackLink href` | banco | `href`: recarga | usar `[link]`; además repite `theory-nav` y su propio "volver" (`theory-nav.component.ts:15`) | `src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:104` |
| `/admin/ai-consumption/domains/:domain` | `GenericBackLink [href]` + `(click)` | ranking | intercepta el clic y usa el router | duplica lo que hace `[link]` | `src/app/features/admin/slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component.ts:43-46` |
| `/challenges/:challengeId/attempts` | `GenericBackLink href` + `(click)` | catálogo | intercepta | ídem | `src/app/features/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:4-8` |
| `/challenges/:challengeId/tracking` | `GenericBackLink [href]` + `(click)` y `GenericBreadcrumb` | catálogo | intercepta | **dos navegaciones hacia arriba en el mismo encabezado** | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:2-12` |
| historial de un desafío | `GenericBackLink [href]` + `(click)` y `GenericBreadcrumb` | detalle | intercepta (`preventDefault` + `back.emit()`) | ídem | `src/app/features/challenges/ui/challenge-history-heading/challenge-history-heading.component.ts:16-25` |
| `/profile/sessions` | `GenericBackLink [href]` + `(click)` | perfil | intercepta | ídem | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:4-8` |
| `/admin/users/new` | `<a routerLink class="back-link">← ...</a>` | usuarios | router | duplica `GenericBackLink` | `src/app/features/admin/pages/user-create-page/user-create-page.component.html:26-28` |
| `/admin/users/:id/role` | `<a routerLink class="back-link">← Volver a usuarios</a>` | usuarios | router | duplica `GenericBackLink`; texto fijo sin `t` | `src/app/features/admin/pages/user-role-page/user-role-page.component.html:19` |
| `/admin/parameters/:key/history` | `<a class="tpi-back" routerLink>← Parámetros globales</a>` | parámetros | router | duplica `GenericBackLink`; texto fijo sin `t` | `src/app/features/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.html:2-5` |
| `/challenges/theoretical/quizzes/:contentId/preview` | `<a routerLink class="back-link">← Mis cuestionarios</a>` | cuestionarios | router | duplica `GenericBackLink`; texto fijo sin `t` | `src/app/features/challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts:28-30` |
| `/challenges/theoretical/questions/new` | `<a class="back-link">←</a>` solo ícono con `aria-label` | banco | router | duplica `GenericBackLink`; el destino no se ve escrito | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:5-11` |
| `/admin/ingestion` | `generic-button (click)` "← Temas" | lista de fuentes (vista interna) | estado local | texto fijo sin `t`; vuelve de una vista interna, no de una ruta | `src/app/features/admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts:73` |
| `/courses/:cohortId/*` (encabezado) | `generic-button (click)` con "←" | lista de cursos | `router` en `goBack()` | duplica `GenericBackLink` (no es un enlace: no se abre en otra pestaña) | `src/app/features/courses/ui/cohort-professor-header/cohort-professor-header.component.html:3-12`, `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:96` |
| `/harbor` | `generic-button [routerLink]` con "←" | curso o cursos | router | duplica `GenericBackLink`; `routerLink` sobre un botón | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts:87-94` |
| `/challenges/theoretical/*` | `generic-button variant="link" (click)` con "←" | catálogo | router | duplica `GenericBackLink` | `src/app/features/challenges/theoretical-challenges/ui/theory-nav/theory-nav.component.ts:15-18` |
| `/attempts/:attemptId/review` | `<a genericButton variant="ghost" [routerLink]>` | origen | router | estilo de botón para un "volver" | `src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:5-7`, `:52-54` |
| salida de un intento o de un formulario con cambios | `generic-button (click)` | roadmap / lista | router tras confirmar | aceptable: es una acción con confirmación, no un "volver" | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:302-309`, `:374`; `src/app/features/challenges/practical-challenges/pages/attempt-launch-page/attempt-launch-page.component.ts:111`; `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:20-24` |
| `/admin` (layout) | `GenericBreadcrumb` (`showHome`) | ancestros | `itemClick`/`homeClick` + router; ítems sin `href` (botones) | - | `src/app/features/admin/slices/08-resilience-error-api/backoffice-shell.component.ts:60-67` |
| `/challenges/new`, `/challenges/library`, `/challenges/marketplace` | `GenericBreadcrumb` | ancestros | `itemClick` + router | sin `showHome` (las demás lo usan) | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:3`, `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:2`, `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:2` |
| `/courses/:cohortId/sections/:sectionId`, `/courses/:cohortId/general/sections/:sectionId/settings` | `GenericBreadcrumb` (`showHome`) | ancestros | `itemClick`/`homeClick` + router | sin `navLabel` ni `homeLabel`: quedan "Miga de pan" e "Inicio" en español en la UI en inglés | `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:69`, `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:92` |
| `/courses` (alumno) | `GenericBreadcrumb` (`showHome`) | inicio | `homeClick` | - | `src/app/features/courses/ui/student-courses/student-courses.component.ts:62` |
| `/marketplace/*` | `GenericBreadcrumb` (`showHome`) con ítems `href` | ancestros | `itemClick` + router **y** `href` del ancla | ítems con `href`: el kit no cancela la navegación del ancla y recarga; sin `navLabel` ni `homeLabel` | `src/app/features/marketplace/ui/course-market-header/course-market-header.component.ts:46` |
| `/profile` | `GenericBreadcrumb` (`showHome`) | inicio | `homeClick` | - | `src/app/features/profile/pages/profile-page/profile-page.component.html:7` |
| `/profile/public/:id` | `GenericBreadcrumb` (`showHome`) | ancestros | `itemClick`/`homeClick` | `navLabel="Miga de pan"` fijo, sin `t` | `src/app/features/profile/pages/public-profile-page/public-profile-page.component.html:8` |
| `/accounting`, `/marketplace` (gestión) | `app-economy-breadcrumb` sobre `GenericBreadcrumb` con ítems `href` | ancestros | `itemClick` + router **y** `href` del ancla | ídem `course-market-header` | `src/app/core/layout/economy-breadcrumb/economy-breadcrumb.component.ts:17-24`, `:46-66` |

#### 2.B.3 Pasos

| Pantalla | Componente | `stepClick` | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- |
| `/challenges/theoretical/authoring/:challengeId` | `GenericStepper` dentro de `<nav>` | sí | - | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:26-31` |
| `/courses/:cohortId/settings/calibration/runs/:runId` | `GenericStepper` | no | pasos de solo lectura dibujados como botones enfocables que no hacen nada | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:30` |
| modal de curso/comisión | `GenericStepper` | sí | - | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:89-92` |
| formulario de oferta | `GenericStepper` | sí | - | `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:208-211` |
| `/onboarding/github` | `GenericStepper` con `locked: true` en todos y `aria-hidden` | no | rodeo para un indicador de solo lectura | `src/app/features/onboarding/pages/github-link-page/github-link-page.component.html:11-16`, `src/app/features/onboarding/pages/github-link-page/github-link-page.component.ts:140-147` |
| asistente de nodos | `GenericStepper` | sí | - | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:162-165` |
| asistente de reglas | `GenericStepper` | sí | - | `src/app/features/roadmap/ui/rules-wizard/rules-wizard.component.ts:130-133` |
| lanzamiento de intento práctico | `<ol class="steps">` propio con `aria-current="step"` y estado `blocked` | - | duplica `GenericStepper` porque el kit no tiene estado "bloqueado" | `src/app/features/challenges/practical-challenges/ui/launch-flow/launch-flow.component.ts:202-222` |

## 3. Desvíos ordenados por impacto

| # | Desvío | Pantallas afectadas | ¿Lo ve el usuario? | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | **El mismo estado con colores distintos** entre features (15 estados; "borrador", "pendiente", "en cola" y "en curso" con 3 tonos cada uno; inventario invertido entre `marketplace` y `roadmap`) | 53 archivos en 12 features y el shell, todos los roles | sí | sección 2.A.2 |
| 2 | **`GenericBackLink` con `href`**: 16 de 21 recargan la app entera al volver (se pierde el estado y se vuelve a cargar la sesión); los otros 5 interceptan el clic para hacer lo que ya hace `[link]` | 16 pantallas (12 de calibración del curso, 3 de desafíos teóricos, 1 de ajustes de IA) | sí (recarga visible) | sección 2.B.2; `d.ts:3227-3228` |
| 3 | **Navegación entre secciones sin patrón**: `GenericTabs` para cambiar de ruta en `/admin`; barra propia `role="menubar"` sin flechas ni `aria-current` en la comisión; otras dos barras propias; `GenericNavTabs` sin uso | 30 rutas de `/admin`, 27 de `/courses/:cohortId/*`, 5 de asistencia, 5 de desafíos teóricos | sí (lector de pantalla y teclado; no se puede abrir una sección en otra pestaña del navegador en `/admin`) | sección 2.B.1 |
| 4 | **`GenericTabs` usado como filtro** (6) o metido en `<nav>` (3) | `/challenges`, `/courses` (2 vistas), `/marketplace/manage/:id` (2), `/admin/ai-consumption/users` | sí (lector de pantalla anuncia pestañas y paneles que no existen) | sección 2.B.1; `06-filters-search.md:135` |
| 5 | **Pestañas sin panel enlazado**: 10 instancias de `GenericTabs` sin `role="tabpanel"` y 3 con panel sin `id`, así que `aria-controls` apunta a un id inexistente | 13 pantallas o modales | lector de pantalla | sección 2.B.1 |
| 6 | **Estado solo por color**: `GenericGradeBadge` y las 2 barras de archivos propias (sin `aria-selected`) | intento práctico (alumnos) | sí (daltonismo, lector de pantalla) | sección 2.A.5 |
| 7 | **Textos de estado sin traducir** en badges y mapas (alertas 7, usuarios 4, exportación de reportes 5, enum crudo `ACTIVO` en disparadores, "Vigente", "Miga de pan") | 8 pantallas de `/admin` y `/profile/public/:id` | sí, con la UI en inglés | secciones 2.A.3 y 2.B.2 |
| 8 | **Tonos legacy y `solid` deprecado**: 26 badges con `cyan`/`red`/`green`/`magenta` en la plantilla, al menos 13 mapas `.ts` que devuelven nombres legacy, y 23 `appearance="solid"` (se dibuja igual que `soft`) | 28 componentes | no (mismo color), pero rompe la búsqueda por tono y la migración | sección 2.A.3 |
| 9 | **"Volver" hecho a mano** (5 anclas con "←", 4 botones, 2 `a genericButton`) | 10 pantallas | sí (aspecto distinto en cada una) | sección 2.B.2 |
| 10 | **Migas con `href`** que recargan, y **migas + volver** en el mismo encabezado | `/accounting`, `/marketplace/*`; `/challenges/:id/tracking` e historial | sí | sección 2.B.2; `mjs:5195-5199` |
| 11 | **Mapas de estado duplicados**: 7 envoltorios propios y más de 30 funciones o `Record` de tono repartidos por feature | todas | indirecto (origen del desvío 1) | sección 2.A.1 |
| 12 | **`GenericStepper` de solo lectura con botones vacíos** y un stepper propio por falta de estado "bloqueado" | 3 pantallas | teclado / lector de pantalla | sección 2.B.3 |

## 4. Propuesta de estándar

### 4.1 Estados: mapa único estado → tono

Un solo diccionario en `core` (por ejemplo `src/app/core/ui/status/status-tone.ts`, archivo nuevo) que traduce **familias de estado** a tono, apariencia e ícono. Cada feature mapea su enum a una familia; ninguna feature elige un color.

| Familia | Estados del repo que entran | `tone` (`GenericBadge`) | `appearance` | Ícono proyectado | `tone` (`GenericStatusLabel`) |
| --- | --- | --- | --- | --- | --- |
| `done` (terminó bien o está vigente) | `ACTIVE`, `PUBLISHED`, `COMPLETED`, `READY`, `PASSED`, `APPROVED`, `VALIDATED`, `ENROLLED`, `FUNDED`, `WITHIN_TOLERANCE`, verificado, vinculado, `AVAILABLE` | `success` | `soft` | `check` | `success` |
| `running` (en curso, en uso) | `RUNNING`, `IN_PROGRESS`, `PROCESSING`, `GENERATING`, `PROVISIONING`, `OPEN` (meta), `EQUIPPED`, aprobado pero no inscripto | `primary` | `soft` | `clock` | `info` |
| `attention` (espera a una persona, advertencia, por vencer) | `PENDING`, `PENDING_EMAIL`, `REQUESTED`, `AWAITING_CORRECTION`, `RESERVED`, `NOT_CALIBRATED`, `MEDIUM`/`WARNING`, por vencer | `gold` | `soft` | `alert` | `warning` |
| `failed` (falló, rechazado, crítico) | `FAILED`, `REJECTED`, `NOT_PASSED`, `ERROR`, `BOUNCED`, `DISCARDED`, `OUT_OF_TOLERANCE`, `HIGH`/`CRITICA`, alerta activa crítica | `danger` | `soft` | `close` | `danger` |
| `idle` (inactivo, borrador, archivado, terminado sin acción) | `DRAFT`, `ARCHIVED`, `INACTIVE`, `DEACTIVATED`, `QUEUED`, `EXPIRED`, `CANCELLED`, `CONSUMED`, `LOW`/`INFO`, no iniciado | `neutral` | `outline` | `lock` (bloqueado) o ninguno | `info` (hasta que el kit tenga `neutral`, sección 5) |
| categoría (no es un estado) | tipo de desafío, rol, canal, modalidad | `secondary` o `primary`, fijo por categoría | `soft` | ninguno | no aplica |

Reglas:

- **Componente**: `GenericBadge` para un estado dentro de una fila, tarjeta o encabezado. `GenericStatusLabel` cuando el estado es el tema de un panel y necesita una línea de explicación (`detail`), en lugar de `GenericStatusIcon` + texto a mano.
- **Tamaño**: `size="sm"` en tablas, listas, tarjetas y chips de fila (es el 68 % del repo); `md` solo en el encabezado de una página de detalle.
- **Apariencia**: `soft` por defecto, `outline` solo para la familia `idle` (convención del kit, `mjs:6077`). Nunca `solid` ni tonos legacy.
- **Texto**: siempre traducido con `t`; nunca el enum crudo del backend.
- **Señal además del color**: el texto del badge es obligatorio; el ícono de la familia es recomendado y obligatorio cuando el badge aparece sin texto alrededor que explique el estado. Proyectado con `[size]="12"` hasta que el kit tenga un input `icon` (sección 5).
- **`explanation`**: para estados que el usuario puede no entender ("Sin calibrar", "En cola"), en lugar de un párrafo aparte.
- Un estado que en el dominio es "activo" pero malo para el usuario (una alerta activa) usa la familia de su **consecuencia** (`failed` o `attention`), no la palabra.

Ejemplo:

```ts
// src/app/core/ui/status/status-tone.ts
import type { GenericIconName, GenericStatusTone, Tone } from '@2026-p4-fe/ui';

export type StatusFamily = 'done' | 'running' | 'attention' | 'failed' | 'idle';

export interface StatusView {
  readonly tone: Tone;
  readonly appearance: 'soft' | 'outline';
  readonly icon: GenericIconName | null;
  readonly labelTone: GenericStatusTone;
}

export const STATUS_VIEW: Readonly<Record<StatusFamily, StatusView>> = {
  done: { tone: 'success', appearance: 'soft', icon: 'check', labelTone: 'success' },
  running: { tone: 'primary', appearance: 'soft', icon: 'clock', labelTone: 'info' },
  attention: { tone: 'gold', appearance: 'soft', icon: 'alert', labelTone: 'warning' },
  failed: { tone: 'danger', appearance: 'soft', icon: 'close', labelTone: 'danger' },
  idle: { tone: 'neutral', appearance: 'outline', icon: null, labelTone: 'info' },
};
```

```ts
// features/marketplace/data-access/course-inventory.models.ts (y el mismo mapa en roadmap)
const INVENTORY_STATUS_FAMILY: Record<BackendItemStatus, StatusFamily> = {
  AVAILABLE: 'done',
  EQUIPPED: 'running',
  RESERVED: 'attention',
  CONSUMED: 'idle',
};
```

```html
@let view = statusView(item.status);
<generic-badge size="sm" [tone]="view.tone" [appearance]="view.appearance">
  @if (view.icon) {
    <generic-icon [name]="view.icon" [size]="12" />
  }
  {{ 'marketplace.inventory.status.' + item.status | t }}
</generic-badge>
```

### 4.2 Navegación secundaria: regla para pestañas

| Si la opción... | Usar | Inputs y valores por defecto |
| --- | --- | --- |
| **cambia la URL** (cada opción es una ruta hija) | `GenericNavTabs` + `ng-template genericNavTabLink` con `routerLink` | `[items]` con `href` = la ruta, `[activeId]` = la ruta activa, `[navLabel]` traducido (requerido), `align="start"` |
| alterna **paneles de la misma página** | `GenericTabs` | `idPrefix` fijo por pantalla, `[(activeId)]`; el panel con `role="tabpanel"`, `[id]="tabs.panelId(id)"` y `[attr.aria-labelledby]="tabs.tabId(id)"`; sin `count`; nunca dentro de `<nav>`. Si el panel merece un enlace (ajustes, editores), escribir y leer `?tab=` como `course-calibration-page.component.ts:78-81` |
| **filtra una lista** | no es una pestaña: `GenericSegmented` (2 a 4 opciones) o `GenericSelect` | según `06-filters-search.md:152` |

Además:

- **Volver**: `GenericBackLink` con `[link]` (rutas internas) y `label` que nombra el destino ("Volver a Calibración"). `href` solo para URLs externas. Sin `(click)` para interceptar.
- **Migas**: `GenericBreadcrumb` cuando la página está a 3 o más niveles de su sección; `showHome`, `navLabel` y `homeLabel` siempre traducidos; ítems **sin `href`** (el consumidor navega en `itemClick`) hasta que el kit acepte `link`. Una página usa migas **o** volver, no las dos.
- **Pasos**: `GenericStepper` solo para flujos que el usuario recorre; para mostrar el avance de un proceso del sistema, `GenericProgress` con texto hasta que el kit tenga un modo de solo lectura.

Ejemplo de pestañas que cambian la URL (reemplazo de `cohort-professor-nav` y del shell de `/admin`):

```html
<generic-nav-tabs
  [items]="sections()"
  [activeId]="activeSection()"
  [navLabel]="'courses.nav.aria' | t"
>
  <ng-template genericNavTabLink let-item let-active="active">
    <a
      class="tpi-tab"
      [routerLink]="item.href"
      [attr.aria-current]="active ? 'page' : null"
    >
      @if (item.icon) {
        <generic-icon [name]="item.icon" [size]="16" />
      }
      {{ item.label }}
    </a>
  </ng-template>
</generic-nav-tabs>
```

```ts
readonly sections = computed<GenericNavTabItem[]>(() =>
  NAV_TABS.map(tab => ({
    id: tab.path,
    label: this.i18n.t(tab.label),
    icon: tab.icon,
    href: `/courses/${this.cohortId()}/${tab.path}`,
  })),
);
// activeSection: derived from the router url (NavigationEnd) or from the active child route.
```

Ejemplo de volver:

```html
<generic-back-link
  [link]="['/courses', cohortId(), 'settings', 'calibration']"
  [label]="'courses.calibration.history.back' | t"
/>
```

## 5. Faltantes del kit: borrador de issue

> Borrador para `2026-P4-FE/2026-PIV-TPI-UI-KIT`. **No publicado.** Comando sugerido: `gh issue create --repo 2026-P4-FE/2026-PIV-TPI-UI-KIT --title "feat(ui): status and secondary navigation gaps (badge icon, i18n of domain badges, breadcrumb/nav-tabs router links, read-only stepper)" --label enhancement --body-file issue.md`.

**Title**: feat(ui): status and secondary navigation gaps found in the TPI frontend audit

**1. Component / change**

1. `GenericBadge`: add `icon?: GenericIconName` (rendered before the label, 12 px, `aria-hidden`).
2. `GenericCourseStatusBadge`, `GenericActivityStatusBadge`, `GenericActivityKindBadge`, `GenericCourseMetaBadges`: add a `label` input (or a `labels` map) so the text can be translated; change `archived` from `danger` to `neutral` + `outline`.
3. `GenericGradeBadge`: show the band in words or with a glyph (pass / near / fail) and accept `ariaLabel`/`bandLabels` inputs.
4. `GenericStatusLabel` / `GenericStatusTone`: add a `neutral` tone, or document how it maps to the badge `Tone` (`gold` ↔ `warning`, `primary` ↔ `info`).
5. `GenericBreadcrumb`: add `link` to `GenericBreadcrumbItem` (same values as `routerLink`, like `GenericBackLink`), render the home shortcut as a link, and do not let an `href` item reload the page when the consumer navigates in `itemClick`.
6. `GenericNavTabs`: built-in router support (`link` per item) so consumers do not need the `genericNavTabLink` template for the common case.
7. `GenericStepper`: a read-only mode (`interactive = false`, steps rendered as list items, not buttons) and per-step `state?: 'blocked' | 'error'`.

**2. Use case**

- 288 badges in 151 files; 15 states shown with different tones across features. The frontend will centralise a status → tone map; an `icon` input lets every badge carry a non-colour cue without projecting `<generic-icon>` by hand (18 places do it today, e.g. `src/app/features/courses/ui/cohort-card/cohort-card.component.html:28`).
- The domain status badges have 0 uses because their labels are fixed Spanish strings (`mjs:6052-6057`, `:6121-6125`) and `archived → danger` contradicts how the product shows archived courses (neutral, 4 places).
- `GenericGradeBadge` in the practical attempt result (`src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:237`) conveys pass/fail by colour only (WCAG 1.4.1).
- Breadcrumbs with `href` items reload the SPA (`src/app/core/layout/economy-breadcrumb/economy-breadcrumb.component.ts:46-66`, `src/app/features/marketplace/ui/course-market-header/course-market-header.component.ts:46`); `select()` emits without `preventDefault` (`mjs:5195-5199`).
- Section navigation in `/courses/:cohortId/*` (27 routes) and `/admin` (30 routes) will move to `GenericNavTabs`; each consumer would otherwise repeat the same `genericNavTabLink` template.
- Read-only progress steppers (`src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:30`, `src/app/features/onboarding/pages/github-link-page/github-link-page.component.html:11-16`) render focusable buttons that do nothing; the practical launch flow needs a "blocked" step and builds its own stepper (`src/app/features/challenges/practical-challenges/ui/launch-flow/launch-flow.component.ts:202-222`).

**3. Proposed API**

```ts
// GenericBadge
readonly icon = input<GenericIconName | null>(null);
// Domain badges
readonly label = input<string>(''); // falls back to the current Spanish default
// GenericGradeBadge
readonly bandLabels = input<{ pass: string; near: string; fail: string }>({ pass: 'Aprobado', near: 'Cerca', fail: 'Desaprobado' });
// GenericStatusLabel
readonly tone = input<GenericStatusTone | 'neutral'>('info');
// GenericBreadcrumbItem
interface GenericBreadcrumbItem { id: string; label: string; href?: string; link?: string | readonly unknown[]; icon?: GenericIconName }
// GenericNavTabItem
interface GenericNavTabItem extends GenericTabItem { href: string; link?: string | readonly unknown[] }
// GenericStepper
readonly interactive = input(true);
interface GenericStep { id: string; label: string; locked?: boolean; state?: 'blocked' | 'error' }
```

**4. States**: badge with and without icon in the 6 tones and both appearances; grade badge in the 3 bands; breadcrumb item hover, focus and current page; nav tab active, hover, focus and disabled; stepper done, active, todo, blocked, error, locked, read-only.

**5. Accessibility requirements**: badge icon `aria-hidden="true"` (the label carries the meaning); grade band announced in text; breadcrumb and nav tabs rendered as real links with `aria-current="page"` and native keyboard behaviour; read-only stepper as an `<ol>` with `aria-current="step"` and no focusable items; blocked and error steps distinguishable without colour (glyph + text).

**6. Why existing components do not cover it**: projecting `<generic-icon>` works but every consumer picks its own size and placement; domain badges cannot be translated; `GenericGradeBadge` has no text for the band; `GenericBreadcrumb` and `GenericNavTabs` render plain `href` anchors (full page load) unless the consumer adds router code or a template; `GenericStepper` always renders buttons and only knows done/active/todo.

## 6. Tareas de migración por feature

| Feature | Tareas | Tamaño |
| --- | --- | --- |
| `core` | Crear `src/app/core/ui/status/status-tone.ts` con el mapa de la sección 4.1 y su spec. `economy-breadcrumb`: quitar `href` de los ítems y navegar solo en `itemClick` (`src/app/core/layout/economy-breadcrumb/economy-breadcrumb.component.ts:46-66`). | S |
| `courses` | Pasar al mapa único los estados de cohorte (`cohort-card.component.ts:34-49`, `cohort-professor-header.component.ts:43-53`, `cohort-settings-page.component.ts:780-785`, `student-course-card.component.html:14, 114`), participantes (`cohort-participant.models.ts:340-381`), padrón (`roster-table.component.ts:18-28`), invitaciones (`cohort-invitations.models.ts:100-109`) y solicitudes (`pending-requests-page.component.ts:318-326`); quitar `solid` y tonos legacy (8 componentes); `sm` en `cohort-participants-table`. Reemplazar `cohort-professor-nav` y la barra de asistencia por `GenericNavTabs`; las pestañas propias de participantes por `GenericTabs`; las pestañas-filtro de `/courses` por `GenericSegmented` y sacar los `GenericTabs` de los `<nav>`; enlazar paneles en ajustes, padrón y sección; volver del encabezado y de ajustes de IA con `GenericBackLink [link]`; traducir `navLabel`/`homeLabel` de las 2 migas. | L |
| `course-calibration` | `DRAFT` y `QUEUED` a `idle` (`rubric-versions-tab.component.ts:35-36`, `golden-set-editor-page.component.html:10`, `rubric-editor-page.component.html:7`, `calibration.models.ts:199-208`, `shadow-runs-page.component.ts:59-62`); 12 `GenericBackLink` de `href` a `[link]`; stepper de la corrida a `GenericProgress` con texto (o modo de solo lectura cuando exista). | M |
| `challenges` | Tonos legacy y `solid` en teóricos (9 componentes, sección 2.A.3); tipo `THEORETICAL` con un solo tono en biblioteca, catálogo y panel lateral; `cancelled`, `PROVISIONING` y `pending` al mapa único; pestañas de archivos (`resolution-space`, `workspace-diff-viewer`) a `GenericTabs`; `theory-nav` a `GenericNavTabs` + `GenericBackLink`; "volver" propios de vista previa y editor de preguntas a `GenericBackLink`; 6 `GenericBackLink` a `[link]` (3 con `href` solo y 3 que interceptan el clic); un solo control hacia arriba en seguimiento e historial; pestaña-filtro de `/challenges` a `GenericSegmented`; banda en texto junto a `GenericGradeBadge` mientras el kit no la muestre. | L |
| `marketplace` | Inventario al mapa único (`course-inventory.models.ts:9-14`), publicación de ofertas (`offer-publication.ts:18-22`, `offer-status-toggle.component.ts:158-160`) y metas (`goal-card.component.ts:17-28`); `order-status` compacto a `GenericStatusLabel`; `.tpi-offer-state` a `GenericBadge`; pestañas-filtro de gestión a `GenericSegmented`; migas sin `href` en `course-market-header`. | M |
| `roadmap` | Inventario al mapa único (`inventory-item-card.component.ts:12-17`); `teacher-home-page` sin `solid` y con `DRAFT` en `idle` (`teacher-home-page.component.ts:124-131`). | S |
| `admin` | Shell de `/admin` a `GenericNavTabs` (`backoffice-shell.component.ts:70-75`); traducir textos de alertas, usuarios, exportación de reportes y disparadores (sección 3, #7) y mostrar la etiqueta en lugar del enum; mapas de exportación, veredicto de calibración y corridas al mapa único; quitar `solid` y legacy de disparadores; "volver" propios de usuarios y parámetros a `GenericBackLink`; `domain-detail` sin `(click)`; enlazar paneles del constructor de reportes; pestaña-filtro de consumo por rol a `GenericSegmented`. | L |
| `ia-governance` | `course-calibration-page` al mismo mapa que `admin/10` (`course-calibration-page.component.ts:25-29`) y sin `solid`; `alert-severity-badge` sin legacy ni `solid`; punto "sin leer" con texto oculto en lugar de `aria-label` sobre un `span`. | S |
| `chat` | `appeal-card` (severidad y legacy), `chat-desk` (`red`), `course-channel-view` (`DRAFT`) al mapa único. | S |
| `notifications` | Contador de la campana con `danger`; `notification-card` sin `solid`. | S |
| `profile` | Traducir `navLabel` de `public-profile-page`; `active-sessions-page` con `[link]`; enlazar el panel de `/profile` con `tabId()`/`panelId()` y borrar el `TODO(ui-kit#34)` viejo. | S |
| `harbor` | Volver con `GenericBackLink [link]` (`harbor-page.component.ts:87-94`). | S |
| `onboarding` | Quitar el rodeo `locked` + `aria-hidden` del stepper cuando el kit tenga modo de solo lectura. | S |
| `auth`, `dashboard`, `ranking`, `accounting` | Revisar contra el mapa único (sin conflictos detectados). | S |
