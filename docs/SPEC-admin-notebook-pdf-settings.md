# SDD (front): resúmenes en PDF del cuaderno, configuración institucional del ADMIN

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Rama**                  | `feature/admin-notebook-pdf-settings` (desde `origin/develop`)                                                       |
| **Backend de referencia** | `tpi-llm` `origin/develop` `5a010628a` (2026-11-23), OpenAPI 4.131.0, SDD 22 (D13, D14, Q11, Q12, §14 nota 3)        |
| **Pedido al backend**     | [`docs/requests/notebook-pdf-admin-backend.md`](requests/notebook-pdf-admin-backend.md) (B0–B3)                      |
| **Slice**                 | `src/app/features/admin/slices/10-llm-models`                                                                        |
| **Ruta**                  | `/admin/llm/models/agent?tab=notebook` (`permissionGuard('viewAiModels')`, `unsavedChangesGuard`)                    |
| **Lecturas obligatorias** | `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md`, `docs/skills/ui-standardization/SKILL.md` |

## 1. Problema

El docente ve en **Cuaderno del curso → Resúmenes en PDF** el aviso «La institución apagó los PDF: no se pueden
prender desde el curso» (`courseNotebookSettings.pdf.adminOff`, cuando `organization.pdfEnabled === false`) y el
interruptor queda bloqueado (`pdfSwitchLocked`). El ADMIN no tiene dónde prenderlo:

- El backend expone `GET`/`PUT /llm/admin/notebook/settings/pdf` (`NotebookPdfSettingsController.platform` y
  `updatePlatform`), con `pdf_enabled` y `pdf_max_pages`.
- **Una organización sin configuración guardada tiene el PDF apagado**
  (`NotebookPdfSettingsService.fallback = Platform(false, default-max-pages = 10)`; la columna
  `notebook_platform_settings.pdf_enabled` tiene default `false`, migración V331).
- El front no consume ese endpoint en ningún lado. La pestaña **Cuaderno**
  (`pages/notebook-settings-panel`) solo edita `/llm/admin/notebook/settings`, que **no** lleva los campos del PDF:
  el backend los separó en el subrecurso `/pdf` porque se editan con otra regla (SDD 22 §14, nota 3).

**Hay una segunda causa, del lado del backend:** la bandera del servicio `LLM_NOTEBOOK_PDF_ENABLED` no llega al
contenedor en ningún compose, así que vale `false` en todos los ambientes. Aunque el ADMIN y el docente lo
prendan, el alumno sigue sin poder crear el PDF (pedido B0). Esta pantalla es necesaria pero no alcanza sola.

## 2. Objetivo y alcance

**En alcance**

- El ADMIN prende o apaga los resúmenes en PDF de la organización y fija el máximo de hojas por PDF, desde la
  pestaña **Cuaderno** del agente del curso.
- El ADMIN se entera si el servicio tiene el PDF apagado (cuando el backend lo informe, B1).
- Las ediciones sin guardar del PDF las protege el mismo guard de la página.

**Fuera de alcance**

- Pantalla del docente: solo el aviso de la fase 2 (§8), que depende de B1.
- Flujo del alumno, modal «Crear PDF», panel Resumen. El texto que ve el alumno cuando está apagado se ajusta en
  la fase 2, si llega B1b.
- `max_files` (cuántos archivos, y por lo tanto cuántos PDF): ya se edita en la tarjeta «Archivos» del mismo panel.

## 3. Reglas de negocio que la pantalla tiene que contar (no decidir)

