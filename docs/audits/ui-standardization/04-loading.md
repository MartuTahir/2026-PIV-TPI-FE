# 04. Estados de carga

Auditoría de cómo se muestra y se anuncia la carga en `src/app/features/**` y `src/app/core/layout/**`, agrupada con el mapa de pantallas (`docs/audits/ui-standardization/00-screen-map.md`).

- Base analizada: worktree `wt-ui-audit`, `develop` en el commit `aa5f9614f`. `@2026-p4-fe/ui` declarado como `^0.10.0` (`package.json:38`).
- API del kit verificada en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` (0.10.0; el worktree no tiene `node_modules`, se leyó la misma versión instalada en `wt-g13-modes`). Valores por defecto leídos en `node_modules/@2026-p4-fe/ui/fesm2022/2026-p4-fe-ui.mjs`.
- Reglas del proyecto aplicadas: `CLAUDE.md` (botón: `[disabled]` + cambio de texto, sin input `loading`), `docs/skills/list-views/SKILL.md:85` (listados: `GenericSkeleton` con la forma de la vista, `aria-busy`, nada de pantallas solo con spinner), `docs/skills/accessibility/SKILL.md:40` y `:84` (contenedor con `aria-busy`, spinner con texto, skeleton oculto con un único texto de estado), `docs/skills/overlays-and-disclosure/SKILL.md:42` y `docs/skills/ui-review/rules.md:37`, `:60`.
- Análisis estático (grep y lectura). No se ejecutó la app ni los tests. Los conteos de bloques y botones salen de scripts de búsqueda sobre plantillas; donde el número es aproximado se indica.
- Rutas relativas a la raíz del repo. Para abreviar, en las tablas `F/` = `src/app/features/`.

## 1. Resumen

**Inventario**

| Pieza | Usos | Detalle |
| --- | --- | --- |
| `GenericPageLoading` | 3 usos en 2 archivos | `F/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:404`, `F/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:109` y `:220` |
| `GenericSpinner` | 126 usos en 105 archivos | Tamaño: 64 sin `size` (queda `md`, `2026-p4-fe-ui.mjs:2894`), 44 `sm`, 8 `md` explícito, 10 `lg`. Etiqueta: 95 traducidas, 22 literales en español, 9 sin `label` (queda el texto fijo `'Cargando'`, `2026-p4-fe-ui.mjs:2897`). 10 están dentro de un botón. 3 llevan `aria-hidden="true"`. |
| `GenericSkeleton` | 137 usos en 69 archivos | Forma: `text` 85 (13 sin `variant`, que es `text` por defecto), `card` 40, `title` 4, `avatar` 3, dinámica `card`/`text` según la vista 5. 12 se redimensionan con clases propias (8 en `auto-grading-page`, 2 `title-skeleton`, `course-skeleton`, `sk-name`). |
| Solo texto, sin componente | 13 sitios en 10 archivos | p. ej. `F/auth/pages/staff-invitation-page/staff-invitation.component.html:16`, `F/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:152` |
| Indicador propio animado | 1 | Velo con emoji girando, `F/roadmap/ui/shop-interior/shop-interior.component.ts:86` y `:259` (`@keyframes veil-spin`) |
| Spinners SVG o `@keyframes` de carga propios | 0 | Las 39 `@keyframes` de features son de juego, entrada o celebración; ninguna dibuja un spinner salvo el velo anterior. Nadie escribe `tpi-spinner` a mano. |
| `aria-busy` | 97 apariciones | 55 fijas en `"true"`, 42 enlazadas a una señal. 3 están sobre el propio `generic-skeleton`, que ya es `aria-hidden` (sin efecto). |

**Variantes encontradas: 22 formas distintas de resolver la misma necesidad**

- Carga inicial o de sección (9): `GenericPageLoading`; `GenericSpinner` solo, sin texto visible (unos 100 bloques, la más común); `GenericSpinner` más el mismo texto visible al lado (unos 15); `GenericSkeleton` con contenedor `aria-busy` y texto de estado oculto; `GenericSkeleton` sin texto de estado; skeleton armado dentro de una `<table>` nativa (5 pantallas); `GenericSkeleton` dentro de un contenedor `role="status"` con `aria-label`; solo texto (13); velo propio animado (1).
- Recarga (4): el spinner reemplaza el contenido en cada recarga (unos 77 bloques); se mantiene el contenido y aparece un spinner `sm` oculto junto a un texto anunciado (3 pantallas); solo la primera carga muestra indicador (`isLoading() && !hasValue()`, unos 48 archivos) y la recarga no avisa nada; "cargar más" con spinner `sm` al pie (1).
- Acción de botón (4): `[disabled]` + cambio de texto (unos 120, el estándar de `CLAUDE.md`); `[disabled]` sin cambio de texto (73 botones principales); spinner dentro del botón (10); cambio de texto con literales sin i18n (18).
- Origen del estado (5, además del mixto): `resource.isLoading()` del `httpResource`; `computed` que envuelve recursos (46); señal booleana propia con `subscribe` (47 `loading`/`isLoading` y 58 `saving`/`busy`/`submitting`/...; 9 nacen en `signal(true)` para un GET manual); unión de estado con `'loading'` (23 `@case ('loading')` en 17 archivos); valor centinela `undefined`/`null` (6).

**Estándar propuesto (por situación)**

| Situación | Componente | Por qué |
| --- | --- | --- |
| Carga inicial de una pantalla de detalle, formulario, espacio de trabajo o mundo 3D | `GenericPageLoading` | Es el único componente del kit pensado para esto: mantiene montada la región `role="status" aria-live="polite"` aunque cambie `loading` (`2026-p4-fe-ui.mjs`, plantilla de `generic-page-loading`), muestra un título visible traducido y el spinner queda `aria-hidden`. Hoy solo lo usan 2 archivos. |
| Carga inicial de un listado, tabla, grilla de tarjetas o sección dentro de una página | `GenericSkeleton` con la forma de la vista, contenedor con `[attr.aria-busy]` y un texto de estado `tpi-sr-only` en una región siempre montada | Lo exige `docs/skills/list-views/SKILL.md:85` y es lo que ya hacen bien marketplace y calibración (69 archivos usan skeleton). Evita el salto de layout. |
| Recarga (filtros, paginación, `reload()`) | Mantener el contenido, `[attr.aria-busy]` en el contenedor y anunciar en la región estable; opcional `GenericSpinner size="sm"` oculto junto al contador | Patrón de `F/challenges/pages/challenge-library-page/challenge-library-page.component.html:13`, `:35-45`. No se pierde el scroll ni el foco. |
| Carga incremental ("cargar más") | `GenericSpinner size="sm"` con `label` traducido en el pie | Patrón de `F/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:578`. |
| Acción de botón | `GenericButton [disabled]="saving()"` + texto traducido que cambia ("Guardando…"), sin spinner adentro | Regla de `CLAUDE.md` y `docs/skills/ui-review/rules.md:37`; `GenericButton` no tiene input de carga (`2026-p4-fe-ui.d.ts:248-270`). |

**Los 3 desvíos principales**

1. **El spinner reemplaza el contenido en cada recarga y no tiene texto visible** (unos 77 bloques en 16 features). La forma más común hoy es `@if (x.isLoading()) { <generic-spinner /> }` sin condición de primera carga: el usuario ve parpadeo y pierde la lista al filtrar o recargar. Ejemplo: `F/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:70`.
2. **Botones principales que solo se deshabilitan durante la acción** (73 en 11 features, más 10 con spinner adentro). El usuario no sabe si la acción está en curso. Ejemplo: `F/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:219`.
3. **Anuncio de carga inconsistente para lectores de pantalla**: solo 13 de unos 106 bloques con spinner marcan el contenedor con `aria-busy`; 9 spinners no tienen `label` y anuncian el texto fijo en español `'Cargando'` aunque la app esté en inglés; 22 etiquetas son literales sin i18n; hay skeletons sin texto de estado dentro de `aria-live` (p. ej. `F/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:53`) y 13 cargas resueltas solo con texto.

## 2. Matriz

Columnas: **Pantalla** (ruta del mapa o componente), **Situación** (inicial = carga inicial de página; sección; recarga; botón = acción de botón; incremental), **Componente**, **Origen del estado**, **Accesibilidad** (lo que hay en el código), **Desvío del estándar** (códigos de abajo), **Archivo:línea**.

Códigos de desvío:

- `D1` spinner que reemplaza el contenido en cada recarga (sin guarda de primera carga).
- `D2` spinner sin texto visible como única señal de una pantalla o listado (debería ser `GenericPageLoading` o skeleton).
- `D3` botón principal solo deshabilitado, sin cambio de texto.
- `D4` spinner dentro de un botón.
- `D5` contenedor de carga sin `aria-busy`.
- `D6` skeleton sin texto de estado para lector de pantalla.
- `D7` etiqueta o texto de carga literal, sin i18n.
- `D8` spinner sin `label` (anuncia `'Cargando'` fijo).
- `D9` carga resuelta solo con texto.
- `D10` skeleton armado dentro de `<table>` nativa.
- `D11` carga manual (`subscribe` + `signal(true)` o centinela `undefined`/`null`) en lugar de `resource.isLoading()`.
- `D12` `aria-busy` o `aria-label` puesto sobre el `generic-skeleton` (oculto, sin efecto).
- `-` sigue el estándar.

### 2.1 Acceso público y autenticación

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/login` | botón | `GenericButton` + texto i18n | señal `loading` | - | - | `F/auth/pages/login-page/login-page.component.html:63` |
| `/register` | botón; sección términos | `GenericButton` + texto; `GenericSpinner sm` en `app-terms-acceptance` | señal `loading`; `termsResource.isLoading()` | spinner con `role=status` del kit; sin `aria-busy` | D7 (botón "Creando cuenta..."), D1, D5 | `F/auth/pages/register-page/register-page.component.html:118`, `F/auth/ui/terms-acceptance/terms-acceptance.component.html:2` |
| `/resend-activation` | botón | `GenericButton` + texto | señal `loading` | - | D7 | `F/auth/pages/resend-activation-page/resend-activation-page.component.html:27` |
| `/forgot-password` | botón | `GenericSpinner sm` dentro de `GenericButton` | señal `loading` | spinner `label="Enviando enlace"` | D4, D7 | `F/auth/pages/forgot-password-page/forgot-password-page.component.html:51` |
| `/reset` | botón | `GenericSpinner sm` dentro de `GenericButton` | señal `loading` | spinner `label` literal | D4, D7 | `F/auth/pages/reset-password-page/reset-password-page.component.html:79` |
| `/invitation/register` | botón; sección términos | `GenericSpinner sm` dentro de `GenericButton`; `app-terms-acceptance` | señal `loading` | spinner con `label` i18n | D4 | `F/auth/pages/invitation-register-page/invitation-register-page.component.html:143` |
| `/change-password` (y `/profile`) | botón | `GenericSpinner sm` dentro de `GenericButton` | señal `loading` | spinner `label` literal | D4, D7 | `F/auth/ui/change-password-form/change-password-form.component.html:73` |
| `/activate` | botón | `GenericButton` + texto "Activando..." | unión `status` con `'loading'` | - | D7 | `F/auth/pages/activate-page/activate-page.component.html:29` |
| `/invitation` | botón | `GenericButton` + texto i18n | unión `status` | - | - | `F/auth/pages/invitation-page/invitation-page.component.html:67` |
| `/secondary-email` | botón | `GenericButton` + texto i18n | unión `status` | - | - | `F/auth/pages/secondary-email-page/secondary-email-page.component.html:18` |
| `/verify-code` | botón | `GenericButton` + texto i18n | señal `loading` | - | - | `F/auth/pages/verify-2fa-page/verify-2fa-page.component.html:69` |
| `/invitation/verify`, `/invitation/redeem` | botón | `GenericButton` + texto i18n | señales propias | - | - | `F/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:57`, `F/auth/pages/invitation-redeem-page/invitation-redeem-page.component.ts:61` |
| `/staff-invitation` | inicial; botón | solo texto en la cabecera de la tarjeta; botones solo deshabilitados | unión `state` con `'loading'` | sin `role=status` ni `aria-busy` | D9, D3 | `F/auth/pages/staff-invitation-page/staff-invitation.component.html:16`, `:95`, `:132` |
| `/accept-terms` | sección; botón | `GenericSpinner sm` (términos); botón "Aceptar" solo deshabilitado | `termsResource.isLoading()`; señal `busy` | sin `aria-busy` | D3, D5 | `F/auth/ui/terms-acceptance/terms-acceptance.component.html:2`, `F/auth/pages/accept-terms-page/accept-terms-page.component.html:23` |
| `/attendance/scan` | inicial | `GenericSkeleton text` 2 líneas | unión `state` (`'loading'`, `'claiming'`) | skeleton dentro de `aria-live` sin texto: no se anuncia nada | D6, D5 | `F/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:46`, `:53` |

