# 10. Overlays: modales, drawers, popovers y tooltips

Auditoría de cómo se resuelven las capas superpuestas en el frontend: modales, drawers, popovers, tooltips, disclosures, `title=""` nativo y overlays propios. Agrupa por funcionalidad según [`00-screen-map.md`](./00-screen-map.md).

- Base analizada: worktree `wt-ui-audit`, `develop` en el commit `aa5f9614f`. `@2026-p4-fe/ui` declarado como `^0.10.0` (`package.json:38`).
- El worktree no tiene `node_modules`; la API del kit se verificó en la copia 0.10.0 instalada en `wt-g13-modes` (`node_modules/@2026-p4-fe/ui/package.json`, `"version": "0.10.0"`). Las referencias `2026-p4-fe-ui.d.ts:N` y `2026-p4-fe-ui.mjs:N` apuntan a `node_modules/@2026-p4-fe/ui/types/` y `node_modules/@2026-p4-fe/ui/fesm2022/` de esa versión.
- Alcance: todo `src/app/features/**` y `src/app/core/layout/**`, más `src/app/core/ui/help-hint` y `src/app/core/a11y/overlay-focus.directive.ts` porque los usan las features. Análisis estático (lectura y grep). No se ejecutó la app ni los tests; la única ejecución fue el chequeo estático `node scripts/check-overlay-focus-coverage.mjs` ("coverage OK, 541 components checked").
- Reglas de referencia: `docs/skills/overlays-and-disclosure/SKILL.md` (orden de decisión §1, excepciones §1.1, reglas del modal §1.2, disclosure §2), `docs/skills/accessibility/SKILL.md:29`, `:86-90` y `docs/skills/help-hint/SKILL.md`.
- Todas las rutas de archivo son relativas a la raíz del repo.

## 1. Resumen

**Inventario.** 111 overlays del kit con panel (79 `GenericModal`, 32 `GenericDrawer`), 8 `GenericPopover`, 11 `GenericTooltip` (uno es el envoltorio `app-field-help`, usado 26 veces), 39 `GenericDisclosure`, 16 `GenericDropdown`, 86 atributos `title` nativos en 51 archivos y 18 overlays propios (más 9 listbox propios que se derivan a la auditoría de formularios). **Cero usos** de `GenericConfirmModal`, `GenericFileModal`, `GenericCourseModal`, `GenericEditView`, `GenericTableRowDetail` y `GenericAccountMenu`, aunque todos existen en 0.10.0 (`2026-p4-fe-ui.d.ts:372`, `:405`, `:444`, `:2175`, `:599`, `:2386`).

**30 variantes para 8 propósitos.** El mismo problema se resuelve de muchas formas:

| Propósito | Variantes | Más común hoy | Estándar propuesto |
| --- | --- | --- | --- |
| Confirmar (destructivo, guard de cambios sin guardar, decisión bloqueante) | 7: `GenericModal` con `footer` (48), `GenericModal` con botones en el cuerpo (6), `GenericModal` con `slot="footer"` y `(close)` rotos (4), `GenericDrawer` como confirmación (1), `alertdialog` inline propio (1), modal propio (1), `alertdialog` propio de juego (1) | `GenericModal size="sm"` + 2 `GenericButton` en `footer` | **`GenericConfirmModal`**; `GenericModal size="sm"` solo si pide un dato o espera una respuesta del servidor |
| Formulario (crear/editar) | 3: `GenericDrawer` (20), `GenericModal` (14), modal propio (1) | `GenericDrawer` `lg` | **Página ruteada** (con `GenericEditView` cuando edita un registro de una lista) |
| Detalle | 5: `GenericDrawer` (10), `GenericModal` (2), panel lateral fijo propio (1), `GenericPopover` (2), tarjeta flotante propia (2) | `GenericDrawer` | Página ruteada; `GenericTableRowDetail` para el detalle de una fila |
| Ayuda | 6: `title` nativo (85 sin contar el `iframe`), `GenericTooltip` directo (10), `app-field-help` (26), `app-help-hint` (17), `app-evidence-event-help` (4), `GenericPopover` directo (1) | `title` nativo | **`GenericTooltip`** para una pista de una línea; **`app-help-hint`** para definir un concepto |
| Menú o panel anclado | 5: `GenericDropdown` (16), `GenericPopover` (3), menú propio (5), panel propio tipo popover (1), listbox propio (9) | `GenericDropdown` | `GenericDropdown` (acciones), `GenericAccountMenu` (cuenta), `GenericPopover` (panel) |
| Aviso o resultado | 1: `GenericModal` (5) | `GenericModal sm` | `GenericToast` / `GenericCallout` (skill §1 fila 4) |
| Información densa | 2: `GenericDisclosure` (39), `<details>` nativo (4) | `GenericDisclosure` | `GenericDisclosure` |
| Diálogo dentro de la escena de un juego | 1: diálogo propio con `cdkTrapFocus` (5 instancias) | propio | Propio hasta que el kit lo cubra (sección 5) |

**Estándar propuesto, en una línea por propósito:** confirmar con `GenericConfirmModal`; crear o editar en una página ruteada; detalle en página o en `GenericTableRowDetail`; ayuda corta con `GenericTooltip` y definiciones con `app-help-hint`; menús con `GenericDropdown`/`GenericAccountMenu`; paneles anclados con `GenericPopover`; avisos con toast o callout; contenido denso con `GenericDisclosure`. Motivos:

1. **`GenericConfirmModal` en vez del patrón más común.** Las 48 confirmaciones con `GenericModal` + `footer` son una copia a mano de lo que el kit ya trae: `role="alertdialog"`, título y mensaje enlazados por `aria-labelledby`/`aria-describedby`, foco inicial en el botón seguro cuando es `destructive`, Esc cancela y el fondo no cierra (`2026-p4-fe-ui.d.ts:354-405`). Hoy solo 13 de las 44 confirmaciones con botón `danger` marcan el botón seguro con `cdkFocusInitial`; el resto arranca en la X.
2. **`GenericDrawer` no puede ser el estándar.** Está `@deprecated` en 0.10.0: "Use the table row detail or `generic-edit-view` instead ... It will be removed in a future major version" (`2026-p4-fe-ui.d.ts:2109-2114`). La skill (`overlays-and-disclosure/SKILL.md`, tabla §1 fila 2) y `AGENTS.md:92` todavía lo recomiendan: hay que alinear la documentación con el kit.
3. **El foco ya lo maneja el kit.** `GenericModal`, `GenericConfirmModal` y `GenericDrawer` llaman a `useDialogFocus` (`2026-p4-fe-ui.mjs:824`, `:907`, `:5016`), que mueve el foco adentro, atrapa `Tab`, bloquea el scroll y devuelve el foco al disparador (`2026-p4-fe-ui.mjs:714-758`). `OverlayFocusDirective` (`src/app/core/a11y/overlay-focus.directive.ts:38`) dice que "the library overlays ... do not move focus", lo que ya no es cierto: hoy hay dos gestores de foco sobre los mismos 111 overlays.

**Los 3 desvíos principales** (detalle en la sección 3):

1. **`title` nativo como ayuda o información**: 86 usos en 51 archivos de 9 features más el shell. No aparece con teclado ni en pantallas táctiles; en los HUD de vidas, monedas y XP es la única explicación (`src/app/features/courses/ui/student-course-hud/student-course-hud.component.html:2`).
2. **Confirmaciones armadas a mano** en lugar de `GenericConfirmModal`: 58 `GenericModal` de confirmación en 8 features, con tamaño (`sm` 39, `md` 7, sin `size` 9, `lg` 2, `xl` 1), foco inicial, ubicación de botones y `tone` distintos.
3. **Cierre roto en 7 modales**: 4 de marketplace escuchan `(close)`, un output que `GenericModal` no tiene (solo `openChange` y `closed`, `2026-p4-fe-ui.d.ts:334-352`), y 3 de términos legales no escuchan nada. Al cerrar con X, Esc o fondo el modal se oculta pero el estado del padre queda abierto y no se puede volver a abrir (`src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:292`, `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:293`).

## 2. Matriz por funcionalidad

### Leyenda de columnas