| Regla                                                                                                     | Origen en el backend                                | Dónde lo dice la pantalla                |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------- |
| Sin configuración guardada, el PDF está apagado y el máximo es 10 hojas                                   | `fallback`                                          | Estado inicial del formulario            |
| `PUT` lleva los dos campos; `pdf_max_pages ≥ 1`, si no, 422 con `field`                                   | `updatePlatform`                                    | Validador y errores del campo            |
| Si la organización nunca guardó el cuaderno, el `PUT /pdf` lo guarda con lo que rige hoy; nada más cambia | `updatePlatform` → `institutionRows.save(fallback)` | — (no hace falta avisar)                 |
| Guardar el cuaderno no toca el PDF, y guardar el PDF no toca el cuaderno                                  | Upsert de `JdbcNotebookInstitutionSettings`         | Dos botones de guardar (F1)              |
| Con la key de la institución, el docente solo restringe: no prende lo apagado ni sube las hojas           | D14, `apply()`                                      | Hint del interruptor y del máximo        |
| Con la key del docente, fija las hojas que quiera, pero no prende lo apagado                              | D14                                                 | Hint del máximo                          |
| Con la key propia del alumno, no rige este máximo, solo la guarda técnica (100)                           | D13, Q12, `requirePages`                            | Hint del máximo                          |
| Cada PDF ocupa un lugar de `max_files` y cuesta `ceil(hojas / 2)` interacciones con la key del curso      | D10, Q1                                             | Descripción de la tarjeta                |
| Además rige la bandera del servicio (`LLM_NOTEBOOK_PDF_ENABLED`, apagada)                                 | `NotebookPdfService.status` / `enabledRules`        | Aviso si `serviceEnabled === false` (B1) |
| Un PDF ya generado se sigue descargando aunque se apague                                                  | `download()` no mira las llaves                     | Hint del interruptor                     |

## 4. Decisiones

| #   | Decisión                                                                                                                                | Por qué                                                                                                                                                                                                                   | Descartado                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| F1  | Tarjeta propia «Resúmenes en PDF» con **su propio guardado** («Descartar» / «Guardar PDF»), debajo de la barra de acciones del cuaderno | Dos recursos con dos `PUT` independientes. Un solo botón para los dos no es atómico y un fallo a medias deja la pantalla en un estado difícil de explicar. Es el mismo patrón y el mismo texto de la pantalla del docente | Un solo «Guardar» que dispare los dos `PUT` |
| F2  | Componente contenedor nuevo, `NotebookPdfSettingsSectionComponent`, con su `rxResource`, su borrador (`linkedSignal`) y su `dirty`      | El panel ya tiene 316 líneas y un borrador; aislar el del PDF evita mezclar dos ciclos de carga y guardado                                                                                                                | Sumar más signals al panel                  |
| F3  | `dirty` del panel = `cuaderno.dirty                                                                                                     |                                                                                                                                                                                                                           | pdf.dirty`                                  | `llm-function-page.canLeave` y `unsavedChangesGuard` leen `notebookPanel()?.dirty()`; así también protegen el PDF sin tocar la página | Un segundo `viewChild` en la página |
| F4  | Tope del campo de hojas: `technicalMaxPages` si el backend lo manda; si no, `NOTEBOOK_PDF_TECHNICAL_MAX_PAGES = 100`                    | Mismo criterio que `NOTEBOOK_STUDENT_KEY_DAILY_MAX`. El backend hoy no valida el máximo (B2) y aceptaría un valor que el alumno no puede usar                                                                             | No poner tope                               |
| F5  | El campo de hojas queda editable con el interruptor apagado                                                                             | Deja el valor listo antes de prenderlo; igual que el docente                                                                                                                                                              | Deshabilitarlo                              |
| F6  | Los campos nuevos (`serviceEnabled`, `technicalMaxPages`, `updatedAt`, `updatedBy`) son **opcionales** en el modelo                     | Funciona con el backend actual y mejora solo cuando llegue B1–B3                                                                                                                                                          | Esperar al backend                          |
| F7  | El resumen lateral («Cómo queda») suma una fila «Resúmenes en PDF»: «Apagado» o «Hasta N hojas»                                         | El ADMIN ve todo lo que rige en un solo lugar                                                                                                                                                                             | —                                           |
| F8  | Con `serviceEnabled === false`, el formulario **sigue editable** y muestra un aviso                                                     | Lo que guarde el ADMIN va a regir cuando operación prenda la bandera; bloquearlo obligaría a esperar                                                                                                                      | Deshabilitar el formulario                  |
| F9  | Apagar el PDF no pide confirmación                                                                                                      | Es reversible y no borra nada (los PDF hechos se siguen descargando). `GenericConfirmModal` queda para acciones destructivas                                                                                              | Confirmar al apagar                         |

