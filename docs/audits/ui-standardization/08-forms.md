# 08. Formularios y validación

Auditoría de cómo se arman los formularios y cómo se valida en `src/app/features/**` y `src/app/core/layout/**`, agrupada con el mapa de pantallas [`00-screen-map.md`](./00-screen-map.md).

- Base analizada: worktree `wt-ui-audit`, `develop` en el commit `aa5f9614f`. `@2026-p4-fe/ui` `^0.10.0` (`package.json:38`), `@angular/forms` `^22.0.0` (`package.json:44`).
- API del kit verificada en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` (0.10.0) y en su bundle `fesm2022/2026-p4-fe-ui.mjs`. API de Signal Forms verificada en `node_modules/@angular/forms/types/signals.d.ts` y `_structure-chunk.d.ts` (22.1.7).
- Análisis estático (lectura y grep). No se ejecutó la app ni los tests.
- Rutas relativas a la raíz del repo. Las líneas del kit son del `.d.ts` salvo que diga `fesm2022` o `kit.css`.
- Se leyeron `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md` (§1.7 Formularios) y `docs/skills/help-hint/SKILL.md`.

## 1. Resumen

**Alcance.** 81 componentes tienen un formulario que se envía o al menos un mensaje de error por campo (`<form>`, botón `type="submit"` o `[error]=`). 7 de ellos son paneles de filtros con validación (rango de fechas, montos), el resto son altas y ediciones. `core/layout` no tiene formularios: solo `GenericSwitch` de preferencias (`src/app/core/layout/account-preferences`) y un `GenericSelect` de idioma (`src/app/core/layout/language-switcher`), sin envío ni validación.

**Hay 39 variantes distintas para resolver lo mismo, repartidas en 8 decisiones:**

| Decisión | Variantes | La más común | Evidencia |
| --- | --- | --- | --- |
| Modelo de estado | 5: signals a mano (62), Reactive Forms (15), Signal Forms (2), `ngModel` (1, editor de terceros), `FormsModule` sin `ngModel` (1) | signals a mano | sección 2.1 |
| Cuándo aparece el error | 6: al salir del campo y al enviar (10), después del primer envío (12), al guardar con un mapa de errores (≈20), en vivo desde que el valor es inválido (≈20), "tocado" con signal propio (2), nunca por campo (13) | en vivo / al guardar, empatados | sección 3.2 |
| Dónde y con qué se muestra el error | 4: `[error]` del `Generic*` (68 componentes), `<p class="field-error">` propio (20 archivos, 44 elementos), `<span role="alert">` junto a un control nativo (2), solo bloque general (13) | `[error]` del kit | sección 3.3 |
| Cómo se marca un requerido | 4: `[required]` del kit, que pinta `*` (31), sin marca aunque se valida (23), "(obligatorio)" en el placeholder (1), "Opcional" en el hint de los opcionales (2) | `[required]` | sección 3.1 |
| Error del servidor | 4: `GenericCallout tone="danger"` (44), `<div role="alert">` propio (13 elementos), toast, error del backend llevado al campo | callout danger | sección 3.4 |
| Botones | 4 órdenes/variantes: Cancelar `ghost` -> Guardar `primary` (21 pares), Guardar antes de Cancelar (2 verificados), Cancelar `quiet` -> `danger` en "salir sin guardar" (4), variantes legacy `cyan`/`magenta`/`gold` en el botón principal (7) | `ghost` -> `primary` | sección 3.5 |
| Cambios sin guardar | 3: guard + `beforeunload` + `GenericModal` propio (6 pantallas), botón Guardar deshabilitado hasta que haya cambios (sin aviso al salir), nada (resto). `GenericEditView` y `GenericConfirmModal` del kit: 0 usos | nada | sección 3.6 |
| Campos especiales | 3 formas de pedir un código OTP, 3 de pedir fecha/hora, 3 de pedir un color | `GenericInput` con `type` | sección 3.7 |

**Estándar propuesto.** El comportamiento del login (`src/app/features/auth/pages/login-page/login-page.component.html:9-66` y `.ts:82-90`) como patrón de comportamiento, y Signal Forms (`form()` + `[formField]`) como modelo de estado para los formularios nuevos y los que se migren:

- Es el único patrón que ya cumple todo `accessibility` §1.7: error en texto junto al campo con el `[error]` del kit (que pone `aria-invalid` y `aria-describedby` solo, `fesm2022/2026-p4-fe-ui.mjs:3649`), error al salir del campo y al enviar, foco en el primer campo inválido, mensajes desde i18n, error del servidor en `GenericCallout`, botón deshabilitado con el texto cambiado mientras envía.
- Signal Forms es la pieza del framework que encaja con la regla "solo signals" de `AGENTS.md` y ya funciona con los `Generic*`: `[formField]` se usa sobre `generic-textarea`, `generic-select` y `generic-segmented` en `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component.ts:125` y `src/app/features/challenges/practical-challenges/auto-grading/ui/execution-limits-form/execution-limits-form.component.html:3`. `submit()` marca todo el árbol como tocado antes de validar y lleva los errores del servidor al campo (`node_modules/@angular/forms/fesm2022/_validation_errors-chunk.mjs:1834-1866`), que es justo lo que hoy cada pantalla hace a mano.
- No se propone migrar todo a Reactive Forms aunque sea el patrón más prolijo hoy: son Observables y `FormGroup`, fuera de la regla de signals, y solo los usa `auth` y 7 pantallas sueltas.

**Los 3 desvíos principales** (detalle en la sección 3):

1. **Cuándo aparece el error no es predecible** (≈70 componentes, lo ve el usuario): seis momentos distintos; el mismo formulario de desafío muestra "El título es requerido" recién al enviar en el alta y en vivo en la edición (`src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.ts:356` contra `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.ts:355-360`). Solo 8 componentes llevan el foco al primer campo inválido.
2. **Requeridos sin marcar** (23 componentes, lo ve el usuario): se valida que el campo no esté vacío pero el label no tiene `[required]`, así que el `*` no aparece hasta que el usuario falla (todo el registro, `src/app/features/auth/pages/register-page/register-page.component.html:19-100`; 10 formularios de `courses`). Y donde sí se marca, el kit solo pinta un `*` rojo por CSS sin leyenda (`kit.css:1063-1066`), cuando `accessibility` §1.7 pide indicarlo en texto.
3. **Mensajes y componentes fuera del kit** (27 componentes, lo ve el usuario): 7 formularios con errores escritos en castellano en la plantilla en vez de i18n (5 de `auth`, `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.html:15`) y 22 archivos con labels literales; 20 archivos con un `<p class="field-error">` propio en vez del `[error]` del kit; controles nativos con `aria-invalid` a mano donde hay `Generic*` (`src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:98-117`, `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:22-44`), y `GenericTimeField`, `GenericDateTimeField`, `GenericColorField`, `GenericConfirmModal` y `GenericEditView` sin un solo uso.

## 2. Matriz por pantalla

Abreviaturas de las tablas 2.2 a 2.9. **Tipo**: `S` signals a mano, `RF` Reactive Forms, `SF` Signal Forms, `NGM` `ngModel`. **Campos**: `In` `GenericInput`, `Ta` `GenericTextarea`, `Se` `GenericSelect`, `Ch` `GenericCheckbox`, `Ra` `GenericRadioGroup`, `Sw` `GenericSwitch`, `Otp` `GenericOtpInput`, `nat` controles nativos. **Requerido**: `*` = `[required]`; `sin marca` = valida vacío sin marcar; `-` = no hay campos obligatorios detectados. **Error**: momento (`blur+envío`, `1er envío`, `al guardar`, `en vivo`, `tocado`, `-`) + ubicación (`kit` = `[error]` del `Generic*`, `<p>` = elemento propio, `span` = nativo con `role="alert"`). **Envío**: resultado + dónde va el error del servidor (`callout` = `GenericCallout danger`). Los campos Botones y Envío salen de la lectura estática; las filas citadas en la sección 3 se verificaron a mano.

### 2.1 Uso del kit, duplicados y faltantes

#### (a) Componentes del kit en formularios (conteo de etiquetas en `features/` y `core/layout/`)

| Componente | Archivos | Usos | Nota |
| --- | --- | --- | --- |
| `GenericInput` (`d.ts:1419`) | 91 | 257 | `required` (`:1432`), `error` (`:1431`), `hint`, `revealable`, `autocomplete`. Pone `aria-invalid` y `aria-describedby` solo (`fesm2022/2026-p4-fe-ui.mjs:3649`). |
| `GenericSelect` (`d.ts:1636`) | 70 | 129 | `required` y `error` (`:1653-1654`). |
| `GenericTextarea` (`d.ts:1776`) | 41 | 61 | `showCount` en 18 archivos. |
| `GenericCheckbox` (`d.ts:1744`) | 32 | 54 | Tiene `error`, no tiene `required` (`:1744-1751`). |
| `GenericSearchField` | 27 | 27 | Solo en filtros. |
| `GenericSwitch` (`d.ts:1026`) | 15 | 25 | Sin `error`. |
| `GenericRadioGroup` (`d.ts:1815`) | 12 | 18 | `required` y `error` (`:1819-1821`). |
| `GenericOtpInput` (`d.ts:1567`) | 1 | 2 | Solo `src/app/features/profile/ui/totp-card/totp-card.component.html:99` y `:204`. |
| `GenericCallout tone="danger"` (`d.ts:1872`) | 44 de los 81 componentes | | Error general o del servidor. |
| `GenericModal` como confirmación de "salir sin guardar" | 4 | 4 | Ver 3.6. |
| `GenericTimeField` (`d.ts:1492`), `GenericDateTimeField` (`d.ts:1535`), `GenericColorField` (`d.ts:1707`), `GenericCombobox` (`d.ts:3379`), `GenericEditView` (`d.ts:2175`), `GenericConfirmModal` (`d.ts:372`) | 0 | 0 | Existen en 0.10.0 y nadie los usa. |

Modelo de estado de los 81 componentes:

| Modelo | Componentes | Ejemplo |
| --- | --- | --- |
| Signals a mano (`signal()` por campo, `[value]` + `(valueChange)`, `computed` para el error) | 62 | `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:77-91`, `:213-219` |
| Reactive Forms (`FormBuilder` + `[formGroup]`, puente `[value]`/`(valueChange)` al `Generic*`) | 15 | `src/app/features/auth/pages/login-page/login-page.component.ts:66-69` |
| Signal Forms (`form()` + `[formField]`) | 2 | `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component.ts:278`, `src/app/features/challenges/practical-challenges/auto-grading/ui/execution-limits-form/execution-limits-form.component.ts:80` |
| `ngModel` (solo para el editor TinyMCE) | 1 | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:142-149` |
| `FormsModule` importado solo por `(ngSubmit)`, estado en signals | 1 | `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.ts:44` |