- **Propósito**: confirmar, guard de cambios sin guardar, decisión bloqueante, formulario, detalle, aviso, ayuda, menú/panel.
- **Tamaño**: input `size` del componente. Sin `size`, `GenericModal` y `GenericDrawer` usan `md` (`2026-p4-fe-ui.mjs`, `size = input('md'` en ambas clases). Ancho real: modal `sm` 400px, `md` 560px, `lg` 760px, `xl` 960px; drawer `sm` 380px, `md` 520px, `lg` 720px, `xl` 1080px (estilos en `2026-p4-fe-ui.mjs:836` y en el componente de `:4991`).
- **Cierre**: `GenericModal` y `GenericDrawer` cierran con X, Esc (`document:keydown.escape`) y clic en el fondo mientras `dismissable` es `true`, su valor por defecto (`2026-p4-fe-ui.mjs:801-835`). "Bloqueados mientras procesa" = `[dismissable]="!algo()"`. "Solo botones" = `[dismissable]="false"`.
- **Foco**: "Kit + `OverlayFocusDirective`" = `useDialogFocus` del kit más la directiva de `core/a11y` (el chequeo `scripts/check-overlay-focus-coverage.mjs` confirma que los 111 hosts la importan). "Inicial" = `cdkFocusInitial` si el overlay lo marca; si no, el primer tabulable, que en un modal con `dismissable` es la X del encabezado.
- **Mobile**: el modal del kit no cambia de forma en pantallas angostas: queda centrado con `max-width: calc(100vw - 32px)` y `max-height: calc(100vh - 48px)`. El drawer usa `width: min(<tamaño>, 100vw)`, así que en un teléfono ocupa toda la pantalla. El tooltip no se abre por hover en táctil (`2026-p4-fe-ui.d.ts:1983`), solo por foco. El `title` nativo no aparece ni en táctil ni con teclado.
- **Desvío del estándar**: respecto de la sección 4.

### 2.1 Acceso público y autenticación (`auth`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Cuenta pendiente | Confirmar (cerrar sesión) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal`; `title` estático en el host | `src/app/features/auth/pages/account-pending-page/account-pending-page.component.html:90` |
| Términos (aceptación e historial) | Información densa | GenericDisclosure (3) | n/a | Encabezado (Enter/Espacio) | Nativo de `<details>` | Igual | Ninguno | `src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html`, `src/app/features/auth/ui/terms-history/terms-history.component.html` |

