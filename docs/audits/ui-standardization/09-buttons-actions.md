# 09. Botones y acciones

Auditoría de estandarización de botones y acciones: `GenericButton` (variante y tamaño por uso), `GenericIconButton`, la directiva `GenericButtonStyle` (`genericButton`) en `<a>` y `<button>`, `<button>` nativos, links con estilo propio, clases `tpi-btn` a mano y confirmación de acciones destructivas. La agrupación sigue el mapa de pantallas `docs/audits/ui-standardization/00-screen-map.md`.

- Base analizada: worktree `wt-ui-audit`, `develop` en `aa5f9614f`. `@2026-p4-fe/ui` declarado como `^0.10.0` (`package.json:38`).
- La API del kit se verificó en la copia instalada 0.10.0 (`wt-g13-modes/node_modules/@2026-p4-fe/ui`, porque `wt-ui-audit` no tiene `node_modules`). Se cita como `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts:<línea>` y, para valores por defecto que el `.d.ts` no muestra, `node_modules/@2026-p4-fe/ui/fesm2022/2026-p4-fe-ui.mjs:<línea>`.
- Alcance: todo `src/app/features/**` y `src/app/core/layout/**`, plantillas `.html` y plantillas inline de `.ts`, sin `*.spec.ts`. Análisis estático (lectura, grep y un extractor de etiquetas); no se ejecutó la app ni los tests.
- La **intención** de cada acción se infiere de la clave i18n o del texto, del handler `(click)` y de si está dentro de un modal. Las acciones destructivas y los casos dudosos se verificaron leyendo el handler; el resto es clasificación automática y puede tener ruido en la categoría "secundaria/otra".
- Escenas de juego excluidas por `docs/skills/ui-review/rules.md` ("Excluded from the audit": `arcade-walkway`, `rosco-*`, `avatar-sprite`, `roadmap/engine`, `roadmap/domain`, `worlds-page`): se cuentan en los totales pero no entran en la matriz ni en los desvíos.

## 1. Resumen

**Inventario.** 1380 elementos de acción en 373 archivos:

| Implementación | Usos | Categoría |
| --- | --- | --- |
| `<generic-button>` (`GenericButton`) | 1115 | (a) kit |
| `<a genericButton>` (`GenericButtonStyle`) | 66 | (a) kit |
| `<button genericButton>` (`GenericButtonStyle`) | 62 | (a) kit |
| `<button genericIconButton>` / `<a genericIconButton>` (`GenericIconButton`) | 14 | (a) kit |
| `<button>` nativo con CSS propio | 88 (16 en escenas excluidas) | (b) duplica el kit |
| `<a>` con clase propia que imita botón o link de acción | 16 de 35 `<a>` con clase | (b) duplica el kit |
| `::ng-deep` sobre `.tpi-btn` / `.tpi-linkbtn` del kit | 4 archivos | (b) |
| Clase `tpi-btn` escrita a mano en una plantilla | 0 | - |
| `<generic-confirm-modal>` (`GenericConfirmModal`) | 0 | (a) sin uso |

Variantes de `GenericButton` en uso: `ghost` 515, `primary` 246 (+7 sin `variant`, que vale `primary` por defecto, `fesm2022/2026-p4-fe-ui.mjs:550`), `secondary` 121, `danger` 67, `link` 39, `gold` 28, `quiet` 27, `success` 16, legacy `cyan` 16 / `magenta` 4 / `green` 3, y 31 enlazadas con un ternario. Tamaños: `sm` 737, `md` explícito 53, sin `size` (vale `md`, `fesm2022/2026-p4-fe-ui.mjs:551`) 293, `lg` 30 (25 en `auth`).

**Cuántas formas distintas de resolver lo mismo.** Hay **7 implementaciones de "un botón"** (tabla anterior) y, por intención:

| Intención | Formas encontradas | La más común |
| --- | --- | --- |
| Cancelar / cerrar un diálogo | 4 variantes: `ghost` 131, `quiet` 11, `secondary` 8, `link` 2 | `ghost` (98 archivos) |
| Reintentar una carga | 6 variantes: `ghost` 153, `secondary` 33, `primary` 5, `quiet` 1, `link` 1, `cyan` 1 | `ghost` `sm` |
| Disparar una acción destructiva | 6 formas: `ghost` sin `destructive` 41, `danger` 17, `ghost`/`quiet` con `destructive` 13, `secondary` 5, ítem `danger: true` de menú o tabla 8, `genericIconButton` 2 | `ghost` (pero sin señal de peligro) |
| Confirmar una acción destructiva | 6 formas: `GenericModal` armado a mano con dos botones (42), otros componentes propios sobre `GenericModal` (4), `alertdialog` propio sobre `GenericCallout` (1), diálogo hecho a mano con `div` de fondo (1), `GenericDrawer` usado como confirmación (1), sin confirmación (5 acciones persistidas). `GenericConfirmModal`: 0 | `GenericModal` `sm` + `ghost` + `danger` |
| Navegar | 4 formas: `<a genericButton>` 66, `GenericButton` con `(click)` que navega 30, `GenericButton` con `routerLink` 12, `<a>` con clase propia 16 | `<a genericButton>` |
| Volver | 5 formas: `GenericButton` 23, `GenericBackLink` 21, `<a genericButton>` 16, `<a class="back-link">` 4, `<button>` nativo 3 | `GenericButton`, aunque el kit tiene `GenericBackLink` para esto |
| Botón de solo ícono | 5 formas: `GenericButton iconOnly` 13, `genericButton iconOnly` 12, `genericIconButton` 14, un carácter como contenido (✕ ‹ › ↑ ↓ + −) 36 (4 en escenas excluidas), `<button>` nativo | reparto parejo |
| Elegir una opción o pestaña | `GenericButton` con `[variant]` ternario 26, `<button>` nativo de pestaña o selección 24 | ninguna del kit (`GenericSegmented`, `GenericFilterChips` y `GenericTabs` existen y no se usan ahí) |

**Estándar propuesto.** `GenericButton` para acciones y `<a genericButton>` para navegación, con una tabla fija intención → variante → tamaño (sección 4): `primary` para la acción principal, `secondary` para la alternativa, `ghost` para cancelar, reintentar y acciones de fila, `ghost` + `destructive` para disparar una destructiva en filas, `danger` solo para el botón que confirma (o la única acción de una zona de peligro), y **`GenericConfirmModal destructive` como única forma de confirmar**. Motivos: es la combinación más usada hoy en cada intención (salvo confirmar, donde la forma más usada, `GenericModal` + `ghost` + `danger`, es exactamente lo que `GenericConfirmModal` ya encapsula, `2026-p4-fe-ui.d.ts:355-372`), respeta los significados fijos de `docs/skills/nielsen-heuristics/SKILL.md:17` y elimina la mayor fuente de variación (49 confirmaciones armadas a mano en 39 archivos). `GenericConfirmModal` existe en 0.10 aunque `CLAUDE.md` y `AGENTS.md:158,207` digan que no: está declarado en `2026-p4-fe-ui.d.ts:372` y exportado en `2026-p4-fe-ui.d.ts:3525`.

**Tres desvíos principales** (detalle en la sección 3):

1. **Confirmaciones destructivas armadas a mano** en 39 archivos de 8 features, con `GenericConfirmModal` sin uso; además, 5 acciones que borran o cambian datos no piden confirmación.
2. **`<button>` nativos con CSS propio** (72 fuera de escenas excluidas, 35 archivos) para pestañas, menús, orden de columnas y selección, aunque el kit tiene `GenericTabs`, `GenericDropdown`, `GenericTable` con `sortable` y `GenericSegmented`.
3. **La misma intención con variantes distintas**: "Reintentar" en 6 variantes, "Cancelar" en 4, disparadores destructivos sin señal de peligro (41 `ghost` sin `destructive`), 28 variantes legacy y 42 botones que navegan en lugar de ser links.

## 2. Matriz

Una fila por acción (o grupo de acciones iguales en el mismo componente) que es **destructiva** o tiene **algún desvío**. Las acciones conformes no destructivas se resumen en esta tabla para no listar 1000 filas sin hallazgo. "Confirmación" se completa solo para acciones destructivas; cuando dice "del padre", el componente emite y la página abre el modal (se cita dónde).

| Sección del mapa | Elementos | Archivos | Sin desvío | Con desvío | Excluidos |
| --- | --- | --- | --- | --- | --- |
| 2.1-2.2 Acceso, autenticación y onboarding | 59 | 22 | 50 | 9 | 0 |
| 2.3 Inicio | 5 | 3 | 1 | 4 | 0 |
| 2.4 Cursos y comisiones | 339 | 78 | 266 | 73 | 0 |
| 2.5 Desafíos e intentos | 367 | 93 | 235 | 105 | 27 |
| 2.6 Economía y marketplace | 125 | 35 | 107 | 18 | 0 |
| 2.7 Roadmap, mundos y gamificación | 147 | 34 | 111 | 34 | 2 |
| 2.8 Social, tutor IA y encuestas | 53 | 23 | 47 | 6 | 0 |
| 2.9 Perfil | 80 | 15 | 66 | 14 | 0 |
| 2.10 Backoffice y gobierno de IA | 198 | 66 | 161 | 37 | 0 |
| 2.11 Shell | 7 | 4 | 3 | 4 | 0 |

`(md)` = sin `size`, vale `md`. `(primary)` = sin `variant`, vale `primary`. Entre paréntesis después del componente: el contexto (`modal`, `drawer`); sin paréntesis es la página.