#### (b) Implementaciones propias que duplican algo del kit

| Duplicado | Dónde | Qué del kit lo cubre |
| --- | --- | --- |
| `app-otp-input` (seis cajas, foco, pegado) | `src/app/features/admin/ui/otp-input/otp-input.ts:20-30`, usado en `src/app/features/admin/pages/user-delete-dialog/user-delete-dialog.component.html:16` | `GenericOtpInput` (`d.ts:1567`) |
| Código OTP con `GenericInput type="tel"` | `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.html:34-43`, `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:39-46` | `GenericOtpInput` (`CLAUDE.md` pide no componerlo con `GenericInput`) |
| Selector de color nativo (`<input type="color">` + hex + rango) | `src/app/features/courses/ui/cohort-color-picker/cohort-color-picker.component.html:88`, `src/app/features/profile/ui/accent-picker/accent-picker.component.html:95`, `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:42`; `GenericInput type="color"` en `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:181-186` | `GenericColorField` (`d.ts:1707`) |
| Hora con `GenericInput type="time"` | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:179`, `:185`; `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:686`, `:694` | `GenericTimeField` (`d.ts:1492`) |
| Fecha y hora con `GenericInput type="datetime-local"` | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:146`, `:154`; `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:110`; `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:145`, `:152`; `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:458` | `GenericDateTimeField` (`d.ts:1535`) |
| Controles nativos con `aria-invalid`, `aria-describedby` y `<span role="alert">` a mano | `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:98-117`, `:138-151`, `:177-189`, `:243-252`; `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:22-44`, `:52-75`; `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:429-450`, `:690-697`; `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-value-editor/parameter-value-editor.component.ts` (5 `<input>`) | `GenericInput`, `GenericSelect`, `GenericTextarea` |
| `<p class="field-error">` / `.error-message` / `.hex-error` propios junto al campo | 20 archivos, 44 elementos; p. ej. `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:170`, `:188` | input `error` de cada `Generic*` |
| `<div class="alert" role="alert">` para el error del servidor | `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:53`, `src/app/features/auth/pages/invitation-redeem-page/invitation-redeem-page.component.ts:49`, `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:84` (13 elementos en total) | `GenericCallout tone="danger"` |
| `app-searchable-select` (combobox con búsqueda) | `src/app/features/admin/ui/searchable-select/searchable-select.component.ts:27-33` | `GenericCombobox` cubre la selección, no la búsqueda: ver faltantes |
| Confirmación "salir sin guardar" con `GenericModal` + 2 botones | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:319-332`, `src/app/features/admin/slices/18-system-settings/pages/system-settings-page/system-settings-page.component.html:94-104`, `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:341`, `src/app/features/challenges/theoretical-challenges/pages/compose-quiz-page/compose-quiz-page.component.html:308` | `GenericConfirmModal` (`d.ts:372`, con `destructive` que pone el foco en Cancelar) y `GenericEditView` (`d.ts:2175`, con `dirty` y la confirmación de descarte integrada) |
| Cuatro guards de "cambios sin guardar"; dos son idénticos salvo el nombre | `src/app/features/challenges/data-access/unsaved-changes.guard.ts:18-23`, `src/app/features/challenges/theoretical-challenges/data-access/unsaved-composition.guard.ts:18`, `src/app/features/admin/slices/18-system-settings/data-access/unsaved-settings.guard.ts:21-26`, `src/app/features/course-calibration/data-access/pending-corrections.guard.ts:19-24` | No es del kit: falta uno compartido en `core` |
| Helper `requiredText` para Signal Forms sin uso fuera de su spec | `src/app/features/admin/utils/signal-form-rules.ts:1-16` | Debería vivir en `core` si se adopta Signal Forms |

Nota: `AGENTS.md:158`, `AGENTS.md:207` y `CLAUDE.md:71` dicen que no existe un componente de confirmación. En 0.10.0 sí existe `GenericConfirmModal` (`d.ts:372-404`); esas tres líneas quedaron desactualizadas.

#### (c) Casos donde el kit no alcanza

1. Los campos del kit no avisan a Signal Forms que se tocaron: `GenericInput` solo emite `valueChange` (`fesm2022/2026-p4-fe-ui.mjs:3649`, `outputs: { value: "valueChange" }`), y `FormUiControl` espera un output `touch` (`node_modules/@angular/forms/types/signals.d.ts:608`, interfaz desde `:521`). Hoy se resuelve con `(focusout)="...markAsTouched()"` en cada campo (10 archivos).
2. `GenericInput` llama `maxlength` a lo que `GenericTextarea` llama `maxLength` (`d.ts:1446` contra `:1791`), y `[formField]` solo pasa `maxLength`.
3. El requerido es solo un `*` rojo por CSS (`kit.css:1063-1066`), sin texto ni leyenda; `GenericCheckbox` no tiene `required` (`d.ts:1744-1751`) y `GenericSwitch` no tiene `error` (`d.ts:1026-1031`).
4. No hay resumen de errores del formulario ni pie de acciones Cancelar/Guardar fuera de `GenericEditView`, que además no tiene estado "guardando" (`d.ts:2175-2200`) y está pensado para editar un registro de una lista, no para un modal o un drawer.
5. No hay editor de texto enriquecido: `section-settings-editor` usa TinyMCE con `ngModel` (`src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:142-149`).
6. No hay selección única con búsqueda (`app-searchable-select`).

Borrador del issue en la sección 5.


### 2.2 Acceso público y autenticación

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/login` | `login-page` | RF | In 2 | * | blur+envío, kit; foco al 1er inválido | primary block | navega; callout | - (referencia) | `src/app/features/auth/pages/login-page/login-page.component.html:9` |
| `/verify-code` | `verify-2fa-page` | S (`FormsModule`) | In 2 (código con `type="tel"`) | * | -, solo callout | primary + ghost "Volver" | navega; callout | OTP con `GenericInput`; submit deshabilitado hasta válido | `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.html:34` |
| `/staff-invitation` | `staff-invitation` | RF | In 5 | * | blur+envío, kit | primary | navega; callout | - | `src/app/features/auth/pages/staff-invitation-page/staff-invitation.component.html:23` |
| `/register` | `register-page` | RF (3 forms) | In 14 | sin marca | blur+envío, kit | primary x3 | navega; `role=alert` | errores y labels literales; requeridos sin marca | `src/app/features/auth/pages/register-page/register-page.component.html:17` |
| `/resend-activation` | `resend-activation-page` | RF | In 1 | sin marca | blur+envío, kit | primary | no se detectó | error literal | `src/app/features/auth/pages/resend-activation-page/resend-activation-page.component.html:9` |
| `/forgot-password` | `forgot-password-page` | RF | In 1 | sin marca | blur+envío, kit | primary | toast; callout | error literal | `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.html:20` |
| `/reset` | `reset-password-page` | RF | In 2 | sin marca | blur+envío, kit | primary | navega; callout | errores literales | `src/app/features/auth/pages/reset-password-page/reset-password-page.component.html:20` |
| `/invitation/register` | `invitation-register-page` | RF | In 6 | sin marca | blur+envío, kit | ghost -> primary | navega; `role=alert` | requeridos sin marca | `src/app/features/auth/pages/invitation-register-page/invitation-register-page.component.html:2` |
| `/invitation/verify` | `invitation-verify-page` | S | In 1 (`type="tel"`) | - | -, div propio | primary | `<div class="alert">` | OTP con `GenericInput`; alerta propia | `src/app/features/auth/pages/invitation-verify-page/invitation-verify-page.component.ts:39` |
| `/invitation/redeem` | `invitation-redeem-page` | S | In 1 | - | -, div propio | primary | `<div class="alert">` | alerta propia | `src/app/features/auth/pages/invitation-redeem-page/invitation-redeem-page.component.ts:49` |
| `/change-password`, `/profile` | `change-password-form` | RF | In 3 | sin marca | blur+envío, kit | primary | navega; callout | errores literales | `src/app/features/auth/ui/change-password-form/change-password-form.component.html:6` |
| `/accept-terms`, `/register`, `/invitation/register` | `terms-acceptance` | S | Ch 1 | sin `required` en el kit | en vivo, kit | - | emite; callout | `GenericCheckbox` sin `required` | `src/app/features/auth/ui/terms-acceptance/terms-acceptance.component.html:11` |