### 2.2 Onboarding

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/onboarding/github` | inicial; botón | `GenericSpinner md` + texto visible; botones "Siguiente"/"Entrar" solo deshabilitados; `app-linked-providers` con spinner sin `label` | unión `phase`; señal `loading`; centinela `links() === null` | spinner con `label` computado | D2, D3, D8, D11 | `F/onboarding/pages/github-link-page/github-link-page.component.html:3`, `:25`, `:46`, `F/profile/ui/linked-providers/linked-providers.component.html:3` |
| `/onboarding/github/callback`, `/vinculacion/callback` | inicial; botón | solo texto "Estamos vinculando tu cuenta…"; botón "Reintentando…" | `subscribe` manual | sin `role=status` | D9, D7, D11 | `F/onboarding/pages/git-link-callback-page/git-link-callback-page.component.html:9`, `:4` |

### 2.3 Inicio

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/dashboard` | sección (cursos) | `GenericSpinner` (md por defecto) | `cohortsResource.isLoading()` | sin `aria-busy` | D1, D5 | `F/dashboard/pages/dashboard-page/dashboard-page.component.ts:68` |

### 2.4 Cursos, comisiones y calibración

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/courses` (alumno y docente) | inicial (listado) | `GenericSpinner` md | `isLoading()` | contenedor `aria-busy="true"` + `aria-label` | D2 (listado sin skeleton), D1 | `F/courses/pages/course-list-page/course-list-page.component.ts:100`, `:102`, `:229` |
| `/courses/:cohortId` (layout) | inicial | `GenericSpinner` md | `isLoading() && !cohort()` | `aria-busy="true"` | D2 | `F/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:67`, `:70` |
| `/courses/:cohortId/general` | sección; diálogo | `GenericSpinner`; `GenericSpinner sm` en `app-node-creation-wizard` | `sectionsResource.isLoading() && allSections().length === 0`; `@case ('loading')` | sin `aria-busy` | D2, D5; botones del asistente solo deshabilitados (D3) | `F/courses/pages/cohort-general-page/cohort-general-page.component.ts:220`, `F/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:348`, `:524` |
| `/courses/:cohortId/general/sections/:sectionId/settings` | inicial; sección | `GenericSpinner` md; `GenericSpinner sm` (restricciones) | `resource.isLoading()`; `restrictionResource.isLoading()` | `aria-busy="true"` en la carga inicial | D1, D2 | `F/courses/pages/section-settings-page/section-settings-page.component.ts:122`, `:123`, `:179` |
| `/courses/:cohortId/sections/:sectionId` | inicial | `GenericSpinner` md | `isLoading()` | `aria-busy="true"` | D1, D2 | `F/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:101`, `:103` |
| `/courses/:cohortId/participants` | inicial (listado); modal | `GenericSpinner md`; `GenericSpinner sm` en `app-roster-upload-modal` | `isLoading()`; `isCsvLoading()` | sin `aria-busy` en la página | D1, D2, D5 | `F/courses/pages/cohort-participants-page/cohort-participants-page.component.html:173`, `F/courses/ui/roster-upload-modal/roster-upload-modal.component.ts:213` |
| `/courses/:cohortId/invitations` | inicial (listado); botón | `GenericSpinner`; botón "Enviar a no invitados" solo deshabilitado | `isLoading()`; `isLoadingActions()` | `aria-busy="true"` | D1, D2, D3 | `F/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:101`, `:104`, `:20` |
| `/courses/:cohortId/attendance` (layout) | inicial | `GenericSkeleton card` | store `isLoading() && !settings()` | sin `aria-busy` ni texto | D5, D6 | `F/courses/pages/attendance/attendance-layout-page/attendance-layout-page.component.ts:71` |
| `/courses/:cohortId/attendance/manual` | inicial | `GenericSkeleton card` | `detail.isLoading() && !detail.value()` | sin `aria-busy` ni texto | D5, D6 | `F/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:88` |
| `/courses/:cohortId/attendance/qr/:classId` | inicial | `GenericSkeleton card` | `detail.isLoading() && !detail.value()` | sin `aria-busy` ni texto | D5, D6 | `F/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:86` |
| `/courses/:cohortId/attendance/history` | inicial (listado) | `GenericSkeleton card` | `history.isLoading() && !history.value()` | sin `aria-busy` ni texto | D5, D6 | `F/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:102` |
| `/courses/:cohortId/groups` | inicial; sección | `GenericSpinner` (grupos y alumnos) | `groupsResource.isLoading()`, `studentsResource.isLoading()` | sin `aria-busy` | D1, D2, D5; borrar grupo solo deshabilitado (D3) | `F/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:98`, `:214`, `:294` |
| `/courses/:cohortId/settings/ai` | inicial | `GenericSkeleton card` x2 + paneles LLM | `@else` del estado | sin `aria-busy` en la página (los paneles sí) | D5, D6 | `F/courses/pages/cohort-ai-settings-page/cohort-ai-settings-page.component.html:24` |
| `/courses/:cohortId/settings` | botón; sección | spinner + texto dentro del botón "Activar"; `app-cohort-parameters-editor` spinner sm + texto; `app-external-groups-panel` spinner literal; `app-cohort-archive-card` spinner en botón; "Eliminar" solo deshabilitado | `isActivating()`, `loading()`, `groupsResource.isLoading()`, `archiving()`, `isDeleting()` | - | D4, D7, D3 | `F/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:451`, `:310`, `F/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:85`, `F/notifications/ui/external-groups-panel/external-groups-panel.component.ts:31`, `F/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:118` |
| `/courses/:cohortId/settings/calibration` (hub y tabs) | inicial; sección | `GenericSkeleton card` x2 en contenedor `role=status` con `aria-label`; tabs con skeleton | `@else`; `rubrics/goldenSets/groups.isLoading()` | tabs con `[attr.aria-busy]`; `aria-busy` puesto sobre el skeleton en `calibration-runs-tab` | D12 | `F/course-calibration/pages/course-calibration-page/course-calibration-page.component.html:42`, `F/course-calibration/pages/course-calibration-page/rubric-versions-tab/rubric-versions-tab.component.html:4`, `F/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:6`, `:312` |
| `.../calibration/history` | inicial (listado) | `GenericSkeleton text` + `card` | `firstLoad()` | `aria-busy="true"` | D6 | `F/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:19`, `:20` |
| `.../calibration/assignments` | inicial (listado) | `GenericSkeleton text` x2 | `assignments/pending.isLoading() && !value()` | sin `aria-busy` | D5, D6 | `F/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:39`, `:82` |
| `.../calibration/skills` | inicial | `GenericSkeleton text` | `catalog.isLoading() && !catalog.value()` | `[attr.aria-busy]` | D6 | `F/course-calibration/pages/skill-catalog-page/skill-catalog-page.component.html:16`, `:18` |
| `.../calibration/presets` | inicial | `GenericSkeleton card` | `list.isLoading() && !list.value()` | `[attr.aria-busy]` | D6 | `F/course-calibration/pages/presets-page/presets-page.component.html:16`, `:18` |
| `.../calibration/rubric-packs` | inicial | `GenericSkeleton text` | `list.isLoading() && !list.value()` | `[attr.aria-busy]` | D6 | `F/course-calibration/pages/rubric-packs-page/rubric-packs-page.component.html:35`, `:38` |
| `.../calibration/rubric-packs/:versionId` | inicial; botón | `GenericSkeleton card`; "Quitar" solo deshabilitado | `pack.isLoading() && !pack.value()`; `busy()`, `removing()` | sin `aria-busy` | D5, D6, D3 | `F/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:19`, `:235`, `:272` |
| `.../calibration/shadow-runs` | inicial | `GenericSkeleton card` | `runs.isLoading() && sortedRuns().length === 0` | `[attr.aria-busy]` | D6 | `F/course-calibration/pages/shadow-runs-page/shadow-runs-page.component.html:87`, `:90` |
| `.../calibration/runs/:runId` | inicial; sección | `GenericSkeleton text` + `card` | `run.isLoading() && !current()`; `metrics.isLoading()` | `aria-busy="true"` | D6 | `F/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:14`, `:15`, `:102` |
| `.../calibration/rubrics/:versionId` | inicial | `GenericSkeleton text` + `card` | `rubric.isLoading() && !rubric.value()` | `aria-busy="true"` | D6 | `F/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:17`, `:18` |
| `.../calibration/golden-sets/:versionId` | inicial; botón | `GenericSkeleton`; "Crear siguiente" solo deshabilitado | `detail.isLoading() && !detail.value()`; `busy()` | `aria-busy="true"` | D6, D3 | `F/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:22`, `:23`, `:179` |
| `.../golden-sets/:versionId/cases/:caseId` | inicial | `GenericSkeleton text` + `card` | `detail.isLoading() && !detail.value()` | `aria-busy="true"` | D6 | `F/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:19`, `:20` |
| Panel de contexto de calibración (componente) | sección | `GenericSkeleton text` | `skills.isLoading()`; `@case ('loading')` | `aria-busy` y `aria-label` sobre el skeleton | D12 | `F/course-calibration/ui/calibration-context-panel/calibration-context-panel.component.html:6`, `:55` |
| `/courses/:courseId/trades/:tradeItemId` | ver `/marketplace/course/:courseId/offers/:offerId` | | | | | |

### 2.5 Desafíos e intentos

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/challenges` | inicial (listado); sección | `GenericSkeleton` según la vista + texto `role=status`; panel lateral con 3 spinners `sm` | `itemsResource.isLoading()`; `versionsLoading()`, `trackingLoading()` | `[attr.aria-busy]` | - (listado); panel: D2 | `F/challenges/pages/challenge-list-page/challenge-list-page.component.html:156`, `:166`, `:169`, `F/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:189` |
| `/challenges/new`, `/:challengeId/edit`, `/:challengeId/view` | inicial | `GenericSkeleton card` | `@else` del estado | sin `aria-busy` ni texto | D5, D6 | `F/challenges/pages/challenge-create-page/challenge-create-page.component.html:37` |
| `/challenges/library` | inicial; recarga | `GenericSkeleton` según la vista; recarga con spinner `sm` oculto + anuncio | `resource.isLoading() && snapshot()` | `[attr.aria-busy]`, región `role=status` estable | - (referencia de recarga) | `F/challenges/pages/challenge-library-page/challenge-library-page.component.html:13`, `:37`, `:41`, `:50` |
| `/challenges/marketplace` | inicial; recarga; sección | igual que library; vista previa con skeleton; copiar con spinner `sm` en la tarjeta | `resource.isLoading()`; `preview.isLoading()`; `copying()` | `[attr.aria-busy]` | - | `F/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:17`, `:52`, `:114`, `:293`, `F/challenges/ui/challenge-marketplace-card/challenge-marketplace-card.component.html:32` |
| `/challenges/:challengeId/tracking` | inicial | `GenericSkeleton card` | `resource.isLoading()` | `[attr.aria-busy]` | D6 | `F/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:1`, `:41` |
| `/challenges/.../attempts` (3 rutas) | inicial (tabla) | skeleton de título, curso y filas | `isLoadingTitle()`, `isLoadingCourseMeta()`; 3 `signal(true)` | `aria-busy="true"` + texto oculto | D11 | `F/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.html:13`, `:127`, `:128`, `:130`, `F/challenges/pages/challenge-student-attempts-page/challenge-student-attempts-page.component.ts:90` |
| `/challenges/:challengeId` | inicial; botón | `GenericSkeleton card`; publicar con texto | `@if (...)`; `publishing()` | `[attr.aria-busy]="publishing()"` | D6 | `F/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:32`, `:228`, `:254` |
| `/challenges/practical/attempts/:attemptId` | inicial; sección | `GenericPageLoading` (x2); hijo `app-attempt-launch-page` con skeleton de título | `viewResource.isLoading() && !view()`; `titleLoading()` | región estable del kit | - (referencia de carga inicial) | `F/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:109`, `:220`, `F/challenges/practical-challenges/pages/attempt-launch-page/attempt-launch-page.component.ts:102` |
| `/challenges/practical/attempts/:intentoId/evidence` | inicial; incremental | `GenericSpinner` md; telemetría spinner; "cargar más" spinner `sm` | `@case ('loading')`; `loading()` | `[attr.aria-busy]` en telemetría y timeline | D2 (inicial); incremental - | `F/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-panel-page.component.ts:79`, `F/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:449`, `:578` |
| `/challenges/practical/sokoban/:challengeId` | inicial; botón | `GenericSpinner` + texto visible; reinicio solo deshabilitado | store `phase() === 'loading'`; `store.busy()` | `[attr.aria-busy]` | D2, D3 | `F/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.html:1`, `:33`, `:80` |
| `/challenges/practical/edit/:challengeId` | inicial; secciones (tabs) | `GenericSpinner` + texto (x2); `app-auto-grading-page` texto + 8 skeletons redimensionados; `app-rubric-authoring-tab` spinner + texto; `app-challenge-calibration-panel` texto + skeleton | `service.challenge.isLoading() || filesResource.isLoading()`; store `profilesStatus()`; `isLoading()` | `[attr.aria-busy]` en todos | D2, D1 | `F/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:113`, `:199`, `F/challenges/practical-challenges/auto-grading/pages/auto-grading-page/auto-grading-page.component.html:10`, `F/challenges/practical-challenges/pages/rubric-authoring-tab/rubric-authoring-tab.component.ts:50`, `F/course-calibration/pages/challenge-calibration-panel/challenge-calibration-panel.component.html:12` |
| `/challenges/practical/setup/:challengeId` | inicial; sección (editor) | `GenericPageLoading`; editores con `@defer` y placeholder de solo texto; `app-teaching-destination-picker` spinner | `pageLoading()`; `loading()` | región estable del kit; placeholders sin `role=status` | D9 (placeholders) | `F/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:404`, `:640`, `:730`, `F/challenges/practical-challenges/ui/teaching-destination-picker/teaching-destination-picker.component.ts:18` |
| `/challenges/theoretical/bank` | inicial | `GenericSpinner` | `items.isLoading() && !lastPage()` | sin `aria-busy` | D2, D5 | `F/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:190` |
| `/challenges/theoretical/generator` | secciones | `GenericSkeleton` x3 + texto visible | `cohorts/material/requests.isLoading()` | `aria-busy="true"` | - | `F/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:114`, `:115`, `:154`, `:216` |
| `/challenges/theoretical/generator/.../requests/:requestId` | inicial; botón | `GenericSkeleton card` + texto `role=status`; aprobar solo deshabilitado | `draftResource.isLoading() && !draft()`; `working()` | `aria-busy="true"` | D3 | `F/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:105`, `:106`, `:150` |
| `/challenges/theoretical/questions/new`, `/:itemId/edit` | inicial | `GenericSpinner` | `isLoading()` | sin `aria-busy` | D1, D2, D5 | `F/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:36` |
| `/challenges/theoretical/quizzes` | inicial (listado) | `GenericSpinner` | `resource.isLoading() && !resource.hasValue()` | `[attr.aria-busy]` | D2 | `F/challenges/theoretical-challenges/pages/my-quizzes-page/my-quizzes-page.component.ts:54`, `:68` |
| `/challenges/theoretical/authoring/:challengeId` | sección; botón | spinner vista previa; banco con skeleton y spinner por fila | `@else`; `loading() || refreshing()`; `row.previewLoading` | `[attr.aria-busy]` en el banco y en el formulario | D2 | `F/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:1`, `:263`, `F/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:20`, `:100` |
| `/challenges/theoretical/attempts/:attemptId` | inicial | `GenericSpinner` | `signal(true)` propio | sin `aria-busy` | D2, D5, D11 | `F/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:327`, `:973` |
| `/challenges/theoretical/attempts/:attemptId/review` | inicial | `GenericSkeleton` (text por defecto) | `signal(true)` propio | sin `aria-busy` ni texto | D5, D6, D11 | `F/challenges/theoretical-challenges/pages/attempt-review-page/attempt-review-page.component.ts:123`, `:332` |
| `/challenges/theoretical/corrections` | inicial; sección | `GenericSpinner` x2 | `pending.isLoading() && !pending.value()`; `historyLoading()` | sin `aria-busy` | D2, D5 | `F/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:199`, `:322` |
| `/challenges/theoretical/quizzes/:contentId/preview` | inicial | `GenericSpinner` | `content.isLoading()` | sin `aria-busy` | D1, D2, D7 | `F/challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts:38` |
| `/attempts` | inicial (listado) | `GenericSkeleton` según la vista | `resource.isLoading()` | `[attr.aria-busy]` | D6 | `F/challenges/pages/my-attempts-page/my-attempts-page.component.html:45`, `:49` |
| `/attempts/:attemptId/review` | inicial; sección | `GenericSkeleton card` con `[lines]` (ignorado en `card`); código con solo texto | unión `view()`; `correction.isLoading()` | `[attr.aria-busy]`; código con `role=status` | D9 (código) | `F/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:1`, `:44`, `:152`, `F/challenges/practical-review/ui/submitted-code/submitted-code.component.html:3` |