### 2.1-2.2 Acceso, autenticación y onboarding

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| accept-terms-page | auth.acceptTerms.reject | destructiva | GenericButton | ghost | lg | no | destructiva ghost sin destructive | `src/app/features/auth/pages/accept-terms-page/accept-terms-page.component.html:20` |
| invitation-redeem-page | invitation.redeem.retrySession | reintentar | GenericButton | primary | lg | - | reintentar en primary | `src/app/features/auth/pages/invitation-redeem-page/invitation-redeem-page.component.ts:53` |
| invitation-register-page | invitation.register.removePhoto | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.html:106` |
| staff-invitation | auth.staffInvitation.login.action | navegación | GenericButton | primary | (md) | - | GenericButton que navega | `src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.html:158` |
| avatar-selection-page | avatar | selección | button nativo | - | - | - | `<button>` nativo con CSS propio | `src/app/features/onboarding/pages/avatar-selection-page/avatar-selection-page.component.ts:19` |
| avatar-selection-page | Continuar | primaria | GenericButton | cyan | md | - | variante legacy | `src/app/features/onboarding/pages/avatar-selection-page/avatar-selection-page.component.ts:30` |
| git-link-callback-page | Reintentar | reintentar | GenericButton | cyan | md | - | variante legacy; reintentar en cyan | `src/app/features/onboarding/pages/git-link-callback-page/git-link-callback-page.component.html:4` |

### 2.3 Inicio

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| dashboard-page | dashboard.viewCourses | navegación | GenericButton | ghost | sm | - | GenericButton con routerLink | `src/app/features/dashboard/pages/dashboard-page/dashboard-page.component.ts:60` |
| home-timeline | activity.actionLabel | navegación | GenericButton | primary | sm | - | GenericButton con routerLink | `src/app/features/dashboard/ui/home-timeline/home-timeline.component.ts:110` |
| recent-courses | ‹ / › | paginar | GenericButton | ghost | sm | - | carácter como ícono | `src/app/features/dashboard/ui/recent-courses/recent-courses.component.ts:41,53` |

### 2.4 Cursos y comisiones

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| calibration-assignments-page | run | navegación | a nativo | - | - | - | `<a>` con estilo de botón propio | `src/app/features/course-calibration/pages/calibration-assignments-page/calibration-assignments-page.component.html:61` |
| calibration-history-page | courses.calibration.history.open | navegación | a nativo | - | - | - | `<a>` con estilo de botón propio | `src/app/features/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:83` |
| calibration-run-page | courses.calibration.runDetail.discardPending | destructiva | GenericButton | ghost | sm | no (borrador local, calibration-run-page.component.ts:409-412) | destructiva ghost sin destructive | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:93` |
| calibration-run-page | courses.calibration.runDetail.removeCorrection | destructiva | GenericButton | ghost | sm | no (borrador local, calibration-run-page.component.ts:404-406) | destructiva ghost sin destructive | `src/app/features/course-calibration/pages/calibration-run-page/calibration-run-page.component.html:153` |
| calibration-runs-tab | courses.calibration.activation.retryPreview | reintentar | GenericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/course-calibration/pages/course-calibration-page/calibration-runs-tab/calibration-runs-tab.component.html:380` |
| golden-set-versions-tab | courses.calibration.goldenSet.delete | destructiva | GenericButton | ghost | sm | sí, GenericModal propio | destructiva ghost sin destructive | `src/app/features/course-calibration/pages/course-calibration-page/golden-set-versions-tab/golden-set-versions-tab.component.html:72` |
| golden-set-versions-tab (modal sm) | courses.calibration.goldenSet.deleteConfirm | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/course-calibration/pages/course-calibration-page/golden-set-versions-tab/golden-set-versions-tab.component.html:155` |
| golden-set-case-page | courses.calibration.caseEditor.remove | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:103` |
| golden-set-editor-page | courses.calibration.goldenSetEditor.remove | destructiva | GenericButton | ghost | sm | sí, GenericModal propio | destructiva ghost sin destructive | `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:122` |
| golden-set-editor-page (modal sm) | courses.calibration.goldenSetEditor.removeConfirm | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/course-calibration/pages/golden-set-editor-page/golden-set-editor-page.component.html:200` |
| rubric-pack-editor-page | courses.calibration.packs.editor.removeDimension | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:160` |
| rubric-pack-editor-page | courses.calibration.packs.editor.remove | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:235` |
| rubric-pack-editor-page (modal sm) | courses.calibration.packs.editor.removeConfirm | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:272` |
| calibration-context-panel | courses.calibration.context.skills.discard | destructiva | GenericButton | ghost | sm | no | destructiva ghost sin destructive | `src/app/features/course-calibration/ui/calibration-context-panel/calibration-context-panel.component.html:46` |
| access-denied-page | courses.accessDenied.back | volver | GenericButton | cyan | md | - | variante legacy; GenericButton que navega | `src/app/features/courses/pages/access-denied-page/access-denied-page.component.ts:36` |
| attendance-history-page | courses.common.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/courses/pages/attendance/attendance-history-page/attendance-history-page.component.ts:105` |
| attendance-manual-page | courses.common.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:91` |
| attendance-manual-page | courses.attendance.manual.discard | destructiva | GenericButton | secondary | (md) | no | destructiva en secondary | `src/app/features/courses/pages/attendance/attendance-manual-page/attendance-manual-page.component.ts:167` |
| attendance-qr-page | abrir / cerrar QR | toggle | GenericButton | `isOpen() ? 'danger' : 'secondary'` | sm | - | selección con variante dinámica | `src/app/features/courses/pages/attendance/attendance-qr-page/attendance-qr-page.component.ts:101` |
| attendance-scan-page | courses.attendance.scan.login | navegación | GenericButton | primary | (md) | - | GenericButton que navega | `src/app/features/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:57` |
| attendance-scan-page | courses.common.retry | reintentar | GenericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/courses/pages/attendance/attendance-scan-page/attendance-scan-page.component.ts:91` |
| attendance-settings-page (modal sm) | courses.common.cancel | cancelar | GenericButton | secondary | (md) | - | cancelar en secondary | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:236,255` |
| attendance-start-page | `.tpi-btn` | - | ::ng-deep | - | - | - | estilo del kit sobrescrito | `src/app/features/courses/pages/attendance/attendance-start-page/attendance-start-page.component.ts:183` |
| cohort-groups-page | icono (eliminar grupo) | destructiva | GenericButton iconOnly | quiet | sm | sí, GenericModal propio | destructiva quiet sin destructive | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:164` |
| cohort-groups-page (modal sm) | courses.groups.deleteConfirmAction | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/courses/pages/cohort-groups-page/cohort-groups-page.component.ts:294` |
| cohort-invitations-page | cohort.invitations.goToRoster | navegación | GenericButton | ghost | sm | - | GenericButton que navega | `src/app/features/courses/pages/cohort-invitations-page/cohort-invitations-page.component.html:131` |
| cohort-layout-page | courses.layout.backToCourses | volver | GenericButton | ghost | sm | - | GenericButton que navega (usar GenericBackLink) | `src/app/features/courses/pages/cohort-layout-page/cohort-layout-page.component.ts:80` |
| cohort-participants-page | participantsTab / invitationsTab | pestañas | GenericButton | ternario `primary`/`secondary` : `ghost` | sm | - | selección con variante dinámica (usar GenericTabs) | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:4,14` |
| cohort-participants-page | courses.common.close (icono) | cerrar | GenericButton iconOnly | quiet | sm | - | cancelar en quiet | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:158` |
| cohort-participants-page (modal md) | courses.participants.withdraw | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | confirmación armada a mano | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.html:210` |
| cohort-section-detail-page | courses.sectionDetail.back | volver | GenericButton | ghost | sm | - | GenericButton que navega (usar GenericBackLink) | `src/app/features/courses/pages/cohort-section-detail-page/cohort-section-detail-page.component.ts:77` |
| cohort-sections-page | courses.general.newSection | primaria | GenericButton | cyan | (md) | - | variante legacy | `src/app/features/courses/pages/cohort-sections-page/cohort-sections-page.component.ts:94` |
| cohort-settings-page | courses.settings.delete | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:310` |
| cohort-settings-page | courses.calibration.settingsLink / aiKeysLink | navegación | a nativo (`ai-link`) | - | - | - | `<a>` con estilo de botón propio | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:351,403,404` |
| cohort-settings-page (modal md) | courses.settings.activate | primaria | GenericButton | green | (md) | - | variante legacy | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:448` |
| cohort-settings-page (modal sm) | courses.settings.deleteModalTitle | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | confirmación armada a mano | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:478` |
| cohort-submodule-page | courses.submodule.back | volver | GenericButton | ghost | sm | - | GenericButton que navega (usar GenericBackLink) | `src/app/features/courses/pages/cohort-submodule-page/cohort-submodule-page.component.ts:22` |
| pending-requests-page | filtro de estado | selección | GenericButton | `statusFilter() === option.value ? 'primary' : 'ghost'` | sm | - | selección con variante dinámica (usar GenericFilterChips) | `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:65` |
| pending-requests-page | courses.enrollments.reject / withdraw | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/courses/pages/pending-requests-page/pending-requests-page.component.ts:138,156` |
| section-settings-page | courses.sectionSettings.back / backShort | volver | GenericButton | ghost | sm | - | GenericButton que navega (usar GenericBackLink) | `src/app/features/courses/pages/section-settings-page/section-settings-page.component.ts:108,132` |
| section-resources-container | `.tpi-linkbtn` | - | ::ng-deep | - | - | - | estilo del kit sobrescrito | `src/app/features/courses/pages/cohort-general-page/section-resources-container.component.css:55-58` |
| attendance-statuses-editor | courses.attendance.settings.statuses.remove | destructiva | GenericButton | ghost (destructive) | sm | **NO**: borra en el servidor (attendance-settings-page.component.ts:113, 472-476) | destructiva sin confirmación | `src/app/features/courses/ui/attendance/attendance-statuses-editor/attendance-statuses-editor.component.ts:137` |
| cohort-archive-card | courses.archive.title | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:61` |
| cohort-archive-card (modal md) | courses.archive.confirm | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | confirmación armada a mano | `src/app/features/courses/ui/cohort-archive-card/cohort-archive-card.component.ts:110` |
| cohort-color-picker | preset de color | selección | button nativo | - | - | - | `<button>` nativo con CSS propio | `src/app/features/courses/ui/cohort-color-picker/cohort-color-picker.component.html:10` |
| cohort-general-links | courses.links.delete | destructiva | GenericButton | ghost | sm | no (ítem de un borrador, cohort-general-links.component.ts:120-124) | destructiva ghost sin destructive | `src/app/features/courses/ui/cohort-general-links/cohort-general-links.component.html:112` |
| cohort-group-members-manager | courses.groupMembers.remove | destructiva | GenericButton | secondary | sm | no (reversible, cohort-groups-page.component.ts:609-611) | destructiva en secondary | `src/app/features/courses/ui/cohort-group-members-manager/cohort-group-members-manager.component.ts:111` |
| cohort-parameters-editor | courses.parameters.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/courses/ui/cohort-parameters-editor/cohort-parameters-editor.component.ts:90` |
| cohort-participants-table | ordenar por nombre, email, rol, grupo, estado, conexión | ordenar columna | button nativo (`tpi-th-content sort`) | - | - | - | `<button>` nativo con CSS propio (usar `GenericTable` `sortable`) | `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:11,20,29,38,51,64` |
| cohort-participants-table | rol / grupos del participante | menú | button nativo | - | - | - | `<button>` nativo con CSS propio (usar GenericDropdown) | `src/app/features/courses/ui/cohort-participants-table/cohort-participants-table.component.html:96,138,164` |
| cohort-settings-form | courses.settingsForm.discard | destructiva | GenericButton | ghost | (md) | no | destructiva ghost sin destructive | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:262` |
| course-cohort-form-modal (drawer) | modo nuevo/clonar, herencia, modalidad | selección | button nativo (`pill-btn`) | - | - | - | `<button>` nativo con CSS propio (usar GenericSegmented) | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:108,116,230,240,657,665,673` |
| course-cohort-form-modal (drawer) | ▼ abrir lista | menú | button nativo | - | - | - | `<button>` nativo con CSS propio; carácter como ícono (usar GenericCombobox) | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:145,372,562` |
| course-cohort-form-modal (drawer) | ítems de las listas | menú | button nativo | - | - | - | `<button>` nativo con CSS propio | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:167,393,579` |
| course-cohort-form-modal (drawer) | courses.cohortForm.addSelf | secundaria | button nativo (`cyan-btn`) | - | - | - | `<button>` nativo con CSS propio | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:510` |
| course-cohort-form-modal (drawer) | ✕ quitar docente | destructiva | button nativo (`cyan-btn`) | - | - | no (ítem de un borrador) | `<button>` nativo con CSS propio; carácter como ícono | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:534` |
| csv-import-panel | courses.csvPanel.remove | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/courses/ui/csv-import-panel/csv-import-panel.component.ts:140` |
| csv-import-summary (modal lg) | courses.common.close | cerrar | GenericButton | secondary | (md) | - | cancelar en secondary | `src/app/features/courses/ui/csv-import-summary/csv-import-summary.component.ts:89` |
| enrollment-decision-modal (modal md) | aprobar / rechazar | confirma | GenericButton | `mode() === 'approve' ? 'success' : 'danger'` | (md) | es el botón que confirma | variante dinámica; confirmación armada a mano | `src/app/features/courses/ui/enrollment-decision-modal/enrollment-decision-modal.component.ts:73` |
| participant-row-actions | icono (dar de baja) | destructiva | button genericButton iconOnly | quiet | sm | sí, GenericModal (cohort-participants-table.component.html:256, cohort-participants-page.component.html:210) | destructiva quiet sin destructive | `src/app/features/courses/ui/participant-row-actions/participant-row-actions.component.html:40` |
| professor-assignment-modal (drawer) | asignar | primaria (submit) | GenericButton | cyan | (md) | - | variante legacy | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:143` |
| section-card | courses.sectionCard.menu.delete | destructiva | GenericButton | danger | sm | sí, modal del padre (cohort-sections-page.component.ts:180,212) | - | `src/app/features/courses/ui/section-card/section-card.component.ts:117` |
| section-delete-confirm-modal (modal md) | courses.sectionCard.menu.delete | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | componente propio que duplica GenericConfirmModal | `src/app/features/courses/ui/section-delete-confirm-modal/section-delete-confirm-modal.component.ts:60` |
| section-form-modal (drawer) | submitLabel | primaria (submit) | GenericButton | cyan | (md) | - | variante legacy | `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:111` |
| section-reorder-list | arrastrar | reordenar | button nativo | - | - | - | `<button>` nativo con CSS propio (sin equivalente en el kit) | `src/app/features/courses/ui/section-reorder-list/section-reorder-list.component.ts:65` |
| section-resource-list | `.tpi-linkbtn` | - | ::ng-deep | - | - | - | estilo del kit sobrescrito | `src/app/features/courses/ui/section-resource-list/section-resource-list.component.ts:141` |
| section-resources-editor | courses.links.delete | destructiva | GenericButton | danger | sm | **NO**: DELETE directo (section-settings-page.component.ts:152, 509-514) | destructiva sin confirmación | `src/app/features/courses/ui/section-resources-editor/section-resources-editor.component.ts:174` |
| section-restriction-editor | courses.restrictionEditor.remove | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:130` |
| student-course-hud | courses.studentCard.viewBackpack | navegación | a nativo (`hud-inventory-btn`) | - | - | - | `<a>` con estilo de botón propio | `src/app/features/courses/ui/student-course-hud/student-course-hud.component.html:32` |