### 2.3 Cursos y comisiones

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/courses` (drawer) | `course-base-form-modal` | S | In 2, Ta 2 | sin marca | 1er envío, kit | ghost -> primary | emite y cierra; callout | requeridos sin marca | `src/app/features/courses/ui/course-base-form-modal/course-base-form-modal.component.ts:48` |
| `/courses`, `/courses/:id/settings` (drawer) | `course-cohort-form-modal` | S | In 9, Ta 2, Se 2, Sw 1, nat 19 (10 checkbox) | sin marca | 1er envío, kit + `<p>`; conflicto de nombre del servidor en el campo | ghost -> primary | emite y cierra; callout | hora con `type="time"`; checkboxes nativos; sin aviso al cerrar con datos | `src/app/features/courses/ui/course-cohort-form-modal/course-cohort-form-modal.component.ts:96` |
| `/courses/:id/settings` | `cohort-settings-form` | S | In 13, Ta 2, Se 2 + `app-cohort-color-picker` | sin marca | en vivo, kit | ghost -> primary | emite | hora con `type="time"`; color nativo; sin aviso de cambios | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:62` |
| `/courses/:id/settings` | `cohort-settings-page` | S | Sw 1 + modales | sin marca | al guardar, `<p>` | secondary/danger/success, `green` legacy | navega, cierra | variante `green` legacy | `src/app/features/courses/pages/cohort-settings-page/cohort-settings-page.component.ts:263` |
| `/courses/:id/settings` | `cohort-color-picker` | S | nat 3 (range, text, color) | - | en vivo, `<p class="hex-error">` | ghost | - | duplica `GenericColorField` | `src/app/features/courses/ui/cohort-color-picker/cohort-color-picker.component.html:88` |
| `/courses/:id/general`, `/sections/:id` (drawer) | `section-form-modal` | S | In 1, Ta 1, Sw 1 | sin marca | 1er envío, kit | ghost -> `cyan` | emite y cierra | variante `cyan` legacy | `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:70` |
| `/courses/:id/general/sections/:id/settings` | `section-settings-editor` | NGM + S | In 3, Se 1, Sw 5, TinyMCE | sin marca | al guardar, kit | ghost -> primary | emite | `type="color"` en `GenericInput`; editor de terceros | `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:114` |
| idem | `section-restriction-editor` | S | In 2, Se 4 | - | al guardar, `<p class="field-error">` | ghost -> primary | emite | `datetime-local`; error propio fuera del campo | `src/app/features/courses/ui/section-restriction-editor/section-restriction-editor.component.ts:145` |
| `/courses/:id/participants` (modal) | `invitation-code-modal` | S | In 1 | * | tocado, kit | ghost -> primary | emite y cierra | submit deshabilitado hasta válido | `src/app/features/courses/ui/invitation-code-modal/invitation-code-modal.component.ts:61` |
| `/courses/:id/participants` (modal) | `roster-upload-modal` | S | In 1, nat file | sin marca | al guardar, kit | ghost -> primary | emite y cierra; callout | requerido sin marca | `src/app/features/courses/ui/roster-upload-modal/roster-upload-modal.component.ts:86` |
| `/courses/:id/participants` | `cohort-participants-page` (motivo de estado) | S | Ta 1, Se 4 | - | tocado (`statusReasonTouched`), kit | ghost/primary/danger | - | cuarto nombre para "tocado" | `src/app/features/courses/pages/cohort-participants-page/cohort-participants-page.component.ts` |
| redirige a participants (modal) | `enrollment-decision-modal` | S | Ta 1 | "(obligatorio)" en placeholder | 1er envío, kit | ghost -> sin variante | emite; callout | requerido en placeholder | `src/app/features/courses/ui/enrollment-decision-modal/enrollment-decision-modal.component.ts:46` |
| `/courses/:id` (drawer) | `professor-assignment-modal` | S | Ch 1, Ra 1 | - | -, `<p>` | ghost -> `cyan` | emite y cierra | variante `cyan` legacy | `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:69` |
| `/courses/:id/groups` (drawer) | `cohort-group-create-modal` | S | In 1 | sin marca | en vivo, kit | ghost -> primary | emite y cierra | requerido sin marca | `src/app/features/courses/ui/cohort-group-create-modal/cohort-group-create-modal.component.ts:23` |
| `/courses/:id/attendance/settings` | `attendance-settings-page` | S | In 3, Se 2, Sw 1 | - | al guardar, kit | secondary -> danger | cierra | - | `src/app/features/courses/pages/attendance/attendance-settings-page/attendance-settings-page.component.ts:138` |
| idem | `attendance-statuses-editor` | S | In 3, Se 1, Ch 1 | - | en vivo, kit | ghost | emite | - | `src/app/features/courses/ui/attendance/attendance-statuses-editor/attendance-statuses-editor.component.ts:82` |
| `/courses/import` (redirige) | `csv-import-panel` | S | In 1 | sin marca | al guardar, kit | primary | emite | - | `src/app/features/courses/ui/csv-import-panel/csv-import-panel.component.ts:92` |
| `/courses/:id/settings/calibration/rubrics/:v` | `rubric-editor-page` | S | In 3, Ta 3 | * | al guardar (mapa), kit; foco al 1er inválido | ghost/primary | toast, navega; callout | - | `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.html:43` |
| `/courses/:id/settings/calibration/rubric-packs/:v` | `rubric-pack-editor-page` | S | In 5, Ta 3, Se 1 | * | al guardar (mapa), kit | secondary/primary/danger | toast, navega; callout | - | `src/app/features/course-calibration/pages/rubric-pack-editor-page/rubric-pack-editor-page.component.html:46` |
| `/courses/:id/settings/calibration/golden-sets/:v/cases/:c` | `golden-set-case-page` | S | In 2, Ta 3, Se 1 | * | al guardar (mapa), kit + `<p>` | ghost/link/primary | toast, navega; callout | error propio | `src/app/features/course-calibration/pages/golden-set-case-page/golden-set-case-page.component.html:61` |
| `/courses/:id/settings/calibration/runs/:r` (modal) | `score-review-modal` | S | In 1, Ta 1 | * | en vivo, kit | ghost -> primary | emite | - | `src/app/features/course-calibration/ui/score-review-modal/score-review-modal.component.html:57` |