### 2.4 Cursos y comisiones (`courses`, `course-calibration`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Calibración > corrida | Guard de cambios sin guardar | GenericModal | md (por defecto) | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 560px con tope 100vw-32px | Debería ser `GenericConfirmModal`; sin `size` | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:183` |
| Calibración > golden set | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/course-calibration/pages/course-calibration-page/golden-set-versions-tab/golden-set-versions-tab.component.html:140` |
| Editor de golden set | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:186` |
| Editor de pack de rúbricas | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:260` |
| Calibración > publicar | Confirmar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/course-calibration/ui/editors/publish-confirm/publish-confirm.component.html:1` |
| Calibración > importar | Formulario (importación) | GenericModal | xl | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 960px con tope 100vw-32px | Formulario en modal `xl` | `src/app/features/course-calibration/ui/golden-set-import-modal/golden-set-import-modal.component.html:1` |
| Calibración > revisar puntaje | Formulario | GenericModal | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 760px con tope 100vw-32px | Formulario en modal | `src/app/features/course-calibration/ui/score-review-modal/score-review-modal.component.html:1` |
| Asistencia > ajustes | Confirmar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Botones sin `footer`; atributo muerto `appOverlayFocus` | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:226` |
| Asistencia > ajustes | Confirmar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Igual que la anterior | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:245` |
| Asistencia > iniciar | Decisión bloqueante | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Botones sin `footer`; atributo muerto `appOverlayFocus` | `src/app/features/courses/pages/attendance/attendance-start-page/attendance-start-page.component.ts:116` |
| Comisión > grupos | Confirmar destructivo | GenericModal | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:267` |
| Comisión > invitaciones | Confirmar (enviar) | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | `tone="cyan"` legacy; `md` para una pregunta | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:223` |
| Comisión > participantes | Confirmar con motivo (dar de baja) | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | `tone="red"` legacy | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:210` |
| Comisión > ajustes | Confirmar (activar) | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:425` |
| Comisión > ajustes | Confirmar destructivo | GenericModal | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:462` |
| Comisión > ajustes (archivar) | Confirmar con nombre tipeado | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | `tone` deprecado | `src/app/features/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:81` |
| Comisión > grupos | Formulario | GenericDrawer | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 380px, 100vw en angosto | Drawer deprecado | `src/app/features/courses/ui/cohort-group-create-modal/cohort-group-create-modal.component.ts:24` |
| Comisión > parámetros | Formulario | GenericDrawer | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado | `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:145` |
| Cursos > curso base | Formulario | GenericDrawer | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado; sin `footer` | `src/app/features/courses/ui/course-base-form-modal/course-base-form-modal.component.ts:40` |
| Cursos > comisión | Formulario largo (34 campos) | GenericDrawer | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer de 953 líneas: debería ser página ruteada; 3 listbox propios (`:162`, `:388`, `:574`) | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:80` |
| Comisión > importar CSV | Aviso de resultado | GenericModal | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 760px con tope 100vw-32px | Resultado en modal | `src/app/features/courses/ui/csv-import-summary/csv-import-summary.component.ts:44` |
| Comisión > inscripciones | Confirmar con motivo | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Botones sin `footer` | `src/app/features/courses/ui/enrollment-decision-modal/enrollment-decision-modal.component.ts:38` |
| Cursos > código de invitación | Formulario corto | GenericModal | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Formulario en modal; botones sin `footer` | `src/app/features/courses/ui/invitation-code-modal/invitation-code-modal.component.ts:53` |
| Cursos > asignar docente | Formulario | GenericDrawer | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado; sin `footer` | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:61` |
| Comisión > subir padrón | Subida de archivo | GenericModal | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 760px con tope 100vw-32px | Dropzone propia (`:156-165`): duplica `GenericFileModal` | `src/app/features/courses/ui/roster-upload-modal/roster-upload-modal.component.ts:69` |
| Comisión > secciones | Confirmar destructivo | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Debería ser `GenericConfirmModal`; `md` | `src/app/features/courses/ui/section-delete-confirm-modal/section-delete-confirm-modal.component.ts:21` |
| Comisión > secciones | Formulario | GenericDrawer | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado; sin `footer` | `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:62` |
| Comisión > recursos | Subida de archivo | GenericModal | md (por defecto) | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | `GenericModal` + `GenericImportButton`: duplica `GenericFileModal`; sin `size` | `src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:108` |
| Comisión > participantes (rol y grupo) | Menú de fila | Menú propio (`role="menu"`, `position: fixed`) | n/a | Esc (`cohort-participants-table.component.ts:49`), clic en capa propia | Sin foco al abrir ni retorno | Posición calculada con `[ngStyle]` | Duplica `GenericDropdown`; el de grupos es multiselección (sección 5) | `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:136`, `src/app/features/courses/ui/participant-groups-menu/participant-groups-menu.component.html:1` |
| Comisión > general (sección) | Información densa | `<details>` nativo | n/a | Clic en `summary` | Nativo | Igual | Duplica `GenericDisclosure` | `src/app/features/courses/pages/cohort-general-page/general-section-card.component.html:89` |
| Comisión > ajustes de sección | Información densa | `<details>` nativo (2) | n/a | Clic en `summary` | Nativo | Igual | Duplica `GenericDisclosure` | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:121`, `:161` |
| Calibración y detalle de sección | Información densa | GenericDisclosure (10) | n/a | Encabezado | Nativo de `<details>` | Igual | Ninguno | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html` (3), `skill-catalog-page`, `shadow-runs-page`, `rubric-pack-editor-page`, `rubric-editor-page`, `presets-page`, `calibration-runs-tab`, `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts` |

### 2.5 Desafíos e intentos (`challenges`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Desafío > eliminar | Confirmar destructivo | GenericModal | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal`; sin `cdkFocusInitial` | `src/app/features/challenges/components/challenge-delete-modal/challenge-delete-modal.component.html:1` |
| Crear desafío | Confirmar (restablecer) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:300` |
| Crear desafío | Guard de cambios sin guardar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:319` |
| Detalle de desafío | Confirmar (restablecer) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:311` |
| Detalle de desafío | Guard de cambios sin guardar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:331` |
| Biblioteca de desafíos | Detalle (vista previa) | GenericDrawer | md (por defecto) | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado; sin `size` | `src/app/features/challenges/pages/challenge-library-page/challenge-library-page.component.html:181` |
| Mis desafíos | Detalle (vista previa e historial) | GenericDrawer | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:236` |
| Mercado de desafíos | Detalle (vista previa) | GenericDrawer | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado | `src/app/features/challenges/pages/challenge-marketplace-page/challenge-marketplace-page.component.html:277` |
| Seguimiento de entregas | Confirmar con motivo (anular) | GenericModal | md (por defecto) | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Sin `size`; botones sin `footer` | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:190` |
| Seguimiento de entregas | Ayuda (id técnico) | GenericTooltip + `title` nativo en el mismo elemento | n/a | Esc, salir del hover/foco | Sobre el `span` | Solo foco en táctil | Doble tooltip: `GenericTooltip` en `:112` y `[attr.title]` en `:113`; muestra ids crudos | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:30`, `:112` |
| Intento práctico | Detalle (diff) | GenericDrawer | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado | `src/app/features/challenges/practical-challenges/pages/attempt-workspace-page/attempt-workspace-page.component.ts:300` |
| Intento práctico | Decisión bloqueante | GenericModal | md (por defecto) | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Sin `size` | `src/app/features/challenges/practical-challenges/pages/attempt-workspace-page/attempt-workspace-page.component.ts:314` |
| Intento práctico | Decisión bloqueante (conflicto de borrador) | GenericModal | xl | Solo botones | Kit + `OverlayFocusDirective`; inicial: primer botón | Centrado, 960px con tope 100vw-32px | Permitido (§1.1); `xl` para una decisión | `src/app/features/challenges/practical-challenges/ui/draft-conflict-dialog/draft-conflict-dialog.component.ts:36` |
| Intento práctico | Confirmar (entregar) | GenericModal | md (por defecto) | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Sin `size` | `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:124` |
| Sokoban | Confirmar destructivo (reiniciar) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | `tone` deprecado | `src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.html:67` |
| Sokoban | Decisión bloqueante (pregunta del juego) | GenericModal | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 760px con tope 100vw-32px | `tone` deprecado | `src/app/features/challenges/practical-challenges/ui/sokoban-gate-dialog/sokoban-gate-dialog.component.html:1` |
| Autoría de plantilla | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | `tone` deprecado | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:427` |
| Autoría de plantilla | Guard de cambios sin guardar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:456` |
| Autoría de plantilla | Menú contextual | Menú propio (`role="menu"`, `position: fixed`) | n/a | Esc y clic afuera (`authoring-context-menu.component.ts:20-21`) | Propio | Sin cambio | El kit no tiene menú contextual (sección 5) | `src/app/features/challenges/practical-challenges/ui/authoring-context-menu/authoring-context-menu.component.ts:25`, host en `template-authoring-v2-page.component.ts:417` |
| Autoría de rúbrica | Formulario | GenericModal | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 760px con tope 100vw-32px | Formulario en modal | `src/app/features/challenges/practical-challenges/ui/rubric-style-dialog/rubric-style-dialog.component.html:1` |
| Evidencia > línea de tiempo | Detalle | Panel lateral propio (`role="region"`, `position: fixed`) | n/a | X y Esc (`:533`) | Devuelve el foco a la fila (`:1420-1426`) | Sin regla propia | No modal; el kit no tiene panel lateral no modal (sección 5) | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:529` |
| Evidencia > línea de tiempo | Filtros | GenericPopover (2) | 288px | Esc, clic afuera, foco afuera | Kit (vuelve al disparador) | Tope por viewport (`2026-p4-fe-ui.d.ts:2077`) | Ninguno | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:362`, `:396` |
| Evidencia > resumen | Detalle (anclas y revisión) | GenericPopover (2) | 340px y 420px | Esc, clic afuera, foco afuera | Kit | Tope por viewport | Detalle en popover; aceptable si es corto | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-summary-header/evidence-summary-header.component.ts:38`, `:57` |
| Evidencia > catálogo y detalle | Ayuda | `app-evidence-event-help` (GenericPopover, 4 usos) | 360px | Esc, clic afuera, foco afuera | Kit | Tope por viewport | Segundo componente de ayuda en popover además de `app-help-hint` | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-event-help/evidence-event-help.component.ts:14` |
| Componer quiz | Selector (banco de preguntas) | GenericDrawer | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:186` |
| Componer quiz | Formulario (editor de pregunta) | GenericModal | xl | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 960px con tope 100vw-32px; la feature lo lleva a `min(1280px, 94vw)` | Formulario en modal; `::ng-deep .panel.size-xl` en `compose-quiz-page.component.css:210` | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:223` |
| Componer quiz | Guard de cambios sin guardar | GenericModal | md (por defecto) | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Debería ser `GenericConfirmModal`; sin `size` | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:299` |
| Componer quiz | Ayuda | GenericTooltip | n/a | Esc, salir | Sobre el disparador | Solo foco en táctil | Ninguno | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-score-footer.component.html:20` |
| Corrección manual | Detalle (historial) | GenericDrawer | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado | `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:314` |
| Editor de pregunta | Confirmar destructivo | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Debería ser `GenericConfirmModal`; `md` para una pregunta | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:98` |
| Intento teórico | Decisión bloqueante (modo) | GenericModal | lg | Solo botones | Kit + `OverlayFocusDirective`; inicial: primer botón | Centrado, 760px con tope 100vw-32px | Se abre al cargar la página (`attempt-page.component.ts:537`), contra §1.2 | `src/app/features/challenges/theoretical-challenges/ui/mode-choice-dialog/mode-choice-dialog.component.ts:27` |
| Intento teórico | Confirmar (entregar) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/challenges/theoretical-challenges/ui/attempt-delivery/submit-confirm-dialog.component.ts:17` |
| Intento teórico | Aviso de resultado | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Aviso en modal (skill §1 fila 4) | `src/app/features/challenges/theoretical-challenges/ui/attempt-delivery/attempt-result-dialog.component.ts:47` |
| Intento teórico | Aviso de resultado | GenericModal | sm | Solo botones | Kit + `OverlayFocusDirective`; inicial: primer botón | Centrado, 400px con tope 100vw-32px | Aviso en modal no descartable | `src/app/features/challenges/theoretical-challenges/ui/attempt-delivery/submit-sent-dialog.component.ts:21` |
| Intento teórico | Ayuda | GenericTooltip | n/a | Esc, salir | Sobre el disparador | Solo foco en táctil | Ninguno | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:268` |
| Intento teórico (arcade) | Diálogo de juego (pregunta, máquina, salida) | Diálogo propio (`role="dialog"`/`alertdialog`, `cdkTrapFocus`) x3 | n/a | Esc propio | `cdkTrapFocus`; vuelve a la escena (`arcade-walkway.component.ts:1950-1980`) | Propio | Justificado por la escena; falta en el kit (sección 5) | `src/app/features/challenges/theoretical-challenges/ui/arcade-walkway/arcade-walkway.component.html:409`, `:444`, `:521` |
| Creador de rosco | Formulario largo | GenericModal | xl | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 960px con tope 100vw-32px | Formulario de 218 líneas en modal; botones sin `footer` | `src/app/features/challenges/theoretical-challenges/ui/rosco-creator/rosco-creator.component.html:2` |
| Crear desafío, detalle y ajustes | Ayuda de campo | `app-field-help` (GenericTooltip + glifo propio, 26 usos) | n/a | Esc, salir | Botón propio con `aria-label` | Solo foco en táctil | Glifo propio (`ui-kit#102`); convive con `app-help-hint` en la misma pantalla de creación | `src/app/features/challenges/ui/field-help/field-help.component.html:1` |
| Crear desafío, listas, mercado, intentos | Ayuda de concepto | `app-help-hint` (GenericPopover) | 360px | Solo X propia o Esc (`closeOnOutsideClick` y `closeOnFocusOut` en `false`) | Kit | Tope por viewport | Ninguno (estándar) | `src/app/core/ui/help-hint/help-hint.component.html:1` |
| Historial de desafío | Ayuda (autor) | GenericTooltip | n/a | Esc, salir | Sobre el disparador | Solo foco en táctil | Ninguno | `src/app/features/challenges/ui/challenge-history-table/challenge-history-table.component.ts:51` |
| Desafíos (configuración, panel lateral, revisión, evidencia) | Información densa | GenericDisclosure (19) | n/a | Encabezado | Nativo de `<details>` | Igual | Ninguno | `src/app/features/challenges/ui/challenge-settings-form/challenge-settings-form.component.html` (6), `launch-help` (3), `launch-flow` (2), `evidence-telemetry` (2), y 6 archivos con 1 |