### 2.5 Desafíos e intentos

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| challenge-delete-modal (modal sm) | challengeForm.delete.confirm | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | componente propio que duplica GenericConfirmModal | `src/app/features/challenges/components/challenge-delete-modal/challenge-delete-modal.component.html:25` |
| challenge-create-page (modal sm) | challengeForm.unsavedLeave.stay | cancelar | GenericButton | quiet | (md) | - | cancelar en quiet | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:329` |
| challenge-detail-page | challengeForm.publish / publishKeepOpening | primaria + alternativa | GenericButton | primary → secondary | (md) | - | orden invertido (la acción principal va a la derecha) | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:254,262` |
| challenge-detail-page (modal sm) | resetModalCancel / unsavedLeave.stay | cancelar | GenericButton | quiet | (md) | - | cancelar en quiet | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:320,341` |
| challenge-list-page | teacherCatalog.theoretical / marketplace | navegación | GenericButton | ghost | (md) | - | GenericButton que navega | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:11,14` |
| challenge-list-page | teacherCatalog.create | navegación | GenericButton | primary | (md) | - | GenericButton que navega | `src/app/features/challenges/pages/challenge-list-page/challenge-list-page.component.html:17,200` |
| my-attempts-page | myAttempts.retry | reintentar | GenericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/challenges/pages/my-attempts-page/my-attempts-page.component.html:57` |
| auto-grading-page | autoGrading.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/challenges/practical-challenges/auto-grading/pages/auto-grading-page/auto-grading-page.component.html:37` |
| evidence-timeline | bandas, puntos y filas de la línea de tiempo | seleccionar | button nativo | - | - | - | `<button>` nativo con CSS propio (visualización, sin equivalente) | `src/app/features/challenges/practical-challenges/evidence/ui/evidence-timeline/evidence-timeline.component.ts:299,321,466,478` |
| challenge-content-page | contentPage.tabProject / tabTests / archivos | pestañas | button nativo (`tab`) | - | - | - | `<button>` nativo con CSS propio (usar GenericTabs) | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:582,590,602` |
| challenge-content-page | contentPage.removeFile | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:647` |
| practical-attempt-page | inlineAttempt.bugs.cancelPending | cancelar | GenericButton | link | sm | - | cancelar en link | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:157` |
| practical-attempt-page | inlineAttempt.bugs.remove | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:175` |
| practical-attempt-page | inlineAttempt.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/challenges/practical-challenges/pages/practical-attempt-page/practical-attempt-page.component.ts:227` |
| rubric-authoring-tab | rubricAuthoring.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/challenges/practical-challenges/pages/rubric-authoring-tab/rubric-authoring-tab.component.ts:44` |
| sokoban-play-page | sokoban.loadError.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.html:46` |
| sokoban-play-page (modal sm) | sokoban.resetConfirm.cancel | cancelar | GenericButton | secondary | md | - | cancelar en secondary | `src/app/features/challenges/practical-challenges/pages/sokoban-play-page/sokoban-play-page.component.html:77` |
| template-authoring-v2-page | practicalAuthoringV2.create / cancel | primaria + cancelar | GenericButton | secondary → ghost | sm | - | orden invertido; la acción principal en `secondary` | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:324` |
| template-authoring-v2-page | practicalAuthoringV2.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:209` |
| template-authoring-v2-page (modal sm) | practicalAuthoringV2.delete | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:449` |
| draft-conflict-dialog (modal xl) | practicalUi.draftConflict.discard | confirma destructiva | GenericButton | ghost | sm | es el botón que confirma | confirmación destructiva en ghost; orden invertido | `src/app/features/challenges/practical-challenges/ui/draft-conflict-dialog/draft-conflict-dialog.component.ts:62` |
| draft-conflict-dialog (modal xl) | practicalUi.draftConflict.keep | opción segura | GenericButton | green | sm | - | variante legacy | `src/app/features/challenges/practical-challenges/ui/draft-conflict-dialog/draft-conflict-dialog.component.ts:65` |
| inline-key-editor | inlineAuthoring.remove / removeBlank | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/challenges/practical-challenges/ui/inline-key-editor/inline-key-editor.component.ts:103,147,159,171,191` |
| resolution-space | practicalUi.resolution.discard | destructiva | GenericButton | ghost | sm | sí, GenericModal (attempt-workspace-page.component.ts:270, 1039-1041, 314) | destructiva ghost sin destructive | `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:44` |
| resolution-space | guardar | primaria | GenericButton | green | sm | - | variante legacy | `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:60` |
| resolution-space | archivo abierto | pestaña | button nativo | - | - | - | `<button>` nativo con CSS propio (usar GenericTabs) | `src/app/features/challenges/practical-challenges/ui/resolution-space/resolution-space.component.ts:88` |
| rubric-style-dialog (modal lg) | rubricAuthoring.style.dialog.cancel | cancelar | GenericButton | secondary | md | - | cancelar en secondary | `src/app/features/challenges/practical-challenges/ui/rubric-style-dialog/rubric-style-dialog.component.html:87` |
| sokoban-gate-dialog (modal lg) | sokoban.gate.cancel | cancelar | GenericButton | secondary | md | - | cancelar en secondary | `src/app/features/challenges/practical-challenges/ui/sokoban-gate-dialog/sokoban-gate-dialog.component.html:45` |
| template-file-editor | archivo | seleccionar | button nativo | - | - | - | `<button>` nativo con CSS propio | `src/app/features/challenges/practical-challenges/ui/template-file-editor/template-file-editor.component.ts:91` |
| template-file-editor | templateEditor.remove | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/challenges/practical-challenges/ui/template-file-editor/template-file-editor.component.ts:107` |
| workspace-diff-viewer | archivo cambiado | pestaña | button nativo | - | - | - | `<button>` nativo con CSS propio (usar GenericTabs) | `src/app/features/challenges/practical-challenges/ui/workspace-diff-viewer/workspace-diff-viewer.component.ts:49` |
| practical-review-page | practicalReview.retry | reintentar | GenericButton | secondary | (md) / sm | - | reintentar en secondary | `src/app/features/challenges/practical-review/pages/practical-review-page/practical-review-page.component.html:62,161` |
| submitted-code | practicalReview.retry | reintentar | GenericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/challenges/practical-review/ui/submitted-code/submitted-code.component.html:27` |
| attempt-page | ? ayuda | solo ícono | button genericButton iconOnly | quiet | sm | - | carácter como ícono | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:272` |
| attempt-page | theoretical.attempt.engineWait.retry | reintentar | GenericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/challenges/theoretical-challenges/pages/attempt-page/attempt-page.component.ts:343` |
| compose-quiz-page | ⠿ mover pregunta | solo ícono | button genericButton iconOnly | quiet | sm | - | carácter como ícono | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:117` |
| compose-quiz-page (modal xl / modal) | myQuiz.composer.cancelEdit / myQuiz.leave.stay | cancelar | GenericButton | quiet | (md) | - | cancelar en quiet | `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:288,308` |
| draft-review-page | theoretical.draftReview.retry | reintentar | GenericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/challenges/theoretical-challenges/pages/draft-review-page/draft-review-page.component.ts:114` |
| question-editor-page | ← volver al banco | volver | a nativo (`back-link`) | - | - | - | "Volver" a mano (usar GenericBackLink); carácter como ícono | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:4` |
| question-editor-page | theoryBankUi.editor.discard | destructiva | GenericButton | ghost | sm | sí, GenericModal propio | destructiva ghost sin destructive | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:28` |
| question-editor-page | theoryBankUi.editor.cancel | cancelar | GenericButton | ghost | md | - | GenericButton con routerLink | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:80` |
| question-editor-page | theoryBankUi.editor.save | primaria (submit) | GenericButton | magenta | md | - | variante legacy (`magenta` se mapea a `secondary`) | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:84` |
| question-editor-page (modal) | theoryBankUi.editor.confirm | confirma destructiva | GenericButton | magenta | sm | es el botón que confirma | variante legacy; confirmación destructiva sin `danger` | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:131` |
| question-generator-page | theoretical.generator.retry | reintentar | GenericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/challenges/theoretical-challenges/pages/question-generator-page/question-generator-page.component.ts:125,164,226` |
| quiz-preview-page | ← Mis cuestionarios | volver | a nativo (`back-link`) | - | - | - | "Volver" a mano (usar GenericBackLink) | `src/app/features/challenges/theoretical-challenges/pages/quiz-preview-page/quiz-preview-page.component.ts:28` |
| theory-bank-page | theoryBankUi.generate | navegación | GenericButton | secondary | (md) | - | GenericButton que navega | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:128` |
| theory-bank-page | theoryBankUi.newQuestion | navegación | GenericButton | magenta | (md) | - | variante legacy; GenericButton que navega | `src/app/features/challenges/theoretical-challenges/pages/theory-bank-page/theory-bank-page.component.ts:131,205` |
| calculator-pad | teclas | entrada | button nativo (`ckey`) | - | - | - | `<button>` nativo con CSS propio (mecánica arcade) | `src/app/features/challenges/theoretical-challenges/ui/arcade-mechanics/calculator-pad/calculator-pad.component.html:41` |
| calculator-pad / parchment-pad / typewriter-pad | Volver (texto fijo) | volver | button nativo (`btn back-btn`) | - | - | - | `<button>` nativo con CSS propio; texto sin `t` | `src/app/features/challenges/theoretical-challenges/ui/arcade-mechanics/calculator-pad/calculator-pad.component.html:72`, `src/app/features/challenges/theoretical-challenges/ui/arcade-mechanics/parchment-pad/parchment-pad.component.html:37`, `src/app/features/challenges/theoretical-challenges/ui/arcade-mechanics/typewriter-pad/typewriter-pad.component.html:66` |
| parchment-pad | sello (enviar) | primaria | button nativo (`seal`) | - | - | - | `<button>` nativo con CSS propio (mecánica arcade) | `src/app/features/challenges/theoretical-challenges/ui/arcade-mechanics/parchment-pad/parchment-pad.component.html:21` |
| draft-question-card | theoretical.draftQuestion.discard | destructiva | GenericButton | ghost | sm | **NO**: persiste `DISCARDED` (draft-review-page.component.ts:272, 442-449) | destructiva ghost sin destructive; sin confirmación | `src/app/features/challenges/theoretical-challenges/ui/draft-question-card/draft-question-card.component.ts:261` |
| quiz-bank-panel | myQuiz.actions.retry | reintentar | GenericButton | quiet | sm | - | reintentar en quiet | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:30` |
| quiz-bank-panel | agregar / agregada | toggle | GenericButton | `row.added ? 'ghost' : 'secondary'` | sm | - | selección con variante dinámica | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:71` |
| quiz-bank-panel | myQuiz.composer.closeBankBack | volver | GenericButton | quiet | sm | - | cancelar en quiet | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-bank-panel.component.html:149` |
| quiz-question-row | bloquear / desbloquear puntos | toggle | GenericButton iconOnly | `current.locked ? 'gold' : 'ghost'` | sm | - | selección con variante dinámica (sin `aria-pressed`) | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-question-row.component.html:30` |
| quiz-question-row | myQuiz.actions.remove | destructiva | GenericButton | ghost (destructive) | sm | no (ítem de un borrador, compose-quiz-page.component.html:115) | - | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-question-row.component.html:75` |
| quiz-score-footer | ? ayuda | solo ícono | button genericButton iconOnly | quiet | sm | - | carácter como ícono | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-score-footer.component.html:21` |
| theory-choice-editor | marcar correcta | selección | button nativo (`correct-selector-btn`) | - | - | - | `<button>` nativo con CSS propio | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-choice-editor.component.html:65` |
| theory-choice-editor | bloquear peso | toggle | GenericButton | `isWeightLocked($index) ? 'gold' : 'ghost'` | sm | - | selección con variante dinámica | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-choice-editor.component.html:96` |
| theory-choice-editor | ✕ quitar opción | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | carácter como ícono; **sin nombre accesible** (el `[title]` queda en el host, el botón interno se llama "✕"); ghost sin destructive | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-choice-editor.component.html:118` |
| theory-choice-editor | theoryForm.addOption | primaria | GenericButton | cyan | sm | - | variante legacy | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-choice-editor.component.html:148` |
| theory-cloze-editor | marcar correcta | selección | button nativo (`correct-selector-btn`) | - | - | - | `<button>` nativo con CSS propio | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-cloze-editor.component.html:76` |
| theory-cloze-editor | ✕ quitar opción / respuesta | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | carácter como ícono; **sin nombre accesible**; ghost sin destructive | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-cloze-editor.component.html:99,158` |
| theory-cloze-editor | theoryForm.addOption / addAcceptedAnswer | primaria | GenericButton | cyan | sm | - | variante legacy | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-cloze-editor.component.html:112,171` |
| theory-cloze-editor | Verdadero / Falso | selección | GenericButton | `correctValue ? 'green' : 'ghost'` / `correctValue ? 'ghost' : 'magenta'` | sm | - | variante legacy dinámica; selección con variante dinámica (usar GenericSegmented) | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-cloze-editor.component.html:123,131` |
| theory-item-form | Verdadero / Falso | selección | GenericButton | `tfCorrectValue() ? 'green' : 'ghost'` / `? 'ghost' : 'magenta'` | sm | - | variante legacy dinámica; selección con variante dinámica (usar GenericSegmented) | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:21,29` |
| theory-item-form | theoryForm.removeCode | destructiva | GenericButton | ghost (destructive) | sm | no (ítem de un borrador) | - | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:92` |
| theory-item-form | ✕ quitar respuesta / opción / variable | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | carácter como ícono; **sin nombre accesible**; ghost sin destructive | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:196,349,472` |
| theory-item-form | theoryForm.addVariant / insertMarker / addAnotherGap / addVariable | primaria | GenericButton | cyan | sm | - | variante legacy | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:210,289,372,486` |
| theory-item-form | theoryForm.removeGap | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:312` |
| theory-item-form | marcar correcta | selección | button nativo (`correct-selector-btn`) | - | - | - | `<button>` nativo con CSS propio | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:326` |
| theory-matching-editor | ✕ quitar concepto / opción | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | carácter como ícono; **sin nombre accesible**; ghost sin destructive | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-matching-editor.component.html:24,57` |
| theory-matching-editor | theoryForm.addConcept / addOption | primaria | GenericButton | cyan | sm | - | variante legacy | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-matching-editor.component.html:36,69` |
| theory-ordering-editor | ▲ / ▼ mover | reordenar | button nativo (`move-btn`) | - | - | - | `<button>` nativo con CSS propio; carácter como ícono; **sin nombre accesible** | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-ordering-editor.component.html:23,32` |
| theory-ordering-editor | ✕ quitar ítem | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | carácter como ícono; **sin nombre accesible**; ghost sin destructive | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-ordering-editor.component.html:43` |
| theory-ordering-editor | theoryForm.addItem | primaria | GenericButton | cyan | sm | - | variante legacy | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-ordering-editor.component.html:57` |
| toggle-switch | interruptor | selección | button nativo (`switch`) | - | - | - | `<button>` nativo con CSS propio (usar GenericSwitch) | `src/app/features/challenges/theoretical-challenges/ui/toggle-switch/toggle-switch.component.ts:13` |
| challenge-side-panel | challengeForm.cancel | cancelar | GenericButton | secondary | sm | - | cancelar en secondary | `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:126` |
| challenge-side-panel | teacherCatalog.remove | destructiva | GenericButton | ghost (destructive) | sm | sí, modal del padre (challenge-list-page.component.html:225) | - | `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:342` |
| field-help | ? ayuda | solo ícono | button nativo (`field-help`) | - | - | - | `<button>` nativo con CSS propio; carácter como ícono | `src/app/features/challenges/ui/field-help/field-help.component.html:3` |

Fuera de la matriz por estar excluidas: 27 acciones de `arcade-walkway`, `rosco-letter-wheel`, `rosco-wheel` (por ejemplo `src/app/features/challenges/theoretical-challenges/ui/arcade-walkway/arcade-walkway.component.html:548,551`, un "Sí / No" con `<button>` nativos dentro de un `role="alertdialog"` propio en `:521`).

### 2.6 Economía y marketplace

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| economy-inventory | accounting.inventory.remove | destructiva | GenericButton | ghost (destructive) | sm | no (ítem de un borrador) | - | `src/app/features/accounting/ui/economy-inventory/economy-inventory.component.html:160` |
| catalog-manage-page | marketplace.goals.manage.navButton / salesSummary.open | navegación | GenericButton | secondary | (md) | - | GenericButton que navega | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:115,118` |
| catalog-manage-page | marketplace.manage.publish / publishFirst | navegación | GenericButton | primary / secondary | (md) / sm | - | GenericButton que navega | `src/app/features/marketplace/pages/catalog-manage-page/catalog-manage-page.component.ts:122,162` |
| course-goals-manage-page | marketplace.goals.manage.create / createFirst | navegación | GenericButton | primary | (md) / sm | - | GenericButton que navega | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:103,175` |
| course-goals-manage-page | actions.viewDetail / actions.edit | navegación | GenericButton | ghost / secondary | sm | - | GenericButton que navega | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:209,230` |
| course-goals-manage-page | actions.discardDraft / actions.cancel | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:240,250` |
| course-goals-manage-page (modal) | modals.cancelConfirm / modals.discardConfirm | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | confirmación armada a mano | `src/app/features/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:302,325` |
| goal-detail-manage-page | actions.edit | navegación | GenericButton | secondary | (md) | - | GenericButton que navega | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:84,95` |
| goal-detail-manage-page | actions.discard / actions.cancel | destructiva | GenericButton | danger | (md) | sí, GenericModal propio | - | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:87,98` |
| goal-detail-manage-page (modal) | modals.cancelConfirm / modals.discardConfirm | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | confirmación armada a mano | `src/app/features/marketplace/pages/goal-detail-manage-page/goal-detail-manage-page.component.ts:327,350` |
| cancel-order | marketplace.cancelOrder.button | destructiva | GenericButton | secondary | sm | sí, GenericModal propio | destructiva en secondary | `src/app/features/marketplace/ui/cancel-order/cancel-order.component.ts:21` |
| cancel-order (modal sm) | marketplace.cancelOrder.confirmButton | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/marketplace/ui/cancel-order/cancel-order.component.ts:62` |
| goal-card | actions.discardDraft / actions.cancel | destructiva | GenericButton | danger | sm | sí, GenericModal del padre (course-goals-manage-page.component.ts:193-194) | - | `src/app/features/marketplace/ui/goal-card/goal-card.component.ts:133,151` |
| goal-form | marketplace.goals.manage.form.cancel | cancelar | GenericButton | quiet | (md) | - | cancelar en quiet | `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:474` |
| offer-form | siguiente / publicar | primaria | GenericButton | `isLastStep() ? 'success' : 'primary'` | (md) | - | variante dinámica para la acción principal | `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:601` |
| offer-purchase | marketplace.shop.cancel | cancelar | button genericButton | quiet | md | - | cancelar en quiet | `src/app/features/marketplace/ui/offer-purchase/offer-purchase.component.ts:65` |
| offer-status-toggle | activar / desactivar oferta | toggle | GenericButton | `active() ? 'ghost' : 'green'` | sm | - | variante legacy dinámica; selección con variante dinámica | `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:72` |
| offer-status-toggle (modal sm) | marketplace.misc.statusToggle.confirm | confirma desactivar | GenericButton | secondary | sm | es el botón que confirma | confirmación destructiva en secondary | `src/app/features/marketplace/ui/offer-status-toggle/offer-status-toggle.component.ts:105` |
| shop-course-card | marketplace.misc.vitrina.shop.ofCourse | navegación | a genericButton | `hasOffers() ? 'secondary' : 'ghost'` | sm | - | variante dinámica | `src/app/features/marketplace/ui/shop-course-card/shop-course-card.component.ts:90` |
| vitrina-card | ver vitrina | navegación | a genericButton | `isEmpty() ? 'primary' : 'secondary'` | sm | - | variante dinámica | `src/app/features/marketplace/ui/vitrina-card/vitrina-card.component.ts:129` |