### 2.4 Desafíos e intentos

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/challenges/new`, `/:id/edit` | `challenge-create-page` + `challenge-settings-form` | S | In 15, Ta 1, Se 8, Ch 7 | * | 1er envío, kit; foco al 1er inválido | ghost/primary; salir sin guardar quiet -> danger | navega; callout | confirmación con `GenericModal` en vez de `GenericConfirmModal` | `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:41` |
| `/challenges/:id` | `challenge-detail-page` | S | In 5, Ta 1, Se 1, Ch 1 | * | **en vivo**, kit; foco al 1er inválido | ghost -> primary | navega; callout | mismo formulario, otro momento que el alta; `datetime-local` | `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.html:43` |
| `/challenges` (panel) | `challenge-side-panel` | S | In 4, Ta 1, Se 2 | * | en vivo, kit | secondary -> primary | emite; callout | Cancelar `secondary`; `datetime-local` | `src/app/features/challenges/ui/challenge-side-panel/challenge-side-panel.component.html:59` |
| `/challenges/:id/tracking` (modal) | `submission-tracking-page` | S | Ta 1 | * | 1er envío, kit; foco | ghost -> danger | toast, navega; callout | - | `src/app/features/challenges/pages/submission-tracking-page/submission-tracking-page.component.html:198` |
| `/challenges/practical/edit/:id` | `template-authoring-v2-page` | S | In 1, Se 1 | * | error del servidor en el campo, kit | ghost -> secondary/gold | toast, navega; callout | Guardar `gold` | `src/app/features/challenges/practical-challenges/pages/template-authoring-v2-page/template-authoring-v2-page.component.ts:293` |
| idem (tab rúbrica) | `rubric-editor` | S | Se 1 | * | -, botón deshabilitado | link -> `gold` | emite | Guardar `gold`; sin error por campo | `src/app/features/challenges/practical-challenges/ui/rubric-editor/rubric-editor.component.ts:96` |
| `/challenges/practical/setup/:id` | `challenge-content-page` | RF | Ta 1, nat 3 input + 3 select | * | en vivo, kit + `<p>` | gold/ghost | navega; callout | controles nativos; Guardar `gold` | `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:414` |
| auto-corrección (tab) | `execution-limits-form` | SF | Se 1, Segmented 2 | sin marca | en vivo, kit | - | emite | requerido sin marca | `src/app/features/challenges/practical-challenges/auto-grading/ui/execution-limits-form/execution-limits-form.component.html:1` |
| `/challenges/theoretical/generator` | `generation-request-form` | S | In 6, Ta 1, Ch 1 | * | en vivo, kit + `<p>` | primary | emite; callout | marca "Opcional" en legend | `src/app/features/challenges/theoretical-challenges/ui/generation-request-form/generation-request-form.component.ts:78` |
| `/challenges/theoretical/questions/new`, `/:id/edit`, `/authoring/:id` | `theory-item-form` (+ editores choice, cloze, matching, ordering) | S | In 11, Ta 5, Se 2, Ch 1, nat select 1 | sin marca | en vivo, kit + `<p>` | ghost/`cyan` | - | `cyan` legacy; errores propios en los 5 editores | `src/app/features/challenges/theoretical-challenges/ui/theory-item-form/theory-item-form.component.html:9` |
| idem | `question-editor-page` | S | Se 1 | - | al guardar, kit | ghost/`magenta` | navega, cierra | `magenta` legacy | `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html:57` |
| `/challenges/theoretical/authoring/:id` | `quiz-question-row` | S | In 1 | - | en vivo, kit | ghost | - | - | `src/app/features/challenges/theoretical-challenges/ui/quiz-composer/quiz-question-row.component.html:20` |
| `/challenges/theoretical/corrections` (drawer) | `manual-correction-page` | S | In 1, Ta 1 | - | al guardar, kit | success/ghost | cierra; callout | Guardar `success` | `src/app/features/challenges/theoretical-challenges/pages/manual-correction-page/manual-correction-page.component.ts:275` |
| `/challenges/practical/attempts/:id/evidence` | `evidence-telemetry` (filtro) | S | In 3 | * | en vivo, kit | primary | emite; callout | - | `src/app/features/challenges/practical-challenges/evidence/pages/evidence-panel-page/evidence-telemetry.component.html:38` |

### 2.5 Economía y marketplace

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/marketplace/manage/:c/publish`, `/edit/:o` | `offer-form` | S | In 9, Ta 1, Se 3, Ra 1, Sw 1 | * (11) | tocado + 1er envío, kit + `<p>`; foco | ghost + primary | emite; callout | - (el más completo de los manuales) | `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:207` |
| `/marketplace/manage/:c/goals/publish`, `/:g/edit` | `goal-form` | S | In 11, Ta 3, Se 2, Ra 2 | sin `[required]` | tocado, kit + `<p>`; foco | quiet/secondary/primary | emite | `datetime-local`; errores propios; sin aviso de cambios | `src/app/features/marketplace/ui/goal-form/goal-form.component.ts:83` |
| `/marketplace/manage/:c/sales` (filtro) | `sales-summary-page` | S | In 2 | - | en vivo, kit | ghost | callout | - | `src/app/features/marketplace/pages/sales-summary-page/sales-summary-page.component.ts:74` |

### 2.6 Roadmap

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/roadmap/badges/:id` | `badges-catalog-page` | S | In 2, Se 3 | * | rechazo del servidor en el campo, kit | **primary -> ghost "cancelar"** | callout | orden invertido; "cancelar" en minúscula; submit deshabilitado hasta válido | `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:129` |
| `/roadmap/teacher/course/:id/map`, sección (drawer) | `entity-editor-dialog` | S | In 2, Ta 1, Se 7, Ch 4, nat color | * | en vivo, kit | ghost | emite; callout | color nativo | `src/app/features/roadmap/ui/entity-editor-dialog/entity-editor-dialog.component.html:10` |
| idem (drawer) | `node-creation-wizard` | S | In 3, Ta 2, Se 8, Ch 3, Ra 2 | sin marca | en vivo, kit | primary/ghost/success | emite y cierra; callout | requeridos sin marca | `src/app/features/roadmap/ui/node-creation-wizard/node-creation-wizard.component.ts:172` |
| `/roadmap/teacher/course/:id` | `mentor-editor` | S | In 1, Se 2, Sw 1 | - | -, `role=alert` | primary Guardar + ghost Restaurar (no hay Cancelar) | emite | Guardar deshabilitado hasta que hay cambios, sin aviso al salir | `src/app/features/roadmap/ui/mentor-editor/mentor-editor.component.html:72` |

### 2.7 Social, notificaciones y encuestas

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chat de comisión (sin ruta propia, ver 00 §4.3) | `chat-message-appeal-modal` | S | Ta 1 | - | 1er envío, kit | ghost -> primary | emite y cierra | submit deshabilitado hasta válido | `src/app/features/chat/ui/chat-message-appeal-modal/chat-message-appeal-modal.component.ts:48` |
| idem | `course-channel-view`, `direct-conversation-view` | S | In 1 | - | - | secondary / ghost | emite | composer de chat, no aplica el patrón | `src/app/features/chat/ui/course-channel-view/course-channel-view.component.ts:148` |
| `/courses/:id/settings` (panel) | `external-groups-form` | S | In 3 (URLs sin `type="url"` ni validación) | - | - | primary "Guardar grupos" + ghost "Generar bind-code" | emite | labels, placeholders y botones literales (`:17-49`); sin validación de URL | `src/app/features/notifications/ui/external-groups-form/external-groups-form.component.ts:16` |
| `/surveys/:id` | `survey-respond-page` | S | `GenericSurvey` | - | - | - | - | - | `src/app/features/surveys/pages/survey-respond-page/survey-respond-page.component.ts:12` |

### 2.8 Perfil

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/profile` | `profile-details-card` | RF | Sw 1, nat 3 input + 2 select | - | en vivo, `span role=alert` nativo | ghost -> primary | emite; callout | controles nativos con ARIA a mano | `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html:15` |
| `/profile` | `profile-bio` | S | Ta 1 | - | en vivo, kit | quiet -> primary | emite | Cancelar `quiet` | `src/app/features/profile/ui/profile-bio/profile-bio.component.ts:36` |
| `/profile` | `totp-card` | S | In 3, Otp 2, Ch 1 | * | -, callout | ghost -> primary | callout | - (único uso de `GenericOtpInput`) | `src/app/features/profile/ui/totp-card/totp-card.component.html:99` |
| `/profile` | `secondary-email-card` | S | In 2 | - | - | ghost/primary | - | sin error por campo | `src/app/features/profile/ui/secondary-email-card/secondary-email-card.component.html:78` |
| `/profile` | `accent-picker` | S | nat 3 (range, text, color) | - | en vivo, `<p class="hex-error">` | ghost/primary | - | duplica `GenericColorField` | `src/app/features/profile/ui/accent-picker/accent-picker.component.html:95` |
| `/profile` | `profile-page` (preferencias) | S | Sw 5 | - | callout | primary | toast | - | `src/app/features/profile/pages/profile-page/profile-page.component.html:33` |
| `/profile/whitelist-request` | `whitelist-request-page` | RF | In 1, Ta 1 | sin marca | blur+envío, kit | solo primary | modal de aviso | todo literal (título, labels, errores, botón) | `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.html:6` |

### 2.9 Backoffice