### 2.6 Economía y marketplace

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/accounting`, `/accounting/inventory` | inicial; secciones; botón | `GenericSpinner` (cursos, economía, equipo, compras); movimientos con skeleton; "Equipar" solo deshabilitado | `enrollments.isLoading()`; `loading()` de cada hijo; `saving()` | movimientos con `aria-busy="true"`; resto sin | D1, D2, D5, D3 | `F/accounting/pages/accounting-page/accounting-page.component.html:32`, `:90`, `F/accounting/ui/equip-summary/equip-summary.component.ts:65`, `F/accounting/ui/pending-purchases/pending-purchases.component.ts:59`, `F/accounting/ui/wallet-movements/wallet-movements.component.html:95`, `F/accounting/ui/economy-inventory/economy-inventory.component.html:150` |
| `/marketplace` (gestión y entrar), `/marketplace/manage` | inicial (selector) | `GenericSkeleton card` | `@for` de placeholders | `aria-busy="true"` | D6 | `F/marketplace/pages/catalog-manage-list-page/catalog-manage-list-page.component.ts:133`, `:136` |
| `/marketplace/course/:courseId` | inicial; sección catálogo | `GenericSkeleton text` + texto oculto sin `role` | `accountLoading() || inventory.isLoading()` | `[attr.aria-busy]` | - | `F/marketplace/pages/market-dashboard-page/market-dashboard-page.component.ts:40`, `:43`, `:44` |
| `/marketplace/course/:courseId/catalog` | inicial | `GenericSkeleton card`; estado de pedido con spinner `sm` oculto | `catalog.isLoading()`; `v.busy` | `aria-busy="true"` | - | `F/marketplace/pages/catalog-page/catalog-page.component.ts:366`, `:369`, `F/marketplace/ui/order-status/order-status.component.ts:49` |
| `/marketplace/course/:courseId/offers/:offerId` (y `/courses/:courseId/trades/:tradeItemId`) | inicial; botón | `GenericSkeleton card` + `tpi-sr-only role=status`; comprar con spinner dentro del botón | `offerResource.isLoading()`; `processing()` | `aria-busy="true"`; anuncio `aria-live` aparte | D4 (botón comprar) | `F/marketplace/pages/offer-detail-page/offer-detail-page.component.ts:96`, `:97`, `:99`, `F/marketplace/ui/purchase-button/purchase-button.component.ts:40` |
| `/marketplace/course/:courseId/orders` | inicial; recarga | `GenericSkeleton card` + texto oculto | `history.isLoading()` | `[attr.aria-busy]` + `aria-live` | D1 (skeleton en cada recarga) | `F/marketplace/pages/student-orders-page/student-orders-page.component.ts:178`, `:182`, `:185` |
| `/marketplace/course/:courseId/inventory` | inicial | `GenericSkeleton text` + `role=status` | `itemsResource.isLoading()` | `aria-busy="true"` | - | `F/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:60`, `:61`, `:62` |
| `/marketplace/manage/:courseId` | inicial; botón | `GenericSkeleton card` + `role=status`; activar/pausar oferta con spinner en el botón | placeholders; `processing()` | `aria-busy="true"` | D4 | `F/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:140`, `:143`, `F/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:79` |
| `/marketplace/manage/:courseId/publish`, `/edit/:offerId` | inicial; botón | `GenericSkeleton text` 6 líneas; botón con texto computado | `templates/catalog.isLoading()`; `saving()` | `aria-busy="true"` | D6 | `F/marketplace/pages/publish-offer-page/publish-offer-page.component.ts:92`, `:93`, `F/marketplace/pages/edit-offer-page/edit-offer-page.component.ts:97`, `F/marketplace/ui/offer-form/offer-form.component.ts:601` |
| `/marketplace/manage/:courseId/sales` | inicial | `GenericSkeleton card` + `text` + `role=status` | `loadingFirstTime()` | `aria-busy="true"` | - | `F/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:90`, `:92`, `:96` |
| `/marketplace/manage/:courseId/goals` | inicial; botón | `GenericSkeleton card` + `role=status`; 5 acciones solo deshabilitadas | placeholders; `actionInFlight() !== null` | `aria-busy="true"` | D3 | `F/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:139`, `:142`, `:219`, `:240`, `:302` |
| `/marketplace/manage/:courseId/goals/publish`, `/:goalId/edit` | inicial; botón | `GenericSkeleton text`; "Publicar"/"Guardar" solo deshabilitados | `catalog/templates.isLoading()`; `submitting()` | `aria-busy="true"` | D6, D3 | `F/marketplace/pages/publish-goal-page/publish-goal-page.component.ts:93`, `F/marketplace/pages/edit-goal-page/edit-goal-page.component.ts:96`, `F/marketplace/ui/goal-form/goal-form.component.ts:487` |
| `/marketplace/manage/:courseId/goals/:goalId` | inicial; sección; botón | skeleton `card` + `text` + texto; aportantes con skeleton; 5 acciones solo deshabilitadas | `goalResource/contributorsResource.isLoading() && !hasValue()`; `actionInFlight()` | `aria-busy="true"` | D3 | `F/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:116`, `:117`, `:285`, `:77` |
| Panel de pruebas de saldo (componente) | botón | 4 botones solo deshabilitados | `busy()` | - | D3 | `F/marketplace/pages/dev-god-mode-panel/dev-god-mode-panel.component.ts:58` |

### 2.7 Roadmap, mundos y gamificación

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/roadmap/teacher` | inicial | `GenericSpinner` | `@case ('loading')` | `aria-busy="true"` | D2 | `F/roadmap/pages/teacher-home-page/teacher-home-page.component.html:12`, `:13` |
| `/roadmap/teacher/course/:id` (layout) | inicial | `GenericSkeleton title` redimensionado; `card` | centinela `courseName() === undefined` | sin `aria-busy` ni texto | D5, D6, D11 | `F/roadmap/pages/course-editor-page/course-editor-page.component.html:7`, `:76` |
| `/roadmap/teacher/course/:id/map` | inicial; diálogos | `GenericSpinner lg` + texto visible `aria-hidden`; diálogos con spinner `sm` | store `roadmapStatus()`; `@case ('loading')` | sin `aria-busy` | D2, D5 | `F/roadmap/pages/course-map-page/course-map-page.component.html:298`, `:299`, `F/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:81` |
| `/roadmap/teacher/progress/:id` | inicial; sección | `GenericSpinner` x2 | `groups.isLoading()`, `progress.isLoading()` | sin `aria-busy` | D1, D2, D5 | `F/roadmap/pages/group-progress-page/group-progress-page.component.ts:83`, `:120` |
| `/roadmap/play/:id` | inicial; botón | `GenericSpinner lg` + texto; muelle con spinner sin `label` dentro del botón | `@else`; `docking()` | sin `aria-busy` | D2, D4, D8 | `F/roadmap/pages/worlds-page/worlds-page.component.ts:177`, `F/roadmap/ui/island-card/island-dock-card.component.ts:62` |
| `/roadmap/play/:id/:sectionId`, `/roadmap/student/play/:sectionId` | inicial (3D); secciones; transición | overlay `GenericSpinner lg` + texto; 3 spinners `sm`; velo propio con emoji girando | `signal(true)`; `inventory/unitContent/nodeDetail.isLoading()`; `transitioning()` | velo sin `role=status`; reduce motion con clase `shop-reduced` | D2, D11, velo propio | `F/roadmap/pages/hex-world-page/hex-world-page.component.html:435`, `:106`, `F/roadmap/pages/hex-world-page/hex-world-page.component.ts:189`, `F/roadmap/ui/shop-interior/shop-interior.component.ts:86`, `:259` |
| `/roadmap/badges/:id` | inicial; botón | solo texto; insignias del alumno con skeleton | `signal(true)`; `badges.isLoading()` | sin `role=status` | D9, D11 | `F/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:152`, `F/roadmap/pages/badges-catalog-page/badges-catalog-page.component.ts:105`, `F/roadmap/ui/student-badges/student-badges.component.html:2` |
| `/roadmap/student/inventory` | inicial | `GenericSpinner` | `loading()` | sin `aria-busy` | D2, D5 | `F/roadmap/pages/my-inventory-page/my-inventory-page.component.html:9` |
| `/harbor`, `/harbor/:cohortId` | inicial (3D); sección | overlay `GenericSpinner lg` sin `label` + texto en `aria-live`; barra de cursos con spinner | `loading3d()`; `isLoading()` | región `aria-live` creada junto con su contenido | D2, D8 | `F/harbor/pages/harbor-page/harbor-page.component.ts:107`, `:108`, `F/harbor/ui/harbor-course-sidebar/harbor-course-sidebar.component.ts:108` |
| `/ranking`, `/ranking/:courseId` | inicial (tabla); selector | skeleton armado en `<table>` nativa; selector con skeleton `card` | `loading()`; `myCourses.isLoading()` | `aria-busy="true"` + texto `role=status` | D10 | `F/ranking/pages/ranking-page/ranking-page.component.html:35`, `:72`, `:73`, `:79` |