### 2.6 Economía y marketplace (`accounting`, `marketplace`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Metas del curso | Confirmar destructivo | GenericModal | md (por defecto) | X, Esc, fondo (estado del padre no se limpia) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | `(close)` no existe en el kit y `slot="footer"` no proyecta en el pie | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:292` |
| Metas del curso | Confirmar destructivo | GenericModal | md (por defecto) | X, Esc, fondo (estado del padre no se limpia) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Igual que la anterior | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:315` |
| Detalle de meta | Confirmar destructivo | GenericModal | md (por defecto) | X, Esc, fondo (estado del padre no se limpia) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Igual que la anterior | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:317` |
| Detalle de meta | Confirmar destructivo | GenericModal | md (por defecto) | X, Esc, fondo (estado del padre no se limpia) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Igual que la anterior | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:340` |
| Pedidos | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/marketplace/ui/cancel-order/cancel-order.component.ts:42` |
| Oferta > ícono | Selector | GenericModal | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Selector en modal: corresponde `GenericPopover` | `src/app/features/marketplace/ui/item-icon-picker/item-icon-picker.component.ts:56` |
| Tienda > oferta | Detalle | GenericModal | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Detalle en modal | `src/app/features/marketplace/ui/offer-detail-modal/offer-detail-modal.component.ts:49` |
| Ofertas > estado | Confirmar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` (el comentario de `:138-140` ya documenta la fuga de `title`) | `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:97` |
| Mercado del curso | Ayuda (billetera) | GenericTooltip | n/a | Esc, salir | Sobre el disparador | Solo foco en táctil | Ninguno | `src/app/features/marketplace/ui/course-market-header/course-market-header.component.ts:66` |
| Economía (4 paneles) | Ayuda de concepto | `app-help-hint` (4 archivos) | 360px | X o Esc | Kit | Tope por viewport | Ninguno: implementación de referencia de `help-hint/SKILL.md` | `src/app/features/accounting/ui/economy-stats/economy-stats.component.ts`, `wallet-movements`, `wallet-inventory-panel`, `economy-inventory` |

### 2.7 Roadmap, mundos y gamificación (`roadmap`, `harbor`, `ranking`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ranking | Detalle | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:298` |
| Roadmap > nodos de sección | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.html:219` |
| Roadmap > editor de entidad | Formulario largo | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado de 343 líneas; listbox propio (`:197`) | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:1` |
| Roadmap > material | Visor de material | GenericDrawer | xl | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 1080px, 100vw en angosto | Drawer deprecado `xl` | `src/app/features/roadmap/ui/material-access/material-access.component.ts:175` |
| Roadmap > crear nodo | Wizard | GenericDrawer | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Wizard en drawer: corresponde página con `GenericStepper` | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:155` |
| Roadmap > reglas | Wizard | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Wizard en drawer | `src/app/features/roadmap/ui/rules-wizard/rules-wizard.component.ts:95` |
| Mundo hex | Ayuda (controles) | GenericPopover | 280px | Esc, clic afuera, foco afuera | Kit | Tope por viewport | Ayuda con popover directo en vez de `app-help-hint` | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:86` |
| Mundo (NPC) | Diálogo de juego | Diálogo propio (`role="dialog"`, `aria-modal`, `cdkTrapFocus`) | n/a | Esc lo maneja la página | Entra, queda atrapado y vuelve (`:248-251`) | Regla `@media (width >= 48rem)` propia | Justificado: "GenericModal is always centred and blurs the scene" (`:51-53`) | `src/app/features/roadmap/ui/npc-dialogue/npc-dialogue.component.ts:67` |
| Mundo (tienda) | Diálogo de juego | Diálogo propio (`role="dialog"`, `aria-modal`, `cdkTrapFocus`) | n/a | Salida y Esc propios | Guarda y devuelve el foco (`:336-343`, `:406`) | Regla `@media (min-width: 640px)` | Igual que el anterior | `src/app/features/roadmap/ui/shop-interior/shop-interior.component.ts:42` |
| Mundo (islas) | Detalle al pasar el mouse | Tarjeta flotante propia (`position: fixed`) x2 | n/a | Salir del hover | Sin gestión | Regla `@media (min-width: 640px)` en la de muelle | Sin equivalente con teclado; candidata a `GenericPopover` | `src/app/features/roadmap/ui/island-card/island-hover-card.component.ts:64`, `src/app/features/roadmap/ui/island-card/island-dock-card.component.ts:97` |
| Roadmap (shell) | Bloqueo en pantallas chicas | Capa propia `position: fixed` con `role="alert"` | Pantalla completa | No se cierra | n/a | Tapa todo el roadmap si no es escritorio | Aviso bloqueante propio; corresponde `GenericEmptyState`/`GenericCallout` en la página | `src/app/features/roadmap/pages/roadmap-shell/roadmap-shell.component.html:5` |
| Ranking | Información densa | GenericDisclosure | n/a | Encabezado | Nativo | Igual | Ninguno | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html` |

### 2.8 Social, tutor IA y encuestas (`notifications`, `chat`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chat > resolver apelación | Formulario | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Formulario en modal | `src/app/features/chat/ui/appeal-resolution-modal/appeal-resolution-modal.component.ts:27` |
| Chat > apelar mensaje | Formulario | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Formulario en modal; `tone="cyan"` legacy | `src/app/features/chat/ui/chat-message-appeal-modal/chat-message-appeal-modal.component.ts:39` |
| Notificaciones (campana) | Panel anclado | Panel propio (`role="dialog"` sin `aria-modal`, capa de fondo propia) | `min(26rem, 90vw)` | Esc (devuelve el foco a la campana, `notification-bell.component.ts:123-129`) y clic en la capa | Sin foco al abrir | `max-height: min(32rem, 80vh)` | Duplica `GenericPopover`, que el mismo topbar ya usa para el chat | `src/app/features/notifications/ui/notification-bell/notification-bell.component.html:26` |

### 2.9 Perfil (`profile`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sesiones activas | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal`; sin `cdkFocusInitial` | `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html:110` |
| Perfil | Confirmar (cerrar sesión) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/profile/pages/profile-page/profile-page.component.html:478` |
| Perfil | Confirmar destructivo (revocar términos) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/profile/pages/profile-page/profile-page.component.html:494` |
| Perfil > contraseña | Formulario | GenericDrawer | md (por defecto) | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado; sin `size` | `src/app/features/profile/pages/profile-page/profile-page.component.html:514` |
| Solicitud de whitelist | Aviso de resultado | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Aviso en modal: corresponde `GenericCallout`/toast | `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.html:39` |
| Perfil > banner | Herramienta (recorte) | GenericDrawer | xl | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 1080px, 100vw en angosto | Drawer deprecado `xl` | `src/app/features/profile/ui/banner-crop-dialog/banner-crop-dialog.component.ts:61` |
| Perfil > Google | Confirmar (reemplazar) | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/profile/ui/google-account-card/google-account-card.component.html:50` |
| Perfil > Google | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/profile/ui/google-account-card/google-account-card.component.html:67` |
| Perfil > proveedores | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal`; `title` estático en el host | `src/app/features/profile/ui/linked-providers/linked-providers.component.html:50` |
| Perfil > email secundario | Formulario corto | GenericDrawer | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 380px, 100vw en angosto | Drawer deprecado | `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:49` |
| Perfil > email secundario | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:93` |
| Perfil > email secundario | Aviso | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Aviso en modal | `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:110` |
| Perfil > 2FA | Formulario (alta de TOTP) | GenericDrawer | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 380px, 100vw en angosto | Drawer deprecado | `src/app/features/profile/ui/totp-card/totp-card.component.html:48` |
| Perfil > 2FA | Confirmar destructivo con código | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Válido como `GenericModal sm` (pide un dato) | `src/app/features/profile/ui/totp-card/totp-card.component.html:167` |
| Perfil (cursos, historial de accesos) | Información densa | GenericDisclosure (2) | n/a | Encabezado | Nativo | Igual | Ninguno | `src/app/features/profile/ui/profile-courses-panel/profile-courses-panel.component.ts`, `src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts` |