## 5. Diseño técnico

### 5.1 Modelo — `data-access/notebook-pdf-settings.models.ts` (nuevo)

```ts
/** Highest pages of a PDF when the backend does not send its own technical cap (SDD 22, Q12). */
export const NOTEBOOK_PDF_TECHNICAL_MAX_PAGES = 100;

/** `PUT /llm/admin/notebook/settings/pdf`: both fields are required. */
export interface NotebookPdfSettingsValues {
  readonly pdfEnabled: boolean;
  readonly pdfMaxPages: number;
}

/** `GET /llm/admin/notebook/settings/pdf`. The optional fields come with the backend request B1–B3. */
export interface NotebookPdfSettings extends NotebookPdfSettingsValues {
  /** `false` when the service flag is off: nothing the ADMIN sets applies until it is turned on. */
  readonly serviceEnabled?: boolean;
  /** Technical cap of any PDF, also with the student's own key. */
  readonly technicalMaxPages?: number;
  readonly updatedAt?: string | null;
  readonly updatedBy?: string | null;
}

export type NotebookPdfField = 'pdfMaxPages';
export interface NotebookPdfFieldError {
  readonly key: 'min' | 'max' | 'integer';
  readonly max?: number;
}

/** The cap the form uses: the backend's when it sends one. */
export function pdfTechnicalMax(settings: NotebookPdfSettings | null): number;

/** Same checks as the backend, so the ADMIN learns them before saving. */
export function validateNotebookPdf(
  values: NotebookPdfSettingsValues,
  technicalMax: number,
): Partial<Record<NotebookPdfField, NotebookPdfFieldError>>;

/** Only the editable values, for the request and the dirty check. */
export function pdfValuesOf(settings: NotebookPdfSettingsValues): NotebookPdfSettingsValues;

export function samePdfValues(a: NotebookPdfSettingsValues, b: NotebookPdfSettingsValues): boolean;

/** Maps the `field` of a 400/422 (`pdf_max_pages`) to the form control. */
export function pdfFieldOf(field: string | undefined): NotebookPdfField | null;
```

El interceptor `case-converter` traduce `pdf_enabled` ↔ `pdfEnabled`; no hay mapeo manual. Validación:

| Entrada                  | Resultado                           |
| ------------------------ | ----------------------------------- |
| no entero (`NaN`, `2.5`) | `{ key: 'integer' }`                |
| `< 1`                    | `{ key: 'min' }`                    |
| `> technicalMax`         | `{ key: 'max', max: technicalMax }` |
| `1 … technicalMax`       | sin error                           |

### 5.2 Servicio — `data-access/notebook-settings.service.ts` (se amplía)

```ts
const PDF_SETTINGS_URL = `${SETTINGS_URL}/pdf`; // '/llm/admin/notebook/settings/pdf'

pdfSettings(): Observable<NotebookPdfSettings>;                                // GET, skipErrorToast()
savePdf(values: NotebookPdfSettingsValues): Observable<NotebookPdfSettings>;   // PUT pdfValuesOf(values), skipErrorToast()
```

- Se manda solo `pdfValuesOf(values)`: el `PUT` no tiene que llevar los campos de solo lectura.
- `skipErrorToast()`: como en el resto del panel, la pantalla cuenta cada error.
- Se usa `rxResource` en el componente y no `httpResource`, igual que el panel actual, para reutilizar el servicio.

### 5.3 Componente — `pages/notebook-pdf-settings-section/` (nuevo)

`NotebookPdfSettingsSectionComponent`, selector `app-notebook-pdf-settings-section`, standalone, OnPush.
Es un contenedor: inyecta `NotebookSettingsService` e `I18nPort`, sin `@Input`/`@Output`.