| Pantalla | Componente | Tipo | Campos | Requerido | Error (momento + ubicación) | Botones | Envío | Desvío del estándar | Archivo:línea |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/admin/users/new` | `user-create-page` | RF | In 1, Se 1 | * | blur+envío, kit | ghost -> primary | toast, navega; `role=alert` | - | `src/app/features/admin/pages/user-create-page/user-create-page.component.html:2` |
| `/admin/users` (modal) | `user-delete-dialog` | RF | In 2 + `app-otp-input` | sin marca | -, callout | ghost/danger | toast, cierra; callout | OTP propio; labels literales | `src/app/features/admin/pages/user-delete-dialog/user-delete-dialog.component.html:16` |
| `/admin/whitelist` (modal) | `whitelist-admin-page` | S | Ta 1 | - | al guardar, kit | secondary/danger | toast, cierra; callout | labels literales | `src/app/features/admin/pages/whitelist-admin-page/whitelist-admin-page.component.html:381` |
| `/admin/notification-triggers` | `trigger-form-modal` | RF | nat 3 input, 1 textarea, 2 select | sin marca | blur, `span role=alert` + `aria-invalid` a mano | ghost -> primary | emite; `div role=alert` | controles nativos; error literal; guard propio | `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:91` |
| idem | `trigger-status-dialog` | RF | nat 1 textarea | sin marca | blur, `span` propio | ghost -> sin variante | emite | control nativo | `src/app/features/admin/ui/trigger-status-dialog/trigger-status-dialog.component.ts:118` |
| `/admin/parameters` (drawer) | `parameter-edit-modal` + `parameter-value-editor` | SF + nat | Ta 1, nat 5 input + Se 1 | - | 1er envío, kit + `aria-invalid` a mano en nativos | ghost -> primary | emite y cierra; callout | controles nativos en el editor de valor | `src/app/features/admin/slices/02-parameter-mutation/ui/parameter-edit-modal/parameter-edit-modal.component.ts:88` |
| `/admin/settings` | `system-settings-form` | S | In 3, Se 4 | - | al guardar (errores del padre), kit; foco | **primary -> secondary "Descartar"** | emite; callout | orden invertido (resto del patrón completo: guard, `beforeunload`, help-hint) | `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:182` |
| `/admin/legal/terms` | `legal-terms-page` | S | In 3, Ta 2, Se 2, Ch 1 | - | tocado (`enforcementDateTouched`), kit | ghost -> primary | callout | - | `src/app/features/admin/slices/18-legal-terms/pages/legal-terms-page/legal-terms-page.component.html:187` |
| `/admin/llm/providers`, `/courses/:id/settings/ai` (drawer) | `llm-provider-drawer` | S | In 3 | * | al guardar (mapa), kit | ghost -> primary | emite y cierra; callout | - | `src/app/features/admin/slices/09-llm-providers/ui/llm-provider-drawer/llm-provider-drawer.component.html:9` |
| `/admin/llm/models`, `/courses/:id/settings/ai` (drawer) | `llm-course-setup-drawer` | S | Se 2, Ch 1 | * | en vivo, kit + `<p>` | link/ghost/primary | emite y cierra; callout | - | `src/app/features/admin/slices/10-llm-models/ui/llm-course-setup-drawer/llm-course-setup-drawer.component.html:9` |
| `/admin/alerts` (drawer) | `alert-threshold-modal` | S | In 2, Se 1, Sw 1 | - | 1er envío (`showErrors`), kit | ghost -> primary | emite; callout | labels literales | `src/app/features/admin/slices/14-alerts/ui/alert-threshold-modal/alert-threshold-modal.component.html:2` |
| `/admin/alerts` (modal) | `alert-notify-modal` | S | Ta 1 | - | - | ghost -> primary | emite y cierra | sin validación; label literal | `src/app/features/admin/slices/14-alerts/ui/alert-notify-modal/alert-notify-modal.component.html:62` |
| `/admin/reports/teacher` (modal) | `manual-notice-modal` | S | Ta 1 | * | 1er envío (`attempted`), kit | ghost -> primary | emite y cierra | - | `src/app/features/admin/slices/16-teacher-panel/ui/manual-notice-modal/manual-notice-modal.component.html:9` |
| `/admin/reports/builder` (drawer) | `report-config-form` | S | In 1, Se 1, Ch 5, nat 2 date | * | 1er envío (`saveAttempted`), kit + `<p>` | ghost/gold/primary | emite y cierra; callout | fechas nativas; labels literales | `src/app/features/admin/slices/15-report-builder/ui/report-config-form/report-config-form.component.html:1` |
| `/admin` | `report-export-panel` | S | Se 1, Ra 1 | * | al guardar, kit | success/ghost/primary | emite; callout | Exportar `success`; labels literales | `src/app/features/admin/slices/07-admin-dashboard-shell/ui/report-export-panel/report-export-panel.component.html:35` |
| `/admin/ai-consumption/providers` (drawer) | `provider-funds-drawer` | S | In 1, Ta 1 | * | al guardar, kit | ghost -> primary | toast, emite, cierra; callout | - | `src/app/features/admin/slices/17-ai-consumption/ui/provider-funds-drawer/provider-funds-drawer.component.ts:86` |
| `/admin/ai-consumption/users` (drawer) | `set-course-budget-drawer` | S | In 1, Ta 1 | * | tocado + 1er envío, kit | ghost -> primary | emite y cierra; `role=alert` | - | `src/app/features/admin/slices/17-ai-consumption/ui/set-course-budget-drawer/set-course-budget-drawer.component.ts:60` |
| `/admin/ai-consumption/timeseries` (filtro) | `timeseries-filters` | S | In 2, Se 1, Ch 1 | - | en vivo, kit | - | emite | - | `src/app/features/admin/slices/17-ai-consumption/ui/timeseries-filters/timeseries-filters.component.ts:42` |
| `/admin/reports/kpis` (filtro) | `kpi-dashboard-page` | S | In 2 | - | en vivo, kit | ghost | toast; callout | labels literales | `src/app/features/admin/slices/15-kpi-dashboard/pages/kpi-dashboard-page/kpi-dashboard-page.component.html:26` |
| `/admin/llm/golden-set/governance` | `calibration-governance-page` | S | In 3, Ta 3, Sw 1 | * | en vivo, kit | primary/secondary | toast; callout | - | `src/app/features/admin/slices/20-calibration-governance/pages/calibration-governance-page/calibration-governance-page.component.html:24` |
| exportado sin host (`slices/19-course-parameters/index.ts:3`) | `course-parameters-editor` | S | Ta 1 + `parameter-value-editor` | - | 1er envío, kit | ghost -> primary | callout | controles nativos del editor de valor | `src/app/features/admin/slices/19-course-parameters/pages/course-parameters-editor/course-parameters-editor.component.ts:173` |

## 3. Desvíos ordenados por impacto

| # | Desvío | Pantallas | ¿Lo ve el usuario? | Evidencia |
| --- | --- | --- | --- | --- |
| 1 | Momento del error impredecible (6 variantes) y sin foco al primer inválido en 73 de 81 componentes | ≈70 | Sí: errores que aparecen antes de escribir, o que nunca aparecen y el botón queda gris | 3.2; `challenge-create-page.component.ts:356` contra `challenge-detail-page.component.ts:355-360` |
| 2 | Sin aviso de cambios sin guardar en modales, drawers y pantallas de configuración | 34 modales/drawers + `cohort-settings-form`, `section-settings-editor`, `goal-form`, `offer-form`... | Sí: se pierde lo cargado al cerrar o navegar | 3.6 |
| 3 | Requeridos sin marcar (23) y marca solo con `*` sin leyenda (31) | 54 | Sí | 3.1; `kit.css:1063-1066` |
| 4 | Textos fuera de i18n: 7 formularios con errores literales, 22 archivos con labels literales | 22 | Sí: en inglés se ven en castellano | 3.3 |
| 5 | Errores propios (`<p class="field-error">`, `<span role="alert">`, `<div class="alert">`) en vez del `[error]` y `GenericCallout` del kit | 20 + 13 elementos | Sí: otro estilo, y el lector de pantalla no los asocia al campo | 2.1 (b) |
| 6 | Controles nativos donde hay `Generic*` (`trigger-form-modal`, `trigger-status-dialog`, `profile-details-card`, `challenge-content-page`, `parameter-value-editor`, `report-config-form`, `course-cohort-form-modal`) | 7 | Sí: otro aspecto, ARIA mantenida a mano | 2.1 (b) |
| 7 | Campos del kit sin uso: `GenericTimeField` (4 lugares con `type="time"`), `GenericDateTimeField` (6 con `datetime-local`, que muestran AM/PM según el navegador), `GenericColorField` (4) | 11 | Sí: formato de hora distinto según el navegador | 2.1 (b) |
| 8 | Tres formas de pedir un código OTP | 4 | Sí | 2.1 (b) |
| 9 | Botones: orden invertido (2), variantes legacy `cyan`/`magenta`/`green` (5), `gold`/`success` como Guardar (5), Cancelar `secondary`/`quiet` en vez de `ghost` (3), "cancelar" en minúscula | ≈15 | Sí | 3.5 |
| 10 | Botón de envío deshabilitado hasta que todo es válido, sin decir qué falta | 18 botones | Sí | 3.2 |
| 11 | Mensajes de "requerido" que describen el problema en vez de decir qué hacer (≈57 de 117) | transversal | Sí | 3.3 |
| 12 | Cuatro guards de "cambios sin guardar" y confirmación armada con `GenericModal` en vez de `GenericConfirmModal`/`GenericEditView` | 7 rutas | No (mismo resultado, más código) | 2.1 (b) |
| 13 | Cinco modelos de estado y al menos 8 nombres para "enviando" | 81 | No | 2.1 (a) |

Detalle de cada tema:

### 3.1 Cómo se marca un requerido

- `[required]="true"` (o una expresión) en el `Generic*`: 31 componentes. El kit pone la clase `tpi-req` en el `<label>` y `required` en el control (`fesm2022/2026-p4-fe-ui.mjs:3649`); la clase solo agrega `' *'` en rojo (`kit.css:1063-1066`).
- Se valida "obligatorio" pero no se marca: 23 componentes. `user-delete-dialog`, `trigger-form-modal`, `trigger-status-dialog`, `forgot-password-page`, `invitation-register-page`, `register-page`, `resend-activation-page`, `reset-password-page`, `change-password-form`, `execution-limits-form`, `theory-item-form`, `cohort-settings-page`, `cohort-group-create-modal`, `cohort-settings-form`, `course-base-form-modal`, `course-cohort-form-modal`, `csv-import-panel`, `enrollment-decision-modal`, `roster-upload-modal`, `section-form-modal`, `section-settings-editor`, `whitelist-request-page`, `node-creation-wizard`.
- "(obligatorio)" dentro del placeholder: `courses.decisionModal.reasonPlaceholder` en `src/assets/i18n/es.json` (usado por `enrollment-decision-modal`).
- Se marcan los opcionales en vez de los requeridos: `src/app/features/marketplace/ui/offer-form/offer-form.component.ts:303` (`hint` "Opcional"), `src/app/features/challenges/theoretical-challenges/ui/generation-request-form/generation-request-form.component.ts:192` (`<legend>` "Opcional").
- Ningún formulario tiene una leyenda del tipo "Los campos con * son obligatorios".

### 3.2 Cuándo aparece el error

| Momento | Componentes | Cómo | Ejemplo |
| --- | --- | --- | --- |
| Al salir del campo y al enviar | 10 (Reactive: `auth`, `user-create-page`, `whitelist-request-page`) | `(focusout)="ctrl.markAsTouched()"`, `[error]="ctrl.invalid && ctrl.touched ? ..."`, `markAllAsTouched()` en el submit | `src/app/features/auth/pages/login-page/login-page.component.html:24-29`, `.ts:84-85` |
| Después del primer envío | 12 (`hasSubmitted`, `submitAttempted`, `attempted`, `showErrors`, `saveAttempted`) | flag en `signal`, cada `computed` devuelve `''` hasta que se envía y después valida en vivo | `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:213-214` |
| Al guardar, con un mapa de errores | ≈20 | `validate()` arma `{campo: mensaje}` en el handler, `errors.set()`, se limpia campo por campo al editar | `src/app/features/course-calibration/pages/rubric-editor-page/rubric-editor-page.component.ts:461`, `:484-492` |
| En vivo, desde que el valor es inválido | ≈20 | `computed` sin condición de tocado | `src/app/features/courses/ui/cohort-settings-form/cohort-settings-form.component.ts:458-463`, `src/app/features/challenges/pages/challenge-detail-page/challenge-detail-page.component.ts:355-360` |
| "Tocado" con signal propio | 2 | `touched = signal(false)` encendido al primer cambio | `src/app/features/courses/ui/invitation-code-modal/invitation-code-modal.component.ts:139-140`, `:166`; `src/app/features/marketplace/ui/goal-form/goal-form.component.ts` |
| Nunca por campo | 13 | solo bloque general o botón deshabilitado | `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.html:69`, `src/app/features/profile/ui/profile-details-card/profile-details-card.component.html` |

- Foco al primer inválido al enviar (`accessibility` §1.7): solo 8 componentes. `login-page.component.ts:88`, `system-settings-form.component.ts:124-131`, `challenge-create-page.component.ts:885-900`, `challenge-detail-page.component.ts:777-783`, `submission-tracking-page.component.ts:286`, `goal-form.component.ts:669-688`, `offer-form.component.ts:137`, `:1848-1850`, `rubric-editor-page.component.ts:463-478`. Cada uno con su propio selector.
- Botón de envío deshabilitado hasta que el formulario es válido, en vez de mostrar errores: 18 botones, p. ej. `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:133`, `src/app/features/challenges/practical-challenges/ui/rubric-editor/rubric-editor.component.ts:183`, `src/app/features/auth/pages/verify-2fa-page/verify-2fa-page.component.html:69`. El usuario no sabe qué falta.

### 3.3 Dónde se muestra y con qué

- Junto al campo con `[error]` del `Generic*`: 68 de los 81 componentes. Es la única opción que trae `aria-invalid`, `aria-describedby` (error primero, después el hint) y región `aria-live="polite"` sin código extra (`fesm2022/2026-p4-fe-ui.mjs:3649`).
- `<p>`/`<span>` propio debajo del campo: 20 archivos (lista en 2.1 (b)). La mayoría no está enlazado con `aria-describedby` porque el control es un `Generic*` y no expone el atributo.
- `aria-invalid` / `aria-describedby` escritos a mano: 17 y 24 archivos, todos con controles nativos o componentes propios.
- Mensajes desde i18n: la mayoría (`| t` o `i18n.t()`). Literales en castellano en la plantilla: `src/app/features/auth/pages/register-page/register-page.component.html:27-93` (y repetido en `:139-183`, `:229-273`), `src/app/features/auth/pages/forgot-password-page/forgot-password-page.component.html:28`, `src/app/features/auth/pages/resend-activation-page/resend-activation-page.component.html:18`, `src/app/features/auth/pages/reset-password-page/reset-password-page.component.html:28`, `:58`, `src/app/features/auth/ui/change-password-form/change-password-form.component.html:13`, `:27`, `:57`, `src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.html:15`, `:28`, `src/app/features/admin/ui/trigger-form-modal/trigger-form-modal.component.ts:676-680`. Labels literales (`label="..."`): 58 líneas en 22 archivos (14 en `register-page`, 15 archivos de `admin`).
- Tono de los mensajes de "requerido" en `es.json` (claves terminadas en `required`, 117): ≈37 dicen qué hacer ("Ingresá...", "Elegí...", "Indicá...") como pide `accessibility` §1.7 y ≈57 describen el problema ("El título es requerido y no puede estar vacío.", `challengeForm.validation.titleRequired`).

### 3.4 Qué pasa al enviar

- Mientras envía: el patrón documentado en `CLAUDE.md` (`[disabled]="loading()"` y cambio de texto) es el dominante (`login-page.component.html:63-65`); hay al menos 8 nombres distintos para ese estado (`isSubmitting` 11, `submitting` 10, `saving`, `loading`, `busy`...).
- Error del servidor: `GenericCallout tone="danger"` en 44 componentes; `<div role="alert">` propio en 13 elementos; en 4 pantallas el error del backend se lleva al campo (`badges-catalog-page.component.html:48`, `course-cohort-form-modal.component.ts:202` con `nameConflictError`, `template-authoring-v2-page.component.ts:320`, `challenge-content-page.component.ts:512`); en 24 componentes no se encontró dónde se muestra.
- Éxito: 44 componentes solo emiten al padre (`output`) y el padre decide; 14 usan `ToastService`; 19 navegan; 9 no hacen nada visible desde el componente.

### 3.5 Botones Guardar / Cancelar

- Orden y variante más común: Cancelar `ghost` a la izquierda, acción `primary` a la derecha (21 pares, p. ej. `src/app/features/courses/ui/invitation-code-modal/invitation-code-modal.component.ts:83-91`).
- Al revés (Guardar primero): `src/app/features/roadmap/pages/badges-catalog-page/badges-catalog-page.component.html:129-136`, `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:182-192` (Guardar `primary` y después Descartar `secondary`).
- Variantes legacy en el botón principal (el kit las mantiene solo por compatibilidad, `CLAUDE.md`): `cyan` en `src/app/features/courses/ui/section-form-modal/section-form-modal.component.ts:103` y `src/app/features/courses/ui/professor-assignment-modal/professor-assignment-modal.component.ts:135`, `magenta` en `src/app/features/challenges/theoretical-challenges/pages/question-editor-page/question-editor-page.component.html`, `gold` como Guardar en `src/app/features/challenges/practical-challenges/ui/rubric-editor/rubric-editor.component.ts:183` y `src/app/features/challenges/practical-challenges/pages/challenge-content-page/challenge-content-page.component.ts:737`.
- Cancelar: 47 claves de i18n distintas para "Cancelar", ninguna compartida; `badges.catalog.cancel` vale "cancelar" en minúscula (`src/assets/i18n/es.json:1981`). Guardar o enviar: 44 claves con 27 textos distintos.

### 3.6 Aviso de cambios sin guardar

- Protegidas con guard + `beforeunload` + `GenericModal`: `/challenges/new`, `/challenges/:id/edit`, `/challenges/:id` (`src/app/features/challenges/challenges.routes.ts:27`, `:55`, `:126`), `/challenges/practical/edit/:id` (`practical-challenges.routes.ts:51`), `/challenges/theoretical/authoring/:id` (`theoretical-challenges.routes.ts:95`), `/admin/settings` (`src/app/features/admin/admin.routes.ts:61`), más la corrida de calibración (`src/app/features/courses/courses.routes.ts:275`).
- Sin aviso: todos los modales y drawers (34) y las pantallas de configuración de comisión, sección, asistencia, metas y ofertas. Cerrar un drawer de `course-cohort-form-modal` con 15 campos cargados descarta todo.
- `GenericEditView` (`d.ts:2175`), que trae `dirty`, aviso "Sin guardar" y confirmación de descarte, no se usa.

### 3.7 Ayuda contextual

- `hint` del campo: 49 archivos (`[hint]`), es la forma estándar de explicar el formato.
- `app-help-hint` dentro de formularios: solo `src/app/features/admin/slices/18-system-settings/ui/system-settings-form/system-settings-form.component.html:10`, `:41`, `:72` y `src/app/features/challenges/pages/challenge-create-page/challenge-create-page.component.html:11`, ambos al lado del encabezado como pide `help-hint` §7.
- `GenericTooltip`: 10 archivos, no siempre en formularios.
- Texto de ayuda con `<p class="field-help">` propio fuera del campo: `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:151` (necesario porque el editor TinyMCE no es un `Generic*`).

## 4. Propuesta de estándar

### 4.1 Patrón de formulario

1. **Estado**: Signal Forms. Un `signal` con el modelo, `form(model, schema)` con las reglas (`required`, `email`, `maxLength`, `validate`) y `[formField]` en cada `Generic*`. `[formField]` ya pasa `required` y `disabled` al componente del kit (`FormUiControl.required` en `signals.d.ts`, `GenericInput.required` en `d.ts:1432`), así que el `*` aparece solo. Las reglas compartidas (`requiredText`) se mueven de `src/app/features/admin/utils/signal-form-rules.ts` a `core/forms/`.
2. **Campos**: solo `Generic*`. Hora `GenericTimeField`, fecha y hora `GenericDateTimeField`, color `GenericColorField`, código `GenericOtpInput`, contraseña `GenericInput type="password" [revealable]="true"`. Siempre `label`, `autocomplete` cuando aplica y `hint` para el formato.
3. **Requerido**: `required()` en el schema (no un `[required]` suelto) y, mientras el kit no lo resuelva, una línea `{{ 'common.forms.requiredLegend' | t }}` ("Los campos con * son obligatorios") arriba del primer campo. No marcar "Opcional".
4. **Cuándo aparece el error**: al salir del campo (tocado) o al enviar, lo primero que pase. Nunca antes de que el usuario toque el campo. Después de tocado, se actualiza en vivo. Al enviar con errores: `submit()` marca todo como tocado (`_validation_errors-chunk.mjs:1851`) y el `onInvalid` lleva el foco al primer `[aria-invalid="true"]`.
5. **Dónde**: siempre el input `[error]` del `Generic*` (pone `aria-invalid` y `aria-describedby`). Nada de `<p class="field-error">`. Un error que no es de un campo (período rechazado, conflicto) va en un `GenericCallout tone="danger"` arriba de los botones.
6. **Botón de envío**: `type="submit"` en un `<form novalidate>`; habilitado aunque el formulario sea inválido (al tocarlo muestra los errores); `[disabled]="form().submitting()"` o el signal de carga, y texto "Guardando...".
7. **Botones**: Cancelar `ghost` a la izquierda, acción `primary` a la derecha, en un pie `.form-actions` (`justify-content: flex-end`, `gap: var(--space-2)`). Acción destructiva: `danger`. Sin `cyan`, `magenta`, `green`, `gold` ni `success` en Guardar. Textos `common.forms.cancel` / `common.forms.save` (claves nuevas compartidas).
8. **Al enviar**: error del servidor por campo devuelto desde la `action` de `submit()` como `{ fieldTree, kind: 'server', message }` (`_structure-chunk.d.ts:2052-2093`); error general en `GenericCallout`; éxito con `ToastService` si la pantalla sigue abierta, o navegación si cierra.
9. **Cambios sin guardar**: pantalla de edición de un registro con `GenericEditView [dirty]`; resto de pantallas con un único `unsavedChangesGuard` en `core/guards` (los cuatro actuales tienen la misma forma) y `GenericConfirmModal [destructive]="true"`; modal o drawer con `dirty` pide confirmación al cerrar con el mismo `GenericConfirmModal`.
10. **Ayuda**: `hint` del campo para formato y límites; `app-help-hint` al lado del encabezado del formulario para definir un concepto (skill `help-hint`); `GenericTooltip` solo para una línea sobre un control.

### 4.2 Patrón de mensajes de error

- Todos en i18n, en `es.json` y `en.json`, bajo `<feature>.<form>.errors.<campo>.<kind>`; los genéricos en `common.forms.errors.<kind>` (`required`, `email`, `maxLength`, `minLength`, `min`, `max`, `pattern`, `server`).
- Dicen qué hacer, en voseo, con el dato que falta: "Ingresá tu email.", "Escribí hasta {max} caracteres.", "Elegí una fecha posterior al {date}." No "El campo es requerido" ni "Valor inválido".
- Un mensaje por campo (el primer error); el `kind` del `ValidationError` elige la clave.
- El error del servidor se muestra tal cual solo si el backend manda un texto para el usuario; si no, `common.forms.errors.server`.

### 4.3 Snippet de ejemplo

```ts
import { ChangeDetectionStrategy, Component, ElementRef, inject, output, signal } from '@angular/core';
import { email, form, FormField, maxLength, required, submit } from '@angular/forms/signals';
import { GenericButton, GenericCallout, GenericInput, GenericTextarea } from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../core/i18n';

