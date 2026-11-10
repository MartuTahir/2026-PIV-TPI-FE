# Privacy screens: UX review

Captures taken against `mock-server` (`npm run mock:auth` + a dev server on its own port) at 1440 px and 375 px.
`before/` is the state before this pass, `after/` the state after it. File names are
`<width>-<screen>.png`.

## What changed, screen by screen

| Screen                                   | Before                                                                                                                                                                                                    | After                                                                                                                                                                                                                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Every console tab** (org and platform) | Each tab opened differently: a lead, a callout, a bare form. No gap between the lead and the fields. Wide tables made the page scroll sideways at 375 px.                                                 | Every tab opens with the same title and one plain sentence of what it is for (`privacy.panes.*`). One vertical rhythm (`gap: var(--space-4)`); tables and tab bars scroll inside their own box, the page never does.                                                                                 |
| **My data and privacy** (student)        | Page wider than the phone at 375 px. Proof asked as free text.                                                                                                                                            | Fits 375 px. Proof is an upload (type and 5 MB checked first). Help (i) next to the deadline, data fate, instant objections and external AI. Two-step confirmation says where the code goes.                                                                                                         |
| **Staff intake**                         | The person's wording ("¿Qué querés pedir?", "¿Cómo querés recibir la respuesta?").                                                                                                                        | Staff wording ("Tipo de pedido", "¿Cómo se le responde?"), empty selects say "Elegí una opción", optional proof upload.                                                                                                                                                                              |
| **Inbox**                                | Constant "La resuelve tu institución" column.                                                                                                                                                             | The level column only appears in the platform console, where it differs.                                                                                                                                                                                                                             |
| **Request drawer**                       | Fields from the person's point of view ("Cómo te respondemos"). No guidance on what comes next. Execution tab said only "nothing to execute". Terms table squeezed the term column ("1825 días" wrapped). | "Qué sigue" callout on every tab (one sentence per status); labels from the resolver's view; the decision tab explains what asking for information does; execution says what to do first; terms in years ("5 años") with fixed column widths; proofs listed with download behind the privacy unlock. |
| **My pending**                           | Five identical rows, "Revisar una solicitud".                                                                                                                                                             | The row names the request ("Revisar una solicitud · DR-2026-000105").                                                                                                                                                                                                                                |
| **Plazos de guarda**                     | Rows misaligned, no column titles, versions showed a raw key (`privacy.templates.status.SUPERSEDED`) and US dates, empty selects.                                                                         | Column titles ("Dato", "Días que se guarda"), rows aligned and ruled, empty days say "Sin plazo", versions in Spanish with local dates, selects with a placeholder and a sentence on how to compare.                                                                                                 |
| **Calendario hábil**                     | ISO dates ("2026-11-23").                                                                                                                                                                                 | "23 de noviembre de 2026".                                                                                                                                                                                                                                                                           |
| **Perfil de privacidad**                 | Lead glued to the fields.                                                                                                                                                                                 | Shared title/lead and spacing.                                                                                                                                                                                                                                                                       |
| **Retenciones**                          | Button floating next to the fields, buttons stuck together, no title on the active list.                                                                                                                  | Button under the fields, titles for "Frenar el borrado de una persona", "Retenciones activas" and the other services' requests, spaced row actions, (i) help.                                                                                                                                        |
| **Lotes**                                | Three stacked texts saying the same thing; the lead had no style.                                                                                                                                         | One warning ("no se puede deshacer"), "Armar un lote" with its steps, spaced row actions, (i) help.                                                                                                                                                                                                  |
| **Inactividad**                          | A callout repeating the lead; nothing said what the buttons do.                                                                                                                                           | The preview says it only counts; after it, each action says what it will do before it is pressed.                                                                                                                                                                                                    |
| **Auditoría**                            | Raw `ERASURE`, `OK`; "1 entradas".                                                                                                                                                                        | Scope and outcome in words ("Borrar mis datos", "Correcto"); singular "1 entrada".                                                                                                                                                                                                                   |
| **Confirmation dialog**                  | One step that never asked for the code.                                                                                                                                                                   | Step 1 password → send code; step 2 code (+ typed scope). Resend, 5-minute expiry, wrong password told at step 1, authenticator-app notice for resolvers, footer wraps at 375 px.                                                                                                                    |

## Platform console (super admin)

Captured with `PRIVACY_PLATFORM=1 npm run mock:auth` and `super@utn.edu.ar` / `super123` at `/platform/login`
(`*-platform-*.png`). It shares the pane head, spacing and wording of the organization console, plus:

| Screen                  | Change                                                                                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Inbox**               | The level column is called "Lo resuelve" and says "Tu institución" / "La plataforma" / "Otro super admin"; an own request says "Es tu pedido: no podés resolverlo" (no more two identical badges).                                    |
| **Mantenimiento**       | "Truncar una cadena de auditoría" is now "Recortar el registro de movimientos" with plain fields ("Registro", "De quién es el registro", "Quitar hasta el movimiento número"); sweep and restore keep their explanation and (i) help. |
| **Servicios esperados** | Hours in the singular ("1 hora").                                                                                                                                                                                                     |

## Other fixes of this round

- A request type that is greyed out says why under the cards: "Ya tenés un pedido abierto de «Borrar mis datos» (DR-…). Podés verlo en Mis solicitudes." The "access again within 6 months" notice is not shown: the contract has no field with the date of the last access.
- Singular counters (days, years, hours, minutes, people, entries) in es/en/pt: "Vencida hace 1 día".
- "Quién lo resuelve" shows "Tu institución", "La plataforma" or "Otro super admin".
- The "Ver los plazos" disclosure uses the normal UI font instead of the display font.
- Tabs: only the active one is bold. The bold "Plazos" seen before was the hover state of a mouse left over the tab when the capture was taken.