### 2.7 Roadmap, mundos y gamificación

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| harbor-page | ← volver | volver | GenericButton | ghost | sm | - | GenericButton con routerLink; carácter como ícono (usar GenericBackLink) | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts:87` |
| harbor-page | courses.harbor.retry | reintentar | GenericButton | primary | sm | - | reintentar en primary | `src/app/features/harbor/pages/harbor-page/harbor-page.component.ts:120` |
| harbor-avatar-hud | ✕ cerrar | cerrar | GenericButton iconOnly | ghost | sm | - | carácter como ícono | `src/app/features/harbor/ui/harbor-avatar-hud/harbor-avatar-hud.component.ts:278` |
| harbor-course-sidebar | ▲ expandir | toggle | button genericButton | quiet | (md) | - | carácter como ícono | `src/app/features/harbor/ui/harbor-course-sidebar/harbor-course-sidebar.component.ts:74` |
| hud-option-carousel | ‹ / › | paginar | button genericButton | quiet | (md) | - | carácter como ícono | `src/app/features/harbor/ui/hud-option-carousel/hud-option-carousel.component.ts:23,54` |
| ranking-page | ranking.picker.retry / ranking.page.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/ranking/pages/ranking-page/ranking-page.component.html:44,110` |
| ranking-detail | badges.mine.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/ranking/ui/ranking-detail/ranking-detail.component.html:129` |
| roadmap-section-nodes | ↑ / ↓ mover | reordenar | GenericButton | ghost | sm | - | carácter como ícono | `src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.html:91,100` |
| roadmap-section-nodes | ✕ quitar nodo / material | destructiva | GenericButton | danger | sm | sí, GenericModal (roadmap-section-nodes.component.ts:502-505, .html:219) | carácter como ícono | `src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.html:118` |
| roadmap-section-nodes | `.tpi-linkbtn` | - | ::ng-deep | - | - | - | estilo del kit sobrescrito | `src/app/features/roadmap/embeds/section-nodes/roadmap-section-nodes.component.css:125-128` |
| avatar-editor-page | avatarEditor.toCourses | navegación | GenericButton | ghost | sm | - | GenericButton con routerLink | `src/app/features/roadmap/pages/avatar-editor-page/avatar-editor-page.component.html:2` |
| badges-catalog-page | badges.catalog.back | volver | GenericButton | ghost | sm | - | GenericButton con routerLink (usar GenericBackLink) | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:12` |
| badges-catalog-page | elegir ícono | selección | button genericButton | `iconSel() === code ? 'primary' : 'ghost'` | (md) | - | selección con variante dinámica | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:59` |
| badges-catalog-page | badges.catalog.create / cancel | primaria + cancelar | GenericButton | primary → ghost | - | - | orden invertido | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:129` |
| badges-catalog-page | badges.catalog.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:158` |
| course-map-page | ✕ cerrar panel | cerrar | GenericButton | ghost | sm | - | carácter como ícono; **sin nombre accesible** | `src/app/features/roadmap/pages/course-map-page/course-map-page.component.html:157` |
| course-map-page | courseMap.delete | destructiva | GenericButton | danger | sm | **NO** (course-map-page.component.ts:519-524) | destructiva sin confirmación | `src/app/features/roadmap/pages/course-map-page/course-map-page.component.html:191` |
| course-map-page | courseMap.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/roadmap/pages/course-map-page/course-map-page.component.html:303` |
| group-progress-page | groupProgress.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:89,126` |
| group-progress-page | groupProgress.rankingLink | navegación | a nativo (`note-link`) | - | - | - | `<a>` con estilo de botón propio | `src/app/features/roadmap/pages/group-progress-page/group-progress-page.component.ts:180` |
| hex-world-page | hexWorld.retry | reintentar | GenericButton | primary | sm | - | reintentar en primary | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:112,143,444` |
| hex-world-page | hexWorld.keepExploring | cancelar | GenericButton | link | sm | - | cancelar en link | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:284` |
| hex-world-page | marcar leído | toggle | GenericButton | `d.readByMe ? 'gold' : 'primary'` | sm | - | selección con variante dinámica | `src/app/features/roadmap/pages/hex-world-page/hex-world-page.component.html:311` |
| my-inventory-page | inventoryRm.back | volver | GenericButton | ghost | sm | - | GenericButton con routerLink (usar GenericBackLink) | `src/app/features/roadmap/pages/my-inventory-page/my-inventory-page.component.html:3` |
| teacher-home-page | teacherHome.edit / badges / openFromCourse | navegación | GenericButton | (primary) / gold / secondary | sm | - | GenericButton con routerLink | `src/app/features/roadmap/pages/teacher-home-page/teacher-home-page.component.html:60,66,73` |
| entity-editor-dialog (drawer) | ítem del desafío | menú | button nativo (`dropdown-menu-item`) | - | - | - | `<button>` nativo con CSS propio (usar GenericCombobox) | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:203` |
| entity-editor-dialog (drawer) | elegir ícono 3D | selección | button nativo (`icon-option`) | - | - | - | `<button>` nativo; ya marcado `ui-kit#164` | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:275` |
| npc-dialogue | saltar texto | secundaria | button nativo | - | - | - | `<button>` nativo con CSS propio | `src/app/features/roadmap/ui/npc-dialogue/npc-dialogue.component.ts:95` |
| rules-wizard (drawer) | rulesWizard.group.remove | destructiva | GenericButton | ghost | sm | no (ítem de un borrador) | destructiva ghost sin destructive | `src/app/features/roadmap/ui/rules-wizard/rules-wizard.component.ts:161` |
| student-badges | badges.mine.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/roadmap/ui/student-badges/student-badges.component.html:8` |