interface WhitelistRequest {
  email: string;
  reason: string;
}

@Component({
  selector: 'app-whitelist-request-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormField, GenericInput, GenericTextarea, GenericButton, GenericCallout, TPipe],
  templateUrl: './whitelist-request-form.component.html',
})
export class WhitelistRequestFormComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nPort);

  readonly requested = output<WhitelistRequest>();
  readonly cancelled = output<void>();

  protected readonly model = signal<WhitelistRequest>({ email: '', reason: '' });
  protected readonly requestForm = form(this.model, path => {
    required(path.email);
    email(path.email);
    required(path.reason);
    maxLength(path.reason, 500);
  });
  protected readonly serverError = signal('');

  /** First error of a field, translated, once the field was touched. */
  protected errorOf(field: { touched(): boolean; errors(): readonly { kind: string }[] }, key: string): string {
    const first = field.touched() ? field.errors()[0] : undefined;
    return first ? this.i18n.t(`${key}.${first.kind}`) : '';
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    this.serverError.set('');
    await submit(this.requestForm, {
      action: async () => {
        this.requested.emit(this.model());
        return undefined;
      },
      onInvalid: () =>
        queueMicrotask(() =>
          this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        ),
    });
  }
}
```

```html
<form novalidate (submit)="send($event)">
  <p class="form-legend">{{ 'common.forms.requiredLegend' | t }}</p>

  <generic-input
    type="email"
    autocomplete="email"
    [label]="'profile.whitelist.email' | t"
    [formField]="requestForm.email"
    (focusout)="requestForm.email().markAsTouched()"
    [error]="errorOf(requestForm.email(), 'profile.whitelist.errors.email')"
  />

  <generic-textarea
    [label]="'profile.whitelist.reason' | t"
    [hint]="'profile.whitelist.reasonHint' | t"
    [rows]="3"
    [maxLength]="500"
    [showCount]="true"
    [formField]="requestForm.reason"
    (focusout)="requestForm.reason().markAsTouched()"
    [error]="errorOf(requestForm.reason(), 'profile.whitelist.errors.reason')"
  />

  @if (serverError()) {
    <generic-callout tone="danger">{{ serverError() }}</generic-callout>
  }

  <div class="form-actions">
    <generic-button variant="ghost" type="button" (click)="cancelled.emit()">
      {{ 'common.forms.cancel' | t }}
    </generic-button>
    <generic-button variant="primary" type="submit" [disabled]="requestForm().submitting()">
      {{ (requestForm().submitting() ? 'common.forms.saving' : 'common.forms.save') | t }}
    </generic-button>
  </div>