### 2.8 Social, tutor IA y encuestas

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/notifications` | inicial; recarga | `GenericSkeleton` según la vista | `feed.isLoading()` | `aria-busy` fijo y enlazado | D6 | `F/notifications/pages/notifications-page/notifications-page.component.html:54`, `:57`, `:80` |
| Campana de notificaciones (barra superior) | sección | `GenericSpinner` | `service.isLoading() && notifications().length === 0` | sin `aria-busy` | D2 | `F/notifications/ui/notification-bell/notification-bell.component.html:55` |
| Panel de chat (barra superior) | sección | `GenericSkeleton avatar` + `text` + texto oculto | `@if` de carga | sin `aria-busy` | D5 | `F/chat/ui/chat-panel-list/chat-panel-list.component.html:19`, `:22`, `F/chat/ui/chat-panel-search-results/chat-panel-search-results.component.html:13` |
| Bandeja de apelaciones (panel de chat) | sección | `GenericSpinner` literal | `appealsResource.isLoading()` | sin `aria-busy` | D1, D7 | `F/chat/pages/professor-appeals-inbox/professor-appeals-inbox.component.ts:97` |
| Vistas de canal y conversación (componentes) | sección | `GenericSpinner` | `isLoading()` | sin `aria-busy` | D2 | `F/chat/ui/course-channel-view/course-channel-view.component.ts:104`, `F/chat/ui/direct-conversation-view/direct-conversation-view.component.ts:70` |
| `/ai-tutor`, `/ai-tutor/:challengeId/chat` | inicial | `GenericSpinner` literal "Cargando datos…" | `itemsResource.isLoading()` | sin `aria-busy` | D1, D2, D7 | `F/ai-tutor/pages/ai-chat-page/ai-chat-page.component.ts:24` |
| `/surveys` | inicial | `GenericSpinner` literal "Cargando datos…" | `itemsResource.isLoading()` | sin `aria-busy` | D1, D2, D7 | `F/surveys/pages/survey-list-page/survey-list-page.component.ts:20` |

### 2.9 Perfil

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/profile` | inicial; 8 secciones; botones | `GenericSpinner md`; secciones con spinner `sm`; vínculos sin `label`; 2FA con solo texto; 14 botones solo deshabilitados | centinela `me() === undefined`; `loading()`, `cohortsLoading()`, `rosterLoading()`; `busy()` | `[attr.aria-busy]` en preferencias; acceso con `aria-busy` al refrescar | D2, D8, D9, D3, D11 | `F/profile/pages/profile-page/profile-page.component.html:3`, `:239`, `:443`, `F/profile/ui/profile-courses-panel/profile-courses-panel.component.ts:48`, `F/profile/pages/profile-students-panel/profile-students-panel.component.ts:61`, `F/profile/ui/totp-card/totp-card.component.html:13`, `:41`, `F/profile/ui/secondary-email-card/secondary-email-card.component.html:20`, `F/profile/ui/google-account-card/google-account-card.component.html:26`, `F/profile/pages/access-history-panel/access-history-panel.component.ts:73`, `:95` |
| `/profile/sessions` | inicial | `GenericSpinner md` | `sessionsResource.isLoading() && !hasValue()` | `aria-busy="true"` | D2 | `F/profile/pages/active-sessions-page/active-sessions-page.component.html:30`, `:31` |
| `/profile/public/:id` | inicial | `GenericSpinner md` | centinela `profile() === undefined` | sin `aria-busy` | D2, D5, D11 | `F/profile/pages/public-profile-page/public-profile-page.component.html:4` |
| `/profile/whitelist-request` | botón | `GenericButton` + texto "Enviando…" | señal `loading` | - | D7 | `F/profile/pages/whitelist-request-page/whitelist-request-page.component.html:33` |