**Estado**

```ts
protected readonly remote = rxResource({ stream: () => this.service.pdfSettings() });
protected readonly baseline = computed(() => (this.remote.hasValue() ? this.remote.value() : null));
protected readonly draft = linkedSignal(() => { const b = this.baseline(); return b ? pdfValuesOf(b) : null; });
protected readonly technicalMax = computed(() => pdfTechnicalMax(this.baseline()));
protected readonly saving = signal(false);
protected readonly saveError = signal('');
protected readonly saved = signal(false);
protected readonly serverErrors = signal<Partial<Record<NotebookPdfField, NotebookPdfFieldError>>>({});
protected readonly errors = computed(() => ({ ...validateNotebookPdf(draft, technicalMax), ...serverErrors() }));
protected readonly invalid = computed(() => Object.keys(this.errors()).length > 0);

/** Read by the panel (F3). */
readonly dirty = computed(() => !!draft && !!baseline && !samePdfValues(draft, baseline));
/** Read by the panel for the side summary (F7); null while it loads. */
readonly preview = computed<{ enabled: boolean; maxPages: number } | null>(...);
```

**Acciones**

| Acción               | Efecto                                                       |
| -------------------- | ------------------------------------------------------------ |
| `setEnabled(value)`  | `draft.update`, `saved.set(false)`                           |
| `setMaxPages(value)` | `draft.update`, `saved.set(false)`, `serverErrors.set({})`   |
| `discard()`          | `draft.set(pdfValuesOf(baseline))`, limpia errores y `saved` |
| `save()`             | Si `!dirty                                                   |     | invalid |     | saving`, no hace nada. `saving=true`→`savePdf(draft)`→ bien:`remote.set(response)`(el`linkedSignal`reinicia el borrador),`saved=true`. Error 400/422 con `field`mapeable:`serverErrors`en el campo; otro error:`saveError = userErrorMessage(error)`. Siempre `saving=false` |

**Plantilla** (solo `@2026-p4-fe/ui`, tokens `--tpi-*`, control flow nativo, sin hex ni utilidades):

| Estado                                        | UI                                                                                                                                                                                                                   |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cargando sin borrador                         | `GenericSkeleton variant="card"` dentro de un contenedor `aria-busy="true"`                                                                                                                                          |
| Error de carga sin borrador                   | `GenericCallout tone="danger" role="alert"` + `GenericButton variant="secondary" size="sm"` «Reintentar» (`remote.reload()`). Es una sección de una pantalla que muestra otros datos: callout y no `app-error-state` |
| Servicio apagado (`serviceEnabled === false`) | `GenericCallout tone="warning"` arriba del formulario (F8)                                                                                                                                                           |
| Normal                                        | `GenericSectionCard` «Resúmenes en PDF», `[headingLevel]="2"`, con la descripción                                                                                                                                    |
| Fila 1                                        | `GenericSwitch` «Permitir crear PDF» con su hint                                                                                                                                                                     |
| Fila 2                                        | `GenericInput type="number"` «Máximo de hojas por PDF», unidad «hojas», `min=1`, `[max]="technicalMax()"`, hint con `{{ technical }}`, `[error]` traducido del error del campo                                       |
| Acciones                                      | `GenericButton variant="ghost"` «Descartar» (`[disabled]="!dirty()                                                                                                                                                   |     | saving()"`) · `GenericButton variant="primary"` «Guardar PDF» / «Guardando…» (`[disabled]="!dirty() |     | invalid() |     | saving()"`) |
| Guardado                                      | `GenericCallout tone="success" role="status"` «Guardamos los resúmenes en PDF.»; se oculta al volver a editar                                                                                                        |
| Error al guardar sin campo                    | `GenericCallout tone="danger" role="alert"` con el mensaje                                                                                                                                                           |
| `updatedAt` presente (B3)                     | Línea `muted` «Último cambio: {fecha} · {persona}», con `DateTimePipe` del core si existe                                                                                                                            |

**Textos** (es; en y pt equivalentes):