### 2.8 Social, tutor IA y encuestas

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| admin-support-page | elegir usuario | selección | button nativo (`support__user`) | - | - | - | `<button>` nativo con CSS propio | `src/app/features/chat/pages/admin-support-page/admin-support-page.component.ts:71` |
| chat-desk | elegir curso | selección | GenericButton | `selectedCourse()?.id === course.id ? 'primary' : 'secondary'` | sm | - | selección con variante dinámica | `src/app/features/chat/pages/chat-desk/chat-desk.component.ts:95` |
| appeal-card | Bloquear (texto fijo) | destructiva | GenericButton | danger | md | sí, modal del padre (professor-appeals-inbox.component.ts:140, 388-389) | texto sin `t` | `src/app/features/chat/ui/appeal-card/appeal-card.component.ts:150` |
| chat-panel-list | chat.panel.error.retry | reintentar | button genericButton | secondary | (md) | - | reintentar en secondary | `src/app/features/chat/ui/chat-panel-list/chat-panel-list.component.html:30` |
| teacher-student-picker | elegir comisión | selección | GenericButton | `cohort.id === selectedCohortId() ? 'primary' : 'ghost'` | sm | - | selección con variante dinámica | `src/app/features/chat/ui/teacher-student-picker/teacher-student-picker.component.ts:48` |
| external-group-links | Unirme a Telegram / Discord (texto fijo) | navegación externa | a nativo (`links__join`) | - | - | - | `<a>` con estilo de botón propio; texto sin `t` | `src/app/features/notifications/ui/external-group-links/external-group-links.component.ts:13,18` |

### 2.9 Perfil

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| access-history-panel | profile.accessHistory.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/profile/pages/access-history-panel/access-history-panel.component.ts:79` |
| profile-page | profile.professor.action / admin.access / security.manageSessions | navegación | GenericButton | primary | sm | - | GenericButton que navega; 6 `primary` en la plantilla | `src/app/features/profile/pages/profile-page/profile-page.component.html:75,109,280` |
| profile-page | navbar.account.signOut | destructiva | GenericButton | ghost (destructive) | sm | sí, GenericModal propio (`:478`) | - | `src/app/features/profile/pages/profile-page/profile-page.component.html:296` |
| profile-page (modal sm) | navbar.account.signOut | confirma | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/profile/pages/profile-page/profile-page.component.html:488` |
| profile-page | profile.terms.upcomingWithdraw | destructiva | GenericButton | ghost | sm | **NO** (profile-page.component.ts:737-745) | destructiva ghost sin destructive; sin confirmación | `src/app/features/profile/pages/profile-page/profile-page.component.html:401` |
| profile-page | profile.terms.revoke | destructiva | GenericButton | ghost | sm | sí, GenericModal propio | destructiva ghost sin destructive | `src/app/features/profile/pages/profile-page/profile-page.component.html:460` |
| profile-page (modal sm) | profile.terms.revoke | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/profile/pages/profile-page/profile-page.component.html:507` |
| accent-picker | preset de color | selección | button nativo (`palette`) | - | - | - | `<button>` nativo con CSS propio | `src/app/features/profile/ui/accent-picker/accent-picker.component.html:6` |
| banner-crop-dialog (drawer) | − / + zoom | secundaria | GenericButton | quiet | sm | - | carácter como ícono | `src/app/features/profile/ui/banner-crop-dialog/banner-crop-dialog.component.ts:107,119` |
| google-account-card | profile.googleAccount.confirm / cancel | primaria + cancelar | GenericButton | primary → ghost | - | - | orden invertido | `src/app/features/profile/ui/google-account-card/google-account-card.component.html:26` |
| google-account-card | profile.googleAccount.unlink | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/profile/ui/google-account-card/google-account-card.component.html:10` |
| google-account-card (modal sm) | profile.googleAccount.unlink | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/profile/ui/google-account-card/google-account-card.component.html:78` |
| linked-providers | Desvincular (texto fijo) | destructiva | GenericButton | ghost | sm | sí, GenericModal propio | destructiva ghost sin destructive; texto sin `t` | `src/app/features/profile/ui/linked-providers/linked-providers.component.html:17` |
| linked-providers (modal sm) | "Sí, desvincular" (texto fijo) | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano; texto sin `t` | `src/app/features/profile/ui/linked-providers/linked-providers.component.html:54` |
| profile-bio | profile.bio.cancel | cancelar | GenericButton | quiet | sm | - | cancelar en quiet | `src/app/features/profile/ui/profile-bio/profile-bio.component.ts:49` |
| profile-identity | profile.banner.remove | destructiva | GenericButton | quiet (destructive) | sm | no (ítem de un borrador) | - | `src/app/features/profile/ui/profile-identity/profile-identity.component.ts:68` |
| secondary-email-card | profile.secondaryEmail.remove | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:41` |
| secondary-email-card (modal sm) | profile.secondaryEmail.remove | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:104` |
| totp-card | profile.totp.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/profile/ui/totp-card/totp-card.component.html:9` |
| totp-card | profile.totp.disable | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/profile/ui/totp-card/totp-card.component.html:34` |
| totp-card (modal sm) | profile.totp.disable | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/profile/ui/totp-card/totp-card.component.html:219` |