### 2.10 Backoffice y gobierno de IA

| Pantalla | Situación | Componente | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `/admin/ia-governance/alerts` | inicial | `GenericSpinner` literal | `alertsResource.isLoading()` | sin `aria-busy` | D1, D2, D7 | `F/ia-governance/pages/governance-alerts-page/governance-alerts-page.component.ts:76` |
| `/admin/ia-governance/calibration/:courseId` | inicial | `GenericSpinner` literal | `calibrationResource.isLoading()` | sin `aria-busy` | D1, D2, D7 | `F/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:81` |
| `/admin/notification-triggers` | inicial (tabla) | `GenericSpinner` literal | `triggersResource.isLoading()` | sin `aria-busy` | D1, D2, D7 | `F/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:70` |
| `/admin` | secciones (tarjetas) | `GenericSkeleton text` + texto oculto por plantilla compartida | uniones `attentionState()`, `riskState()`... | `[attr.aria-busy]` por tarjeta | - (referencia de sección) | `F/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.html:89`, `:329`, `:330` |
| `/admin/parameters/:key/history` | inicial | `GenericSpinner lg` literal | `historyResource.isLoading()` | sin `aria-busy` | D1, D2, D7 | `F/admin/slices/04-parameter-history/pages/parameter-history-page/parameter-history-page.component.html:17` |
| `/admin/parameters` | inicial; panel | `GenericSpinner lg` (x2) | `parametersResource.isLoading() && !value()`; `loading()` | sin `aria-busy` | D2, D5 | `F/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html:27`, `F/admin/slices/04-parameter-history/ui/parameter-history-panel/parameter-history-panel.component.ts:43` |
| `/admin/settings` | inicial; botón | `GenericSkeleton title` + `text` + `tpi-sr-only role=status`; "Aplicar" solo deshabilitado | grupos de placeholder; `saving()` | `aria-busy="true"` | D3 | `F/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:79`, `:80`, `:83`, `:64` |
| `/admin/audit` | inicial (tabla); botón | skeleton armado en `<table>` nativa; exportar con texto literal | `@if`; `exporting()` | `aria-busy="true"` | D10, D7 | `F/admin/slices/11-admin-audit/pages/admin-audit-page/admin-audit-page.component.html:18`, `:32`, `F/admin/slices/11-admin-audit/ui/admin-audit-export/admin-audit-export.component.ts:29` |
| `/admin/llm/providers`, `/admin/llm/models` | inicial; prueba de conexión | `GenericSkeleton card` x2; prueba con spinner `aria-hidden` + texto visible en `aria-live` | `cards.isLoading() && total() === 0`; `loading()`; `result.status === 'running'` | `aria-busy="true"` | D6 | `F/admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component.html:54`, `:55`, `F/admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component.html:31`, `F/admin/slices/09-llm-providers/ui/llm-provider-card/llm-provider-card.component.html:62` |
| `/admin/llm/golden-set/profile` | inicial | `GenericSpinner` sin `label` | `profile.isLoading()` | `[attr.aria-busy]` | D1, D2, D8 | `F/admin/slices/12-golden-set-profile/pages/golden-set-profile-page/golden-set-profile-page.component.html:1`, `:8` |
| `/admin/llm/golden-set/runs` | inicial | `GenericSkeleton text` | `runs.isLoading()` | `[attr.aria-busy]` | D6, D1 | `F/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:37`, `:41` |
| `/admin/llm/golden-set/governance` | secciones; botón | `GenericSkeleton text` x3; "Buscar" solo deshabilitado mientras carga | `auditLoading() && !audit()`, `draftsLoading()`, `policyLoading()` | sin `aria-busy` | D5, D6, D3 | `F/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:55`, `:110`, `:167`, `:41` |
| `/admin/ai-consumption/**` (6 rutas) | inicial; recarga | `app-consumption-state` con `GenericSpinner` dentro de otro `role=status`; series con spinner `sm` "actualizando" | `loading()` (computed del recurso); `isRefreshing()` | `[attr.aria-busy]` en resumen y series; `role=status` anidado | D2 | `F/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:55`, `:56`, `F/admin/slices/17-ai-consumption/pages/ai-consumption-summary/ai-consumption-summary.component.ts:51`, `F/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.html:34`, `:50` |
| `/admin/ingestion` | inicial; sección | `GenericSpinner` literal x2 | `!hasEvents() && eventsResource.isLoading()`; `freshnessResource.isLoading()` | sin `aria-busy` | D2, D7, D1 | `F/admin/slices/06-ingestion-monitor/pages/ingestion-monitor-page/ingestion-monitor-page.component.ts:95`, `:121` |
| `/admin/reports/teacher`, `/:courseId` | inicial | `GenericSpinner` literal | `panelResource.isLoading() && !panel()` | anuncios literales en TS | D2, D7 | `F/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.html:42`, `F/admin/slices/16-teacher-panel/pages/teacher-panel-page/teacher-panel-page.component.ts:528` |
| `/admin/reports/kpis` | inicial | `GenericSpinner lg` literal | `isLoading() && !kpi()` | sin `aria-busy` | D2, D7 | `F/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:58` |
| `/admin/reports/builder` | inicial; acción | spinner literal (catálogo); "Generando el reporte..." como spinner de sección; exportar con spinner en botón; "Guardar plantilla" solo deshabilitado | `metricsResource.isLoading()`; `running()`; `submitting()`; `saving()` | `aria-live` aparte | D1, D7, D4, D3 | `F/admin/slices/15-report-builder/pages/report-builder-page/report-builder-page.component.html:19`, `:81`, `F/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.html:67`, `F/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:238` |
| `/admin/alerts` | inicial; modal; botón | `GenericSpinner lg` literal; modal con spinner `sm` literal; "Eliminar umbral" solo deshabilitado | `isLoading()` (computed); `isLoadingStudents()`; `isMutating()` | `[attr.aria-busy]` | D2, D7, D3 | `F/admin/slices/14-alerts/pages/alerts-page/alerts-page.component.html:42`, `:46`, `:92`, `F/admin/slices/14-alerts/ui/alert-notify-modal/alert-notify-modal.component.html:38` |
| `/admin/legal/terms` | inicial; botón | `GenericSpinner md`; guardar y borrar solo deshabilitados | `versionsResource.isLoading()`; `saving()`, `deleting()` | sin `aria-busy` | D1, D2, D5, D3 | `F/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:32`, `:193`, `:302` |
| `/admin/users` | inicial (tabla); modal | skeleton armado en `<table>` nativa; borrar usuario con texto literal | `!users.hasValue()`; señal `loading` | `aria-busy="true"` | D10, D7 | `F/admin/pages/users-list-page/users-list-page.component.html:61`, `:62`, `:77`, `F/admin/pages/user-delete-dialog/user-delete-dialog.component.html:58` |
| `/admin/users/new` | botón | `GenericButton` + texto computado i18n | señal `loading` | - | - | `F/admin/pages/user-create-page/user-create-page.component.html:18`, `F/admin/pages/user-create-page/user-create-page.component.ts:80` |
| `/admin/users/:id/role` | botón | `GenericButton` + texto "Guardando…" literal | señal `loading` | - | D7 | `F/admin/pages/user-role-page/user-role-page.component.html:55` |
| `/admin/whitelist` | inicial (tablas); botón | skeleton armado en `<table>` nativa (3); "Rechazar" solo deshabilitado | `@case ('loading')`; centinela `requests() === undefined`; `processingId()` | `aria-busy="true"` | D10, D11, D3 | `F/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:54`, `:55`, `:199`, `:391` |