## Review results

**`npm run ui:review:pr`** (rules of `docs/skills/ui-review`): no kit, token or inline-style finding is left. What it still lists, justified:

- UI-070 / UI-071 / UI-072 (view toggle, centered block, skeleton): the console tables are fixed back-office lists inside tabs and drawers, with their own empty and error states (`app-error-state`); a cards view would hide the columns that matter.
- UI-034 (red buttons): they are on irreversible actions (execute, sweep, restore, trim, batch).
- UI-035 (more than one primary): the buttons sit in mutually exclusive branches of an `@if`.
- UI-058, UI-080, UI-044: false positives (a `title` input and a variable called `request`) and the responses list, whose per-row action is a single button.
- UI-060: the person tab keeps a spinner for its first load; a skeleton is a follow-up.

**Nielsen heuristics** (0 = no issue, 4 = catastrophe), scored on the final captures:

| #   | Heuristic                       | Score | Note                                                                                                   |
| --- | ------------------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| 1   | Visibility of system status     | 1     | Buttons say what is happening; "Qué sigue" in the drawer.                                              |
| 2   | Match with the real world       | 1     | States, dates, scopes and outcomes in words; ids appear only as a short reference in audit and holds.  |
| 3   | User control and freedom        | 1     | Every dialog closes with Esc and Cancel; the confirmation goes back to the password.                   |
| 4   | Consistency and standards       | 1     | Same title and sentence on every tab, same labels.                                                     |
| 5   | Error prevention                | 1     | Typed scope for irreversible actions; blocked types explain why.                                       |
| 6   | Recognition rather than recall  | 1     | Selects say "Elegí una opción"; the person's id still has to be pasted (no directory in the contract). |
| 7   | Flexibility and efficiency      | 2     | No saved filters or shortcuts.                                                                         |
| 8   | Aesthetic and minimalist design | 1     | One lead per tab; dense lists collapse in the drawer.                                                  |
| 9   | Recover from errors             | 1     | Wrong password at step 1, wrong code at step 2, authenticator notice with the way to turn it on.       |
| 10  | Help and documentation          | 2     | Eight (i) topics; the texts are drafts that need the approval of the course staff.                     |

## Kit components for titles, sections and loading

- Every loose `<h1>`–`<h4>` of the privacy screens is a `generic-title` (levels 1–3; the former `h4` is level 3, the kit has no deeper one). `generic-title` takes no `id` on the heading itself, so the ids used by `aria-labelledby` sit on the `generic-title` host, which gives the section the same accessible name.
- The hand-made card + `section` + title blocks (five in "Mis datos y privacidad", three in "Mantenimiento") are `generic-section-card` with a heading level 3 and the lead as its description; the (i) help sits in its `headerEnd` slot.
- The first load of "Mis datos y privacidad" uses `generic-page-loading` (translated in es/en/pt) instead of a bare spinner.
- Lists: the proofs of a request and the chosen proof use `generic-list-item` (title + trailing button). The other `ul` stay: the version list and the "what each action does" list hold badges and plain sentences (no title/meta row), the retention-entry list holds number inputs, and the staff lists of reasons are plain text; a `generic-list-item` would add a divider and a title line they do not have.
- What changes visually comes from the kit: the page title of the person tab uses the kit's display font, and the cards have the kit's header.

## Pagination and table texts in English and Portuguese

- The 14 tables with eight rows per page get their pager texts, the hidden range announcement, the search placeholder and the actions header from one place (`PrivacyPager`), with the `common.pagination.*` keys plus `privacy.pagination.noun` and `privacy.table.*`. Before, the kit spoke Spanish in English and Portuguese ("Paginación de", "Acciones", "Buscar…").
- The inbox, the audit log and "Mis solicitudes" had a table plus a second, outside `generic-pagination`. They now use the table's own external pagination (`[total]`, `[page]`, `(pageChange)`), so there is one pager. Captures with more than eight rows in English and Portuguese: `after/pager-en-*.png` and `after/pager-pt-*.png`.
- Portuguese retention: "Levantar" is now "Liberar" (and "Liberada").

## Plazos, perfil and widths (round 3)

`round2-before/` holds the previous state of "Plazos", "Perfil de privacidad" and the drawer; `after/` the new one.

- **Perfil de privacidad:** the two roles are explained under the select in plain words; missing required fields show an inline error once touched, and the line next to the button says what is missing ("Para guardar completá: Responsable, Domicilio, Contacto") or that there is nothing to save; a callout says when the profile was never filled in. A null or empty GET no longer breaks the "changed" check. The form fills the row (no empty cell).
- **Plazos:** every datum is named in es/en/pt (the 16 of users plus the other services) and a key with no text falls back to a readable name, never the raw key (`data-keys.spec.ts` walks the catalog). Data are grouped by section, each with a named badge and the letter as detail, the floor and the recommended term under each field, and a legend ("¿Qué significa cada tipo de dato?") that says from when each term counts.
- **Category A is never edited.** The editor only locked A when the term arrived with `category: "A"`; a template whose terms came without the category (as users sends some) showed an editable box. The category now falls back to users' catalog, the editor ignores any change to A, and the platform floors show A as "Se borra al instante: no se puede cambiar" instead of two inputs. Whether the back end accepts a change to A was not tested here.
- **Widths:** the lead of each tab and the profile form use the whole container (no `max-width`, no half-empty column).
