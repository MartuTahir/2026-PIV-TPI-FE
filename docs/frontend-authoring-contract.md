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

The selector reads `available_frontend_kinds` of the Java entry. Catalog values are lowercase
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
the selected catalog value to `ANGULAR`, `TYPESCRIPT`, `JAVASCRIPT` or `STATIC` when creating a Java
challenge. The shared HTTP interceptor converts the key to `frontend_kind`. `none`/`NONE` is omitted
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
