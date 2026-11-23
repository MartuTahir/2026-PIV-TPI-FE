# Frontend selection in practical challenge authoring

The primary programming language and a Java challenge's frontend are separate choices.
`JAVASCRIPT` as the primary language continues to use its own source layout and grading profile.
A Java challenge with a JavaScript frontend remains a `JAVA` challenge with an additional project.

## Catalog and creation

Authoring reads one catalog, `GET /api/practical-challenge/technology-catalog` (`catalog_version` 1,
professors and students), through `LanguageCatalogService`. A technology is a challenge language when
it carries a `language` and no `framework`; the client never derives the language from the technology
`id` (`sql-query` is SQL). An available language supplies `display_name`, `extensions`,
`default_file`, `available_frontend_kinds` and `evaluation` (`applicable_dimensions`,
`available_style_checks`, `default_style_checks`). An unavailable language keeps its name and
`availability_reason` and is listed as unavailable; it has no authoring metadata, so it cannot be
chosen and a published challenge of that language still shows its name.

The selector reads `available_frontend_kinds` of the resolved language's entry: Java, and C# when the
deployment publishes frontends for it. Catalog values are lowercase
(`none`, `angular`, `typescript`, `javascript`, `static`). A missing or malformed frontend list
falls back to `none` without discarding the catalog. A malformed envelope, a version other than 1, an
entry without its metadata or a duplicated language rejects the whole catalog. The UI does not enable
languages that the backend has not advertised.

While the catalog loads or after it failed there are no languages: nothing falls back to Java. The
create form, the hand-off form, the rubric editor and the grading plan show the loading state or an
inline error with a retry, keep what was already on screen, and do not create, hand off or save until the
catalog answers. Student screens only need the display name and are not blocked.

An existing challenge never loses its rubric because the catalog changed. The rubric tab prefers the
metadata the rubric in force reports (`GET .../evaluation-rubric`: `applicable_dimensions`,
`available_style_checks`, `default_style_checks`) and uses the catalog entry only when the rubric
does not carry it. Its editor keeps the descriptor it started with if the catalog fails or reloads, so
an unsaved draft survives. When neither source describes the language (the catalog lists it as
unavailable or omits it) the rubric tab shows the stored weights and style checks read-only with an
explanation, and the grading plan stays on screen but locked: no edit, preset, template or save, and no
dimension is reported as not applicable. The frontend never recomputes a grade or replaces the stored
weights with defaults.

The current backend creation/detail DTOs use enum values in uppercase. The authoring service maps
the selected catalog value to `ANGULAR`, `TYPESCRIPT`, `JAVASCRIPT` or `STATIC` when creating a
challenge of a language that runs a frontend: Java, and C# when the deployment publishes frontends for
it. The shared HTTP interceptor converts the key to `frontend_kind`. The hand-off sends the language
the resolver answered plus that `frontend_kind`; a Java challenge keeps the historical shape and
leaves the optional language position empty when a frontend travels. `none`/`NONE` is omitted
to preserve the existing Java-only request shape. A primary JavaScript request still sends
`language: JAVASCRIPT` and does not acquire a frontend merely because of its language.

The backend owns persistence in the challenge type. The editor reconstructs the badge from the
detail response and accepts uppercase enum values. Changing the creation language clears the
frontend selection. An idempotent creation replay does not change the frontend of an existing
challenge; the statement update endpoint does not edit this choice.

## Files and recovery

Selecting a frontend does not create, replace or delete files in the browser. The configured backend
template supplies the initial project, and the existing file editor can author files under
`frontend/`. The badge describes the persisted selection. The empty-folder warning ignores
`.gitkeep` and empty files; it does not certify that a dev server can run.

The existing draft recovery, observed main/tests refs and conflict handling continue to protect
saves. Hidden tests remain the backend's responsibility and are not exposed by the language
highlighter. Frontend selection does not change the provisioning sanitizer or the grading profile
of a primary JavaScript challenge.

Creation errors use the central `errors.byCode` dictionary. `FRONTEND_KIND_UNKNOWN` asks the teacher
to reload and choose an available option; `FRONTEND_KIND_REQUIRES_JAVA` explains the Java requirement.
Backend free-form text is not used to classify either rejection or shown as the recovery message.

Desktop preview still depends on its existing stack support, configured images, and the project's
scripts and dependencies. Neither the badge nor the presence of files guarantees a deployed runtime.

## Technology composition (creation form)