</form>
```

Notas del snippet:

- `(focusout)="...markAsTouched()"` es el parche hasta que el kit emita `touch` (issue de la sección 5). Se quita sin tocar nada más.
- `I18nPort`, `TPipe` y su ruta: comprobar el export exacto en `src/app/core/i18n/index.ts` antes de copiar; las claves `common.forms.*` no existen todavía.
- `FieldState.submitting()` y la forma de los errores de `submit()` se verificaron en `@angular/forms` 22.1.7 (`_structure-chunk.d.ts:1279-1337`, `:2052-2094`). El helper `errorOf` debería vivir en `core/forms` para no repetirlo.
- El caso de uso real es `whitelist-request-page` (`src/app/features/profile/pages/whitelist-request-page/whitelist-request-page.component.html:6-36`), hoy con textos literales y sin Cancelar.

## 5. Faltantes del kit: borrador de issue

> No publicado. Para abrir con `npm run ui-kit:issue` o `gh issue create --repo 2026-P4-FE/2026-PIV-TPI-UI-KIT` cuando el equipo lo apruebe.

**Título**: `feat(forms): Signal Forms support and required/error affordances for form fields`

**Componente / cambio**

1. `GenericInput`, `GenericTextarea`, `GenericSelect`, `GenericRadioGroup`, `GenericCheckbox`, `GenericTimeField`, `GenericDateTimeField`, `GenericColorField`, `GenericOtpInput`: implementar `FormUiControl` de `@angular/forms/signals` de forma completa: output `touch` emitido en `blur`, y aceptar `maxLength`/`minLength`/`min`/`max` con los nombres de la interfaz.
2. `GenericInput`: renombrar o aliasar `maxlength` a `maxLength` (hoy `d.ts:1446`; `GenericTextarea` usa `maxLength`, `d.ts:1791`).
3. `GenericCheckbox`: agregar `required` (`d.ts:1744-1751`). `GenericSwitch`: agregar `error` (`d.ts:1026-1031`).
4. Marca de requerido accesible: además del `*` de `.tpi-req` (`kit.css:1063-1066`), un texto oculto ("obligatorio", input `requiredLabel`) y un componente o clase de leyenda (`GenericFormLegend` o `.tpi-form-legend`).
5. `GenericFormActions`: pie de formulario con Cancelar (`ghost`) y acción (`primary` / `danger`), orden fijo, `submitting` con texto de carga, y modo `dirty` que pide confirmación (reutilizando `GenericConfirmModal`) al cancelar. Hoy eso solo existe dentro de `GenericEditView` (`d.ts:2175-2200`), que además no tiene `saving`.
6. `GenericErrorSummary` (opcional): lista de errores del formulario con enlaces a cada campo, para formularios largos o con pasos.
7. Selección única con búsqueda (`GenericCombobox` con `searchable`, o un `GenericSelect variant="listbox"` con filtro): reemplazaría `src/app/features/admin/ui/searchable-select/searchable-select.component.ts`.
8. Editor de texto enriquecido (`GenericRichTextEditor`): hoy `src/app/features/courses/ui/section-settings-editor/section-settings-editor.component.ts:142-149` usa TinyMCE con `ngModel`.

**Caso de uso**: 81 componentes de formulario del frontend (`docs/audits/ui-standardization/08-forms.md`). El patrón que el frontend adopta es Signal Forms con `[formField]` sobre los `Generic*`; hoy funciona para el valor, `required` y `disabled`, pero el estado "tocado" se tiene que cablear a mano con `(focusout)` en cada campo (10 archivos).

**API propuesta**

```ts
// in every field component
readonly touch = output<void>();          // emitted on blur, FormUiControl contract
readonly maxLength = input<number | undefined>(undefined);
readonly requiredLabel = input('obligatorio'); // visually hidden text after the label