### 2.11 Shell de la aplicación (`core/layout`)

| Componente | Situación | Componente de carga | Origen del estado | Accesibilidad | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- |
| `MainLayoutComponent`, `SidebarComponent`, `BottomNavComponent`, `TopbarComponent`, `EconomyNavComponent`, `AccountPreferencesComponent` | - | ninguno: el shell no tiene estados de carga propios | - | - | - | `src/app/core/layout/**` (grep de `loading`, `isLoading`, `spinner`, `skeleton` y `aria-busy` sin resultados; la única mención es un comentario en `src/app/core/layout/topbar/topbar.component.ts:76`) |
| Campana y panel de chat montados en el `topbar` | sección | ver 2.8 | | | | `src/app/core/layout/topbar/topbar.component.html:26` |

### 2.12 Componentes sin ruta (código muerto según el mapa, sección 5)

No afectan al usuario hoy, pero se migran o se borran junto con su feature.

| Componente | Componente de carga | Desvío | Archivo:línea |
| --- | --- | --- | --- |
| `cohort-roster-page` | `GenericSpinner` | D1, D2 | `F/courses/pages/cohort-roster-page/cohort-roster-page.component.ts:86` |
| `cohort-sections-page` | `GenericSpinner` x2 | D2 | `F/courses/pages/cohort-sections-page/cohort-sections-page.component.ts:125`, `:150` |
| `pending-requests-page` | `GenericSpinner` | D1, D2 | `F/courses/pages/pending-requests-page/pending-requests-page.component.ts:87` |
| `course-parameters-editor` | `GenericSpinner lg` | D2 | `F/admin/slices/19-course-parameters/pages/course-parameters-editor/course-parameters-editor.component.ts:120` |
| `attempt-workspace-page` | `GenericSpinner` | D2 | `F/challenges/practical-challenges/pages/attempt-workspace-page/attempt-workspace-page.component.ts:129` |
| `chat-desk`, `admin-support-page` | `GenericSpinner` (literal en `chat-desk`) | D2, D7, D11 | `F/chat/pages/chat-desk/chat-desk.component.ts:90`, `:337`, `F/chat/pages/admin-support-page/admin-support-page.component.ts:46` |

## 3. Desvíos ordenados por impacto