The creation form no longer has separate language and frontend selects. It shows one group of
checkboxes (a `<fieldset>` with a `<legend>`, one `generic-checkbox` per catalog technology, no role
matrix), or of radios for a type that takes a single language (see
[Bug hunting and code completion](#bug-hunting-and-code-completion-one-language)). Every catalog entry
is listed, available or not, in backend order:

| What               | Where it comes from                                                                             | How it is shown                                                                                                                                                                                                             |
| ------------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Capability         | `execution_roles` (`BOTH` is the dual JavaScript, `capabilities` has `SQL_QUERY` for the query) | A label next to the entry (Frontend, Backend, Frontend or backend, Query) and a kit tone: frontend blue (`primary`), backend red (`danger`), JavaScript violet (`secondary`), SQL neutral. Colour only reinforces the label |
| Available          | `available` and, per type, `challenge_types[]`                                                  | An enabled or disabled checkbox; a disabled one shows the published `availability_reason` (or says the type is not offered)                                                                                                 |
| Execution function | the resolver's `components[].role` / `execution_function`                                       | A solid badge per component in the composition summary ("Runs as backend"); "Solved in the browser" for bug hunting and code completion                                                                                     |

The pick is a set, kept in catalog order, so the click order never changes the request. On every
change of the pick, of the challenge type or of the clarification answer the screen asks
`POST /api/practical-challenge/technology-catalog/composition` (`technologies`, `challenge_type`,
`execution_function`) and renders only what comes back. A request that a newer one replaced is
cancelled and its answer is dropped, so a slow response never overwrites a later pick. The answer is
one of:

- `RESOLVED`: `language`, `frontend_kind`, `composition_version`, `execution_function` and
  `components`. The form takes its language and frontend from this answer; the client deduces
  nothing.
- `NEEDS_CLARIFICATION`: `questions[]`. Every question is explained, in the order returned. A
  standalone JavaScript pick asks `execution_function` (`BACKEND` or `FRONTEND`) and the form shows
  the returned options; Angular or H2 alone asks `backend`, whose options are catalog technologies,
  and each one is offered as an "Add <technology>" button that ticks it. A question whose options are
  neither is only explained: the client never guesses its answer. The answer to the function question
  is dropped when the pick changes. Only the status text is an `aria-live` region; the radio group
  and the buttons that answer a question sit outside it.
- `UNSUPPORTED`: `unsupported_reason` (a stable code, translated by the screen) and `message`.

Creation is blocked until the answer is `RESOLVED` for exactly the selection on screen; a failed
request shows an inline retry and also blocks. The hand-off sends `technologies`,
`composition_version` and `execution_function` next to `language` and `frontend_kind`; the service
resolves them again and refuses fields that disagree (`technology-selection-inconsistent`,
`technology-selection-unresolved`, `composition-conflict` for a published challenge, ...). Those codes
have their own texts (`technologySelector.failure.*`); the backend text is never shown.

The modalities offered are the types the form has a flow for that the catalog publishes for the
resolved language (`challenge_types` of its entries); the client keeps no language/type matrix.
A modality the resolved language does not offer (for example the SQL query for SQL) is never swapped
silently: the form keeps the author's choice, explains the change and blocks creation until the author
confirms it or changes the technologies. The edit screen of an existing challenge does not show the
selector: a published composition cannot be replaced, and a legacy challenge without
`composition_version` or `execution_function` stays readable as it is.

### Bug hunting and code completion: one language

A `BUG_HUNTING` or `CODE_COMPLETION` challenge shows the student **one source file** graded against an
answer key and is never run, so it is written in exactly one standalone language: a catalog entry with a
`language` and no `framework` (`isStandaloneLanguage`). The backend enforces the rule
(`inline_single_technology_only`); the form follows it while one of these types is chosen
(`TechnologySelectionStore.singleTechnology`). Two screens render the technology selector and both wire
this mode the same way: the course node wizard that creates and edits challenges (`/courses/:cohortId/general[/sections/:sectionId]/challenge/(new|:nodeId/edit)`, `ChallengeNodeCreatePageComponent`; `/challenges/new` and `/challenges/:id/edit` only redirect to the course) and the
practical setup (`/challenges/practical/setup/:id`, `ChallengeContentPage`). Both read
`singleTechnology`, `notStandaloneIds` and `droppedNames` from the store, so a screen that renders the
selector must pass them too:

- **Same list, radios.** The cards, colour edge, capability badge and the SQL and persistence group stay as
  they are; each card holds a one-option `generic-radio-group` instead of the checkbox, all sharing one
  `name`, so the cards form one native radio group. Picking a technology replaces the pick.
- **Blocked entries.** A framework or a persistence (Angular, H2) stays visible and disabled and reads only
  "Not available" (`technologySelector.unavailable`); an entry the catalog itself marks unavailable keeps
  the published reason.
- **Changing the type.** Moving to one of these types keeps the first standalone language of the pick and
  shows an info callout naming what was removed (`technologySelector.dropped`). The notice goes away when
  the pick changes, when the type takes several technologies again or when the pick is replaced for
  another challenge.
- **SQL keeps the type.** Picking SQL never moves the challenge to `SQL_QUERY` here: SQL is the language of
  the file. Under any other type, picking SQL still moves the modality to `SQL_QUERY`.
- **No execution function.** JavaScript is never asked whether it runs as backend or frontend, and an answer
  given under another type is not sent once the type changes.
- **Summary.** Each component reads "Solved in the browser" (`technologySelector.role.INLINE`) instead of
  its role.

This needs the backend rule in place (2026-P4-BE/tpi-practical-challenge#372): an older backend still asks
the JavaScript function and judges SQL as `SQL_QUERY`.

Not available yet: persistence (H2 or any database next to a Java application) is **pending in the
backend**. The catalog and the resolver publish no such capability, so the form shows none and no
combination with persistence is offered or advertised.

### First screen layout

The first authoring step has to show the whole definition (title, description, type, difficulty,
modality, the technology grid with its SQL and persistence group, and the composition summary) on one
1920x1080 screen at 100% without scrolling. On a definition card at least 48rem wide the title and
description sit at the left and type, difficulty and modality stack in a column beside them; the
technologies keep the full card width below. A technology that carries a catalog reason takes two
columns of the grid, and the composition summary lists its components in a wrapping row. The editor
is a floor of `clamp(120px, 100dvh - 943px, 300px)` that grows into the side column, so no height of
the old single-column stack is reserved any more. Narrower cards, smaller screens and zoom keep the
single column and scroll naturally; nothing is clipped, hidden or shrunk to fit. Pinned by
`scripts/harness/challenge-create-layout.spec.mjs` and the card specs. The measured fit in the running
app is a browser check made with the platform deployed.