### 2.10 Backoffice y gobierno de IA

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| user-create-page | admin.userCreate.backToUsers | volver | a nativo (`back-link`) | - | - | - | "Volver" a mano (usar GenericBackLink) | `src/app/features/admin/pages/user-create-page/user-create-page.component.html:26` |
| user-delete-dialog (modal sm) | Eliminar definitivamente (texto fijo) | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma (paso con contraseña y código) | componente propio sobre GenericModal; texto sin `t` | `src/app/features/admin/pages/user-delete-dialog/user-delete-dialog.component.html:58` |
| user-role-page | ← Volver a usuarios (texto fijo) | volver | a nativo (`back-link`) | - | - | - | "Volver" a mano (usar GenericBackLink); texto sin `t` | `src/app/features/admin/pages/user-role-page/user-role-page.component.html:19` |
| user-role-page | elegir rol | selección | button nativo (`role-chip`) | - | - | - | `<button>` nativo con CSS propio (usar GenericRadioGroup u GenericOptionCards) | `src/app/features/admin/pages/user-role-page/user-role-page.component.html:34` |
| users-list-page | ordenar por usuario, email, rol, estado, alta | ordenar columna | button nativo (`tpi-th-content sort`) | - | - | - | `<button>` nativo con CSS propio (usar `GenericTable` `sortable`) | `src/app/features/admin/pages/users-list-page/users-list-page.component.html:114,122,130,142,154` |
| users-list-page | Eliminar (menú de fila, texto fijo) | destructiva | ítem `danger: true` de `GenericDropdown` | - | - | sí, `user-delete-dialog` (users-list-page.component.ts:369-376) | texto sin `t` | `src/app/features/admin/pages/users-list-page/users-list-page.component.ts:98`, `src/app/features/admin/pages/users-list-page/users-list-page.component.html:199` |
| whitelist-admin-page | Quitar | destructiva | GenericButton | ghost (destructive) | sm | sí, GenericModal propio | - | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:133` |
| whitelist-admin-page | Rechazar | destructiva | GenericButton | secondary | sm | sí, GenericModal propio | destructiva en secondary | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:257` |
| whitelist-admin-page (modal sm) | Rechazar / Quitar | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | confirmación armada a mano | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:391,414` |
| parameter-value-editor | quitar campo / opción | destructiva | button genericIconButton | - | sm | no (ítem de un borrador) | `aria-label` con texto fijo "Quitar " | `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-value-editor/parameter-value-editor.component.ts:51,131` |
| parameter-confirm-dialog | confirmar cambio de parámetro | confirma | `alertdialog` propio sobre GenericCallout + 2 GenericButton | ghost + `confirmVariant()` | (md) | es la confirmación | duplica GenericConfirmModal | `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-confirm-dialog/parameter-confirm-dialog.component.ts:32-50` |
| freshness-header-badge | abrir detalle | menú | button nativo (`trigger`) | - | - | - | `<button>` nativo con CSS propio (usar GenericPopover) | `src/app/features/admin/slices/06-ingestion-monitor/ui/freshness-header-badge/freshness-header-badge.component.ts:122` |
| ingestion-summary-panel | ver eventos de la fuente | seleccionar | button nativo (`source-open`) | - | - | - | `<button>` nativo con CSS propio | `src/app/features/admin/slices/06-ingestion-monitor/ui/ingestion-summary-panel/ingestion-summary-panel.component.ts:85` |
| admin-dashboard-home | changes.link / riskChart.link / csatChart.link | navegación | a nativo (`panel-link`) | - | - | - | `<a>` con estilo de botón propio | `src/app/features/admin/slices/07-admin-dashboard-shell/admin-dashboard-home.component.html:113,151,199` |
| attention-queue | item.action | navegación | a nativo (`action`) | - | - | - | `<a>` con estilo de botón propio | `src/app/features/admin/slices/07-admin-dashboard-shell/ui/attention-queue/attention-queue.component.ts:34` |
| admin-error-banner | Descartar (texto fijo) | descartar aviso | GenericButton | ghost | sm | no (solo oculta el aviso) | texto sin `t` | `src/app/features/admin/slices/08-resilience-error-api/ui/admin-error-banner.component.ts:33` |
| llm-remove-provider-modal (modal sm) | goToModels + remove | confirma destructiva | GenericButton | ghost → primary → danger | (md) | es la confirmación | componente propio sobre GenericModal; dos acciones enfatizadas en el mismo pie | `src/app/features/admin/slices/09-llm-providers/ui/llm-remove-provider-modal/llm-remove-provider-modal.component.html:24,28` |
| llm-function-card | admin.llm.functions.removeBackup / discard | destructiva | GenericButton | ghost | sm | no | destructiva ghost sin destructive | `src/app/features/admin/slices/10-llm-models/ui/llm-function-card/llm-function-card.component.html:107,160` |
| admin-audit-filters | tipo de evento | menú | button nativo (`dropdown-trigger`) | - | - | - | `<button>` nativo con CSS propio (usar GenericSelect/GenericCombobox) | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-filters/admin-audit-filters.component.html:25` |
| admin-audit-table | copiar traza | secundaria | button nativo (`copy-btn`) | - | - | - | `<button>` nativo con CSS propio (usar GenericButton iconOnly) | `src/app/features/admin/slices/11-admin-audit/ui/admin-audit-table/admin-audit-table.component.ts:90` |
| alerts-page (modal sm) | Eliminar umbral (texto fijo) | confirma destructiva | GenericButton | danger | (md) | es el botón que confirma | confirmación armada a mano; texto sin `t` | `src/app/features/admin/slices/14-alerts/pages/alerts-page/alerts-page.component.html:92` |
| ai-consumption-timeseries-page | retryComparison | reintentar | GenericButton | link | (md) | - | reintentar en link | `src/app/features/admin/slices/17-ai-consumption/pages/ai-consumption-timeseries-page/ai-consumption-timeseries-page.component.html:63` |
| domain-detail-page | backToRanking | volver | GenericButton | secondary | sm | - | GenericButton que navega (usar GenericBackLink) | `src/app/features/admin/slices/17-ai-consumption/pages/domain-detail-page/domain-detail-page.component.ts:56` |
| consumption-state | admin.aiConsumption.state.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/admin/slices/17-ai-consumption/ui/consumption-state/consumption-state.component.ts:74` |
| domains-ranking-cards / domains-ranking-table | viewDetail | navegación | a nativo (`detail-link`, `action-link`) | - | - | - | `<a>` con estilo de botón propio | `src/app/features/admin/slices/17-ai-consumption/ui/domains-ranking-cards/domains-ranking-cards.component.ts:51`, `src/app/features/admin/slices/17-ai-consumption/ui/domains-ranking-table/domains-ranking-table.component.ts:86` |
| legal-terms-page | admin.legalTerms.delete | destructiva | GenericButton | danger | sm | sí, GenericModal propio | - | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:72` |
| legal-terms-page (modal sm) | delete / cancelSchedule | confirma destructiva | GenericButton | danger | sm | es el botón que confirma | confirmación armada a mano | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:302,328` |
| system-settings-page (drawer sm) | admin.settings.confirm.cancel | cancelar | GenericButton | secondary | (md) | - | cancelar en secondary; GenericDrawer usado como confirmación | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:35,61` |
| system-settings-page | admin.settings.load.retry | reintentar | GenericButton | secondary | sm | - | reintentar en secondary | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:74` |
| system-settings-page (modal sm) | admin.settings.leave.stay | cancelar | GenericButton | quiet | (md) | - | cancelar en quiet | `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:101` |
| system-settings-form | admin.settings.actions.discard | descartar cambios | GenericButton | secondary | (md) | no (revierte el borrador local, system-settings-page.component.ts:28, 352-355) | destructiva en secondary | `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:185` |
| multi-select-dropdown | abrir / Limpiar | menú | button nativo (`dropdown-trigger`, `clear-link-btn`) | - | - | - | `<button>` nativo con CSS propio (usar GenericCombobox o GenericFilterChips) | `src/app/features/admin/ui/multi-select-dropdown/multi-select-dropdown.component.html:3,46` |
| trigger-form-modal | × cerrar | cerrar | button nativo (`close-button`) dentro de un diálogo propio | - | - | - | modal hecho a mano (`modal-backdrop`, `role="dialog"`) en lugar de GenericModal | `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:58-71` |
| trigger-status-dialog | × cerrar | cerrar | button nativo (`close-button`) dentro de un diálogo propio | - | - | - | diálogo de confirmación hecho a mano en lugar de GenericConfirmModal | `src/app/features/admin/ui/trigger-status-dialog/trigger-status-dialog.component.ts:42-57` |
| trigger-status-dialog | activar / desactivar | confirma | GenericButton | `isDeactivating() ? 'secondary' : 'primary'` | md | es la confirmación | desactivar confirmado con `secondary` | `src/app/features/admin/ui/trigger-status-dialog/trigger-status-dialog.component.ts:157` |
| course-calibration-page (ia-governance) | Ver todas las alertas (texto fijo) | navegación | GenericButton | ghost | sm | - | GenericButton con routerLink; texto sin `t` | `src/app/features/ia-governance/pages/course-calibration-page/course-calibration-page.component.ts:69` |

### 2.11 Shell (`core/layout`)

| Pantalla / componente | Acción | Intención | Componente | variant | size | Confirmación | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| bottom-nav | navbar.more | toggle | button nativo (`item`) | - | - | - | `<button>` nativo con CSS propio (el kit tiene GenericSidebar, que pasa a barra inferior) | `src/app/core/layout/bottom-nav/bottom-nav.component.ts:31` |
| bottom-nav | ítems de "más" | navegación | a nativo (`more-link`) | - | - | - | `<a>` con estilo propio | `src/app/core/layout/bottom-nav/bottom-nav.component.ts:48` |
| topbar | tema claro / oscuro | toggle | button genericIconButton | - | (md) | - | conforme (`genericIconButton` es el botón del topbar) | `src/app/core/layout/topbar/topbar.component.html:33` |
| topbar | menú de cuenta | menú | button nativo (`me-chip`) | - | - | - | `<button>` nativo con CSS propio (usar GenericAccountMenu) | `src/app/core/layout/topbar/topbar.component.html:47` |
| topbar | navbar.account.signOut | destructiva | button nativo (`menu-item danger`) | - | - | **NO** (topbar.component.ts:193-196; en perfil y en cuenta pendiente sí se confirma) | `<button>` nativo con CSS propio; cerrar sesión se confirma en un lugar y en otro no | `src/app/core/layout/topbar/topbar.component.html:135` |

## 3. Desvíos ordenados por impacto

Orden: primero lo que el usuario ve o sufre (pérdida de datos, accesibilidad), después por cantidad de pantallas.

| # | Desvío | Usos | Archivos | Features | Lo ve el usuario | Evidencia (ejemplos) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Acción destructiva sin confirmación** (5 que cambian datos + cerrar sesión desde el topbar) | 6 | 6 | courses, challenges, profile, roadmap, core/layout | Sí: borra o cambia datos con un clic | `attendance-statuses-editor.component.ts:137` (borra en el servidor, `attendance-settings-page.component.ts:472-476`), `section-resources-editor.component.ts:174` (DELETE, `section-settings-page.component.ts:509-514`), `draft-question-card.component.ts:261`, `profile-page.component.html:401`, `course-map-page.component.html:191`, `topbar.component.html:135` |
| 2 | **Confirmación armada a mano en vez de `GenericConfirmModal`** | 49: 42 modales de dos botones + 4 componentes propios más + 1 `alertdialog` propio + 1 diálogo hecho a mano + 1 drawer | 39 | admin, auth, challenges, course-calibration, courses, marketplace, profile, roadmap | Sí: el foco inicial, el cierre al hacer clic afuera (`GenericModal` lo permite por defecto, `fesm2022/2026-p4-fe-ui.mjs:813`; `GenericConfirmModal` no, `d.ts:355-358`), el tamaño (sm 31, md 4, sin `size` 7) y el rol (`dialog` contra `alertdialog`) cambian entre pantallas. `cdkFocusInitial` aparece 24 veces para 42 confirmaciones | `whitelist-admin-page.component.html:374,401`, `profile-page.component.html:478,494`, `challenge-delete-modal.component.html:1`, `section-delete-confirm-modal.component.ts:21`, `parameter-confirm-dialog.component.ts:32`, `trigger-status-dialog.component.ts:42`, `system-settings-page.component.html:35` |
| 3 | **Botón de solo ícono sin nombre accesible** | 12 | 6 | challenges, roadmap | Sí (lector de pantalla): se anuncia "✕" o "flecha" | `theory-item-form.component.html:196,349,472` (`[title]` en el host no nombra al botón interno), `theory-ordering-editor.component.html:23,32`, `course-map-page.component.html:157` |
| 4 | **`<button>` nativo con CSS propio** | 72 (+16 excluidos) | 35 | admin, challenges, chat, courses, onboarding, profile, roadmap, core/layout | Sí: foco, hover y tamaños distintos al kit | `course-cohort-form-modal.component.ts` (15 botones), `cohort-participants-table.component.html:11-164`, `users-list-page.component.html:114-154`, `challenge-content-page.component.ts:582-602`, `topbar.component.html:47,135` |
| 5 | **Disparador destructivo sin señal de peligro** (`ghost`/`quiet` sin `destructive`, o `secondary`) | 41 + 5 | 29 + 5 | admin, auth, challenges, course-calibration, courses, marketplace, profile | Sí: "Eliminar" se ve igual que "Editar" | `profile-page.component.html:460`, `linked-providers.component.html:17`, `golden-set-versions-tab.component.html:72`, `whitelist-admin-page.component.html:257` (`secondary`), `cancel-order.component.ts:21` (`secondary`) |
| 6 | **"Reintentar" en 6 variantes** | 41 fuera de `ghost` | 34 | admin, auth, challenges, chat, course-calibration, courses, harbor, onboarding, profile, ranking, roadmap | Sí | `ghost` en 153 usos; `secondary` en `ranking-page.component.html:44,110`, `primary` en `hex-world-page.component.html:112,143,444` y `harbor-page.component.ts:120`, `link` en `ai-consumption-timeseries-page.component.html:63` |
| 7 | **Botones que navegan** (`GenericButton` con `(click)` a una ruta o con `routerLink`) | 42 | 25 | admin, auth, challenges, courses, dashboard, harbor, ia-governance, marketplace, profile, roadmap | Sí: no se puede abrir en otra pestaña ni copiar el enlace; regla UI-031 | `catalog-manage-page.component.ts:115-162`, `profile-page.component.html:75,109,280`, `teacher-home-page.component.html:60-73` |
| 8 | **Selección o pestañas con `[variant]` ternario** | 26 (+24 `<button>` nativos de pestaña o selección en 15 archivos) | 20 | admin, challenges, chat, courses, marketplace, roadmap | Sí: sin `aria-pressed`/`aria-selected`, el estado solo se ve por color | `cohort-participants-page.component.html:4,14`, `theory-item-form.component.html:21,29`, `pending-requests-page.component.ts:65` |
| 9 | **"Cancelar" en 4 variantes** | 21 fuera de `ghost` | 17 | admin, challenges, courses, marketplace, profile, roadmap | Sí, menor | El mismo "Salir sin guardar": `quiet` en `challenge-create-page.component.html:329` y `system-settings-page.component.html:101`, `ghost` en `template-authoring-v2-page.component.ts:456` y `calibration-run-page.component.html:183`; `secondary` en `sokoban-play-page.component.html:77` |
| 10 | **Carácter como ícono** (✕ ‹ › ↑ ↓ ▲ ▼ + − ? ⠿ ←) | 32 (+4 excluidos) | 18 | challenges, courses, dashboard, harbor, profile, roadmap | Sí: se ve distinto en sober y arcade; regla UI-057 | `recent-courses.component.ts:41,53`, `roadmap-section-nodes.component.html:91,100,118`, `banner-crop-dialog.component.ts:107,119` |
| 11 | **Variantes legacy** (`cyan`, `magenta`, `green`) | 23 + 5 dinámicas | 17 | challenges, courses, marketplace, onboarding | Sí: `magenta` se ve `secondary`, por eso confirmar un descarte en `question-editor-page.component.html:131` no se ve rojo | `theory-item-form.component.html:210-486`, `section-form-modal.component.ts:111`, `avatar-selection-page.component.ts:30` |
| 12 | **`<a>` con estilo de botón propio y "Volver" a mano** | 16 + 4 | 15 | admin, course-calibration, courses, challenges, notifications, roadmap, core/layout | Sí | `admin-dashboard-home.component.html:113,151,199`, `user-role-page.component.html:19`, `quiz-preview-page.component.ts:28`. `GenericBackLink` ya se usa 21 veces |
| 13 | **Orden invertido** (acción principal a la izquierda) | 5 de 94 pares | 5 | challenges, profile, roadmap | Sí | `draft-conflict-dialog.component.ts:62`, `google-account-card.component.html:26`, `badges-catalog-page.component.html:129`, `challenge-detail-page.component.html:254`, `template-authoring-v2-page.component.ts:324`. Los otros 89 pares ponen "Cancelar" a la izquierda, igual que `GenericConfirmModal` |
| 14 | **Tamaño mezclado en pies de modal** | 78 `sm` / 92 `md` | 27 / 37 | todas | Sí, menor | `legal-terms-page.component.html:293` (sm) contra `whitelist-admin-page.component.html:401` (md). `GenericConfirmModal` usa el tamaño por defecto (`md`) |
| 15 | **Más de una acción `primary` por plantilla** | 22 plantillas con 3 o más | 22 | varias | Sí, menor (UI-035, revisión humana) | `hex-world-page.component.html` (10), `profile-page.component.html` (6), `totp-card.component.html` (5) |
| 16 | **`::ng-deep` sobre clases del kit** | 4 | 4 | courses, roadmap | No directamente; rompe con cada versión del kit | `attendance-start-page.component.ts:183`, `section-resources-container.component.css:55-58`, `section-resource-list.component.ts:141`, `roadmap-section-nodes.component.css:125-128` |

No se encontró ningún "Eliminar" en `primary`. Lo más cercano: confirmar una desactivación en `secondary` (`offer-status-toggle.component.ts:105`, `trigger-status-dialog.component.ts:157`) y confirmar un descarte en `magenta`, que se ve `secondary` (`question-editor-page.component.html:131`). "Cerrar sesión" tiene tres comportamientos: con confirmación en `profile-page.component.html:478` y `account-pending-page.component.html:90`, y sin confirmación desde el menú del topbar (`topbar.component.ts:193-196`).

## 4. Propuesta de estándar

### 4.1 Componente según el elemento

| Necesidad | Usar | No usar |
| --- | --- | --- |
| Ejecutar una acción | `<generic-button>` | `<button>` nativo con CSS propio |
| Navegar (ruta interna o URL) | `<a genericButton routerLink>` (`d.ts:291`) | `GenericButton` con `(click)="router.navigate()"` o con `routerLink` |
| Volver a la pantalla anterior | `<generic-back-link [link] label>` (`d.ts:3231`) | `<a class="back-link">←`, `GenericButton` con `goBack()` |
| Solo ícono | `<generic-button iconOnly [ariaLabel]>` con `<generic-icon name>` adentro (`d.ts:254,257`); en un link, `<a genericButton iconOnly [attr.aria-label]>` | Caracteres (✕ ‹ ›), `[title]` como nombre |
| Botón cuadrado del shell (topbar) | `button[genericIconButton]` (`d.ts:3490`) | En el contenido de las pantallas |
| Elegir una opción entre pocas | `GenericSegmented` (`d.ts:3087`), `GenericFilterChips` (`d.ts:3110`), `GenericTabs`, `GenericSwitch`, `GenericRadioGroup` | `[variant]="activo ? 'primary' : 'ghost'"` |
| Varias acciones por fila | `GenericTable` `[actions]` con `danger: true` (`d.ts:561-572`) o `GenericDropdown iconOnly` (`d.ts:485-518`) | Columnas de botones sueltos |
| Ordenar una columna | `GenericTableColumn.sortable` + `(sortChange)` (`d.ts:550,672`) | `<button class="sort">` en el `<th>` |
| Confirmar una acción | `<generic-confirm-modal>` (`d.ts:372`) | `GenericModal` + dos botones, componentes propios, `alertdialog` propio, drawer |
| Formulario con "Descartar cambios" | `GenericEditView` (`d.ts:2175`), que ya confirma el descarte | Modal propio de "salir sin guardar" |

### 4.2 Intención → variante → tamaño

| Intención | variant | size | Confirmación | Notas |
| --- | --- | --- | --- | --- |
| Primaria (guardar, crear, enviar, confirmar algo no destructivo) | `primary` | `md` (por defecto); `sm` dentro de tarjetas, filas y barras de herramientas; `lg` solo en las pantallas de `auth` | - | Una por región (H-02). Va a la derecha |
| Secundaria (alternativa de la primaria) | `secondary` | igual que la primaria vecina | - | |
| Terciaria / acción de fila (editar, ver, exportar, copiar) | `ghost` | `sm` | - | |
| Cancelar / cerrar / "seguir editando" | `ghost` | igual que la primaria vecina | - | A la izquierda de la primaria |
| Reintentar una carga | `ghost` | `sm` | - | Dentro del callout o empty state del error |
| Quitar un ítem de un borrador (se puede deshacer antes de guardar) | `ghost` + `destructive` + `iconOnly` con ícono `trash` o `close` | `sm` | No | `ariaLabel` con el nombre del ítem |
| Disparar una destructiva en una fila o lista | `ghost` + `destructive` (o ítem `danger: true` del menú de fila) | `sm` | Sí | |
| Disparar la destructiva principal de una pantalla (zona de peligro, detalle) | `danger` | `sm` | Sí | Una sola por pantalla |
| Confirmar una destructiva | `GenericConfirmModal destructive` (pinta `danger` y pone el foco en Cancelar) | por defecto del componente | - | Etiqueta con verbo ("Eliminar"), nunca "Sí" |
| Navegar a otra pantalla | `<a genericButton>` `secondary` (CTA) o `link` (en texto) | `sm` | - | `primary` solo si navegar es la acción principal (por ejemplo "Crear meta") |
| Recompensa o canje (gamificación) | `gold` / `success` | `sm` / `md` | - | Solo en economía y gamificación |
| Legacy `cyan`, `magenta`, `green` | No usar | - | - | Reemplazar por `primary`, `secondary`, `success` (`d.ts:241-242`) |

Sobre "Cancelar": el kit usa `quiet` en sus propios pies (`GenericConfirmModal` y `GenericEditView`, `fesm2022/2026-p4-fe-ui.mjs:924,5158`), pero la app usa `ghost` en 131 de 152 botones de cancelar (98 archivos). Se propone `ghost` porque es lo más común y alinear el kit cuesta dos plantillas contra 131 cambios en la app; se pide en el issue de la sección 5. Si el kit no acepta, el estándar pasa a `quiet` y la tarea 6.0 se hace con un reemplazo mecánico.

### 4.3 Ejemplos

```html
<!-- Pie de un formulario o drawer: cancelar a la izquierda, acción principal a la derecha -->
<div footer class="actions">
  <generic-button variant="ghost" (click)="close()">{{ 'common.actions.cancel' | t }}</generic-button>
  <generic-button type="submit" [disabled]="saving()">
    {{ (saving() ? 'common.actions.saving' : 'common.actions.save') | t }}
  </generic-button>