### 2.10 Backoffice y gobierno de IA (`admin`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Usuarios > eliminar | Confirmar destructivo con código | GenericModal | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Válido como `GenericModal sm` (pide un código); `tone` deprecado | `src/app/features/admin/pages/user-delete-dialog/user-delete-dialog.component.html:1` |
| Whitelist | Confirmar con motivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | `title` estático en el host (tooltip nativo); sin `cdkFocusInitial` | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:374` |
| Whitelist | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal`; `title` estático en el host | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:401` |
| Disparadores | Formulario | Modal propio (`role="dialog"`, `aria-modal`, `position: fixed`) | `min(90%, 540px)` | X, Esc (`:551`), fondo | Trampa propia (`:575`), foco inicial con `setTimeout` (`:538-543`), retorno desde la página (`trigger-catalog-page.component.ts:369`) | `width: 90%` | Duplica `GenericModal`; formulario en modal | `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:62`, host en `trigger-catalog-page.component.ts:235`, `:243` |
| Disparadores | Confirmar con motivo | Modal propio (`role="dialog"`, `aria-modal`) | `min(90%, 480px)` | X, Esc (`:430`), fondo | Trampa propia (`:442`) | `width: 90%` | Duplica `GenericModal`/`GenericConfirmModal` | `src/app/features/admin/ui/trigger-status-dialog/trigger-status-dialog.component.ts:46`, host en `trigger-catalog-page.component.ts:253` |
| Parámetros > editar | Formulario | GenericDrawer | lg | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado; sin `footer`; reabre el drawer a mano por falta de `beforeClose` (`:421`) | `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component.ts:78` |
| Parámetros > editar | Confirmar dentro del drawer | `alertdialog` inline propio con `GenericCallout` | n/a | Botones | Foco al botón seguro (`:113`) | `@media (max-width: 32rem)` | Buena práctica (inline, sin apilar modales); falta `aria-modal`, correcto por ser inline | `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-confirm-dialog/parameter-confirm-dialog.component.ts:34` |
| Parámetros > historial | Detalle | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado | `src/app/features/admin/slices/04-parameter-history/ui/parameter-history-panel/parameter-history-panel.component.ts:31` |
| Parámetros > historial | Ayuda (autor) | GenericTooltip | n/a | Esc, salir | Sobre el disparador | Solo foco en táctil | Ninguno | `src/app/features/admin/slices/04-parameter-history/ui/parameter-history-list/parameter-history-list.component.html:22` |
| Monitor de ingesta | Ayuda (estado y detalle técnico) | GenericTooltip (3) | n/a | Esc, salir | Sobre el disparador | Solo foco en táctil | Ninguno | `src/app/features/admin/slices/06-ingestion-monitor/ui/freshness-header-badge/freshness-header-badge.component.ts:115`, `ingestion-events-table.component.ts:63`, `source-health-badge.component.ts:101` |
| Proveedores LLM | Formulario | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado (es el patrón que pide `AGENTS.md:92`) | `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:1` |
| Proveedores LLM | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal`; botones sin `footer` | `src/app/features/admin/slices/09-llm-providers/ui/llm-remove-provider-modal/llm-remove-provider-modal.component.html:1` |
| Modelos LLM | Formulario | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado | `src/app/features/admin/slices/10-llm-models/ui/llm-course-setup-drawer/llm-course-setup-drawer.component.html:1` |
| Auditoría | Filtro desplegable | Listbox propio | n/a | Esc, clic afuera | Sin foco al abrir | Sin regla | Ver auditoría de formularios | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:50` |
| Corridas de calibración | Detalle de fila | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado; el kit propone `GenericTableRowDetail` | `src/app/features/admin/slices/13-golden-set-runs/pages/golden-set-runs-page/golden-set-runs-page.component.html:80` |
| Alertas | Confirmar destructivo | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal`; `title` estático en el host | `src/app/features/admin/slices/14-alerts/pages/alerts-page/alerts-page.component.html:78` |
| Alertas > notificar | Formulario | GenericModal | md | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Formulario en modal (skill §1); `title` estático en el host | `src/app/features/admin/slices/14-alerts/ui/alert-notify-modal/alert-notify-modal.component.html:1` |
| Alertas > umbral | Formulario | GenericDrawer | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 380px, 100vw en angosto | Drawer deprecado | `src/app/features/admin/slices/14-alerts/ui/alert-threshold-modal/alert-threshold-modal.component.html:5` |
| Reportes > guardar plantilla | Formulario corto | GenericDrawer | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 380px, 100vw en angosto | Drawer deprecado; `title` estático en el host | `src/app/features/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:216` |
| Panel docente > aviso | Formulario | GenericModal | md (por defecto) | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Formulario en modal; sin `size` | `src/app/features/admin/slices/16-teacher-panel/ui/manual-notice-modal/manual-notice-modal.component.html:1` |
| Panel docente > alumno | Detalle de fila | GenericDrawer | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 720px, 100vw en angosto | Drawer deprecado | `src/app/features/admin/slices/16-teacher-panel/ui/student-detail/student-detail.component.html:1` |
| Consumo IA > fondos | Formulario | GenericDrawer | md | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 520px, 100vw en angosto | Drawer deprecado | `src/app/features/admin/slices/17-ai-consumption/ui/provider-funds-drawer/provider-funds-drawer.component.ts:52` |
| Consumo IA > presupuesto | Formulario | GenericDrawer | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Panel derecho 380px, 100vw en angosto | Drawer deprecado | `src/app/features/admin/slices/17-ai-consumption/ui/set-course-budget-drawer/set-course-budget-drawer.component.ts:51` |
| Términos legales | Formulario (programar) | GenericModal | md | X, Esc, fondo (estado del padre no se limpia) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 560px con tope 100vw-32px | Sin `(closed)`: X/Esc/fondo cierran el kit pero `schedulingId` queda seteado | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:203` |
| Términos legales | Confirmar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:261` |
| Términos legales | Confirmar destructivo | GenericModal | sm | X, Esc, fondo (estado del padre no se limpia) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Sin `(closed)`: `deleteCandidate` queda seteado al cerrar con X/Esc | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:293` |
| Términos legales | Confirmar destructivo | GenericModal | sm | X, Esc, fondo (estado del padre no se limpia) | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 400px con tope 100vw-32px | Sin `(closed)`: igual que la anterior | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:310` |
| Términos legales | Detalle (lectura) | GenericModal | lg | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: primer tabulable (X) | Centrado, 760px con tope 100vw-32px | Detalle en modal (skill §1) | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:341` |
| Ajustes del sistema | Confirmar | GenericDrawer | sm | X, Esc, fondo (bloqueados mientras procesa) | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Panel derecho 380px, 100vw en angosto | Confirmación dentro de un drawer (único caso) | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:35` |
| Ajustes del sistema | Guard de cambios sin guardar | GenericModal | sm | X, Esc, fondo | Kit + `OverlayFocusDirective`; inicial: `cdkFocusInitial` | Centrado, 400px con tope 100vw-32px | Debería ser `GenericConfirmModal` | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:91` |
| Catálogo de parámetros (valor crudo) | Información densa | `<details>` nativo | n/a | Clic en `summary` | Nativo | Igual | Duplica `GenericDisclosure` | `src/app/features/admin/slices/01-parameters-catalog/ui/parameter-value/parameter-value.component.html:26` |
| Backoffice (proveedores, corridas, términos) | Información densa | GenericDisclosure (4) | n/a | Encabezado | Nativo | Igual | Ninguno | `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-card/llm-provider-card.component.html`, `golden-set-runs-page.component.html`, `legal-terms-page.component.html` (2) |
| Backoffice (usuarios, cursos) | Selectores con búsqueda | Listbox propio (`multi-select-dropdown`, `searchable-select`) | n/a | Esc, clic afuera | Parcial | Sin regla | Ver auditoría de formularios | `src/app/features/admin/ui/multi-select-dropdown/multi-select-dropdown.component.html:10`, `src/app/features/admin/ui/searchable-select/searchable-select.component.ts:82` |

### 2.11 Shell de la aplicación (`core/layout`)

| Pantalla | Propósito | Componente | Tamaño | Cierre | Foco | Mobile | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Topbar > chat | Panel anclado | GenericPopover | 384px | Esc, clic afuera, foco afuera | Kit (vuelve al disparador) | Tope por viewport | Ninguno (referencia para la campana) | `src/app/core/layout/topbar/topbar.component.html:6` |
| Topbar > cuenta | Menú de cuenta | Menú propio (`button` + `div.menu`) | n/a | Esc con retorno de foco y clic afuera (`topbar.component.ts:66-67`, `:167-175`) | Sin foco al abrir | Sin cambio propio | Duplica `GenericAccountMenu` (`2026-p4-fe-ui.d.ts:2386`) | `src/app/core/layout/topbar/topbar.component.html:46`, `:76` |
| Topbar > notificaciones | Panel anclado | `app-notification-bell` (panel propio) | `min(26rem, 90vw)` | Esc y capa propia | Sin foco al abrir | `max-height: min(32rem, 80vh)` | Ver sección 2.8 | `src/app/core/layout/topbar/topbar.component.html:31` |
| Barra inferior > Más | Menú de navegación secundaria | Panel propio (`nav#bottom-nav-more`) | n/a | Solo el mismo botón o elegir un enlace | Sin gestión | Solo existe en `width <= 820px` | Sin Esc ni clic afuera (`bottom-nav.component.ts:31-60`) | `src/app/core/layout/bottom-nav/bottom-nav.component.ts:45` |
| Layout principal | Ayuda (redimensionar panel) | `title` nativo | n/a | n/a | n/a | No aparece en táctil | `title` como ayuda | `src/app/core/layout/main-layout/main-layout.component.ts:79` |

### 2.12 `title` nativo (86 usos en 51 archivos)

`title` no es accesible con teclado, no aparece en pantallas táctiles y el lector de pantalla lo lee de forma irregular (`accessibility/SKILL.md:90`: "Tooltips never hold essential info; they appear on focus as well as hover"). Por elemento: `button` 30, `div` 16, `span` 13, `p` 6, `a` 6, `td` 4, `time` 3, `input` 2, `h3` 2, `h2` 1, `li` 1, `dt` 1, `iframe` 1. Por área: challenges 29, courses 18, admin 16, harbor 8, roadmap 7, marketplace 3, profile 2, chat 1, notifications 1, core/layout 1. El `title` del `iframe` (`src/app/features/roadmap/ui/material-access/material-access.component.ts:185`) es su nombre accesible y se queda.

Tres usos distintos, con estándar distinto:

- **Etiqueta de un botón de ícono** (los 30 `button`, p. ej. `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:239-272`): `GenericIconButton`/`genericButton iconOnly` con `aria-label` más `GenericTooltip` con el mismo texto.
- **Información que solo vive en el `title`** (HUD de vidas, monedas, XP y mochila en `cohort-student-panel`, `student-course-hud`, `harbor-course-card`; leyenda de la línea de tiempo de evidencia): `GenericTooltip` sobre un disparador enfocable, o texto visible.
- **Texto truncado** (emails, nombres, ids en tablas): mostrar el texto completo en el detalle o `GenericTooltip` sobre un elemento enfocable.

