# Estandarización de UI: consolidación de las auditorías 00 a 12

Consolidación de las 13 auditorías de `docs/audits/ui-standardization/`.

- **Base:** worktree `wt-ui-audit`, `develop` en el commit `aa5f9614f`, con `@2026-p4-fe/ui` `^0.10.0` (`package.json:38`). La API del kit se verificó en `node_modules/@2026-p4-fe/ui/types/2026-p4-fe-ui.d.ts` 0.10.0, en adelante `d.ts`.
- **Método:** análisis estático (lectura y grep), sin ejecutar la app ni los tests. Las contradicciones entre informes se resolvieron mirando el código (sección 0.3).
- **Pantallas retiradas:** `calibration/presets`, `calibration/rubric-packs` y el editor de pack ya no existen en la app (PR #2223 quitó los botones, las rutas y sus textos). Sus filas se retiraron de los planes de esta carpeta; los números agregados de abajo son los de la auditoría, de la fecha indicada.
- **Issues del kit:** se cruzaron con `gh issue list -R 2026-P4-FE/2026-PIV-TPI-UI-KIT --state all --limit 200` (57 issues, consulta del 2026-10-19). No se publicó nada.
- Todas las rutas son relativas a la raíz del repo. `F/` abrevia `src/app/features/`.

## 0. Resumen

### 0.1 Cuántas formas distintas hay de resolver lo mismo

| #   | Tema                            | Variantes                                                                      | Forma más común hoy                                     | Estándar elegido                                                                                                     |
| --- | ------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 01  | Layout y espaciado              | 6 contenedores de página, 15 paddings, 15 `max-width`, 12 gaps, 82 breakpoints | página sin padding propio (76 de 125)                   | `section.page` sin padding, 3 anchos, encabezado del kit, encapsulado en `app-page`                                  |
| 02  | Tablas y listados               | 8 formas de listar, 7 de acciones por fila                                     | `GenericTable` (47 alcanzables contra 9 tablas nativas) | `GenericTable` / `GenericListItem` / grilla de `GenericCard` según el caso                                           |
| 03  | Paginación                      | 6 mecanismos, 9 tamaños de página                                              | `GenericPagination` (35 instancias), 10 por página      | `GenericPagination` en el servidor, 10 en lista y 12 en tarjetas                                                     |
| 04  | Carga                           | 22                                                                             | spinner sin texto que reemplaza el contenido            | `GenericPageLoading` / `GenericSkeleton` / contenido estable al recargar / botón con texto                           |
| 05  | Vacío y error                   | 20, más 5 para 403/404                                                         | `GenericEmptyState` (vacío)                             | `GenericEmptyState`; error de carga sin contenido dentro de `role="alert"`; error parcial en `GenericCallout danger` |
| 06  | Filtros y búsqueda              | 32 en 9 dimensiones                                                            | `GenericSearchField` (26 de 31)                         | barra `role="search"` con piezas del kit y estado en la URL                                                          |
| 07  | Controles de selección          | 25 (8 del kit, 17 propias)                                                     | `GenericSelect` (129 usos)                              | `GenericSelect` con nombre accesible más una regla de decisión                                                       |
| 08  | Formularios                     | 39 en 8 decisiones                                                             | signals a mano (62)                                     | Signal Forms con el comportamiento de `login-page`                                                                   |
| 09  | Botones y acciones              | 7 implementaciones de botón                                                    | `GenericButton` (1115)                                  | `GenericButton` / `<a genericButton>` con una tabla intención → variante; `GenericConfirmModal` para confirmar       |
| 10  | Overlays                        | 30 para 8 propósitos                                                           | `GenericModal` + `footer` para confirmar (48)           | `GenericConfirmModal`; página o `GenericEditView` para formularios; `GenericTooltip` / `app-help-hint` para ayuda    |
| 11  | Feedback                        | 8 formas, 4 mecanismos de anuncio                                              | toast para el éxito, callout para el error              | toast `success`; callout `danger` junto al error; un canal por evento                                                |
| 12  | Estados y navegación secundaria | 18                                                                             | `GenericBadge` (288)                                    | `GenericBadge` con un mapa único estado → tono; `GenericNavTabs` / `GenericTabs` / `GenericBackLink [link]`          |

En total hay **unas 240 variantes** en los 12 temas. En casi todos los casos lo más usado ya es un componente del kit, así que el estándar no exige cambiar de componente sino fijar inputs, valores por defecto y cuándo usar cada uno.

### 0.2 Los desvíos transversales que más pesan

Aparecen en varios informes a la vez y afectan a casi todas las features:

1. **Texto fuera de i18n:** lo señalan 01, 03, 04, 05, 07, 08, 11 y 12. Hay etiquetas por defecto del kit en español (paginación, spinner `'Cargando'`, outlet de toasts, pager interno de `GenericTable`), títulos de callout literales y "Reintentar" escrito a mano. Con la UI en inglés, el texto queda en español.
2. **Confirmaciones hechas a mano:** hay 49 confirmaciones destructivas en 39 archivos (09) y 58 confirmaciones con `GenericModal` (10), aunque `GenericConfirmModal` existe (`d.ts:372`). Por eso el foco inicial cae en la X en 31 de 44 confirmaciones destructivas. Además, 5 acciones que cambian datos no piden confirmación.
3. **Tonos y variantes legacy:** hay 83 `tone="red"` (05), 111 callouts y 12 toasts con tono legacy (11), 26 badges legacy y 23 `solid` (12), y 28 variantes legacy de botón (09). En `F/challenges/practical-challenges/pages/attempt-workspace-page/attempt-workspace-page.component.ts:207` el éxito "Guardado" se ve amarillo, como una advertencia.
4. **`GenericBackLink [href]`:** 16 de los 21 usos recargan la app entera al volver (01, 12). `[link]` existe desde 0.10.0 (`d.ts:3235`).
5. **Errores duplicados:** `HttpGenericService.resource()` no marca `SKIP_ERROR_TOAST` (`src/app/core/http/http-generic.service.ts:66-83`). Por eso las cargas muestran un toast y además el error en la página, y el banner del Backoffice suma un tercer aviso (05, 11).
6. **Filtros que solo miran la página actual:** pasa en `/courses` (docente) y en el historial de calibración (03, 06). El usuario ve "sin resultados" con datos que existen.
7. **Componentes del kit sin usar que resolverían el desvío:** `GenericConfirmModal`, `GenericEditView`, `GenericNavTabs`, `GenericListItem`, `GenericSectionCard`, `GenericFitPage`, `GenericFilterChips`, `GenericCombobox`, `GenericStatusLabel`, `GenericAccountMenu`, `GenericSidebar`, `GenericTimeField`, `GenericDateTimeField` y `GenericColorField` tienen 0 usos.

### 0.3 Contradicciones entre informes y documentación, resueltas

| #   | Contradicción                                                                                                                                                                                                                                                                            | Verificación en el código                                                                                                                                                                                                                                                                  | Decisión                                                                                                                                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Error de carga.** 05 pide `GenericEmptyState` en `role="alert"`; 11 pide `GenericCallout danger` ("o `GenericEmptyState` si no hay contenido"); `docs/skills/ui-review/rules.md:87-89` pide callout; `AGENTS.md:158` y `docs/skills/list-views/SKILL.md:88` piden `GenericEmptyState`. | Hay 121 ramas de error de carga: 42 `GenericEmptyState`, 57 callout `danger`/`red` y 10 `warning` (05 §1). El callout es más común en número, pero `AGENTS.md` tiene prioridad sobre las skills (`docs/design/SKILL.md:115`).                                                              | Se decide por la situación y no por el componente. Si la región no puede mostrar nada, va `GenericEmptyState` dentro de `role="alert"` con "Reintentar". Si falla una sección o un formulario y hay más datos en pantalla, va `GenericCallout danger`. Hay que corregir `ui-review/rules.md:87-89`.           |
| 2   | **Ítems por página.** `AGENTS.md:92` pide 6 en tarjetas y 8 en lista; `list-views/SKILL.md:76` y UI-073 piden 10, 12 o 20; 04 dimensiona los skeletons en 6 y 8.                                                                                                                         | Entre los 35 `GenericPagination` hay 9 tamaños y el 10 es el más usado (03 §1). El 6 y el 8 solo aparecen en el backoffice de proveedores.                                                                                                                                                 | Se usa 10 en lista y 12 en tarjetas. Las pantallas que no deben hacer scroll calculan el tamaño con `GenericFitPage` (`d.ts:3029`). El skeleton dibuja tantos placeholders como el tamaño de página. Hay que corregir `AGENTS.md:92`.                                                                         |
| 3   | **Drawer.** `AGENTS.md:92` y `overlays-and-disclosure` §1 recomiendan `GenericDrawer` para altas y detalle; 02 lo mantiene para el detalle de fila.                                                                                                                                      | `d.ts:2112` marca `GenericDrawer` `@deprecated`: "Use the table row detail or `generic-edit-view` instead".                                                                                                                                                                                | Ningún drawer nuevo. Las altas y ediciones van en una página ruteada o en `GenericEditView`; el detalle de fila, en `GenericTableRowDetail` (`d.ts:599`) o en una página. Los 32 drawers actuales esperan la respuesta del kit (issue K11).                                                                   |
| 4   | **Modal de confirmación.** `AGENTS.md:158`, `AGENTS.md:207`, `CLAUDE.md:71` y UI-059 dicen que no existe.                                                                                                                                                                                | `GenericConfirmModal` está declarado en `d.ts:372` y exportado.                                                                                                                                                                                                                            | Toda confirmación usa `GenericConfirmModal`. La excepción es la confirmación que pide un dato o espera al servidor: esa usa `GenericModal size="sm"` hasta que el kit sume `busy` (K11).                                                                                                                      |
| 5   | **Variante de "Cancelar".** 09 propone `ghost`; el snippet de 10 §4.3 usa `secondary`; el kit usa `quiet` dentro de `GenericConfirmModal` y `GenericEditView`.                                                                                                                           | La app usa `ghost` en 131 de 152 botones de cancelar (09 §1).                                                                                                                                                                                                                              | Se usa `ghost`. Se pide al kit que lo alinee (K11).                                                                                                                                                                                                                                                           |
| 6   | **Botón de envío con el formulario inválido.** El snippet de 04 §4.2 usa `[disabled]="saving() \|\| form.invalid"`; 08 §4.1.6 lo deja habilitado.                                                                                                                                        | Hay 18 botones deshabilitados hasta que todo es válido y el usuario no sabe qué falta (08 §3.2).                                                                                                                                                                                           | El botón queda habilitado y al tocarlo muestra los errores. Solo se deshabilita mientras envía.                                                                                                                                                                                                               |
| 7   | **Booleano en una barra de filtros.** 06 propone `GenericCheckbox`; 07 D10 propone `GenericSwitch` porque el efecto es inmediato.                                                                                                                                                        | `GenericSwitch` como filtro aparece en 2 pantallas (`F/challenges/pages/challenge-list-page/challenge-list-page.component.html:91`, `F/notifications/ui/notification-filters/notification-filters.component.html:28`). `GenericCheckbox` aparece en 5 (catálogo y las 4 de consumo de IA). | En un filtro va `GenericCheckbox`, la forma más común. `GenericSwitch` queda para preferencias y ajustes que se guardan, y para mostrar u ocultar partes de un formulario. Se descartan las tareas de 07 que pasaban "Solo lo que alcanza" e "Incluir no-IA" a switch.                                        |
| 8   | **Toggle de vista obligatorio.** `list-views` §1, UI-070 y el DoD de `docs/design/SKILL.md` lo piden en toda colección; 02 lo limita a las colecciones de exploración.                                                                                                                   | Hoy lo tienen 14 pantallas. En listados densos del backoffice e historiales no aporta (02 §3.4).                                                                                                                                                                                           | Se adopta 02: el toggle es obligatorio solo donde la misma colección sirve para explorar (tarjetas) y comparar (tabla). Hay que ajustar `list-views` §1, UI-070 y el DoD.                                                                                                                                     |
| 9   | **`GenericTabs` para elegir una opción.** 09 §4.1 lo lista entre los controles para "elegir una opción entre pocas"; 06 y 12 dicen que filtrar no es una pestaña.                                                                                                                        | Hay 6 `GenericTabs` usados como filtro; el lector de pantalla anuncia paneles que no existen (12 §3.4).                                                                                                                                                                                    | `GenericTabs` sirve solo para alternar paneles de la misma página. Para filtrar se usa `GenericSegmented` o `GenericSelect`.                                                                                                                                                                                  |
| 10  | **Claves i18n comunes.** 05 usa `common.states.retry`, 11 `common.retry`, 08 `common.forms.cancel` y 09 `common.actions.cancel`.                                                                                                                                                         | No existe ninguna; hay 79 claves `retry` y 47 de "Cancelar" repartidas por feature.                                                                                                                                                                                                        | Un solo espacio de nombres: `common.actions.*` (cancel, save, saving, retry, clearFilters, back), `common.states.*` (filtered, loadError, network), `common.forms.*` (requiredLegend, errors.*), `common.filters.*`, `common.toast.*` y el `common.pagination.*` existente (`src/assets/i18n/es.json:13174`). |
| 11  | **Conteos que no coinciden.** Confirmaciones: 49 (09) y 58 (10). Paginador interno de `GenericTable`: 21 (02) y 23 (03). `GenericPagination`: 35 instancias (03) y 36 rutas (00).                                                                                                        | No son contradicciones, cambia el alcance. 09 cuenta solo las destructivas y 10 todas las confirmaciones con `GenericModal`, incluidos guards y decisiones. 02 cuenta solo las tablas alcanzables. 00 cuenta rutas y 03 instancias.                                                        | Se usa el número de cada informe con su alcance.                                                                                                                                                                                                                                                              |
| 12  | **`ui-kit#102` como "glifo de ayuda de campo".** Lo cita 10 y el comentario de `F/challenges/ui/field-help/field-help.component.html:2`.                                                                                                                                                 | `#102` es un PR fusionado: "feat(ui): GenericColorField + GenericSelect groups/ariaLabel".                                                                                                                                                                                                 | La referencia es incorrecta. Se suma a la limpieza de referencias obsoletas (tarea T-18) y el faltante se pide en K6.                                                                                                                                                                                         |

## 1. Guía de estándares de UI (texto propuesto para `docs/design/SKILL.md`)

Texto listo para pegar como una sección nueva de `docs/design/SKILL.md`, después de la §2. Va en inglés porque el archivo está en inglés. No se editó `SKILL.md`. De paso conviene corregir su lista "Components available in `v0.7.1`" (`docs/design/SKILL.md:48`) para que diga 0.10.0 y sume `GenericConfirmModal`, `GenericEditView`, `GenericNavTabs`, `GenericListItem`, `GenericSectionCard`, `GenericFitPage`, `GenericFilterChips`, `GenericStatusLabel`, `GenericPageLoading`, `GenericTimeField`, `GenericDateTimeField` y `GenericColorField`, y que marque `GenericDrawer` como deprecado.

````md
## 2b. UI standards (one way per problem)

Decided from the UI standardization audit (`docs/audits/ui-standardization/`). When two
components could do the job, use the one named here. Every visible text goes through `t`;
shared texts live under `common.actions.*`, `common.states.*`, `common.forms.*`,
`common.filters.*`, `common.toast.*` and `common.pagination.*`.

### Page layout

- Pages use the Ranking margins. The shell (`main.content`) owns the only outer padding,
  `--shell-pad-*` (top/inline/bottom 22/32/32px, and 18/16/84px at 820px and below). A page adds no
  padding, and no intermediate layout adds any either. Never a `<main>` inside a feature.
- No page width: a page sets no `max-width` and is not centered (`margin-inline: auto`), so the
  content uses the whole width the shell leaves. This replaces the former `wide` 75rem,
  `narrow` 64rem and `form` 32rem widths. A standalone form may cap the form element itself
  (not the page) at 32rem.
- One page root (`section.page`, or `<app-page>` from `core/layout/page` once it exists) with
  `display: grid; gap: var(--page-gap)`. `--page-gap` (1.25rem) is the core token for the gap
  between the top-level blocks of a page, declared by the shell next to `--shell-pad-*`. Maps,
  the IDE and 3D views run edge to edge with `data-shell-mode="fullbleed"`.
- Header: `GenericBackLink [link]` (one parent) or `GenericBreadcrumb` (3+ levels), never
  both; `GenericTitle` level 1 (level 2 only under a layout that already has the `h1`);
  optional `GenericSubtitle`; actions on the right, wrapping with `flex-wrap`.
- Sections: `GenericSectionCard` when they have a title, `GenericCard padding="md"` otherwise.
  Never a card made of border + radius + surface + padding in feature CSS.
- Spacing only with `var(--space-*)`, plus `var(--page-gap)` between the top-level blocks of a
  page. One page breakpoint: `@media (width <= 40rem)`.

```html
<app-page [title]="'x.title' | t" [backLink]="['/courses', id()]" [backLabel]="'x.back' | t">
  <div actions><generic-button>{{ 'x.create' | t }}</generic-button></div>
  <generic-section-card [title]="'x.section' | t" [headingLevel]="2">...</generic-section-card>
</app-page>
```

### Tables and lists

- Records with 3+ comparable attributes: `GenericTable`. Feeds, histories, inventories:
  `GenericListItem` inside `role="list"`. Catalogs to browse: grid of `GenericCard`
  (`repeat(auto-fill, minmax(min(16rem, 100%), 1fr))`).
- `GenericViewToggle size="control"` only when the same collection is browsed (cards) and
  compared (table). Persist the choice with the shared helper in `core/`.
- `GenericTable` defaults: `caption` and `emptyMessage` always (translated), `rowKey="id"`,
  `searchable=false` (search lives in the filter bar), `[pageSize]="rows().length"` when the
  server paginates, `sortable` only when all data is on the client, `priority: 'secondary'`
  on every column that does not identify the row or its state, `align: 'right'` for numbers.
- Row actions: one action, a `ghost sm` button in the `actions` cell (`<a genericButton>` if it
  navigates); two or more, or any destructive one: `[actions]` + `actionsMode="menu"`.
- Dates: two formats only, `dd/MM/yyyy` and `dd/MM/yyyy HH:mm`, through the shared
  formatter that reads the locale from `I18nPort`. Never a literal `'es-AR'`.

### Pagination

- `GenericPagination` centered under the list, server side. Page size 10 (list) or 12 (cards);
  screens that must not scroll measure with `GenericFitPage`. `[pageSizeOptions]="[]"` unless
  the user needs it (`[10, 20, 50]` / `[12, 24, 48]`).
- Page in the URL counting from 1 (`?page=2`, omitted on page 1). Any change of search, filter,
  sort or size resets to the first page. Hide the pager when everything fits in one page.
  An empty page with `total > 0` jumps to the last existing page.
- Always bind the `common.pagination.*` labels. Never the internal pager of `GenericTable`
  for real pagination, never a hand-made previous/next.

```html
@if (total() > pageSize) {
<generic-pagination
  [(page)]="page"
  [pageSize]="pageSize"
  [pageSizeOptions]="[]"
  [total]="total()"
  [noun]="'x.noun' | t"
  [showingLabel]="'common.pagination.showing' | t"
  [ofLabel]="'common.pagination.of' | t"
  [navLabel]="'common.pagination.nav' | t"
  [previousLabel]="'common.pagination.previous' | t"
  [nextLabel]="'common.pagination.next' | t"
  [pageLabel]="'common.pagination.page' | t"
  [pageSizeLabel]="'common.pagination.pageSize' | t"
/>
}
```

### Loading

- First load of a detail, form, workspace or 3D view: `GenericPageLoading`, kept mounted and
  driven by `[loading]="res.isLoading() && !res.hasValue()"` (not wrapped in `@if`).
- First load of a list or section: `GenericSkeleton` shaped like the view (`card` or `text`
  with `[lines]="1"` per row), as many as the page size; `[attr.aria-busy]` on the container
  and one `tpi-sr-only` status text in an always-mounted `role="status"`.
- Reload (filters, page, `reload()`): keep the content, set `aria-busy`, announce in the
  same status region. Never swap the content for a spinner.
- Button action: `GenericButton [disabled]="saving()"` + a translated label change
  ("Guardando…"). No spinner inside the button. `GenericSpinner` always has a translated
  `label`, and only `sm` outside `GenericPageLoading`.

### Empty and error states

- Empty: `GenericEmptyState` with `title` and `description`; `[action]` (`primary sm`) only
  when there is a next step. Never `<p class="empty">` or a `GenericCallout info`.
- Filtered empty: its own `GenericEmptyState` branch (`common.states.filtered.*`) with a
  `ghost sm` "Limpiar filtros" in `[action]`.
- Load error that leaves the region empty: `GenericEmptyState` inside `<div role="alert">`,
  "Reintentar" (`ghost sm`) in `[action]` calling `resource.reload()`.
- Partial error (one section fails, other data stays): `GenericCallout tone="danger"` (`warning`
  if stale data is shown), retry in `[action]`, `density="compact"` inside panels.
- 403/404: `GenericEmptyState` with `errors.byType.<slug>` and an `<a genericButton action>`
  way out, no retry. Projected children of `GenericEmptyState` need `action` or `icon`, or
  they are dropped.

### Filters and search

- One bar above the list: `<div class="filter-bar" role="search" [attr.aria-label]>`, in this
  order: `GenericSearchField` (debounce 300 ms when it queries the server, Enter applies now),
  `GenericSelect` with a visible label per single-choice filter (`GenericSegmented` for 2 to 4
  short options), `GenericFilterChips [multiple]="true"` for multi-choice, `GenericCheckbox`
  for booleans, two `GenericInput type="date"` for date ranges, sort (`GenericSelect`), then
  `GenericViewToggle size="control"`.
- More than 3 filters: the secondary ones go in a `GenericDisclosure`. End the bar with a
  `ghost sm` "Limpiar filtros (n)" (only with active filters) and a visible `role="status"`
  result count.
- Routed screens keep `q`, each filter, `sort`, `page` (from 1) and `size` in the URL
  (`replaceUrl: true`, defaults omitted). If the list paginates on the server, the filter
  runs on the server too.

### Selection controls

- Action, not a value: `GenericDropdown`. Never to hold a value (sort, filter, page size).
- Yes/no: `GenericSwitch` for a setting with immediate effect; `GenericCheckbox` in forms,
  consents and filter bars.
- One option: 2 to 4 that switch a view or mode → `GenericSegmented`; 2 to 5 in a form →
  `GenericRadioGroup`; 2 to 6 that decide what comes next and need a description →
  `GenericOptionCards`; 5 to ~15 or little room → `GenericSelect` (`groups` when categorized,
  `variant="listbox"` only for `badge`/`marker`); more than ~15 or from the server →
  searchable combobox (`app-searchable-select` until ui-kit#162).
- Several options: `GenericFilterChips multiple` in filters; `GenericCheckbox` list inside a
  `fieldset`/`legend` in forms.
- Every control has an accessible name: visible `label`, or `ariaLabel` where the input
  exists. Never `aria-label`/`[attr.aria-label]` on a `generic-*` host, never a wrapping
  `role="group"` as the only name. "All" is an explicit first option with value `''`.

### Forms

- State with Signal Forms (`form()` + `[formField]`); shared rules and `errorOf` in
  `core/forms`. Only `Generic*` fields: `GenericTimeField`, `GenericDateTimeField`,
  `GenericColorField`, `GenericOtpInput`, `GenericInput type="password" revealable`.
- Required: `required()` in the schema (the kit shows `*`) plus one
  `common.forms.requiredLegend` line above the first field.
- Errors appear on blur or on submit, whichever comes first, then update live. On submit
  with errors, focus the first `[aria-invalid="true"]`. Always the field `[error]` input,
  never a hand-made `<p class="field-error">`. Messages say what to do ("Ingresá tu email.").
- The submit button stays enabled; it is disabled only while sending, with "Guardando…".
  Footer: Cancel `ghost` on the left, action `primary` (or `danger`) on the right.
- Unsaved changes: `GenericEditView [dirty]` for editing a record; elsewhere the single
  `unsavedChangesGuard` in `core/guards` with `GenericConfirmModal`.

### Buttons and actions

- Action: `<generic-button>`. Navigation: `<a genericButton routerLink>`. Back:
  `<generic-back-link [link]>`. Icon only: `iconOnly` + `ariaLabel` + `<generic-icon>`,
  never a character (✕ ‹ ›) and never `title` as the name.

| Intent                                     | variant                                               | size                                                     |
| ------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------------- |
| Main action (one per region, on the right) | `primary`                                             | `md`; `sm` in cards, rows, toolbars; `lg` only in `auth` |
| Alternative                                | `secondary`                                           | same as the primary next to it                           |
| Row action, retry, cancel                  | `ghost`                                               | `sm` (cancel: same as the primary)                       |
| Destructive trigger in a row or list       | `ghost` + `destructive` (or menu item `danger: true`) | `sm`                                                     |
| Main destructive action of a screen        | `danger`                                              | `sm`                                                     |
| Confirm a destructive action               | `GenericConfirmModal destructive`                     | component default                                        |
| Reward or redeem (economy only)            | `gold` / `success`                                    | `sm` / `md`                                              |

- Legacy `cyan`, `magenta` and `green` are not allowed.

### Overlays

- Confirm: `GenericConfirmModal` (`destructive` when it deletes, revokes or discards;
  `confirmLabel` is a verb). Exception: it asks for a value or waits for the server →
  `GenericModal size="sm"` with `[dismissable]="!busy()"`, buttons in `<div footer>`, always
  `(closed)` or `[(open)]`.
- Create or edit: routed page, or `GenericEditView` for a record of a list. No new
  `GenericDrawer` (deprecated in 0.10.0). Row detail: `GenericTableRowDetail` or a page.
- Help: `GenericTooltip` for a one-line hint on a focusable trigger; `app-help-hint` to define
  a concept. Never the native `title` attribute for information.
- Menus: `GenericDropdown`; account: `GenericAccountMenu`; anchored panel: `GenericPopover`;
  dense content: `GenericDisclosure`; uploads: `GenericFileModal`. Never open a modal on page
  load, never a modal to say "OK".

### Action feedback

- One message, one channel. Success: toast `success` through `core/services/toast.service.ts`.
  Failure of a form or a load: `GenericCallout danger` next to what failed, and the
  request carries `SKIP_ERROR_TOAST`. One-off action failure: the interceptor's `danger` toast,
  the screen adds nothing. Field error: the field `[error]`.
- A callout inside a host live region gets `[live]="false"`; no `role` on a callout host.
- Only current tones: `info`, `success`, `warning`, `danger` (`neutral` only in toasts).
- Announcements without a visible element go through the `AnnouncerService` on `LiveAnnouncer`.

### Status and secondary navigation

- State: `GenericBadge` with the shared map `core/ui/status/status-tone.ts`. Features map
  their enum to a family and never pick a color:

| Family                                   | tone      | appearance | icon           |
| ---------------------------------------- | --------- | ---------- | -------------- |
| done (finished well, current)            | `success` | `soft`     | `check`        |
| running (in progress, in use)            | `primary` | `soft`     | `clock`        |
| attention (waits for a person, warning)  | `gold`    | `soft`     | `alert`        |
| failed (failed, rejected, critical)      | `danger`  | `soft`     | `close`        |
| idle (inactive, draft, archived, queued) | `neutral` | `outline`  | none or `lock` |

- `size="sm"` in rows, lists and cards; `md` only in a detail header. Never `solid` or legacy
  tones. Always translated text; `GenericStatusLabel` when the state needs a detail line.
- Tabs: the option changes the URL → `GenericNavTabs` with a `genericNavTabLink` template and
  `routerLink`; it switches panels of the same page → `GenericTabs` with
  `panelId()`/`tabId()` wired; it filters a list → not a tab (`GenericSegmented` or
  `GenericSelect`). Never `GenericTabs` inside `<nav>`.
- Back: `GenericBackLink [link]` with a label that names the destination; `href` only for
  external URLs. Breadcrumb items without `href` (navigate in `itemClick`).
````

## 2. Matriz feature × tema

Cada celda resume el informe del tema para esa feature.

- **cumple:** el informe no le asigna tareas o dice que ya sigue el estándar.
- **menor:** desvíos de consistencia o tareas S/M.
- **fuerte:** alguna tarea L, o un desvío que el usuario ve como resultado incorrecto, pérdida de datos, recarga de la app, bloqueo o falla de WCAG nivel A.
- **n/a:** la feature no tiene ese elemento.

| Feature              | 01 Layout | 02 Tablas | 03 Paginación | 04 Carga | 05 Vacío/error | 06 Filtros | 07 Selección | 08 Formularios | 09 Botones | 10 Overlays | 11 Feedback | 12 Estados/nav | fuerte / menor |
| -------------------- | --------- | --------- | ------------- | -------- | -------------- | ---------- | ------------ | -------------- | ---------- | ----------- | ----------- | -------------- | -------------- |
| `courses`            | fuerte    | fuerte    | fuerte        | fuerte   | fuerte         | fuerte     | fuerte       | fuerte         | fuerte     | fuerte      | fuerte      | fuerte         | 12 / 0         |
| `challenges`         | fuerte    | menor     | fuerte        | fuerte   | fuerte         | fuerte     | fuerte       | fuerte         | fuerte     | fuerte      | menor       | fuerte         | 10 / 2         |
| `admin`              | fuerte    | fuerte    | fuerte        | fuerte   | fuerte         | fuerte     | menor        | fuerte         | menor      | fuerte      | fuerte      | fuerte         | 10 / 2         |
| `course-calibration` | menor     | menor     | menor         | menor    | menor          | fuerte     | cumple       | menor          | menor      | menor       | menor       | fuerte         | 2 / 9          |
| `roadmap`            | menor     | menor     | menor         | menor    | menor          | menor      | menor        | menor          | fuerte     | fuerte      | menor       | menor          | 2 / 10         |
| `profile`            | menor     | menor     | menor         | menor    | menor          | menor      | fuerte       | menor          | fuerte     | menor       | menor       | menor          | 2 / 10         |
| `marketplace`        | menor     | menor     | menor         | menor    | menor          | menor      | menor        | menor          | menor      | fuerte      | menor       | menor          | 1 / 11         |
| `ranking`            | menor     | fuerte    | menor         | menor    | cumple         | cumple     | cumple       | cumple         | menor      | menor       | cumple      | cumple         | 1 / 5          |
| `core/layout`        | menor     | n/a       | n/a           | cumple   | cumple         | cumple     | fuerte       | n/a            | menor      | menor       | menor       | menor          | 1 / 5          |
| `notifications`      | menor     | menor     | cumple        | menor    | menor          | menor      | cumple       | menor          | menor      | menor       | menor       | menor          | 0 / 10         |
| `accounting`         | menor     | menor     | menor         | menor    | menor          | menor      | menor        | cumple         | menor      | n/a         | menor       | cumple         | 0 / 9          |
| `ia-governance`      | menor     | menor     | menor         | menor    | menor          | menor      | n/a          | cumple         | menor      | n/a         | menor       | menor          | 0 / 9          |
| `chat`               | n/a       | n/a       | menor         | menor    | menor          | menor      | menor        | cumple         | menor      | menor       | menor       | menor          | 0 / 9          |
| `auth`               | menor     | n/a       | menor         | menor    | menor          | n/a        | cumple       | menor          | menor      | menor       | menor       | cumple         | 0 / 8          |
| `onboarding`         | menor     | n/a       | n/a           | menor    | menor          | n/a        | cumple       | cumple         | menor      | n/a         | menor       | menor          | 0 / 6          |
| `dashboard`          | menor     | n/a       | n/a           | menor    | menor          | menor      | menor        | cumple         | menor      | n/a         | cumple      | cumple         | 0 / 6          |
| `harbor`             | menor     | n/a       | n/a           | menor    | cumple         | n/a        | n/a          | cumple         | menor      | menor       | cumple      | menor          | 0 / 5          |
| `surveys`            | menor     | menor     | n/a           | menor    | menor          | n/a        | n/a          | cumple         | n/a        | n/a         | menor       | n/a            | 0 / 5          |
| `ai-tutor`           | menor     | n/a       | n/a           | menor    | menor          | n/a        | n/a          | n/a            | n/a        | n/a         | menor       | n/a            | 0 / 4          |

Por qué algunas celdas "fuerte" no salen de una tarea L:

- `course-calibration` / 06: el filtro de estado solo mira la página cargada (`F/course-calibration/pages/calibration-history-page/calibration-history-page.component.html:61-68`).
- `course-calibration` / 12: 12 `GenericBackLink [href]` recargan la app.
- `roadmap` / 09: se borra sin confirmación (`F/roadmap/pages/course-map-page/course-map-page.component.html:191`).
- `profile` / 09: se retira una aceptación sin confirmación (`F/profile/pages/profile-page/profile-page.component.html:401`).
- `marketplace` / 10: los 4 modales de metas no se pueden volver a abrir (`F/marketplace/pages/course-goals-manage-page/course-goals-manage-page.component.ts:292`).
- `ranking` / 02: es una tabla nativa sin `scope`.
- `core/layout` / 07: el selector de idioma no tiene nombre accesible y está en todas las pantallas (`src/app/core/layout/language-switcher/language-switcher.component.ts:14`).

## 3. Backlog de migración

Cómo leer las tablas:

- **Tamaño:** S = menos de un día; M = 1 a 3 días; L = más de 3 días, o depende del kit o del backend.
- **Prioridad:** P1 = bug visible, falla de accesibilidad o pérdida de datos con poco esfuerzo (quick win); P2 = alto impacto con esfuerzo M/L; P3 = consistencia y deuda.
- **Temas:** el número del informe de origen. **Bloqueo:** la tarea del core o el issue del kit (sección 4) que conviene esperar.

Las features están ordenadas por cantidad de celdas "fuerte" de la matriz. Cada fila es una historia o tarea para cargar en Taiga.

### 3.0 Core y transversal (primero: desbloquea a las features)

| ID   | Tarea                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Temas                      | Tam. | Prio. | Bloqueo                |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---- | ----- | ---------------------- |
| T-01 | Alinear la documentación con el kit 0.10.0 y con la sección 0.3. Abarca: `AGENTS.md:92` (10/12 por página, `GenericFitPage`, drawer deprecado, detalle de fila), `AGENTS.md:158`, `AGENTS.md:207` y `CLAUDE.md:71` (`GenericConfirmModal` existe), `docs/design/SKILL.md` (versión, lista de componentes, guía de la sección 1, DoD del toggle), `list-views` §1, `:34`, `:49`, `:76` y `:88`, `ui-review/rules.md:87-89`, UI-059 y UI-070, y `overlays-and-disclosure` §1 fila 2 | 01, 02, 03, 05, 08, 09, 10 | S    | P1    | -                      |
| T-02 | Agregar las claves comunes `common.actions.*`, `common.states.*`, `common.forms.*`, `common.filters.*` y `common.toast.*` en `es.json`/`en.json`. Traducir `regionLabel`/`dismissLabel` del outlet (`src/app/app.component.ts:13`)                                                                                                                                                                                                                                                | 05, 06, 08, 09, 11         | S    | P1    | -                      |
| T-03 | Un solo canal de error. `HttpGenericService.resource()` marca `SKIP_ERROR_TOAST` por defecto (`src/app/core/http/http-generic.service.ts:66-83`). `adminErrorInterceptor` respeta `SKIP_ERROR_TOAST` (`F/admin/slices/08-resilience-error-api/admin-error.interceptor.ts:41-53`). Hay que decidir entre el banner y el toast del Backoffice, y el banner pasa a `[live]="false"` y a `t`                                                                                          | 05, 11                     | M    | P1    | -                      |
| T-04 | Reglas del harness de la sección 5 (ratchet con baseline)                                                                                                                                                                                                                                                                                                                                                                                                                         | todos                      | M    | P1    | T-01                   |
| T-05 | Publicar los issues del kit de la sección 4 y comentar los existentes (#152, #161, #162, #163, #164)                                                                                                                                                                                                                                                                                                                                                                              | todos                      | S    | P1    | aprobación del equipo  |
| T-06 | Crear `core/layout/page` (`app-page`) con spec, llevar `--shell-pad-*` a tokens y documentar el breakpoint `40rem`                                                                                                                                                                                                                                                                                                                                                                | 01                         | M    | P2    | K15 (opcional)         |
| T-07 | Crear `core/pagination` (`PAGE_SIZE`, `SpringPage<T>`, `pageState`, `lastPageIndex`, URL desde 1) y migrar de a poco las 36 interfaces de página locales                                                                                                                                                                                                                                                                                                                          | 03                         | M    | P2    | -                      |
| T-08 | Crear `shared/util/list-query` (mover `debouncedText` desde `F/challenges/utils/debounced-text.util.ts` y agregar `listQueryParams`) y `shared/ui/list-filter-bar`                                                                                                                                                                                                                                                                                                                | 06                         | S    | P2    | K8 (después se borra)  |
| T-09 | Crear `core/ui/status/status-tone.ts` con su spec (sección 1, estados)                                                                                                                                                                                                                                                                                                                                                                                                            | 12                         | S    | P2    | -                      |
| T-10 | Crear `core/forms` (`errorOf`, `focusFirstInvalid`, reglas compartidas que se mueven desde `F/admin/utils/signal-form-rules.ts`) y un único `unsavedChangesGuard` que reemplace los 4 actuales                                                                                                                                                                                                                                                                                    | 08                         | M    | P2    | K10 (`touch`)          |
| T-11 | Componente compartido de estado de error en `core/ui` que reemplace a `app-accounting-load-error`, `app-consumption-state` (la parte de error) y `app-manage-forbidden-state`                                                                                                                                                                                                                                                                                                     | 05                         | M    | P2    | K7                     |
| T-12 | Reemplazar `src/app/core/ui/row-actions-menu` (6 usos) por `actionsMode="menu"` o `GenericDropdown iconOnly`, y borrarlo                                                                                                                                                                                                                                                                                                                                                          | 02                         | M    | P2    | K3 (acciones por fila) |
| T-13 | Crear `AnnouncerService` sobre `LiveAnnouncer` y reemplazar las 56 regiones ocultas y las 67 redefiniciones de `.sr-only`/`.visually-hidden` por el servicio o `tpi-sr-only`                                                                                                                                                                                                                                                                                                      | 04, 11                     | M    | P3    | -                      |
| T-14 | Helper de formato de fecha y número que lea el locale de `I18nPort`; reemplazar los 85 `'es-AR'` literales                                                                                                                                                                                                                                                                                                                                                                        | 02                         | M    | P3    | -                      |
| T-15 | Mover `persisted-view-mode.util.ts` a `core` y usarlo en las 14 pantallas con toggle                                                                                                                                                                                                                                                                                                                                                                                              | 02                         | S    | P3    | -                      |
| T-16 | Mover `app-searchable-select` y `app-multi-select-dropdown` de `F/admin/ui` a `shared/ui` con `TODO(ui-kit#162)` / `TODO(ui-kit#K8)`                                                                                                                                                                                                                                                                                                                                              | 07                         | M    | P3    | -                      |
| T-17 | Verificar con teclado y lector de pantalla que `useDialogFocus` del kit cubre lo que hace `OverlayFocusDirective`. Después retirar la directiva y `scripts/check-overlay-focus-coverage.mjs`                                                                                                                                                                                                                                                                                      | 10                         | M    | P3    | -                      |
| T-18 | Limpiar las referencias `ui-kit#N` obsoletas: 44 apariciones en 28 archivos apuntan a issues cerrados o a PRs (#102, #103, #104, #105, #113, #114, #116, #140, #144, #55, #11...). Borrar los workarounds que 0.10.0 ya resuelve (`link`, `groups`, `listbox`, `size="control"`, `showLabel`). Algunas, como `src/app/core/a11y/vision-color.ts:5`, son citas válidas y se conservan                                                                                              | 01, 06, 07                 | S    | P2    | -                      |

### 3.1 `courses` (12 fuerte)

| ID    | Tarea                                                                                                                                                                                                                                                                     | Temas              | Tam. | Prio. | Bloqueo    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---- | ----- | ---------- |
| CO-01 | Pasar `ariaLabel` a los selects de orden (`F/courses/pages/course-list-page/course-list-page.component.ts:204`, `F/courses/ui/student-courses/student-courses.component.ts:91`); resuelve el `select-name` de axe                                                         | 07                 | S    | P1    | -          |
| CO-02 | Confirmar el borrado de estados de asistencia y de recursos de sección (`attendance-statuses-editor.component.ts:137`, `section-resources-editor.component.ts:174`)                                                                                                       | 09                 | S    | P1    | -          |
| CO-03 | `/courses` docente: llevar la búsqueda al servidor (`course-list-page.component.ts:572-576`). Participantes: paginar en el servidor en lugar de traer 100 y hacer `slice` (`cohort-participants.service.ts:37`)                                                           | 03, 06             | M    | P1    | T-07       |
| CO-04 | Agregar `scope="col"` en los `th` de invitaciones (`cohort-invitations-page.component.html:142-150`)                                                                                                                                                                      | 02                 | S    | P1    | -          |
| CO-05 | Layout de la comisión: quitar el padding y el `<main>` de `.cohort-main-body` (`cohort-layout-page.component.ts:108`, `:167-170`). `cohort-professor-nav` y la barra de asistencia pasan a `GenericNavTabs`. Los 6 `h1` duplicados pasan a `GenericTitle [level]="2"`     | 01, 12             | L    | P2    | T-06       |
| CO-06 | Participantes: la tabla nativa pasa a `GenericTable` con un solo control de orden. Los menús de rol y grupo pasan a `GenericSelect`/`GenericDropdown` y las pestañas a `GenericTabs`. Los toasts directos del kit con tonos legacy pasan al envoltorio, con un solo canal | 02, 07, 09, 10, 11 | L    | P2    | K2, K3     |
| CO-07 | Invitaciones: tabla nativa y paginador propio pasan a `GenericTable` + `GenericPagination`, y la búsqueda a `GenericSearchField`                                                                                                                                          | 02, 03, 06         | M    | P2    | -          |
| CO-08 | `course-cohort-form-modal` (953 líneas) pasa a una página ruteada: las pills a `GenericSegmented`/`GenericRadioGroup`, los 3 combobox propios a `app-searchable-select`, los checkbox nativos a `GenericCheckbox`, más aviso de cambios sin guardar                       | 07, 08, 09, 10     | L    | P2    | T-10, #162 |
| CO-09 | Pasar 10 confirmaciones a `GenericConfirmModal` (grupos, ajustes, participantes, archivo, sección, asistencia) y agregar `destructive` a 12 disparadores                                                                                                                  | 09, 10             | M    | P2    | -          |
| CO-10 | Carga: los listados de cursos, participantes, invitaciones y grupos pasan a skeleton; el layout de comisión y el detalle de sección a `GenericPageLoading`; `aria-busy` y texto de estado en asistencia                                                                   | 04                 | L    | P2    | -          |
| CO-11 | Vacío y error: los 49 `tone="red"` pasan a `danger`; agregar "Reintentar" en `attendance-qr-page` y `section-settings-page`; separar el vacío por filtro en 4 pantallas; la acción del vacío de invitaciones va al slot (`cohort-invitations-page.component.html:130`)    | 05                 | L    | P2    | T-02       |
| CO-12 | Feedback: los callouts de éxito pasan a toast; quitar `aria-live` de los 6 `<main>`; `[live]="false"` en los callouts anidados; no repetir el aviso en padrón                                                                                                             | 11                 | L    | P2    | T-03       |
| CO-13 | Formularios: marcar los requeridos en 10 formularios; `type="time"`/`datetime-local`/`color` pasan a los campos del kit; `cyan`/`green` a las variantes actuales; aviso de cambios en `cohort-settings-form` y `section-settings-editor`                                  | 08                 | L    | P3    | T-10       |
| CO-14 | Estados de cohorte, participantes, padrón, invitaciones y solicitudes al mapa único, sin `solid`                                                                                                                                                                          | 12                 | M    | P3    | T-09       |
| CO-15 | Los selects de 2 o 3 opciones (visibilidad, operador, umbral) pasan a `GenericRadioGroup`; "Todos" como opción `''` en alertas QR                                                                                                                                         | 07                 | M    | P3    | -          |
| CO-16 | Los 18 `title` nativos (HUD de vidas, monedas y XP) pasan a `GenericTooltip`; los 3 `<details>` a `GenericDisclosure`; quitar los 3 `appOverlayFocus` muertos                                                                                                             | 10                 | M    | P3    | -          |
| CO-17 | Borrar `roster-table` y `cohort-staff-list`, que no tienen host                                                                                                                                                                                                           | 02                 | S    | P3    | -          |

### 3.2 `admin` (10 fuerte)

| ID    | Tarea                                                                                                                                                                                                                                                                                                                                                        | Temas                  | Tam. | Prio. | Bloqueo                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ---- | ----- | --------------------------- |
| AD-01 | Agregar `action` al botón "Crear el primer disparador", que hoy no se proyecta (`F/admin/pages/trigger-catalog-page/trigger-catalog-page.component.ts:94`)                                                                                                                                                                                                   | 05                     | S    | P1    | -                           |
| AD-02 | Términos legales: agregar `(closed)` a los modales de `legal-terms-page.component.html:203`, `:293` y `:310`                                                                                                                                                                                                                                                 | 10                     | S    | P1    | -                           |
| AD-03 | `/admin/audit`: quitar `sortable` de las columnas, que hoy ordenan solo la página visible (`admin-audit-table.component.ts:227`), o pasar el orden al servidor                                                                                                                                                                                               | 02                     | S    | P1    | K2 para ordenar por columna |
| AD-04 | Un solo canal de error: `SKIP_ERROR_TOAST` en usuarios, lista blanca, términos y parámetros; quitar el toast de validación (`whitelist-admin-page.component.ts:415`); agregar aviso de éxito al guardar un parámetro y al borrar o cancelar términos                                                                                                         | 11                     | M    | P1    | T-03                        |
| AD-05 | i18n del backoffice: 11 etiquetas de carga, 10 textos de botón, 33 títulos de callout, vacíos y "Reintentar" literales, labels de 15 archivos y estados sin traducir (enum crudo `ACTIVO`)                                                                                                                                                                   | 04, 05, 07, 08, 11, 12 | L    | P2    | T-02                        |
| AD-06 | Tablas nativas de `/admin/users`, `/admin/whitelist` (3) y `/admin/notification-triggers` pasan a `GenericTable`, con skeleton; agregar `caption` a las 12 tablas que no lo tienen                                                                                                                                                                           | 02, 04                 | L    | P2    | K2, K3                      |
| AD-07 | Shell de `/admin` a `GenericNavTabs` (`backoffice-shell.component.ts:70-75`); `h1` visible por página; las 19 páginas que arrancan en nivel 2 y las 6 con título oculto                                                                                                                                                                                      | 01, 12                 | L    | P2    | T-06                        |
| AD-08 | 7 confirmaciones y el drawer de confirmación de `system-settings` pasan a `GenericConfirmModal`; `trigger-form-modal` y `trigger-status-dialog` a `Generic*`; `system-settings-form` con Cancelar antes de Guardar                                                                                                                                           | 08, 09, 10             | M    | P2    | -                           |
| AD-09 | Filtros: `app-multi-select-dropdown` pasa a `GenericFilterChips multiple`; reemplazar la multiselección y las fechas nativas de auditoría; `filter-menu` del panel docente a `GenericSelect`; URL y contador visible                                                                                                                                         | 06, 07                 | M    | P2    | T-08, K8                    |
| AD-10 | Paginación: el resumen de `/admin/users` y `/admin/whitelist` vuelve al kit; búsqueda de whitelist en el servidor; auditoría en modo sin total; paginador propio del constructor de reportes a `GenericPagination`; dejar de escribir el estado interno de `GenericTable` (`parameter-catalog-page.component.ts:138`, `teacher-panel-page.component.ts:396`) | 03                     | L    | P2    | K4, K2                      |
| AD-11 | Carga: 16 bloques con spinner sin guarda pasan a skeleton o `GenericPageLoading`; 14 botones solo deshabilitados pasan a cambiar el texto                                                                                                                                                                                                                    | 04                     | L    | P3    | -                           |
| AD-12 | Formularios en modal (`alert-notify-modal`, `manual-notice-modal`, programar términos) y 11 drawers a página o `GenericEditView`; `<details>` de `parameter-value` a `GenericDisclosure`; 16 `title` nativos                                                                                                                                                 | 10                     | L    | P3    | K11                         |
| AD-13 | Layout: quitar el padding propio de 8 páginas y el `<main>` de `notification-triggers`; los 3 "Volver" propios pasan a `GenericBackLink [link]`; tarjetas CSS a `GenericCard`                                                                                                                                                                                | 01, 09                 | M    | P3    | T-06                        |
| AD-14 | Selección: el rol de usuario pasa a `GenericRadioGroup`; idioma y formato numérico a `GenericSegmented`; los `<select>` nativos de disparadores a `GenericSelect`. "Incluir no-IA" sigue como `GenericCheckbox` (sección 0.3, punto 7)                                                                                                                       | 07                     | S    | P3    | -                           |

### 3.3 `challenges` (10 fuerte)

| ID    | Tarea                                                                                                                                                                                                                                                                                                                                                                                             | Temas          | Tam. | Prio. | Bloqueo            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---- | ----- | ------------------ |
| CH-01 | Dar nombre accesible a los 12 botones de solo ícono (`theory-item-form.component.html:196`, `:349`, `:472`; `theory-ordering-editor.component.html:23`, `:32`)                                                                                                                                                                                                                                    | 09             | S    | P1    | -                  |
| CH-02 | `ariaLabel` en los `GenericSelect` de huecos y emparejamiento (`theory-question-answer.component.ts:241`, `:259`, `:270`, `:318`; `theory-question-view.component.ts:149`, `:161`, `:169`); `label` en el radio V/F; `question` no vacío; `[attr.aria-label]` pasa a `[ariaLabel]` en intentos                                                                                                    | 07             | S    | P1    | -                  |
| CH-03 | El "Guardado" del workspace pasa de `gold` a `success` (`attempt-workspace-page.component.ts:207`, `:234`)                                                                                                                                                                                                                                                                                        | 11             | S    | P1    | -                  |
| CH-04 | Confirmar el descarte en `draft-question-card.component.ts:261`                                                                                                                                                                                                                                                                                                                                   | 09             | S    | P1    | -                  |
| CH-05 | Variantes y tonos legacy: `cyan`/`magenta`/`green`/`gold` en los editores teóricos, 34 callouts y badges `solid`                                                                                                                                                                                                                                                                                  | 05, 09, 11, 12 | L    | P2    | -                  |
| CH-06 | 13 confirmaciones, guards y decisiones pasan a `GenericConfirmModal`; los avisos `attempt-result-dialog` y `submit-sent-dialog` a callout o toast; `mode-choice-dialog` deja de abrirse al cargar (`attempt-page.component.ts:537`)                                                                                                                                                               | 09, 10         | M    | P2    | -                  |
| CH-07 | Carga: los detalles pasan a `GenericPageLoading`; `theoretical/bank` y `quizzes` a skeleton; las 9 señales y centinelas manuales a recursos; `@loading` en los 5 `@defer`                                                                                                                                                                                                                         | 04             | L    | P2    | -                  |
| CH-08 | Error: "Reintentar" en `attempt-page`, `quiz-preview-page`, `attempt-launch-page` y `challenge-student-attempts-page`; vacío por filtro en intentos; unificar el error de carga                                                                                                                                                                                                                   | 05             | L    | P2    | T-11               |
| CH-09 | Filtros: el panel propio pasa a `GenericDisclosure`; quitar los workarounds `ui-kit#113`/`#114`; `my-attempts` escribe `q` en la URL con página desde 1; `theory-bank` con `GenericSearchField` y debounce; contador visible                                                                                                                                                                      | 06, 03         | L    | P2    | T-08               |
| CH-10 | Paginación: `bank-pager` pasa a `GenericPagination`; intentos por desafío en el servidor; catálogo docente de 5 a 10; unificar `paginateAll`/`loadAll`                                                                                                                                                                                                                                            | 03             | L    | P2    | T-07, K4           |
| CH-11 | Formularios: mismo momento del error en alta y edición (`challenge-create-page.component.ts:356` contra `challenge-detail-page.component.ts:355-360` (2026-11-22: pantalla eliminada; el desafío se edita en el asistente del nodo del curso)); `datetime-local` a `GenericDateTimeField`; controles nativos de `challenge-content-page` a `Generic*`; errores de `theory-item-form` al `[error]` | 08, 07         | L    | P2    | T-10               |
| CH-12 | Navegación: 6 `GenericBackLink` a `[link]`; `theory-nav` a `GenericNavTabs`; las pestañas propias de `resolution-space` y `workspace-diff-viewer` a `GenericTabs` (hoy sin `aria-selected`); pestaña-filtro de `/challenges` a `GenericSegmented`                                                                                                                                                 | 12, 09         | M    | P2    | -                  |
| CH-13 | `GenericCellName` en biblioteca, seguimiento, intentos y catálogo docente; `selectedRowKey`; `GenericFitPage` en lugar del `ResizeObserver`                                                                                                                                                                                                                                                       | 02             | M    | P3    | K2 (filas tipadas) |
| CH-14 | El editor de pregunta y el creador de rosco salen del modal (quitar el `::ng-deep` de `compose-quiz-page.component.css:210`); unificar la ayuda entre `app-field-help` y `app-help-hint`; 29 `title` nativos                                                                                                                                                                                      | 10             | L    | P3    | K11                |
| CH-15 | Layout: quitar el padding propio de 10 páginas y 4 `<main>`; 6 "Volver" propios; `h1` nativos; documentar la excepción de `attempt-page`                                                                                                                                                                                                                                                          | 01             | L    | P3    | T-06               |
| CH-16 | Borrar `theory-bank-table`, `quiz-list-table`, `challenge-history-table` y `app-toggle-switch`, que no tienen host                                                                                                                                                                                                                                                                                | 02, 07         | S    | P3    | -                  |

### 3.4 `course-calibration` (2 fuerte)

| ID    | Tarea                                                                                                                                   | Temas  | Tam. | Prio. | Bloqueo                          |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- | ----- | -------------------------------- |
| CC-01 | Pasar los 12 `GenericBackLink [href]` a `[link]`                                                                                        | 01, 12 | S    | P1    | K15 (`queryParams` para `?tab=`) |
| CC-02 | Historial: filtrar el estado en el servidor y volver a la página 0 al cambiar (`calibration-history-page.component.ts:37`)              | 03, 06 | S    | P1    | -                                |
| CC-03 | Unificar el error de carga (`GenericEmptyState`, `danger` y `warning` mezclados) y agregar "Reintentar" en `golden-set-editor-page:142` | 05     | M    | P2    | T-11                             |
| CC-04 | Texto de estado en 12 skeletons; quitar `aria-*` de `generic-skeleton` (`calibration-runs-tab.component.html:6`); 9 botones             | 04     | M    | P2    | -                                |
| CC-05 | 5 confirmaciones a `GenericConfirmModal`; importación y revisión de puntaje fuera del modal                                             | 09, 10 | M    | P2    | -                                |
| CC-06 | Piloto de `app-page`: los `<h2>` pasan a `GenericTitle [level]="2"` y `56rem` a `narrow`                                                | 01     | M    | P3    | T-06                             |
| CC-07 | `shadow-runs` y `skills` a `GenericListItem`; `caption` en las tablas de calibración que no lo tienen                                   | 02     | M    | P3    | K3                               |
| CC-08 | `[live]="false"` en los 6 callouts de `.feedback`; `DRAFT`/`QUEUED` a `idle`; stepper de la corrida a `GenericProgress`                 | 11, 12 | S    | P3    | T-09                             |

### 3.5 `roadmap`, `ranking` y `harbor`

| ID    | Tarea                                                                                                                                                    | Temas  | Tam. | Prio. | Bloqueo                   |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- | ----- | ------------------------- |
| RM-01 | Confirmar el borrado en `course-map-page.component.html:191`                                                                                             | 09     | S    | P1    | -                         |
| RM-02 | `ranking`: `scope="col"` en los `th` (`ranking-page.component.html:202-217`)                                                                             | 02     | S    | P1    | -                         |
| RM-03 | Los asistentes de nodo y de reglas pasan a una página con `GenericStepper`; el editor de entidad a una página                                            | 10     | L    | P2    | -                         |
| RM-04 | Pool de desafíos con la misma búsqueda en el asistente de nodo y en el editor; modo Y/O con un solo control (`GenericRadioGroup`); `groups` en insignias | 07     | M    | P2    | #162                      |
| RM-05 | Carga: mundos, mapa y progreso a `GenericPageLoading`; `badges-catalog` a recurso + skeleton; el velo de la tienda con `role="status"`                   | 04     | M    | P2    | -                         |
| RM-06 | 9 botones con `routerLink` a `<a genericButton>`/`GenericBackLink`; 10 "Reintentar" a `ghost`; caracteres a `generic-icon`; quitar `::ng-deep`           | 09     | M    | P3    | K6 (íconos)               |
| RM-07 | Inventario al mapa único: hoy disponible y equipado están invertidos respecto de `marketplace`; `[live]="false"` en el asistente y el diálogo            | 12, 11 | S    | P3    | T-09                      |
| RM-08 | 15 `title` nativos; padding de `.rm-page`; 4 "Volver" propios; `h1`/`h2` nativos                                                                         | 10, 01 | M    | P3    | T-06                      |
| RM-09 | `ranking`: migrar la tabla a `GenericTable`; etiquetas de paginación; página en la URL                                                                   | 02, 03 | L    | P3    | K3 (`groupBy`, `rowTone`) |
| RM-10 | `harbor`: `GenericBackLink [link]` y `label` traducido en el spinner (`harbor-page.component.ts:108`)                                                    | 04, 12 | S    | P3    | -                         |

### 3.6 `profile`

| ID    | Tarea                                                                                                                                                                                 | Temas      | Tam. | Prio. | Bloqueo |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---- | ----- | ------- |
| PR-01 | Confirmar "retirar aceptación anticipada" (`profile-page.component.html:401`) y agregar `destructive` en `linked-providers` y `:460`                                                  | 09         | S    | P1    | -       |
| PR-02 | 7 confirmaciones a `GenericConfirmModal`; la de 2FA con código queda en `GenericModal sm`                                                                                             | 09, 10     | M    | P2    | K11     |
| PR-03 | País (249 opciones) y zona horaria a `app-searchable-select`, y después al combobox del kit                                                                                           | 07         | L    | P2    | #162    |
| PR-04 | `/profile` y el perfil público a `GenericPageLoading` con recurso; 2FA con indicador; 12 botones                                                                                      | 04         | M    | P2    | -       |
| PR-05 | `whitelist-request-page` a i18n y con Cancelar; `profile-details-card` a `Generic*`; `accent-picker` a `GenericColorField`                                                            | 08         | M    | P2    | -       |
| PR-06 | Errores propios a callout; el modal de aviso de lista blanca a callout o toast; `SKIP_ERROR_TOAST` en los servicios                                                                   | 05, 11     | M    | P3    | T-03    |
| PR-07 | Selector de tamaño de página con `GenericDropdown` a `pageSizeOptions` (`access-history-panel.component.ts:88`, `profile-students-panel.component.ts:117`); debounce y URL en alumnos | 03, 06, 07 | S    | P3    | -       |
| PR-08 | Títulos a nivel 1 y ancho `narrow`; `navLabel` traducido; `[link]` en sesiones; panel con `tabId()`/`panelId()`                                                                       | 01, 12     | S    | P3    | T-06    |

### 3.7 `marketplace`

| ID    | Tarea                                                                                                                                                                                                                            | Temas      | Tam. | Prio. | Bloqueo    |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---- | ----- | ---------- |
| MK-01 | En los 4 modales de metas, `(close)` pasa a `(closed)` y `slot="footer"` a `footer`, y después a `GenericConfirmModal` (`course-goals-manage-page.component.ts:292`, `:315`; `goal-detail-manage-page.component.ts:317`, `:340`) | 10         | S    | P1    | -          |
| MK-02 | 11 botones que navegan pasan a `<a genericButton>`; 6 `<a class="back">` a `GenericBackLink [link]`; borrar los comentarios `ui-kit#103`/`#104`                                                                                  | 01, 09     | M    | P2    | T-18       |
| MK-03 | `SKIP_ERROR_TOAST` en metas y catálogo; errores de `goal-form` al `[error]`; `datetime-local` a `GenericDateTimeField`; aviso de cambios en `offer-form`                                                                         | 08, 11     | M    | P2    | T-03, T-10 |
| MK-04 | 20 botones solo deshabilitados pasan a cambiar el texto; 2 con spinner adentro                                                                                                                                                   | 04         | M    | P2    | -          |
| MK-05 | Inventario, publicación de ofertas y metas al mapa único; `.tpi-offer-state` a `GenericBadge`; migas sin `href`                                                                                                                  | 12         | M    | P2    | T-09       |
| MK-06 | Catálogo y pedidos con `GenericFitPage`; tamaños de 6 a 12 y de 5 a 10; orden con `GenericSelect`; en mobile, el `<aside>` pasa a `GenericDisclosure`; las pestañas-filtro a `GenericSegmented`                                  | 03, 06, 07 | M    | P3    | T-07       |
| MK-07 | `shop-offer-card` sobre `GenericCard`; `course-inventory` a `GenericListItem`; metas con `actionsMode="menu"`                                                                                                                    | 02         | M    | P3    | K3         |
| MK-08 | Quitar el `padding` del `:host` en 9 páginas; `h1` a `GenericTitle` en 7                                                                                                                                                         | 01         | M    | P3    | T-06       |
| MK-09 | `app-manage-forbidden-state` pasa al componente compartido; `tpi-empty` a mano (`offer-preview.component.ts:155`)                                                                                                                | 05         | S    | P3    | T-11       |

### 3.8 `core/layout`

| ID    | Tarea                                                                                                                                                                            | Temas  | Tam. | Prio. | Bloqueo |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- | ----- | ------- |
| CL-01 | `[ariaLabel]` en el selector de idioma y quitar el `role="group"` (`language-switcher.component.ts:14`)                                                                          | 07     | S    | P1    | -       |
| CL-02 | Menú de cuenta a `GenericAccountMenu`; confirmar "Cerrar sesión" igual que en el perfil (`topbar.component.html:135`); el panel "Más" de la barra inferior con Esc y clic afuera | 09, 10 | M    | P2    | -       |
| CL-03 | `economy-breadcrumb` sin `href` en los ítems (`economy-breadcrumb.component.ts:46-66`); quitar el `title` de `main-layout.component.ts:79`                                       | 12, 10 | S    | P3    | -       |
| CL-04 | `sidebar` y `bottom-nav` a `GenericSidebar`                                                                                                                                      | 00, 09 | M    | P3    | -       |

### 3.9 Resto de las features

| ID     | Feature               | Tarea                                                                                                                                                                                                                                                                                                                                                                                  | Temas          | Tam. | Prio. | Bloqueo             |
| ------ | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---- | ----- | ------------------- |
| AU-01  | `auth`                | Errores y labels literales de registro, recuperación, reenvío, reset y cambio de clave a i18n; marcar los requeridos; `verify-2fa` e invitación a `GenericOtpInput`                                                                                                                                                                                                                    | 08             | M    | P2    | T-02                |
| AU-02  | `auth`                | Los `.alert`, `.notice-error` y `<div class="alert">` pasan a `GenericCallout`; un solo canal de error en `forgot-password` (`forgot-password-page.component.ts:103`) y `verify-2fa`; "Reintentar" en el historial de términos                                                                                                                                                         | 05, 11         | M    | P2    | T-03                |
| AU-03  | `auth`                | Unificar los 4 layouts de autenticación en un ancho único; los botones con spinner pasan a cambio de texto; `staff-invitation` a `GenericPageLoading`; `cyan` en `avatar-selection`; `destructive` en `accept-terms-page:20`                                                                                                                                                           | 01, 04, 09     | M    | P3    | -                   |
| ON-01  | `onboarding`          | Un solo contenedor; `alert alert-danger` de `github-link-page:22` a callout; texto del callback a i18n; quitar el rodeo del stepper                                                                                                                                                                                                                                                    | 01, 04, 05, 12 | S    | P3    | K13 (stepper)       |
| NO-01  | `notifications`       | La campana pasa a `GenericPopover`; `bell-error` a callout con "Reintentar"; "Limpiar filtros" dentro del slot `[action]`                                                                                                                                                                                                                                                              | 05, 10         | M    | P2    | -                   |
| NO-02  | `notifications`       | Contador visible y `list-filter-bar`; `external-groups-form` a i18n con `type="url"`                                                                                                                                                                                                                                                                                                   | 06, 08         | S    | P3    | T-08                |
| CHT-01 | `chat`                | Los botones de rol pasan a `GenericFilterChips` o `GenericSegmented` con estado accesible; textos de `chat-desk` y apelaciones a i18n (incluido el 403 "Acceso Denegado (BR-01)"); 14 tonos legacy                                                                                                                                                                                     | 05, 06, 11     | S    | P2    | -                   |
| CHT-02 | `chat`                | Selector de curso a `GenericSelect variant="listbox"` con `badge` (cerrar el workaround de `#116`); decidir si se borran `chat-desk` y `admin-support-page`, que no tienen ruta                                                                                                                                                                                                        | 07, 04         | M    | P3    | -                   |
| IG-01  | `ia-governance`       | Alertas: el `<input>` nativo pasa a `app-course-picker` con debounce; el paginador propio con texto literal a `GenericPagination`; i18n; `red` a `danger`                                                                                                                                                                                                                              | 03, 05, 06     | M    | P2    | -                   |
| AC-01  | `accounting`          | **No hecha; la parte de la billetera quedó obsoleta:** `develop` borró `equip-summary` y `pending-purchases` (`01835f560`), así que el skeleton con `aria-busy` de la PR #792 no llegó al resultado. Queda: aviso de éxito al equipar (`accounting-page.component.ts:297-303`); `app-accounting-load-error` pasa al componente compartido; inventario con `GenericPagination` compacto | 03, 04, 05, 11 | S    | P3    | T-11, K4            |
| DB-01  | `dashboard`           | `home-timeline`: "Limpiar filtros" en el vacío filtrado, "Todos" como `''`, búsqueda primero; `<a genericButton>` para navegar; `‹ ›` a `generic-icon`                                                                                                                                                                                                                                 | 05, 06, 07, 09 | S    | P3    | -                   |
| AS-01  | `ai-tutor`, `surveys` | Andamiajes: quitar el `padding` del `:host`, texto a i18n, `red` a `danger`; reemplazar el volcado JSON de encuestas cuando exista el contrato                                                                                                                                                                                                                                         | 01, 02, 05     | S    | P3    | contrato de backend |

### 3.10 Orden sugerido

1. **Sprint 1, quick wins y base (P1):** T-01, T-02, T-03, T-04, T-05, CO-01, CO-02, CO-04, CL-01, AD-01, AD-02, AD-03, MK-01, CH-01 a CH-04, CC-01, CC-02, PR-01, RM-01, RM-02. Son unas 20 tareas S y corrigen todo lo que hoy se ve roto o falla en accesibilidad nivel A.
2. **Sprint 2, piezas compartidas:** T-06 a T-12. Sin ellas, cada feature volvería a resolver lo mismo a su manera.
3. **Sprints 3 en adelante, por feature:** `courses`, `admin` y `challenges` primero (10 a 12 temas en desvío fuerte), después `course-calibration`, `roadmap`, `profile` y `marketplace`. Las tareas bloqueadas por el kit esperan a que se publique la versión correspondiente.

## 4. Faltantes del kit consolidados

Cada pedido de los 12 informes se cruzó con los 57 issues del repositorio del kit. Hay tres resultados posibles:

- **Ya resuelto en 0.10.0:** solo falta adoptarlo.
- **Existe un issue abierto:** se comenta en ese issue.
- **Nuevo:** se propone el borrador. Ningún issue se publicó.

### 4.1 Lo que no hay que pedir (ya está en 0.10.0 o ya tiene issue cerrado)

| Pedido que aparece en el código o en un informe                          | Estado                                                                                          | Evidencia                |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------ |
| Modal de confirmación                                                    | existe `GenericConfirmModal`                                                                    | `d.ts:372`               |
| `routerLink` en `GenericBackLink` (#104)                                 | cerrado, existe `link`                                                                          | `d.ts:3235`              |
| Grupos y `ariaLabel` en `GenericSelect` (#105), badge por opción (#116)  | cerrados, existen `groups`, `ariaLabel` y `variant="listbox"`                                   | 07 §1.2                  |
| Tamaño `control` del toggle (#113), etiqueta visible del buscador (#114) | cerrados                                                                                        | `d.ts:3136`, `d.ts:3051` |
| Selector de fecha y hora (#82)                                           | cerrado, existe `GenericDateTimeField`                                                          | `d.ts:1535`              |
| Filas expandibles (#50)                                                  | cerrado, existe `GenericTableRowDetail`                                                         | `d.ts:599`               |
| Foco en modales (#56)                                                    | cerrado, lo hace `useDialogFocus`                                                               | 10 §1                    |
| `GenericSidebar` y `GenericAccountMenu` (#36)                            | cerrado, sin usar en la app                                                                     | `d.ts:2355`, `d.ts:2386` |
| `GenericColorField` (#163, **abierto**)                                  | **duplicado**: el componente ya existe en 0.10.0 (lo agregó el PR #102). Se propone cerrar #163 | `d.ts:1707`              |
| Etiquetas ARIA configurables (#27)                                       | cerrado: hoy son inputs. Lo que falta es un valor por defecto global (K1)                       | -                        |

### 4.2 Comentarios para issues abiertos

| Issue                                   | Qué agregar                                                                                                                                                                                                                                        | Origen                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| #162 combobox con búsqueda              | Casos de uso: course picker (8 usos de `app-searchable-select`), 3 combobox propios del modal de comisión, pool de desafíos, país (249) y zona horaria. Agregar `placeholder`, `hint`, `error`, `required` y anuncio "N resultados" en `aria-live` | 06 §5.5, 07 §5.1, 08 §5.7 |
| #152 orientación de `GenericRadioGroup` | Sumar `disabled` de grupo y `hint`; sin `label`, no dibujar un `fieldset` sin `legend`                                                                                                                                                             | 07 §5.4                   |
| #161 `minlength` en `GenericInput`      | Unificar el nombre con `GenericTextarea` (`maxLength` y no `maxlength`, `d.ts:1446` frente a `:1791`), según el contrato `FormUiControl`                                                                                                           | 08 §5.2                   |
| #164 `GenericIconPicker`                | Mismo patrón para color en paleta: `cohort-color-picker`, `accent-picker` (`role="radiogroup"` con flechas)                                                                                                                                        | 07 §5.8                   |
| #165 tabla con encabezado fijo          | Sin cambios; independiente de K2 y K3                                                                                                                                                                                                              | -                         |

### 4.3 Issues nuevos propuestos (borradores, sin publicar)

Formato de `docs/design/SKILL.md` §2: componente o cambio, caso de uso, API, estados, accesibilidad y por qué no alcanza lo actual. El detalle completo de cada punto está en la sección 5 del informe de origen; acá queda la versión sin duplicados.

| #   | Título propuesto                                                                                                       | Contenido (sin duplicados)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Casos de uso principales                                                                                                                                           | Origen                                 |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- |
| K1  | `feat(i18n): app-level default labels for kit components`                                                              | Proveedor global (`provideGenericLabels(() => ({...}))` o un `InjectionToken` con signals) para los textos por defecto que hoy son fijos en español: etiquetas de `GenericPagination`, pager interno y textos de `GenericTable` ("Sin resultados", "Buscar...", "Acciones", "filas"), `GenericSpinner` (`'Cargando'`), `GenericToast` (`regionLabel`, `dismissLabel`), `GenericBreadcrumb` (`navLabel`, `homeLabel`), `noResultsLabel` del combobox y `label`/`labels` de los badges de dominio | 13 `GenericPagination`, 23 pagers internos, 9 spinners y el outlet de toasts quedan en español con la UI en inglés                                                 | 02 §5.2, 03 §5.1, 04 §5.1, 11, 12 §5.2 |
| K2  | `feat(table): server-side mode and controlled pagination for GenericTable`                                             | `serverSide` (no ordena, filtra ni pagina en memoria); `sortKey`/`sortDir` como `model`; `page` como `model` con `pageChange`; `paginated=false` (o `pageSize=0`); pasar `noun` y etiquetas al pager interno; filas tipadas `GenericTable<T>` con `value?: (row) => string \| number`                                                                                                                                                                                                           | `/admin/audit` ordena solo la página; 19 tablas usan `[pageSize]="rows().length"`; 6 pantallas con filas "solo id" y `rowFor()`                                    | 02 §5.1, §5.3; 03 §5.6                 |
| K3  | `feat(table): per-row actions, selection, grouping, stacked mobile layout and loading`                                 | `actionsFor(row)` y `disabled` en `GenericTableAction`; `selectable` + `selectedRowKeys` (`model`) con estado mixto; `groupBy` + `rowTone` (siempre con texto); `responsive: 'scroll' \| 'stack'` y `compact` que conserve el menú de acciones; `loading` + `skeletonRows`; `GenericListItem` con slots `[leading]` y `[detail]`                                                                                                                                                                | metas (5 botones según el estado), asignar docente, ranking (zonas y fila propia), las 54 tablas en el teléfono, 5 tablas nativas de skeleton                      | 02 §5.4-5.7, §5.9; 04 §5.3             |
| K4  | `feat(pagination): single-page hiding, alignment, compact variant and unknown total`                                   | `hideWhenSinglePage`; `align: 'start' \| 'center' \| 'between'`; `variant="compact"` (flechas y "Página X de Y"); modo `[hasNext]` sin `total`; opcional `GenericLoadMore` con cargando, error y reintentar                                                                                                                                                                                                                                                                                     | 25 `@if` con 6 condiciones; truco `summaryText=" "` en usuarios y whitelist; `bank-pager` e inventario; auditoría por cursor                                       | 02 §5.8, 03 §5.2-5.5, §5.7             |
| K5  | `feat(loading): accessible loading regions for lists, tables and sections`                                             | `GenericLoadingRegion` (`busy`, `label`, `mode: 'initial' \| 'refresh'`, región `role="status"` siempre montada); `GenericSkeleton` con variantes `row`, `control` y `chip` y un `width`; `GenericPageLoading density="section"`                                                                                                                                                                                                                                                                | unos 50 bloques de skeleton sin `aria-busy`, 12 skeletons redimensionados con clases propias                                                                       | 04 §5.2, §5.4, §5.5                    |
| K6  | `feat(button): busy state, icon input, pressed state and missing icons`                                                | `GenericButton`: `busy` + `busyLabel` (deshabilita, `aria-busy`, conserva el ancho), `icon` + `iconPosition`, `pressed` (`aria-pressed` y una señal que no dependa del color); íconos `minus`, `help`, `grip` en `GenericIconName` y un glifo de ayuda de campo (hoy mal referido como `ui-kit#102`)                                                                                                                                                                                            | 73 botones solo deshabilitados y 10 con spinner adentro; 36 caracteres como ícono; toggles con `[variant]` ternario                                                | 04 §5.6, 09 §5.3-5.4, 11 §5            |
| K7  | `feat(empty-state): error tone, live region, heading level and default slot`                                           | `GenericEmptyState`: `tone: 'neutral' \| 'danger' \| 'warning'`, `live` derivado del tono, `headingLevel`, slot por defecto (o aviso en desarrollo si un hijo no tiene `action`/`icon`)                                                                                                                                                                                                                                                                                                         | 42 ramas de error envueltas a mano en `role="alert"`; botón perdido en `trigger-catalog-page.component.ts:94`                                                      | 05 §5                                  |
| K8  | `feat(filters): debounced search, filter bar, date range and multi-select`                                             | `GenericSearchField`: `debounce`, `debouncedValueChange`, `submitted`; `GenericFilterBar` (`role="search"`, slots, "Limpiar filtros (n)", contador `role="status"`); `GenericDateRangeField`; `GenericMultiSelect` (resumen, casillas, "Seleccionar todos", búsqueda opcional, grupos); `size` en `GenericSelect`                                                                                                                                                                               | 8 definiciones de debounce, 2 multiselección propias en el backoffice, 9 rangos de fecha armados a mano                                                            | 06 §5.1-5.4, §5.6; 07 §5.2             |
| K9  | `feat(choice): accessible names and states on choice controls`                                                         | `ariaLabel` y `required` en `GenericCheckbox`; `error` en `GenericSwitch`; `showLabel` en `GenericSegmented`; `ariaLabel` en `GenericMultipleChoice`; `image`/`imageAlt` en `GenericOptionCards`; aviso en desarrollo si un control no tiene nombre                                                                                                                                                                                                                                             | 11 selects sin nombre; checkbox de fila sin texto; modo de juego con imagen                                                                                        | 07 §5.3, §5.5-5.7; 08 §5.3             |
| K10 | `feat(forms): Signal Forms support, required affordance and form actions`                                              | Salida `touch` en `blur` en todos los campos (contrato `FormUiControl`); `requiredLabel` oculto y una leyenda de requeridos; `GenericFormActions` (Cancelar `ghost` y acción, `submitting`, `dirty` con confirmación); opcional `GenericErrorSummary` y `GenericRichTextEditor`                                                                                                                                                                                                                 | 10 archivos con `(focusout)` a mano; 23 requeridos sin marcar; TinyMCE con `ngModel`                                                                               | 08 §5.1, §5.4-5.6, §5.8                |
| K11 | `feat(overlays): busy confirm, cancellable close, drawer replacement and context menu`                                 | `GenericConfirmModal`: `busy`, `busyLabel`, `confirmDisabled`, `closeOnConfirm`, `cancelVariant` (`ghost` por defecto, alineado con la app); reemplazo no modal de `GenericDrawer` (`GenericSidePanel`) o confirmación de que el reemplazo es la página; `closeRequest` cancelable en modal y drawer; `size="full"`; sin `title` en el host; `GenericContextMenu` / `openAt(event)`                                                                                                             | 7 confirmaciones que piden un dato, 13 con `[dismissable]="!enviando()"`, 32 drawers, el `TODO(ui-kit)` de `parameter-edit-modal.component.ts:421`                 | 09 §5.1-5.2, 10 §5                     |
| K12 | `feat(feedback): toast title, action and dedupe key; dismissible callout`                                              | `ToastService.show` con `title`, `action: { label, run }` y `key`; `GenericCallout` con `dismissible`, `dismissLabel` y `dismissed`; revisar el doble anuncio de `role="alert"` dentro de `aria-live`                                                                                                                                                                                                                                                                                           | "Deshacer" que pide `nielsen-heuristics`; `SaveFeedbackService` propio; banner del Backoffice con "Descartar" a mano                                               | 11 §5                                  |
| K13 | `feat(status-nav): badge icon, translatable domain badges, router links in breadcrumb and nav tabs, read-only stepper` | `icon` en `GenericBadge`; `label` en los badges de dominio y `archived` como `neutral` + `outline`; banda en texto en `GenericGradeBadge`; tono `neutral` en `GenericStatusLabel`; `link` en los ítems de `GenericBreadcrumb` y `GenericNavTabs`; `GenericStepper` con `interactive=false` y `state: 'blocked' \| 'error'`                                                                                                                                                                      | 15 estados con tonos distintos; 18 íconos proyectados a mano; la nota de `GenericGradeBadge` solo por color (WCAG 1.4.1); 57 rutas que pasarían a `GenericNavTabs` | 12 §5                                  |
| K14 | (sin issue propio) control de arrastrar para reordenar                                                                 | Solo si aparece en más pantallas                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `section-reorder-list.component.ts:65`                                                                                                                             | 09 §5                                  |
| K15 | `feat(layout): GenericPageHeader, page width tokens and an actions slot in GenericSectionCard`                         | `GenericPageHeader`/`GenericPage` (`title`, `subtitle`, `level`, `backLink`, `backLabel`, `breadcrumb`, slots `[actions]` y `[meta]`); tokens `--page-width-*`, `--page-gap`, `--shell-pad-*`; slot `[actions]` y `padding` en `GenericSectionCard`; decidir un token para `1.25rem`; documentar los breakpoints (`40rem`, `820px`); `queryParams` en `GenericBackLink`                                                                                                                         | 87 encabezados a mano con 23 nombres de clase, 15 anchos, 160 tarjetas CSS, 0 usos de `GenericSectionCard`, volver a `?tab=rubric`                                 | 01 §5                                  |

K14 no lleva issue. Quedan 14 issues nuevos (K1 a K13 y K15), 4 comentarios y el pedido de cerrar #163.

## 5. Reglas para automatizar en el harness

Hoy el harness bloquea con ratchet solo dos cosas:

- `check:tokens`: color, `font-size`, `font-family` y tokens desconocidos (`scripts/harness/check-tokens.mjs`).
- `check:ui-kit`: controles nativos (`scripts/harness/check-ui-kit-usage.mjs`).

`ui:review` ya detecta muchos desvíos de esta auditoría, pero como sugerencia y sin bloquear (`docs/skills/ui-review/rules.md:26-66`). La propuesta es pasar a bloqueantes los que tienen pocos falsos positivos, con baseline (ratchet) para no frenar el trabajo en curso: un archivo puede bajar su deuda pero nunca subirla.

### 5.1 Harness (`scripts/harness/`, plantillas `.html` y `.ts` inline)

Conviene un script nuevo, `check-ui-patterns.mjs`, con baseline `.harness/ui-patterns-baseline.json`, la misma excepción `ui-kit#N` y registro en `lint:all` y en `docs/skills/ui-review/scripts/harness.mjs`.

| Regla                      | Detecta                                                                                                                                           | Nivel                                          | Origen                     | Hoy                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------- | -------------------------------------- |
| `select-name`              | `<generic-select>` sin `label`/`[label]` ni `ariaLabel`/`[ariaLabel]`                                                                             | error, sin baseline (11 casos, todos S)        | 07 D1                      | UI-040 sugerencia                      |
| `host-aria-label`          | `aria-label` o `[attr.aria-label]` sobre un host `generic-*` cuyo `.d.ts` tiene `ariaLabel` o `label`                                             | error                                          | 07 D1                      | no existe                              |
| `back-link-href`           | `<generic-back-link>` con `href`/`[href]` que empieza con `/` o es un array                                                                       | error, baseline 16                             | 01 D7, 12                  | no existe                              |
| `unknown-output`           | evento sobre un `generic-*` que no está entre los `output` del `.d.ts` (p. ej. `(close)` en `generic-modal`) y `slot="footer"`                    | error, sin baseline (7 casos)                  | 10 §3.3                    | UI-022 solo mira inputs                |
| `modal-open-without-close` | `generic-modal` con `[open]="true"` sin `(closed)`, `(openChange)` ni `[(open)]`                                                                  | error                                          | 10 §3.3                    | no existe                              |
| `empty-state-child`        | hijo directo de `generic-empty-state` sin atributo `action` ni `icon`                                                                             | error                                          | 05 §3.13                   | no existe                              |
| `spinner-label`            | `<generic-spinner>` sin `label`                                                                                                                   | error, baseline 9                              | 04 D7                      | no existe                              |
| `legacy-tone`              | `variant`/`tone` con `cyan`, `magenta`, `green`, `red`; `appearance="solid"`; `tone` en `generic-modal`; mapas `.ts` que devuelven esos literales | error, baseline                                | 05, 09, 11, 12             | UI-020 sugerencia                      |
| `hand-made-confirm`        | `generic-modal` que contiene un botón `variant="danger"` y otro de cancelar                                                                       | aviso → `GenericConfirmModal`                  | 09, 10                     | UI-059 sugiere lo contrario (corregir) |
| `native-title`             | `title="..."` sobre elementos nativos que no son `iframe`/`abbr`                                                                                  | error, baseline 86                             | 10 §2.12                   | UI-058 sugerencia                      |
| `button-navigates`         | `generic-button` con `routerLink` o con `(click)` que llama a `navigate`/`navigateByUrl`                                                          | error, baseline 42                             | 09 D7                      | UI-031 sugerencia                      |
| `char-icon`                | botón cuyo único contenido es ✕ ‹ › ↑ ↓ ▲ ▼ + − ? ⠿ ←                                                                                             | error, baseline 36                             | 09 D10                     | UI-057 sugerencia                      |
| `icon-only-name`           | `iconOnly` sin `ariaLabel`/`[ariaLabel]`                                                                                                          | error, sin baseline (12 casos)                 | 09 D3                      | UI-032 sugerencia                      |
| `nested-main`              | `<main` dentro de `src/app/features/**`                                                                                                           | error, baseline 14                             | 01 D8                      | no existe                              |
| `tabs-in-nav`              | `<generic-tabs>` dentro de `<nav>`; `GenericTabs` sin `role="tabpanel"` en la misma plantilla                                                     | aviso                                          | 12 §3.4-3.5                | no existe                              |
| `callout-in-live-region`   | `generic-callout` sin `[live]="false"` dentro de un ancestro con `aria-live` o `role="status"`/`"alert"`; `role` sobre el host del callout        | error, baseline 56                             | 11 D3                      | detector propio del informe 11         |
| `table-caption`            | `generic-table` sin `caption` o sin `emptyMessage`                                                                                                | error, baseline 21                             | 02 §3.8                    | UI-042 sugerencia                      |
| `pagination-labels`        | `generic-pagination` sin `[navLabel]` (proxy de "etiquetas sin traducir")                                                                         | error, baseline 13; se retira cuando exista K1 | 03 D2                      | no existe                              |
| `page-size`                | `pageSize` literal fuera de 10, 12, 20 (o `[10, 20, 50]`/`[12, 24, 48]` en `pageSizeOptions`)                                                     | error, baseline                                | 03 D4                      | UI-073 (corregir a 10/12)              |
| `i18n-literal`             | texto o `label`/`title`/`placeholder`/`aria-label` fijos en la plantilla                                                                          | error, baseline                                | 03, 04, 05, 08, 11, 12     | UI-080/081 sugerencia                  |
| `stale-kit-ref`            | `ui-kit#N` cuyo issue está cerrado o es un PR, contra una caché `.harness/ui-kit-issues.json` que actualiza `npm run ui-kit:issue`                | aviso en `check:fast`, error en `verify`       | sección 0.3 punto 12, T-18 | no existe                              |

### 5.2 `check-tokens` (CSS)

| Regla                    | Detecta                                                                                     | Nivel                                                                                         | Origen           |
| ------------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------- |
| categoría `spacing`      | `padding`/`margin`/`gap` con `px`/`rem` literales en lugar de `var(--space-*)`              | ratchet con baseline (2070 literales hoy; el 69% tiene token exacto y se puede corregir solo) | 01 D4/D9, UI-003 |
| categoría `ng-deep`      | `::ng-deep` en features                                                                     | ratchet                                                                                       | 09 D16, UI-004   |
| categoría `sr-only`      | redefinición local de `.visually-hidden`/`.sr-only` (usar `tpi-sr-only`, `kit.css:44`)      | ratchet (67 hoy)                                                                              | 04 D12, 11 D8    |
| categoría `page-padding` | `:host { padding }` o padding horizontal en el contenedor raíz de un componente de `pages/` | ratchet (50 páginas)                                                                          | 01 D1            |

### 5.3 Stylelint (`.stylelintrc.json`, stylelint 16.26)

| Regla                          | Valor                                | Motivo                                                     |
| ------------------------------ | ------------------------------------ | ---------------------------------------------------------- |
| `media-feature-range-notation` | `"context"` (con `--fix`)            | una sola sintaxis de breakpoint, `width <= 40rem` (01 D12) |
| `selector-disallowed-list`     | `["/\\.tpi-btn/", "/\\.tpi-empty/"]` | clases del kit escritas a mano (09, 05)                    |

Lo que necesita baseline (espaciado, `::ng-deep`, `sr-only`) va en `check-tokens` y no en stylelint, porque stylelint no tiene ratchet.

### 5.4 ESLint (`eslint.config.mjs`)

| Regla                                                     | Configuración                                                                                              | Motivo                                                            |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `no-restricted-imports` en `src/app/features/**`          | `{ name: '@2026-p4-fe/ui', importNames: ['ToastService'], message: 'Use core/services/toast.service.ts' }` | un solo envoltorio de toasts (11 D10, `cohort-participants-page`) |
| `no-restricted-imports` en `src/app/features/**` (`warn`) | `importNames: ['GenericDrawer']`                                                                           | componente deprecado (`d.ts:2112`)                                |
| `no-restricted-globals`                                   | `confirm`, `alert`                                                                                         | UI-059 pasa a bloquear                                            |
| `no-restricted-syntax` en `src/app/features/**` (`warn`)  | `Literal[value='es-AR']`                                                                                   | locale desde `I18nPort` (02 §3.7, 85 casos)                       |
| `no-restricted-syntax` en `src/app/features/**` (`warn`)  | `NewExpression[callee.name='ResizeObserver']`                                                              | usar `GenericFitPage` (02 §3.9, 03 D10)                           |

### 5.5 Documentación que acompaña a las reglas

- `ui-review/rules.md`: corregir la decisión 2 (`:87-89`), UI-059 (confirmar con `GenericConfirmModal`), UI-070 (toggle solo en colecciones de exploración), UI-073 (10/12) y UI-046 (drawer deprecado). Agregar las reglas nuevas de 5.1 con el mismo identificador.
- Cada regla nueva entra con `--init` en una PR propia, para que la baseline quede revisada antes de que empiece a bloquear.

## 6. Índice de informes

| #   | Informe                                                | Tema                                    | Resumen en una línea                                                                               |
| --- | ------------------------------------------------------ | --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 00  | [00-screen-map.md](./00-screen-map.md)                 | Mapa de pantallas                       | 161 rutas con componente (144 archivos); rutas sin guard de rol; rechazos sin aviso; código muerto |
| 01  | [01-layout-spacing.md](./01-layout-spacing.md)         | Layout de página, márgenes y espaciado  | padding duplicado en 50 páginas; 15 anchos; `app-page` propuesto                                   |
| 02  | [02-tables-lists.md](./02-tables-lists.md)             | Tablas y listados                       | 8 formas de listar; ninguna tabla se adapta al celular; orden incorrecto en `/admin/audit`         |
| 03  | [03-pagination.md](./03-pagination.md)                 | Paginación                              | 6 mecanismos; 23 pagers internos sin traducir; 10/12 por página                                    |
| 04  | [04-loading.md](./04-loading.md)                       | Estados de carga                        | 22 variantes; el spinner reemplaza el contenido; 73 botones sin cambio de texto                    |
| 05  | [05-empty-error.md](./05-empty-error.md)               | Estados vacío y de error                | 20 variantes; toast y error a la vez; botón perdido en disparadores                                |
| 06  | [06-filters-search.md](./06-filters-search.md)         | Filtros y búsqueda                      | 32 variantes; filtros sobre una sola página; 39 de 48 sin URL                                      |
| 07  | [07-selection-controls.md](./07-selection-controls.md) | Controles de selección                  | 25 formas; 11 selects sin nombre; listas largas sin búsqueda                                       |
| 08  | [08-forms.md](./08-forms.md)                           | Formularios y validación                | 39 variantes; momento del error impredecible; Signal Forms                                         |
| 09  | [09-buttons-actions.md](./09-buttons-actions.md)       | Botones y acciones                      | 1380 elementos; 49 confirmaciones a mano; 5 acciones sin confirmar                                 |
| 10  | [10-overlays.md](./10-overlays.md)                     | Modales, drawers, popovers y tooltips   | 30 variantes; 86 `title` nativos; 7 modales que no reabren                                         |
| 11  | [11-feedback.md](./11-feedback.md)                     | Feedback de acciones                    | 8 formas; error duplicado por canales globales; 56 callouts anunciados dos veces                   |
| 12  | [12-status-navigation.md](./12-status-navigation.md)   | Badges, estados y navegación secundaria | 15 estados con tonos distintos; `GenericBackLink [href]`; navegación sin patrón                    |