| # | Desvío | Pantallas afectadas | Lo ve el usuario | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | **Spinner sin texto visible como única señal de carga, que además reemplaza el contenido en cada recarga** (D1 + D2). Es la forma más común del repo (unos 100 bloques con spinner sin texto al lado; unos 77 sin guarda de primera carga). Al filtrar, paginar o volver a la pestaña, la lista desaparece y vuelve. | Unas 60 rutas en 16 features: todos los listados de `courses`, `admin` y `ia-governance` que usan spinner, `/dashboard`, `/accounting`, `/surveys`, `/ai-tutor`, roadmap docente | Sí: parpadeo, salto de layout, pérdida del scroll y del foco | `F/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:70`; `F/courses/pages/cohort-participants-page/cohort-participants-page.component.html:173`; `F/roadmap/pages/group-progress-page/group-progress-page.component.ts:83` |
| 2 | **Botón principal solo deshabilitado durante la acción** (D3): 73 botones `primary`/`success`/`gold`/`danger`. Además, 10 meten un spinner dentro del botón (D4), cuando `CLAUDE.md` pide `[disabled]` + cambio de texto. | 11 features; concentrado en `marketplace` (20), `admin` (14), `profile` (12), `course-calibration` (9), `courses` (8) | Sí: el botón se apaga sin explicar por qué; con lector de pantalla no hay cambio de nombre | `F/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:219`; `F/profile/ui/totp-card/totp-card.component.html:41`; `F/auth/pages/forgot-password-page/forgot-password-page.component.html:51` |
| 3 | **Contenedor de carga sin `aria-busy`** (D5): solo 13 de unos 106 bloques con spinner lo tienen. En skeleton es mejor (38 de unos 88). | Mayoría de pantallas con spinner (ver matriz) | No a la vista; sí con lector de pantalla (lee contenido viejo o vacío) | `F/dashboard/pages/dashboard-page/dashboard-page.component.ts:68`; `F/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:102` |
| 4 | **Etiquetas de carga sin i18n** (D7, D8): 22 `label` literales, 9 spinners sin `label` que anuncian `'Cargando'` fijo del kit, 18 textos de botón literales ("Guardando…", "Creando cuenta..."). | `admin` (11 etiquetas, 10 botones), `auth`, `ia-governance`, `chat`, `surveys`, `ai-tutor`, `harbor`, `profile` | Sí en inglés: aparece o se anuncia texto en español | `2026-p4-fe-ui.mjs:2897`; `F/harbor/pages/harbor-page/harbor-page.component.ts:108`; `F/auth/pages/register-page/register-page.component.html:118` |
| 5 | **Skeleton sin texto de estado** (D6): el host del skeleton es `aria-hidden` (`2026-p4-fe-ui.mjs`, `host: { 'aria-hidden': 'true' }`), así que sin un texto oculto aparte el lector no se entera de que algo carga. Caso extremo: skeleton dentro de `aria-live` sin texto. | `course-calibration` (12 rutas), asistencia (4), desafíos (5), marketplace (3) | No a la vista; sí con lector de pantalla | `F/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:46`; `F/course-calibration/pages/presets-page/presets-page.component.html:18` |
| 6 | **Carga resuelta solo con texto** (D9): 13 sitios, entre ellos 5 placeholders de `@defer` del editor Monaco sin `@loading` ni `role=status`. | `/staff-invitation`, callbacks de onboarding, `/roadmap/badges/:id`, `/profile` (2FA), `/challenges/practical/setup/:id`, `/attempts/:id/review` y resolución de intentos prácticos | Sí: texto plano distinto en cada pantalla | `F/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:640`; `F/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:117`; `F/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:72`; `F/challenges/practical-challenges/ui/inline-key-editor/inline-key-editor.component.ts:78` |
| 7 | **Skeleton armado dentro de `<table>` nativa** (D10), porque `GenericTable` no tiene estado de carga (`2026-p4-fe-ui.d.ts:606`). | 5: `/ranking` (2 rutas), `/admin/users`, `/admin/whitelist`, `/admin/audit` | Sí (estilo distinto a `GenericTable`) | `F/ranking/pages/ranking-page/ranking-page.component.html:79`; `F/admin/pages/users-list-page/users-list-page.component.html:77` |
| 8 | **Cinco formas de leer el estado** (D11): `resource.isLoading()`, `computed`, señal propia con `subscribe` (9 en `signal(true)` para un GET), unión `'loading'` y centinela `undefined`/`null`. | `profile`, `roadmap`, desafíos teóricos, `admin/whitelist`, onboarding | No directamente; causa D1 y estados inconsistentes | `F/roadmap/pages/badges-catalog-page/badges-catalog-page.component.ts:105`; `F/profile/pages/profile-page/profile-page.component.html:3` |
| 9 | **Solo 2 archivos usan `GenericPageLoading`**, el único componente que mantiene montada la región de estado; el resto inserta el spinner (`role=status`) junto con el `@if`, y una región viva insertada con su contenido no siempre se anuncia. | Todas las cargas iniciales con spinner | Sí con lector de pantalla | `F/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:109` frente a `F/profile/pages/profile-page/profile-page.component.html:3` |
| 10 | **`aria-busy`/`aria-label` sobre el propio `generic-skeleton`** (D12), sin efecto porque el host es `aria-hidden`. | `/courses/:cohortId/settings/calibration` y panel de contexto | No | `F/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:6`; `F/course-calibration/ui/calibration-context-panel/calibration-context-panel.component.html:55` |
| 11 | **Indicador animado propio**: velo de la tienda con emoji girando, sin `role=status`. | `/roadmap/play/:id/:sectionId` y `/roadmap/student/play/:sectionId` | Sí | `F/roadmap/ui/shop-interior/shop-interior.component.ts:86`, `:259` |
| 12 | **34 componentes redefinen `.visually-hidden`** para el texto de estado oculto, aunque el kit trae `.tpi-sr-only` (`kit.css:44`). | Transversal | No | `F/admin/pages/users-list-page/users-list-page.component.css:261`; `F/admin/pages/whitelist-admin-page/whitelist-admin-page.component.css:246` |

**Movimiento reducido**: no hay desvíos relevantes. `kit.css:4554` corta con `!important` todas las animaciones y transiciones bajo `prefers-reduced-motion: reduce` excepto `.tpi-spinner`, que `GenericSpinner` frena a 3 s en lugar de detener (estilos del componente en `2026-p4-fe-ui.mjs`, junto a `:2892`). `src/styles.css:116` agrega una base sin `!important`. El skeleton queda quieto por la regla global. El único indicador propio (velo de la tienda) además lo apaga con la clase `shop-reduced` (`F/roadmap/ui/shop-interior/shop-interior.component.ts:106`, `:413`).

## 4. Propuesta de estándar

### 4.1 Qué componente corresponde a cada situación

| Situación | Componente | Inputs y valores | Reglas |
| --- | --- | --- | --- |
| Carga inicial de pantalla de detalle, formulario, espacio de trabajo, mundo 3D o layout | `GenericPageLoading` (`2026-p4-fe-ui.d.ts:1012`) | `title` (obligatorio, i18n, p. ej. "Cargando la comisión"); `description` opcional (`''` por defecto); `loading` (por defecto `true`, enlazar a `res.isLoading() && !res.hasValue()`); `level` `1` por defecto, `2` o `3` si la página ya tiene su título | Mantenerlo montado y cambiar `[loading]`, no envolverlo en `@if`, para que la región viva no se destruya. Sin overlay ni tarjeta. |
| Carga inicial de listado, tabla o grilla | `GenericSkeleton` (`2026-p4-fe-ui.d.ts:3180`) | `variant="card"` en vista de tarjetas, `variant="text"` con `[lines]="1"` por fila en vista de lista; tantos placeholders como el tamaño de página (6 tarjetas u 8 filas, según `AGENTS.md`) | Contenedor con `[attr.aria-busy]="res.isLoading()"`. Un único texto `tpi-sr-only` dentro de una región `role="status"` siempre montada. No poner `aria-*` sobre el skeleton. |
| Carga de sección o panel dentro de una página | `GenericSkeleton variant="text"` con 2 a 4 `lines` (o `card`) | igual que arriba | Si el espacio es muy chico (fila de tabla, selector, chip), `GenericSpinner size="sm"` con `label` i18n. |
| Recarga | ninguno nuevo: se mantiene el contenido | `[attr.aria-busy]="res.isLoading()"` en el contenedor; `GenericSpinner size="sm"` dentro de un `aria-hidden="true"` junto al contador, opcional | El indicador de primera carga se condiciona con `&& !res.hasValue()`. El anuncio ("Actualizando resultados…") va en la región `role="status"` estable. |
| Carga incremental | `GenericSpinner size="sm"` | `label` i18n | Al pie de la lista, en lugar del botón "Cargar más". |
| Acción de botón | `GenericButton` (`2026-p4-fe-ui.d.ts:248`) | `[disabled]="saving()"`; texto i18n que cambia; `type="submit"` en formularios | Sin spinner adentro. Los botones secundarios del mismo grupo se deshabilitan sin cambiar el texto. El resultado se anuncia con `ToastService` o una región `aria-live`. |
| Origen del estado | `httpResource` / `HttpGenericService.resource()` | `isLoading()`, `hasValue()`, `error()`, `reload()` | Para mutaciones, una señal `saving`/`submitting` por acción. Sin centinelas `undefined`/`null` ni `signal(true)` con `subscribe` para GET. |

`GenericSpinner` (`2026-p4-fe-ui.d.ts:1002`): `size` `'sm' | 'md' | 'lg'` (por defecto `md`), `label` por defecto `'Cargando'`. En este estándar el `label` es **siempre** obligatorio y traducido, y el tamaño `lg` queda solo para el interior de `GenericPageLoading` (que ya lo trae).

### 4.2 Snippet de ejemplo

```html
<!-- Carga inicial de una pantalla de detalle -->
<generic-page-loading
  [loading]="cohort.isLoading() && !cohort.hasValue()"
  [title]="'courses.layout.loading' | t"
/>
@if (cohort.value(); as value) {
  <app-cohort-header [cohort]="value" />
}

<!-- Listado: skeleton en la primera carga, contenido estable en las recargas -->
<p class="tpi-sr-only" role="status">
  {{ items.isLoading() ? ('courses.list.loading' | t) : '' }}
</p>
<section class="list" [attr.aria-busy]="items.isLoading()">
  @if (items.isLoading() && !items.hasValue()) {
    @for (slot of placeholders; track slot) {
      <generic-skeleton [variant]="viewMode() === 'cards' ? 'card' : 'text'" [lines]="1" />
    }
  } @else {
    <!-- filas o tarjetas reales -->
  }
</section>

<!-- Acción de botón -->
<generic-button type="submit" [disabled]="saving() || form.invalid">
  {{ (saving() ? 'courses.settingsForm.saving' : 'courses.settingsForm.saveChanges') | t }}
</generic-button>
```