| Archivo | Usos | Elementos | Líneas |
| --- | --- | --- | --- |
| `src/app/core/layout/main-layout/main-layout.component.ts` | 1 | div | 79 |
| `src/app/features/admin/pages/users-list-page/users-list-page.component.html` | 1 | span | 184 |
| `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html` | 4 | td | 127, 129, 245, 330 |
| `src/app/features/admin/slices/01-parameters-catalog/pages/parameter-catalog-page/parameter-catalog-page.component.html` | 1 | p | 61 |
| `src/app/features/admin/slices/01-parameters-catalog/ui/parameter-value/parameter-value.component.html` | 1 | dt | 15 |
| `src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-events-table/ingestion-events-table.component.ts` | 1 | span | 74 |
| `src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-summary-panel/ingestion-summary-panel.component.ts` | 2 | time, span | 95, 131 |
| `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-table/admin-audit-table.component.ts` | 2 | span, button | 88, 90 |
| `src/app/features/admin/slices/17-ai-consumption/ui/course-pools/course-pools.component.ts` | 1 | p | 32 |
| `src/app/features/admin/slices/17-ai-consumption/ui/set-course-budget-drawer/set-course-budget-drawer.component.ts` | 1 | p | 67 |
| `src/app/features/admin/slices/17-ai-consumption/ui/users-table/users-table.component.ts` | 1 | div | 44 |
| `src/app/features/admin/ui/searchable-select/searchable-select.component.ts` | 1 | div | 46 |
| `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html` | 1 | span | 113 |
| `src/app/features/challenges/practical-challenges/evidence/ui/confidence-label/confidence-label.component.ts` | 1 | span | 37 |
| `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts` | 4 | li, span, button | 168, 289, 299, 321 |
| `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline-chart/evidence-timeline-chart.component.ts` | 3 | span, button | 71, 81, 105 |
| `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts` | 4 | button | 239, 250, 261, 272 |
| `src/app/features/challenges/practical-challenges/ui/authoring-open-files/authoring-open-files.component.ts` | 3 | button | 17, 33, 50 |
| `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts` | 2 | button, span | 88, 97 |
| `src/app/features/challenges/practical-challenges/ui/template-file-editor/template-file-editor.component.ts` | 2 | button, span | 91, 100 |
| `src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts` | 1 | button | 49 |
| `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html` | 1 | button | 117 |
| `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html` | 1 | a | 4 |
| `src/app/features/challenges/theoretical-challenges/ui/arcade-walkway/arcade-hud.component.html` | 1 | button | 3 |
| `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-choice-editor.component.html` | 1 | button | 65 |
| `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-cloze-editor.component.html` | 1 | button | 76 |
| `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html` | 1 | button | 326 |
| `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-ordering-editor.component.html` | 2 | button | 23, 32 |
| `src/app/features/chat/ui/channel-message-item/channel-message-item.component.ts` | 1 | span | 111 |
| `src/app/features/courses/pages/cohort-general-page/cohort-general-page.component.ts` | 1 | a | 137 |
| `src/app/features/courses/ui/cohort-color-picker/cohort-color-picker.component.html` | 1 | input | 87 |
| `src/app/features/courses/ui/cohort-student-panel/cohort-student-panel.component.html` | 5 | div, a | 3, 19, 28, 51, 52 |
| `src/app/features/courses/ui/course-team-avatars/course-team-avatars.component.html` | 1 | div | 1 |
| `src/app/features/courses/ui/course-team-chips/course-team-chips.component.html` | 1 | div | 7 |
| `src/app/features/courses/ui/participant-row-actions/participant-row-actions.component.html` | 3 | span, button | 3, 5, 40 |
| `src/app/features/courses/ui/student-course-card/student-course-card.component.html` | 1 | h2 | 101 |
| `src/app/features/courses/ui/student-course-hud/student-course-hud.component.html` | 5 | div, a | 2, 18, 27, 32, 46 |
| `src/app/features/harbor/ui/harbor-course-card/harbor-course-card.component.ts` | 4 | h3, div | 43, 83, 90, 98 |
| `src/app/features/harbor/ui/hud-category-rail/hud-category-rail.component.ts` | 1 | button | 24 |
| `src/app/features/harbor/ui/hud-option-carousel/hud-option-carousel.component.ts` | 2 | button | 23, 54 |
| `src/app/features/harbor/ui/hud-tray-head/hud-tray-head.component.ts` | 1 | button | 54 |
| `src/app/features/marketplace/ui/order-status/order-status.component.ts` | 1 | p | 38 |
| `src/app/features/marketplace/ui/shop-offer-card/shop-offer-card.component.ts` | 2 | h3, p | 57, 58 |
| `src/app/features/notifications/ui/notification-card/notification-card.component.ts` | 1 | time | 76 |
| `src/app/features/profile/pages/active-sessions-page/active-sessions-page.component.html` | 1 | time | 87 |
| `src/app/features/profile/ui/accent-picker/accent-picker.component.html` | 1 | input | 94 |
| `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html` | 1 | button | 59 |
| `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html` | 2 | a, span | 31, 47 |
| `src/app/features/roadmap/pages/worlds-page/worlds-page.component.ts` | 1 | a | 84 |
| `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html` | 1 | button | 275 |
| `src/app/features/roadmap/ui/material-access/material-access.component.ts` | 2 | p, iframe | 118, 185 |

Además, 7 overlays del kit reciben `title="..."` estático. Al ser un atributo estático, Angular lo deja también en el elemento host y el navegador muestra un tooltip nativo sobre todo el diálogo (lo documenta `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:138-140`): `whitelist-admin-page.component.html:374`, `:401`, `alerts-page.component.html:78`, `alert-notify-modal.component.html:1`, `report-config-form.component.html:216`, `account-pending-page.component.html:90`, `linked-providers.component.html:50`.

### 2.13 Menús del kit (`GenericDropdown`, 16 usos)

Todos usan el kit sin desvíos: Esc y Tab cierran y devuelven el foco al disparador (`2026-p4-fe-ui.d.ts:494`). Archivos: `parameter-catalog-page.component.html:15`, `llm-provider-card.component.html:68`, `admin-audit-export.component.ts:33`, `filter-menu.component.html:1` (admin); `cohort-general-page.component.ts:178`, `general-section-card.component.html:216`, `:263`, `general-subsection-card.component.ts:102`, `:128`, `cohort-section-detail-page.component.ts:181`, `:194`, `cohort-professor-header.component.html:16`, `section-settings-editor.component.ts:96` (courses); `catalog-page.component.ts:341`, `course-market-header.component.ts:54` (marketplace); `access-history-panel.component.ts:88`, `profile-students-panel.component.ts:117`, `profile-identity.component.ts:90` (profile); `hex-world-page.component.html:80` (roadmap). Son la referencia para migrar los menús propios de participantes y de la cuenta.

## 3. Desvíos ordenados por impacto

Impacto = cantidad de pantallas afectadas y si el usuario lo percibe.

