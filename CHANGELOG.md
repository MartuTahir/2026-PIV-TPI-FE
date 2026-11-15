# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project
uses [Conventional Commits](https://www.conventionalcommits.org/).

## [Unreleased]

### Added

- Template authoring: adding a component is validated with the same checks as the save. When the scaffold preview reports that the save would refuse the result (`TEST_SOURCE_MISPLACED`, `WORKSPACE_PATH_INVALID`, `TEMPLATE_CONTENT_INCOMPLETE`), the dialog explains it and the draft stays untouched; `TEMPLATE_CONTENT_INCOMPLETE` no longer shows the "technology unavailable" text.
- Template authoring: a "<-" button in the explorer toolbar, and Ctrl+Z (Cmd+Z on macOS, as the button says) outside the code editor, form fields and open dialogs, undo the last component additions that were not saved yet (files, open tabs and pending components), asking first when the draft was edited after the add. When the add needed the first composition and the component was then refused, the first composition is taken back too, so the draft really stays as it was. The history is cleared after a save, a discard, a sample load or a baseline change.
- Template authoring: when a component proposal warns `COMPONENT_STARTER_ONLY` (the component scores only with its starter test, which always passes), the add shows its own warning and "Guardar cambios" asks first while that starter is still in the draft as proposed; editing or deleting the starter removes the question, and undoing the add forgets it. The publication warning `COMPONENT_STARTER_ONLY` has its own text. Until the backend sends the warning nothing changes.

- "Load sample challenge" now also loads a complete TypeScript sample (shipping cost for bug fixing, ticket prices for refactoring) in the layout of the TypeScript base template, with its README in es/en/pt. The editor marks the Vitest cases of a bug-fixing run in red and green like the JUnit ones, and the copilot rules say where TypeScript tests go. The untouched-template warning covers the generic `add_numbers` exercise, and the draft preview of a TypeScript bug-fixing challenge checks `tests/hidden/` and `visible/` instead of the Maven tree.
- Search and explicitly create credential groups inside the challenge clone drawer selector.

- Profile screen **Mis credenciales de Git** (`/o/:slug/profile/git-credentials`) with a menu entry
  after **Mis keys de IA**, gated by the `viewPersonalGitCredentials` read capability.
- Data access for the personal Git credential API v1: credentials, groups, summary, audit history,
  metadata edits, access reduction, single/selected/group/all revocation and group management.
- One-time expiration selection on the challenge clone drawer: 7/15/30/90/180 days, a custom
  date-only date with the browser IANA time zone, or no expiration. Credential `expires_at` is
  nullable; the bootstrap expiry stays finite.

### Fixed

- The "Uso de IA" block of the challenge rules is one row: the Tutor switch, a compact selector with the three exam levels (Tutor socrático, Asistido, Agéntico) and the Evaluador switch. The selector replaces the four tall cards, shows only with the Tutor on (its place is kept, so the Evaluador does not move), starts on Tutor socrático and is always sent, so the "required" error is gone. "Sin IA" is no longer a level: it is the Tutor off, and a challenge saved with that ceiling loads with the Tutor off. One help button explains the whole block (es/en/pt). The rules of a single roadmap node do not show the selector, which belongs to the challenge. A write never carries an exam ceiling with the AI off, which the engine refuses.
- A TypeScript bug-fixing challenge no longer shows the "generic exercise of the template" warning: the `add_numbers` exercise of the TypeScript base template has a defect that its two private tests detect, so the draft preview accepts it and it is a valid starting point. The warning stays for TypeScript refactoring, where those tests fail on the starter.
- The technology selector no longer offers the Backend/Frontend control on a lone TypeScript pick. The backend only asks which function a standalone JavaScript challenge runs as and refuses one sent with TypeScript, so every choice ended in "the execution function only applies to a standalone JavaScript challenge" and blocked "Generar desafío". TypeScript alone keeps its badge and resolves as it is.
- A function saved in a draft while TypeScript alone still offered the Backend/Frontend control (or sent by any other path) is no longer sent for a TypeScript pick: the selection store only reads an execution function as chosen for a standalone JavaScript pick, so reloading such a draft no longer brings the control back and no longer makes the backend refuse the request with `execution_function_not_applicable`.
- The practical editor now hands the challenge back as saved after a successful save, and the roadmap wizard keeps that state when the professor returns with the browser back or reloads «Contenido». A saved challenge no longer stops at “Falta guardar el contenido”.
- The per-row **Reenviar** of the cohort invitations panel tells the person what is happening: the menu entry reads "Reenviando…" and stays disabled while the resend is in flight, and picking it while a bulk send runs shows a warning toast instead of doing nothing. Resend now has its own in-flight flag, so it no longer shares one with "Enviar pendientes". The row menu wiring and its stability across the 30 s clock refresh are covered by specs that open the real dropdown.
- A teacher can publish the review of a practical submission without leaving a code comment (only a summary, a grade, or nothing). The "Agregá al menos un comentario" hint is gone and the publish modal says the review goes out without comments. The summary of each published round is shown above the code, to the student and the teacher, so a round with no comment still reaches the student. Re-grading uses the newest published round that has a suggestion, so a later round published only to put a grade no longer hides it. Publishing waits until the teacher's draft has been read, so the modal never announces an empty review while saved comments are still loading. Needs the practical-challenge change that accepts a publication without comments.
- Publishing a challenge freezes its publication in the engine first (`POST /engine-challenge/challenges/{id}/publication/freeze`, from `ChallengesService.updateChallengeStatus`), which the engine requires for a practical challenge as soon as its publication revision switch is on. While that switch is off, or for a challenge that is not practical, the engine answers `ENGINE_PUBLICATION_FREEZE_DISABLED` / `ENGINE_PUBLICATION_FREEZE_NOT_PRACTICAL` and publishing goes on as before; a freeze still being confirmed (202) is asked again with the same operation id up to five times; any other refusal stops the publication and shows the engine's reason. This lets the switch be turned on without blocking every publication.
- The "Intermedio" (and every server) starting point of the rubric no longer leaves the correctness item without a minimum: it gets 50 (`DEFAULT_CORRECTNESS_MINIMUM`) when the preset carries no threshold, so a code that passes no test no longer collects the share of the style criteria (finding B-019: 40 points). The professor can still change it in the item.
- The professor gradebook no longer fails with HTTP 414 on a course with many challenges: the matrix and the per-student breakdown send their scope in the body of Motor's read-only POST form instead of one `challenge_ids` query parameter per challenge (and a second one per mandatory challenge), which went past the 4096 bytes the Gateway accepts.
- A staff invitation opened in a browser with the session of another account now warns about it
  and offers to close it, so the last step no longer lands on that other account.
