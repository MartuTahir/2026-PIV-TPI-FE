# Frontend selection in practical challenge authoring

The primary programming language and a Java challenge's frontend are separate choices.
`JAVASCRIPT` as the primary language continues to use its own source layout and grading profile.
A Java challenge with a JavaScript frontend remains a `JAVA` challenge with an additional project.

## Catalog and creation

The selector reads `available_frontend_kinds` from `GET /api/practical-challenge/languages`.
Catalog values are lowercase (`none`, `angular`, `typescript`, `javascript`, `static`). An older
catalog without that field falls back to `none`; malformed frontend lists do not discard the
language catalog. The UI does not enable languages that the backend has not advertised.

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