| Clave                                             | Texto                                                                                                                                                                      |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`                                           | Resúmenes en PDF                                                                                                                                                           |
| `description`                                     | Los alumnos convierten un resumen del cuaderno en un PDF descargable. Cada PDF ocupa un lugar de sus archivos y, con la key del curso, usa una interacción cada dos hojas. |
| `enabled`                                         | Permitir crear PDF                                                                                                                                                         |
| `enabledHint`                                     | Apagado, ningún curso puede prenderlo. Los PDF ya creados se siguen descargando.                                                                                           |
| `maxPages`                                        | Máximo de hojas por PDF                                                                                                                                                    |
| `maxPagesHint`                                    | Con la key de la institución, el docente solo puede bajarlo. Con la key propia del alumno, hasta {{ technical }} hojas.                                                    |
| `pagesUnit`                                       | hojas                                                                                                                                                                      |
| `serviceOff`                                      | El servicio tiene los PDF apagados: lo que guardes acá va a regir cuando se prendan.                                                                                       |
| `loadError`                                       | No pudimos cargar los resúmenes en PDF.                                                                                                                                    |
| `save` / `saving` / `discard`                     | Guardar PDF / Guardando… / Descartar                                                                                                                                       |
| `saved`                                           | Guardamos los resúmenes en PDF.                                                                                                                                            |
| `errors.min` / `errors.max` / `errors.integer`    | Tiene que ser 1 o más. / Hasta {{ max }} hojas. / Tiene que ser un número entero.                                                                                          |
| `preview.label` / `preview.off` / `preview.pages` | Resúmenes en PDF / Apagado / Hasta {{ pages }} hojas                                                                                                                       |
| `updated`                                         | Último cambio: {{ date }}                                                                                                                                                  |

**Estilos** (`notebook-pdf-settings-section.component.css`): reutilizar el esquema de `.row` y `.actions` del panel
(`display: flex; justify-content: flex-end; gap: var(--space-3)`), sin estilos globales.

**Accesibilidad**: `GenericSwitch` y `GenericInput` con `label` visible y `hint` asociado; los callouts con el
`role` de la tabla; el foco no se mueve al guardar; el error del campo lo anuncia el `GenericInput`; los botones
deshabilitados no se ocultan.

### 5.4 Panel — `pages/notebook-settings-panel` (se modifica)

- `imports` suma `NotebookPdfSettingsSectionComponent`.
- Plantilla: `<app-notebook-pdf-settings-section />` al final de `.column`, después de `.actions`. La sección se
  carga en paralelo con el cuaderno y tiene sus propios estados: si falla una, la otra sigue.
- TS: `private readonly pdfSection = viewChild(NotebookPdfSettingsSectionComponent);`; el `dirty` actual pasa a
  `mainDirty` y `readonly dirty = computed(() => this.mainDirty() || (this.pdfSection()?.dirty() ?? false));`.
- Resumen lateral: una fila más en `dl.preview` con `pdfSection()?.preview()`; si es `null` no se dibuja.
- Ojo: la sección está dentro de la rama `@else if (draft(); as values)` del panel; si el cuaderno no carga, el
  PDF tampoco se ve. Es aceptable (un único reintento arriba) y queda documentado en el test.
- `llm-function-page` no cambia.

### 5.5 i18n — `src/assets/i18n/{es,en,pt}.json`

Claves bajo `admin.llm.notebookSettings.pdf.*` (tabla de §5.3). Sin texto literal en plantillas. Las tres lenguas
en el mismo commit (`docs/i18n-pt-glossary.md` para pt).

## 6. Plan de trabajo (commits)

1. `feat(admin): model and service for the notebook PDF settings` — modelo, validador y tests; servicio y tests.
2. `feat(admin): let the ADMIN turn the notebook PDF summaries on` — sección, i18n y tests.
3. `feat(admin): guard and summarize the notebook PDF edits` — `dirty` combinado y fila del resumen.

## 7. Tests (Vitest)

| Archivo                                           | Casos                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notebook-pdf-settings.models.spec.ts`            | `validateNotebookPdf`: 0 → `min`; 2.5 → `integer`; 101 con max 100 → `max`; 100 → ok; usa `technicalMaxPages` del backend si viene; `pdfValuesOf` descarta los campos de solo lectura; `pdfFieldOf('pdf_max_pages')` → `pdfMaxPages`, otro → `null`                                                                                                                                                                                           |
| `notebook-settings.service.spec.ts`               | `GET` y `PUT` a `/llm/admin/notebook/settings/pdf`; el body del `PUT` lleva solo los dos campos; los dos con `skipErrorToast`                                                                                                                                                                                                                                                                                                                 |
| `notebook-pdf-settings-section.component.spec.ts` | Skeleton mientras carga; error de carga con «Reintentar», que vuelve a pedir; valores del backend en el formulario; aviso si `serviceEnabled === false` y no si falta o es `true`; editar → `dirty`; descartar → vuelve; guardar manda el body y toma la respuesta como base (`dirty` false, aviso de guardado); 422 `field=pdf_max_pages` → error en el campo; 500 → callout; «Guardar PDF» deshabilitado sin cambios, con error o guardando |
| `notebook-settings-panel.component.spec.ts`       | Un cambio solo en el PDF pone `dirty` en true; el resumen lateral muestra «Apagado» / «Hasta N hojas»                                                                                                                                                                                                                                                                                                                                         |