</div>

<!-- Destructiva en una fila, con confirmación del kit -->
<generic-button
  variant="ghost"
  size="sm"
  destructive
  iconOnly
  [ariaLabel]="'courses.groups.deleteAria' | t: { name: group.name }"
  (click)="pendingDelete.set(group)"
>
  <generic-icon name="trash" />
</generic-button>

<generic-confirm-modal
  [open]="pendingDelete() !== null"
  (openChange)="!$event && pendingDelete.set(null)"
  [title]="'courses.groups.deleteConfirmTitle' | t"
  [message]="'courses.groups.deleteConfirmText' | t: { name: pendingDelete()?.name }"
  [confirmLabel]="'courses.groups.deleteConfirmAction' | t"
  [cancelLabel]="'common.actions.cancel' | t"
  destructive
  (confirmed)="deleteGroup()"
/>

<!-- Navegación con aspecto de botón y "Volver" -->
<generic-back-link [link]="['/courses', cohortId()]" [label]="'courses.layout.backToCourses' | t" />
<a genericButton variant="secondary" size="sm" [routerLink]="['/marketplace/manage', courseId(), 'goals']">
  {{ 'marketplace.goals.manage.navButton' | t }}
</a>

<!-- Selección entre pocas opciones -->
<generic-segmented
  [label]="'theoryForm.correctAnswer' | t"
  [options]="trueFalseOptions()"
  [(value)]="tfCorrectValue"