// GenericFormActions
readonly cancelLabel = input.required<string>();
readonly submitLabel = input.required<string>();
readonly submittingLabel = input<string>('');
readonly submitting = input(false);
readonly variant = input<'primary' | 'danger'>('primary');
readonly dirty = input(false);
readonly cancelled = output<void>();
```

**Estados**: default, focus, disabled, error, tocado/no tocado, enviando, con cambios.

**Accesibilidad**: el texto de requerido lo lee el lector de pantalla junto al label; `touch` no debe dispararse en `focus`; el pie mantiene el orden del DOM igual al visual; el foco vuelve al botón Cancelar si se cancela la confirmación.

**Por qué no alcanza lo existente**: `GenericInput` solo emite `valueChange` (`fesm2022/2026-p4-fe-ui.mjs:3649`); `GenericEditView` es una vista de edición de registro, no un pie reutilizable en modales y drawers; no hay leyenda de requeridos.

## 6. Tareas de migración por feature

Tamaño: **S** menos de medio día, **M** uno o dos días, **L** más de dos días.

| Feature | Tareas | Tamaño |
| --- | --- | --- |
| `core` (transversal) | Crear `core/forms/` con `errorOf`, reglas compartidas (mover `requiredText`) y `focusFirstInvalid`; un solo `unsavedChangesGuard` en `core/guards` que reemplace los cuatro; claves `common.forms.*` (save, cancel, saving, requiredLegend, errors.*) en `es.json` y `en.json`; actualizar `AGENTS.md:158`, `:207` y `CLAUDE.md:71` (sí existe `GenericConfirmModal`); documentar este patrón en `docs/design/SKILL.md`. | M |
| `auth` | Pasar a i18n los errores y labels literales de `register-page`, `forgot-password-page`, `resend-activation-page`, `reset-password-page`, `change-password-form`; marcar requeridos; `verify-2fa-page` e `invitation-verify-page` a `GenericOtpInput`; `<div class="alert">` de `invitation-verify-page` e `invitation-redeem-page` a `GenericCallout`. Migrar de Reactive a Signal Forms es opcional y puede ir después: el comportamiento ya es el estándar. | M |
| `admin` | `trigger-form-modal`, `trigger-status-dialog` y `parameter-value-editor` a `Generic*`; `app-otp-input` a `GenericOtpInput`; labels literales de 15 archivos a i18n; fechas nativas de `report-config-form` a `GenericInput type="date"`; `system-settings-form` con Cancelar antes de Guardar; Exportar `success` a `primary`; unificar los nombres de "tocado"/"enviado". | L |
| `challenges` | Mismo momento de error en alta y edición (`challenge-create-page` / `challenge-detail-page`); `datetime-local` a `GenericDateTimeField` (3 lugares); controles nativos de `challenge-content-page` a `Generic*`; variantes `cyan`/`magenta`/`gold` en Guardar a `primary`; errores propios de los 5 editores de `theory-item-form` al `[error]` del kit; confirmación de salida con `GenericConfirmModal`. | L |
| `courses` | Marcar requeridos en 10 formularios; `type="time"` a `GenericTimeField` (4) y `datetime-local` a `GenericDateTimeField` (2); `cohort-color-picker` y `type="color"` a `GenericColorField`; `cyan`/`green` a variantes actuales; aviso de cambios en `course-cohort-form-modal`, `cohort-settings-form` y `section-settings-editor`; `<p class="field-error">` de `section-restriction-editor` al kit; "(obligatorio)" del placeholder a `required`. | L |
| `course-calibration` | Ya usa el mapa de errores al guardar con foco; pasar `golden-set-case-page` al `[error]` del kit y alinear el momento del error de `score-review-modal`. | S |
| `marketplace` | `goal-form`: `datetime-local` a `GenericDateTimeField`, errores propios al kit, `required` en el schema, aviso de cambios; `offer-form`: aviso de cambios. | M |
| `profile` | `whitelist-request-page` completo a i18n con Cancelar; `profile-details-card` a `Generic*`; `accent-picker` a `GenericColorField`; Cancelar `quiet` de `profile-bio` a `ghost`. | M |
| `roadmap` | `badges-catalog-page`: Cancelar antes de Crear y "Cancelar" con mayúscula, errores en vez de botón deshabilitado; `entity-editor-dialog` a `GenericColorField`; `node-creation-wizard` con requeridos marcados; `mentor-editor` con aviso de cambios sin guardar. | S |
| `notifications` | `external-groups-form`: labels, placeholders y botones a i18n, `type="url"` y validación de las URLs. | S |
| `chat`, `surveys`, `accounting`, `dashboard`, `ranking`, `harbor`, `ia-governance`, `onboarding` | Sin formularios de alta/edición fuera de lo ya listado (`chat-message-appeal-modal` ya cumple salvo el botón deshabilitado hasta válido). | S |
| `core/layout` | Nada: no tiene formularios. | - |