| # | Desvío | Alcance | Lo ve el usuario | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | `title` nativo como ayuda, etiqueta o información | 86 usos, 51 archivos, 9 features y el shell | Sí: con teclado y en táctil la información no aparece; el HUD de vidas, monedas y XP no se explica | Sección 2.12; `src/app/features/courses/ui/student-course-hud/student-course-hud.component.html:2` |
| 2 | Confirmaciones armadas con `GenericModal` en lugar de `GenericConfirmModal` (0 usos) | 58 modales de confirmación en 8 features (auth, admin, challenges, course-calibration, courses, marketplace, profile, roadmap) | Sí: tamaños `sm`/`md`/sin `size`, foco inicial en la X en 31 de 44 confirmaciones destructivas, botones en el pie o en el cuerpo, fondo que cierra una decisión destructiva | Sección 2; `2026-p4-fe-ui.d.ts:354-405` |
| 3 | Cierre roto: `(close)` inexistente o sin `(closed)` con `[open]="true"` | 7 modales en 3 pantallas (metas del curso, detalle de meta, términos legales) | Sí: tras cerrar con X, Esc o fondo, el botón que lo abre no vuelve a abrirlo porque el estado del padre sigue en "abierto" | `course-goals-manage-page.component.ts:292`, `:315`; `goal-detail-manage-page.component.ts:317`, `:340`; `legal-terms-page.component.html:203`, `:293`, `:310` |
| 4 | Formularios, detalles, selectores y avisos dentro de `GenericModal` (skill §1: solo confirmaciones y decisiones bloqueantes) | 21 modales en 7 features: 14 formularios, 2 detalles, 5 avisos | Sí: tapan la página, el editor de pregunta necesita `::ng-deep` para crecer (`compose-quiz-page.component.css:210`) y el creador de rosco tiene 218 líneas | Filas "Formulario", "Detalle", "Aviso" de la sección 2 |
| 5 | `GenericDrawer` deprecado en 0.10.0 | 32 drawers en 6 features (admin 11, challenges 6, courses 6, profile 4, roadmap 4, ranking 1) | No hoy; sí cuando el kit lo quite. Además 3 son wizards o formularios largos que deberían ser páginas | `2026-p4-fe-ui.d.ts:2109-2114`; `course-cohort-form-modal.component.ts:80` (953 líneas) |
| 6 | Overlays propios que duplican el kit | 9 componentes: menú de cuenta, campana, modal y diálogo de disparadores, 2 menús de participantes, dropzone de padrón, subida de recursos, panel "Más" de la barra inferior | Sí: cada uno cierra y mueve el foco distinto; el panel "Más" no cierra con Esc ni con clic afuera; la campana no mueve el foco al abrir | Secciones 2.4, 2.8, 2.10, 2.11 |
| 7 | Ayuda resuelta de 6 formas, a veces en la misma pantalla | Crear desafío usa `app-field-help` (tooltip, glifo `?`) y `app-help-hint` (popover, glifo `i`); seguimiento de entregas pone `GenericTooltip` y `title` sobre el mismo `span` | Sí: dos íconos y dos comportamientos para "ayuda" | `challenge-create-page.component.html`; `submission-tracking-page.component.html:112-113` |
| 8 | Doble gestión de foco (kit + `OverlayFocusDirective`) y documentación desactualizada | 89 componentes importan la directiva; 3 atributos `appOverlayFocus` que no corresponden a ningún selector | Solo si los dos gestores compiten por el foco inicial | `overlay-focus.directive.ts:38`, `:48`, `:50`; `2026-p4-fe-ui.mjs:714-758`; `attendance-settings-page.component.ts:227`, `:246`; `attendance-start-page.component.ts:117` |
| 9 | `<details>` nativo en lugar de `GenericDisclosure` | 4 usos en 3 componentes (admin, courses) | Sí: estilo y anuncio distintos | `parameter-value.component.html:26`, `general-section-card.component.html:89`, `section-settings-editor.component.ts:121`, `:161` |
| 10 | `title` estático en el host de un overlay del kit | 7 overlays en 6 componentes | Sí: tooltip nativo flotando sobre el diálogo | Sección 2.12 (último párrafo) |
| 11 | Modal que se abre al cargar la página | 1 (elección de modo del intento teórico, no descartable) | Sí | `attempt-page.component.ts:537`; skill §1.2 "Never open on page load" |
| 12 | `tone` deprecado o legacy en `GenericModal` (`2026-p4-fe-ui.d.ts:338-339`: "No longer has any effect") | 8 modales: `danger` 5, `cyan` 2, `red` 1 | No (no tiene efecto) | Filas con "`tone`" en la sección 2 |

## 4. Propuesta de estándar

### 4.1 Qué overlay corresponde a cada propósito

| Propósito | Componente | Valores por defecto | Cuándo no |
| --- | --- | --- | --- |
| Confirmar una acción destructiva o irreversible; guard de cambios sin guardar | `GenericConfirmModal` | `destructive` cuando borra, revoca o descarta; `confirmLabel` = verbo ("Eliminar", "Salir sin guardar"); `cancelLabel` = "Cancelar" o "Seguir editando"; `message` con la consecuencia y si se puede deshacer | Si pide un dato (motivo, código, nombre tipeado) o espera al servidor con el botón deshabilitado: `GenericModal size="sm"` (ver 4.3) hasta que el kit sume `busy` (sección 5) |
| Decisión bloqueante (conflicto de borrador, elegir modo) | `GenericConfirmModal` si son dos opciones; `GenericModal size="md" [dismissable]="false"` si son más | Nunca al cargar la página: mostrar la decisión como contenido de la página | |
| Crear o editar una entidad | Página ruteada con `GenericBackLink`; `GenericEditView` (`2026-p4-fe-ui.d.ts:2165-2213`) si edita un registro de una lista | `dirty` enlazado al formulario: Cancelar pide confirmación sola | Formularios de 1 o 2 campos dentro de una página: inline (`GenericCard` o `GenericDisclosure`) |
| Detalle de una fila | `GenericTableRowDetail` (`2026-p4-fe-ui.d.ts:599`) | | Detalle con navegación propia: página ruteada |
| Wizard | Página con `GenericStepper` | | |
| Subir archivos | `GenericFileModal` (`2026-p4-fe-ui.d.ts:405`) | `accept`, `multiple`, `maxSizeMb` (10 por defecto); botones en `[footer]` | Un solo archivo dentro de un formulario: `GenericImportButton` inline |
| Pista corta (una línea) | `GenericTooltip` | `position="top"`; el disparador debe ser enfocable | Nunca información esencial (`accessibility/SKILL.md:90`) |
| Definir un concepto | `app-help-hint` (`src/app/core/ui/help-hint/`, sobre `GenericPopover`) | `closeOnOutsideClick` y `closeOnFocusOut` en `false` (ya configurado) | |
| Menú de acciones | `GenericDropdown` | `iconOnly` con `label` específico en filas y tarjetas | |
| Menú de cuenta | `GenericAccountMenu` (`2026-p4-fe-ui.d.ts:2386`) | `compact` en topbar | |
| Panel anclado (chat, notificaciones, filtros, selector de ícono) | `GenericPopover` | `placement="bottom"`, `alignment="end"` en el topbar | |
| Aviso o resultado | `GenericToast` (no crítico) o `GenericCallout` (persistente) | | Nunca un modal con "OK" |
| Información densa | `GenericDisclosure` | `title` + `summary`; el primer grupo abierto | |
| Foco | El que trae el kit (`useDialogFocus`) | `autofocus` en el control inicial cuando hace falta (el kit lo busca, `2026-p4-fe-ui.mjs:722-725`) | Retirar `OverlayFocusDirective` después de verificarlo con teclado y lector (tarea de la sección 6) |

### 4.2 Confirmación destructiva (estándar)

```html
<generic-confirm-modal
  [(open)]="deleteOpen"
  [title]="'courses.settings.deleteModalTitle' | t"
  [message]="'courses.settings.deleteModalSubtitle' | t"
  [confirmLabel]="'courses.settings.delete' | t"
  [cancelLabel]="'courses.common.cancel' | t"
  destructive
  (confirmed)="deleteCohort()"
/>
```

`GenericConfirmModal` no lleva `OverlayFocusDirective` (su selector es `generic-modal, generic-drawer`, `overlay-focus.directive.ts:50`) ni `cdkFocusInitial`: con `destructive` el kit pone el foco en Cancelar.

### 4.3 Confirmación que pide un dato o espera al servidor (excepción)

```html
<generic-modal
  size="sm"
  [open]="withdrawTarget() !== null"
  [title]="'courses.participants.withdrawTitle' | t"
  [dismissable]="!submitting()"
  (closed)="closeWithdraw()"
>
  <p>{{ 'courses.participants.withdrawConsequence' | t }}</p>
  <generic-textarea [label]="'courses.participants.reason' | t" [(value)]="reason" />
  <div footer class="actions">
    <generic-button variant="secondary" cdkFocusInitial [disabled]="submitting()" (click)="closeWithdraw()">
      {{ 'courses.common.cancel' | t }}
    </generic-button>
    <generic-button variant="danger" [disabled]="submitting() || !reason()" (click)="withdraw()">
      {{ (submitting() ? 'courses.participants.withdrawing' : 'courses.participants.withdraw') | t }}
    </generic-button>
  </div>
</generic-modal>
```

Reglas fijas para este caso: `size="sm"`; `[open]` ligado al estado y siempre `(closed)` o `[(open)]` (nunca `[open]="true"` sin handler); botones en `<div footer>` (el kit proyecta `[footer]`, no `slot="footer"`); `cdkFocusInitial` en el botón seguro mientras exista la directiva; `[title]` con binding o traducción, nunca `title="texto"` estático; sin `tone`.

## 5. Faltantes del kit: borrador de issue

Repositorio: `2026-P4-FE/2026-PIV-TPI-UI-KIT`. **No publicado.**