```ts
readonly items = this.http.resource<PaginatedResponse<Course>>(() => ({ url: '/courses', params: this.query() }));
readonly saving = signal(false);
protected readonly placeholders = [0, 1, 2, 3, 4, 5];
```

Referencias ya alineadas para copiar: `F/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:109` (carga inicial), `F/challenges/pages/challenge-library-page/challenge-library-page.component.html:13-50` (listado y recarga), `F/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.html:89` y `:328-331` (secciones), `F/marketplace/pages/course-inventory-page/course-inventory-page.component.ts:60-62` (skeleton con estado), `F/auth/pages/login-page/login-page.component.html:63` (botón).

## 5. Faltantes del kit: borrador de issue (no publicado)

Repositorio: `2026-P4-FE/2026-PIV-TPI-UI-KIT`. Título propuesto: `feat(ui): estados de carga accesibles para listas, tablas y secciones`.

```markdown
## Componente / cambio

1. `GenericSpinner`: el `label` por defecto es el texto fijo `'Cargando'`, que no se traduce.
2. Nuevo `GenericLoadingRegion` (o `busy`/`label` en un contenedor del kit) que agrupe los placeholders.
3. `GenericTable`: inputs `loading` y `skeletonRows`.
4. `GenericSkeleton`: forma `row` (fila de tabla) y control de ancho.
5. `GenericPageLoading`: modo de sección (`density="compact"`, sin encabezado).
6. Opcional: `GenericButton` con `busy` + `busyLabel`.

## Caso de uso

Frontend TPI 2026 (`2026-PIV-TPI-FE`), auditoría `docs/audits/ui-standardization/04-loading.md`:
- 9 spinners sin `label` anuncian "Cargando" también con la app en inglés (p. ej. `/harbor`).
- `GenericSkeleton` es `aria-hidden` (correcto), así que cada pantalla agrega a mano `aria-busy` y un texto oculto; unos 50 de 88 bloques con skeleton no tienen `aria-busy` y otros tantos no tienen texto de estado.
- `GenericTable` no tiene estado de carga: `/ranking`, `/admin/users`, `/admin/whitelist` y `/admin/audit` dibujan skeletons dentro de una `<table>` nativa.
- 12 skeletons se redimensionan con clases propias (formularios de autocorrección, títulos, celdas).
- 73 botones principales solo se deshabilitan y 10 meten un spinner adentro.

## API propuesta

- `GenericSpinner`: `label = input.required<string>()` o un token `GENERIC_I18N_LABELS` para el texto por defecto; `showLabel = input(false)` para mostrar el texto al lado.
- `GenericLoadingRegion`: `busy = input(false)`, `label = input.required<string>()`, `mode = input<'initial' | 'refresh'>('initial')`. Contenido proyectado (`<ng-content>`). Pone `aria-busy` en el host, mantiene montada una región `role="status"` oculta con `label` mientras `busy`, y en `refresh` no oculta el contenido.
- `GenericTable`: `loading = input(false)`, `skeletonRows = input(8)`. Con `loading` y sin `rows`, dibuja filas skeleton con las columnas actuales y `aria-busy` en la tabla.
- `GenericSkeleton`: `variant` agrega `'row' | 'control' | 'chip'`; `width = input<'full' | 'half' | 'third' | 'auto'>('full')`. `lines` sigue aplicando solo a `text`.
- `GenericPageLoading`: `density = input<'page' | 'section'>('page')`; en `section` usa spinner `md`, sin `generic-title`, con `label` como texto.
- `GenericButton` (opcional): `busy = input(false)`, `busyLabel = input<string>()`. Con `busy`: `disabled`, `aria-busy="true"` y muestra `busyLabel` en lugar del contenido proyectado. Variantes y tamaños sin cambios.

## Estados

default, loading (inicial), refreshing (recarga con contenido), error y empty (siguen en `GenericEmptyState` / `GenericCallout`), disabled (botón ocupado).

## Accesibilidad

- Una sola región `role="status"` / `aria-live="polite"` montada desde el inicio, con texto traducido (no solo `aria-label` sobre un elemento vacío).
- `aria-busy="true"` en el contenedor mientras carga; los placeholders `aria-hidden`.
- Con `prefers-reduced-motion: reduce` el spinner se frena (como hoy) y el skeleton queda estático.
- Botón ocupado: no pierde el foco, cambia su nombre accesible y se anuncia.

## Por qué los componentes actuales no alcanzan

`GenericSpinner` y `GenericSkeleton` resuelven la parte visual pero dejan a cada pantalla el anuncio y `aria-busy`; `GenericTable` y `GenericPageLoading` no cubren tablas ni secciones. El resultado en el frontend son 9 formas distintas de mostrar una carga.
```

## 6. Tareas de migración por feature

Tamaño: S = menos de un día, pocos archivos; M = 1 a 3 días; L = más de 3 días o depende del kit. Las tareas marcadas "(kit)" esperan el issue de la sección 5.

| Feature | Tareas | Tamaño |
| --- | --- | --- |
| `challenges` | Pasar las cargas iniciales con spinner a `GenericPageLoading` (evidencia, sokoban, autoría v2, intentos teóricos, preview, editor de preguntas, correcciones) y los listados (`/challenges/theoretical/bank`, `quizzes`) a skeleton; reemplazar las 9 señales/centinelas manuales por recursos; agregar `@loading` o región de estado a los 5 placeholders de `@defer`; texto de estado en los skeletons de creación, tracking y review; botones de aprobar/reiniciar con cambio de texto. | L |
| `admin` | 16 bloques con spinner sin guarda (`trigger-catalog`, historial de parámetros, ingesta, golden-set, legal, alertas, KPIs, builder) a skeleton o `GenericPageLoading`; traducir 11 etiquetas y 10 textos de botón literales; 14 botones solo deshabilitados; tablas de usuarios, whitelist y auditoría (kit: `GenericTable` con `loading`); quitar el `role=status` anidado de `consumption-state`. | L |
| `courses` | Listados de cursos, participantes, invitaciones y grupos a skeleton; layout de comisión y detalle de sección a `GenericPageLoading`; `aria-busy` y texto en las 4 pantallas de asistencia y en el escaneo; botones "Activar" y "Archivar" sin spinner; 8 botones solo deshabilitados. | L |
| `marketplace` | 20 botones solo deshabilitados (metas, formularios, panel de pruebas) y 2 con spinner (comprar, activar oferta); recarga del historial de pedidos sin volver a skeleton; texto de estado en publicar/editar oferta y meta. Ya usa skeleton + `aria-busy` en casi todo. | M |
| `course-calibration` | Agregar texto de estado a 12 pantallas con skeleton; quitar `aria-busy`/`aria-label` del skeleton (`calibration-runs-tab`, `calibration-context-panel`); 9 botones solo deshabilitados; hub sin `role=status` con `aria-label` sobre skeletons. | M |
| `roadmap` | Mundos, mapa y progreso a `GenericPageLoading`; `badges-catalog` y `course-editor` a recurso + skeleton con estado; velo de la tienda con `role=status` (o `GenericPageLoading` en overlay, kit); spinner del muelle fuera del botón; botones del asistente de nodos. | M |
| `profile` | `/profile` y `/profile/public/:id` a `GenericPageLoading` con recurso en lugar de centinela; 2FA con indicador; `label` en `linked-providers`; 12 botones solo deshabilitados (2FA, correo secundario, Google). | M |
| `auth` | Botones con spinner (olvidé, reset, invitación, cambio de clave) a cambio de texto; traducir textos literales (registro, reenvío, activación); `staff-invitation` con `GenericPageLoading`; `aria-busy` en términos. | M |
| `accounting` | Secciones de la billetera a skeleton con `aria-busy`; botón "Equipar". | S |
| `chat` | Etiqueta literal de la bandeja de apelaciones; `aria-busy` en el panel; decidir si se borran `chat-desk` y `admin-support-page` (sin ruta). | S |
| `onboarding` | Callback con `GenericPageLoading` y texto i18n; botones del paso de GitHub con cambio de texto. | S |
| `notifications` | Traducir la etiqueta de `external-groups-panel`; botón "Guardar grupos"; texto de estado en el skeleton del feed. | S |
| `ia-governance`, `surveys`, `ai-tutor`, `dashboard`, `harbor` | Un bloque cada uno: spinner literal o sin guarda a skeleton o `GenericPageLoading`, con `label` traducido (`/harbor` además sin `label`). | S |
| `ranking` | Tabla nativa con skeleton (kit: `GenericTable` con `loading`). | S (kit) |
| Transversal | Reemplazar los 34 `.visually-hidden` locales por `tpi-sr-only` (`kit.css:44`); agregar una regla a `docs/skills/ui-review/rules.md` que marque `<generic-spinner>` sin `label` y `generic-button` principal con `[disabled]` de carga sin cambio de texto. | S |