/>
```

## 5. Faltantes del kit

Borrador de issue para `2026-P4-FE/2026-PIV-TPI-UI-KIT`. No publicado.

> **Título:** feat(ui): estado ocupado en GenericConfirmModal, ícono en GenericButton y estado presionado
>
> **Contexto.** Auditoría de botones y acciones del frontend TPI 2026 (`docs/audits/ui-standardization/09-buttons-actions.md`). La app arma 49 confirmaciones a mano en lugar de usar `GenericConfirmModal` y usa caracteres como íconos en 36 botones. Parte de eso se debe a lo que falta abajo.
>
> **1. `GenericConfirmModal`: estado ocupado y cierre controlado.**
> - Caso de uso: borrar un usuario, una sección, un grupo o un desafío llama al servidor y la app hoy deja el modal abierto con el botón deshabilitado y la etiqueta "Eliminando…" hasta que responde, y muestra el error adentro si falla (`user-delete-dialog.component.html:58`, `challenge-delete-modal.component.html:25`, `section-delete-confirm-modal.component.ts:60`, `cohort-settings-page.component.ts:478`, `cancel-order.component.ts:62`, `active-sessions-page.component.html:130`).
> - Hoy: `confirmed` cierra el diálogo al emitir (`2026-p4-fe-ui.d.ts:388`) y no hay input para deshabilitar ni para cambiar la etiqueta mientras se espera.
> - API propuesta: `busy = input(false)` (deshabilita los dos botones, `aria-busy` en el panel, Esc no cierra), `busyLabel = input('')` (reemplaza `confirmLabel` mientras `busy`), `closeOnConfirm = input(true)` (con `false`, el consumidor cierra con `open.set(false)` cuando termina).
> - Estados: default, foco, ocupado, error (contenido proyectado, ya existe el slot).
> - Accesibilidad: `aria-busy="true"` en el `alertdialog`; el foco se queda en el panel mientras está ocupado; al terminar vuelve al disparador.
>
> **2. `GenericConfirmModal` y `GenericEditView`: variante de "Cancelar".**
> - Ambos usan `quiet` para cancelar (`fesm2022/2026-p4-fe-ui.mjs:924,5158`); la app usa `ghost` en 131 de 152 botones de cancelar. Propuesta: `cancelVariant = input<'ghost' | 'quiet'>('ghost')`, o documentar cuál es la variante oficial de "Cancelar" en el kit.
>
> **3. `GenericButton`: input `icon`.**
> - Caso de uso: 36 botones usan caracteres como ícono (✕ ‹ › ↑ ↓ + − ? ⠿) y otros 25 usan `iconOnly` con el ícono proyectado. `GenericButton` no tiene un input de ícono (`2026-p4-fe-ui.d.ts:248-263`).
> - API propuesta: `icon = input<GenericIconName | undefined>()` e `iconPosition = input<'start' | 'end'>('start')`; con `iconOnly` el ícono es decorativo y el nombre sale de `ariaLabel` (obligatorio).
> - Íconos que faltan en `GenericIconName` (`2026-p4-fe-ui.d.ts:544`): `minus` (alejar zoom, `banner-crop-dialog.component.ts:107`, `course-map-page.component.html:134`), `help` o `question` (`attempt-page.component.ts:272`, `quiz-score-footer.component.html:21`, `field-help.component.html:3`), `grip` para arrastrar (`compose-quiz-page.component.html:117`, `section-reorder-list.component.ts:65`).
>
> **4. `GenericButton`: estado presionado para toggles.**
> - Caso de uso: bloquear o desbloquear los puntos de una pregunta (`quiz-question-row.component.html:30`), marcar como leído (`hex-world-page.component.html:311`), activar o desactivar una oferta (`offer-status-toggle.component.ts:72`). Hoy se resuelve cambiando `variant` con un ternario, sin `aria-pressed`, y el estado solo se ve por color.
> - API propuesta: `pressed = input<boolean | null>(null)`; cuando no es `null`, agrega `aria-pressed` y un estilo de "presionado" que no dependa solo del color (borde o ícono de check). `GenericStat` ya tiene `pressed` (`2026-p4-fe-ui.d.ts:1220`) como referencia.
>
> **Por qué los componentes actuales no alcanzan.** `GenericSegmented` cubre elegir una opción entre varias, pero no un toggle de un solo botón; `GenericModal` sirve para armar la confirmación, pero obliga a cada pantalla a repetir el foco, el rol y los dos botones, y es justamente la variación que hoy hay en 49 lugares.

Gap menor, sin issue propio: no hay control para "arrastrar para reordenar" (`section-reorder-list.component.ts:65`); conviene sumarlo a un issue de listas ordenables si el equipo lo necesita en más pantallas.

## 6. Tareas de migración por feature

Tamaño: S (menos de 1 día), M (1 a 3 días), L (más de 3 días). Cada tarea incluye bajar `.harness/ui-kit-baseline.json` con `npm run check:ui-kit:update` cuando quita `<button>` nativos.

| # | Feature | Tareas | Tamaño |
| --- | --- | --- | --- |
| 6.0 | Transversal | Corregir `CLAUDE.md` y `AGENTS.md:158,207` ("no existe un modal de confirmación") para apuntar a `GenericConfirmModal`. Publicar el issue de la sección 5. Agregar a `docs/skills/overlays-and-disclosure/SKILL.md` la tabla de la sección 4.2 | S |
| 6.1 | `challenges` | Reemplazar `cyan`/`magenta`/`green` en los editores teóricos (`theory-*-editor`, `theory-item-form`, `question-editor-page`, `theory-bank-page`, `resolution-space`, `draft-conflict-dialog`). Cambiar los ✕ y ▲▼ por `iconOnly` + `ariaLabel` (12 sin nombre accesible). Verdadero/Falso y "marcar correcta" a `GenericSegmented`. Pestañas nativas de `challenge-content-page`, `resolution-space`, `workspace-diff-viewer` a `GenericTabs`. Confirmaciones de `challenge-create/detail-page`, `template-authoring-v2-page`, `compose-quiz-page`, `question-editor-page`, `submission-tracking-page`, `sokoban-play-page` y `challenge-delete-modal` a `GenericConfirmModal` (o `GenericEditView` para "salir sin guardar"). Confirmar el descarte de `draft-question-card`. Botones que navegan en `challenge-list-page` y `theory-bank-page` a `<a genericButton>`. Reintentar a `ghost` (12). Decidir si los pads arcade (`calculator-pad`, `parchment-pad`, `typewriter-pad`) entran en la lista de exclusiones | L |
| 6.2 | `courses` + `course-calibration` | Confirmar el borrado de estados de asistencia y de recursos de sección. `course-cohort-form-modal`: 15 botones nativos a `GenericSegmented` y `GenericCombobox`. Orden de columnas de `cohort-participants-table` a `GenericTable` `sortable`. 10 confirmaciones (`cohort-groups-page`, `cohort-settings-page`, `cohort-participants-page`, `cohort-archive-card`, `section-delete-confirm-modal`, `attendance-settings-page`, golden sets, rubric packs) a `GenericConfirmModal`. "Volver" con `GenericButton` a `GenericBackLink` (5). `cyan`/`green` (4). Pestañas de `cohort-participants-page` a `GenericTabs`. Quitar `::ng-deep` de `attendance-start-page`, `section-resources-container`, `section-resource-list`. Agregar `destructive` a 12 disparadores | L |
| 6.3 | `admin` + `ia-governance` | `trigger-form-modal` y `trigger-status-dialog` a `GenericModal` / `GenericConfirmModal`. `parameter-confirm-dialog` a `GenericConfirmModal` (o dejarlo inline y documentarlo como patrón). Orden de columnas de `users-list-page` a `GenericTable` `sortable`. `multi-select-dropdown` y `admin-audit-filters` a `GenericCombobox`. Links propios de `admin-dashboard-home`, `attention-queue`, `domains-ranking-*` a `<a genericButton variant="link">`. "Volver" de `user-create-page` y `user-role-page` a `GenericBackLink`. 7 confirmaciones (`whitelist-admin-page`, `alerts-page`, `legal-terms-page`, `system-settings-page`, `llm-remove-provider-modal`) a `GenericConfirmModal`; el drawer de confirmación de `system-settings-page` a modal. Textos fijos a `t` | M |
| 6.4 | `marketplace` + `accounting` | 11 botones que navegan en `catalog-manage-page`, `course-goals-manage-page`, `goal-detail-manage-page` a `<a genericButton>`. 5 confirmaciones (metas, `cancel-order`, `offer-status-toggle`) a `GenericConfirmModal`; la desactivación de oferta con `destructive`. `offer-status-toggle` con `pressed` cuando el kit lo tenga. Cancelar en `quiet` a `ghost` (2) | M |
| 6.5 | `roadmap` + `harbor` + `ranking` | 9 `GenericButton` con `routerLink` a `<a genericButton>` o `GenericBackLink`. Confirmar el borrado de `course-map-page`. Reintentar `primary`/`secondary` a `ghost` (10). Caracteres como ícono a `generic-icon` (↑ ↓ ✕ ‹ › ▲). `roadmap-section-nodes`: quitar `::ng-deep` y su confirmación a `GenericConfirmModal` | M |
| 6.6 | `profile` | 7 confirmaciones (cerrar sesión, revocar términos, desvincular Google y proveedores, email secundario, TOTP, sesiones activas) a `GenericConfirmModal`. Confirmar "retirar aceptación anticipada". 3 botones que navegan a `<a genericButton>`. Orden invertido en `google-account-card`. `destructive` en `linked-providers` y `profile-page:460`. Textos fijos de `linked-providers` a `t` | M |
| 6.7 | `auth` + `onboarding` | `cyan` en `avatar-selection-page` y `git-link-callback-page`. Botones de selección de avatar a `GenericOptionCards`. Reintentar en `invitation-redeem-page` a `ghost`. `staff-invitation` a `<a genericButton>`. `destructive` en `accept-terms-page:20` | S |
| 6.8 | `chat` + `notifications` + `dashboard` | Selección de curso y comisión (`chat-desk`, `teacher-student-picker`) a `GenericSegmented` o `GenericSelect`. `external-group-links` a `<a genericButton>` con textos en `t`. `dashboard-page` y `home-timeline` a `<a genericButton>`; ‹ › de `recent-courses` a `generic-icon` | S |
| 6.9 | `core/layout` | Menú de cuenta (`topbar.component.html:47,135`) a `GenericAccountMenu` y confirmar "Cerrar sesión" igual que en perfil. `bottom-nav` a `GenericSidebar` (coordinar con la auditoría de navegación) | M |