> **Título:** feat(ui): overlays: `busy` en GenericConfirmModal, reemplazo no modal de GenericDrawer, menú contextual y cierre cancelable
>
> **1. Componente / cambio**
>
> 1. `GenericConfirmModal`: inputs `busy` (deshabilita ambos botones, bloquea Esc y muestra la acción en curso) y `confirmDisabled` (para confirmaciones que piden un dato).
> 2. Reemplazo de `GenericDrawer` para "editar o ver el detalle sin perder la lista": `GenericDrawer` está `@deprecated` (`2026-p4-fe-ui.d.ts:2109-2114`) y `GenericEditView` se muestra "in place of the list" (`:2166`). Propuesta: `GenericSidePanel` no modal, o confirmar en el issue que el reemplazo oficial es la página ruteada.
> 3. `GenericContextMenu` (o `GenericDropdown` con `openAt(event: MouseEvent)`): menú anclado a la posición del puntero.
> 4. Evento cancelable de cierre en `GenericModal` y `GenericDrawer` (`closeRequest` con `preventDefault()` o input `beforeClose: () => boolean`).
> 5. `GenericModal`: `size="full"` (o `fullscreenBelow`) para editores que no entran en `xl`.
> 6. `GenericModal`, `GenericDrawer` y `GenericConfirmModal`: no dejar el atributo `title` en el host (`host: { '[attr.title]': 'null' }`).
>
> **2. Caso de uso**
>
> 1. En TPI-FE, 7 confirmaciones piden un motivo o un código y 13 bloquean el cierre con `[dismissable]="!enviando()"`; esas no pueden usar `GenericConfirmModal` porque el botón de confirmar no se puede deshabilitar mientras responde el servidor (p. ej. `features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:210`, `features/profile/ui/totp-card/totp-card.component.html:167`).
> 2. 32 drawers en uso (formularios del backoffice, vistas previas de desafíos, historial de corrección). El panel de detalle de evidencia ya es un panel lateral no modal propio (`features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:529`).
> 3. Explorador de archivos de la autoría de plantillas: clic derecho sobre un archivo (`features/challenges/practical-challenges/ui/authoring-context-menu/authoring-context-menu.component.ts:25`).
> 4. Guard de cambios sin guardar dentro de un drawer: hoy se reabre el drawer a mano al detectar el cierre (`features/admin/slices/02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component.ts:421`, "TODO(ui-kit): needs a beforeClose hook").
> 5. Editor de pregunta del quiz: sobrescribe `.panel.size-xl` con `::ng-deep` a `min(1280px, 94vw)` (`features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.css:210`).
> 6. `title="Rechazar solicitud"` estático genera un tooltip nativo sobre el diálogo (`features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:138-140`).
>
> **3. API propuesta**
>
> ```ts
> // GenericConfirmModal
> readonly busy = input(false, { transform: booleanAttribute });
> readonly confirmDisabled = input(false, { transform: booleanAttribute });
> readonly busyLabel = input('');            // texto del botón mientras busy
>
> // GenericSidePanel (no modal)
> readonly open = model(false);
> readonly title = input.required<string>();
> readonly size = input<'sm' | 'md' | 'lg'>('md');
> readonly closeLabel = input('Cerrar');
> readonly closed = output<void>();
>
> // GenericContextMenu
> readonly items = input<GenericMenuItem[]>([]);
> readonly itemSelect = output<GenericMenuItem>();
> openAt(event: MouseEvent | { x: number; y: number }): void;
>
> // GenericModal / GenericDrawer
> readonly closeRequest = output<{ preventDefault(): void; reason: 'escape' | 'backdrop' | 'close-button' }>();
> readonly size = input<'sm' | 'md' | 'lg' | 'xl' | 'full'>('md');
> ```
>
> **4. Estados**: por defecto, foco, deshabilitado, `busy` (botones deshabilitados, etiqueta cambiada, Esc ignorado), error (contenido proyectado), vacío (menú sin entradas no se abre).
>
> **5. Accesibilidad**: `GenericConfirmModal` mantiene `role="alertdialog"` y anuncia el cambio de etiqueta en `busy` con `aria-live`. `GenericSidePanel`: `role="region"` o `complementary` con `aria-labelledby` al título, Esc cierra, foco al título al abrir y de vuelta al disparador al cerrar, sin trampa de foco (no es modal); en pantallas angostas se muestra a pantalla completa. `GenericContextMenu`: `role="menu"`, flechas, Home/End, Esc y Tab cierran y devuelven el foco al elemento que lo abrió, también se abre con `Shift+F10` y con la tecla de menú. `closeRequest`: el foco no se mueve si se cancela el cierre.
>
> **6. Por qué no alcanza lo existente**: `GenericConfirmModal` no tiene inputs para deshabilitar ni para bloquear Esc (`2026-p4-fe-ui.d.ts:372-405`); `GenericDropdown` siempre dibuja su propio botón disparador (`:502`); `GenericModal.close()` cierra sin consultar (`2026-p4-fe-ui.mjs:801-835`); `size` de `GenericModal` llega a `xl` (`2026-p4-fe-ui.d.ts:340`); `GenericDrawer` está deprecado sin reemplazo no modal.
>
> Fuera de este issue: el glifo de ayuda de campo ya está pedido en `ui-kit#102` (`features/challenges/ui/field-help/field-help.component.html:2`); el menú de multiselección de grupos (`features/courses/ui/participant-groups-menu/participant-groups-menu.component.html:1`) va con la auditoría de formularios; los diálogos de escena de juego sin fondo ni centrado (`features/roadmap/ui/npc-dialogue/npc-dialogue.component.ts:51-53`) quedan como propios salvo que el kit quiera sumar `placement`/`backdrop` a `GenericModal`.

## 6. Tareas de migración por feature

Tamaño: S = menos de medio día, M = uno a dos días, L = más de dos días o requiere decisión de diseño.

| Feature | Tarea | Tamaño |
| --- | --- | --- |
| marketplace | Cambiar `(close)` por `(closed)` y `slot="footer"` por `footer` en los 4 modales de metas (`course-goals-manage-page.component.ts:292`, `:315`, `goal-detail-manage-page.component.ts:317`, `:340`) y pasarlos a `GenericConfirmModal` | S |
| marketplace | `cancel-order`, `offer-status-toggle` a `GenericConfirmModal`; `item-icon-picker` a `GenericPopover`; `offer-detail-modal` a página o detalle inline; 3 `title` nativos | M |
| admin | Términos legales: agregar `(closed)` a `:203`, `:293`, `:310` y pasar `:261`, `:293`, `:310` a `GenericConfirmModal`; `:341` a página de lectura | S |
| admin | Confirmaciones a `GenericConfirmModal` (`whitelist :401`, `alerts-page :78`, `llm-remove-provider-modal`, `system-settings :91`) y la confirmación en drawer `system-settings :35`; quitar `title` estático (5) | M |
| admin | `trigger-form-modal` a página o `GenericModal`, `trigger-status-dialog` a `GenericModal sm` | M |
| admin | Formularios en modal (`alert-notify-modal`, `manual-notice-modal`, programar términos) y 11 drawers según la decisión del issue (sección 5, punto 2); `<details>` de `parameter-value` a `GenericDisclosure`; 16 `title` nativos | L |
| challenges | 13 confirmaciones, guards y decisiones de dos opciones a `GenericConfirmModal`; quitar `tone` (3) | M |
| challenges | Editor de pregunta (`compose-quiz-page :223`), creador de rosco y estilo de rúbrica fuera del modal (página o panel), quitando el `::ng-deep` | L |
| challenges | Avisos `attempt-result-dialog` y `submit-sent-dialog` a `GenericCallout`/toast; `mode-choice-dialog` como paso de la página | M |
| challenges | Unificar ayuda: `app-field-help` y `app-help-hint` (decidir uno por tipo de ayuda), doble tooltip de `submission-tracking-page :112-113`, 29 `title` nativos; 6 drawers según el issue | L |
| courses | 7 confirmaciones y 1 decisión a `GenericConfirmModal`; quitar `tone` (3) y `appOverlayFocus` muerto (3); mover botones a `footer` (4) | M |
| courses | `roster-upload-modal` y la subida de `section-resources-editor` a `GenericFileModal` | M |
| courses | `course-cohort-form-modal` (953 líneas) a página ruteada; otros 5 drawers según el issue | L |
| courses | Menús de rol y grupo de participantes a `GenericDropdown` (el de grupos espera el componente de multiselección); 3 `<details>` a `GenericDisclosure`; 18 `title` nativos (HUD con `GenericTooltip`) | M |
| course-calibration | 5 confirmaciones a `GenericConfirmModal`; importación y revisión de puntaje fuera del modal | M |
| profile | 7 confirmaciones a `GenericConfirmModal` (la de 2FA con código queda en `GenericModal sm`); 2 avisos a `GenericCallout`; 4 drawers según el issue; quitar `title` estático (1); 2 `title` nativos | M |
| roadmap, ranking, harbor | 1 confirmación a `GenericConfirmModal`; wizards de nodo y reglas a página con `GenericStepper`; editor de entidad a página; tarjetas de isla con equivalente de teclado; 15 `title` nativos | L |
| chat | Apelación y resolución de apelación fuera del modal (panel inline del hilo o página); quitar `tone` (1) | M |
| auth | Confirmar cierre de sesión con `GenericConfirmModal`; quitar `title` estático | S |
| notifications | Campana a `GenericPopover`, como el chat del topbar | M |
| core/layout | Menú de cuenta a `GenericAccountMenu`; panel "Más" de la barra inferior con Esc y clic afuera (o `GenericPopover`); `title` de `main-layout :79` | M |
| core/a11y y docs | Verificar con teclado y lector que `useDialogFocus` cubre lo que hace `OverlayFocusDirective`, retirar la directiva y `scripts/check-overlay-focus-coverage.mjs`; actualizar `overlays-and-disclosure/SKILL.md` (§1 fila 2 y §1.2), `accessibility/SKILL.md:88`, `AGENTS.md:92` y `CLAUDE.md` (drawer deprecado, `GenericConfirmModal` existe) | M |