Se corren con `~/.local/bin/tpi-limited npm run test`, solo cuando se pida.

## 8. Fase 2 (depende del backend)

| Llega                                         | Cambio en el front                                                                                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 en la vista del curso                      | `cohort-ai-notebook-page` muestra el mismo aviso de servicio apagado en la tarjeta del docente; `NotebookCoursePdfSettings` suma `serviceEnabled?` |
| B1b (`params.reason` / `pdf.disabled_reason`) | `notebook-summary-panel` cambia el texto de `disabled` según la causa: servicio, institución o curso                                               |
| B2 en la vista del curso                      | El tope del docente usa `technicalMaxPages`                                                                                                        |

## 9. Verificación manual

1. Con un ADMIN, `/admin/llm/models/agent?tab=notebook`: la tarjeta aparece apagada y con 10 hojas (organización sin configuración).
2. Prender y guardar → 200; recargar y sigue prendido.
3. Con un docente, en un curso con la key de la institución: desaparece «La institución apagó los PDF» y el interruptor se puede prender.
4. ADMIN baja a 5 hojas → el docente (key de la institución) ve «Con la key de la institución, hasta 5.» y el
   campo marca error si pone 6 (`pdfInvalidFields`; el backend respondería 422 `field=pdf_max_pages`).
5. Con cambios sin guardar en el PDF, cambiar de pestaña o de función → pide confirmar.
6. Alumno: «Crear PDF» habilitado **solo si además está prendida `LLM_NOTEBOOK_PDF_ENABLED`** (B0). Si no, sigue «Los PDF no están habilitados en este curso.»: no es un bug de esta pantalla.

Prueba sin pantalla, mientras tanto:

```http
PUT /api/llm/admin/notebook/settings/pdf
{ "pdf_enabled": true, "pdf_max_pages": 10 }
```

## 10. Riesgos

| Riesgo                                                                   | Mitigación                                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| El ADMIN prende y el alumno sigue sin poder, por la bandera del servicio | B0 (bloqueante); aviso F8 cuando llegue B1; paso 6 de la verificación          |
| Se guarda un máximo que el alumno no puede usar                          | Tope F4 y validación del backend B2                                            |
| Dos guardados en la misma pestaña confunden                              | Tarjeta con título propio y botón «Guardar PDF», el mismo texto que el docente |
| Se pierden cambios del PDF al salir                                      | `dirty` combinado (F3) y test                                                  |
| El backend cambia el nombre de un campo nuevo                            | Todos opcionales (F6); la pantalla sigue funcionando sin ellos                 |
