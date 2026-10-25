# architecture-modeling-support (front)

Branch: `feature/architecture-modeling-support` (from `develop`). Repo: `2026-PIV-TPI-FE`.

## Objective

Let students open attempts of the `ARCHITECTURE_AND_MICROSERVICES_MODELING` challenge type, and show the
challenge statement as Markdown with Mermaid diagrams, so a layered-architecture diagram is actually visible.

## Problem

- `SUPPORTED_PRACTICAL_MODALITIES` (`practical-challenges.models.ts`) only lists `AlgorithmsWithAutomaticTests`,
  so any other type shows "Esta modalidad todavía no está disponible" (`attempt-workspace.state.ts:119`).
- The statement is rendered as plain text (`attempt-context-panel.component.ts:23`): no Markdown, no images,
  no Mermaid.

## Scope

- In: enable the modality; a presentational Markdown + Mermaid viewer; use it for the statement in the
  attempt context panel; dependencies; specs.
- Out: professor authoring preview (the statement textarea stays as is), backend, desktop app, any change to
  the already-staged `attempt-workspace-page.component.spec.ts` (belongs to someone else's work).

## Constraints

- FE `AGENTS.md`: standalone, OnPush, `input()`, `@if/@for`, `readonly` signals, `inject()`, English code,
  no `any`, no Tailwind, component CSS in its own `.css` (anyComponentStyle budget 2 kB).
- Never run `ng build` locally; validate with `npm run verify` (lint:all + test).
- Security: no `bypassSecurityTrustHtml` on unsanitized content; Markdown HTML goes through DOMPurify;
  Mermaid runs with `securityLevel: 'strict'` and its SVG is sanitized before insertion.
- Mermaid is loaded lazily (dynamic import) and only when a statement has a diagram.
- Reuse the already installed `marked@14.0.0` and `dompurify@3.4.8` (transitive today); add them as direct
  dependencies at those versions. Add `mermaid` at a release at least 14 days old.
- No Co-Authored-By / AI attribution in commits. Conventional Commits. No push without authorization.

## Tasks

- [x] T1 Enable `ArchitectureAndMicroservicesModeling` in `SUPPORTED_PRACTICAL_MODALITIES`; update
      `practical-challenges.models.spec.ts` (and any spec that assumed the type was unsupported).
      Commit: `feat(challenges): allow architecture modeling attempts`.
- [x] T2 Dependencies (`marked`, `dompurify`, `mermaid`) + pure `markdown-renderer` function with spec
      (sanitization, `breaks: true` so old plain-text statements keep their line breaks, mermaid fences
      extracted).
- [x] T3 `markdown-viewer` presentational component (lazy Mermaid, invalid diagram falls back to its source,
      race-safe on input change) with spec (mermaid mocked: jsdom cannot lay out SVG).
      Commit T2+T3: `feat(challenges): add a markdown and mermaid viewer`.
- [x] T4 Use the viewer in `attempt-context-panel` for the statement; update its spec.
      Commit: `feat(challenges): render the attempt statement as markdown`.
- [x] T6 Live statement preview inside the EXISTING professor authoring page (`challenge-content-page`, route
      `authoring/:challengeId`, under the statement textarea). No new screen. Enabled only for the challenge
      types listed in a new `STATEMENT_PREVIEW_TYPES` (today only `ArchitectureAndMicroservicesModeling`),
      using `app-markdown-viewer` over the working draft (`statement()`), debounced.
      Commit: `feat(challenges): preview the statement while authoring`.
- [ ] T5 `npm run verify` green; report skipped/failed checks honestly.

## Acceptance criteria

- An attempt of the architecture type opens the workspace instead of the "unsupported" message.
- A statement with a fenced `mermaid` block shows an SVG diagram; one with `![alt](https://...)` shows the image.
- A statement with `<script>`, `onerror=` or `javascript:` links renders none of them.
- A broken diagram does not break the statement: the source is shown with a short message.
- Existing plain-text statements keep their line breaks.

## Routes (ODD)

- T1: inline (one line + spec).
- T2-T4: delegated direct, one writer (2+ non-trivial files). Parent reviews the diff and makes the commits.

## Progress / evidence

- T1-T4 implemented by the writer (uncommitted; parent commits by work unit). Observed RED before each:
  T1 spec failed on the supported list; T2/T3 specs failed to compile (module missing / `toHaveLength` not in
  Jasmine types, fixed); T4 spec had 2 failing tests. GREEN: `npm run test` 227 files / 2214 tests passed.
- Deps (exact pins): marked 14.0.0, dompurify 3.4.8, mermaid 12.1.0 (released 2026-10-02, 21 days old; 12.2.0
  from 2026-10-13 skipped). Mermaid ships its own marked 16/dompurify 3.4.17 nested copies.
- `npm run lint:all`: 0 errors, 12 pre-existing warnings in unrelated files.
- T5 pending: `ng build` not run (repo rule); `npm run verify` equivalent (lint:all + test) observed green.
- T6 (uncommitted): `statement-preview.ts` (`STATEMENT_PREVIEW_TYPES`, `supportsStatementPreview`) + spec; authoring
  page shows "Vista previa" under the textarea only for listed types, debounced 400 ms via signals + `effect`
  with `onCleanup` clearing a `setTimeout`, first value seeded immediately. RED observed: 4 new page tests failed
  before implementation. GREEN: `npm run test` 228 files / 2223 tests; `ng lint` 0 errors (12 pre-existing
  warnings); stylelint exit 0; prettier --check clean on the 4 changed files.
- Rebase on develop 9b93c1652 (stash pop): both conflicted files resolved keeping upstream SQL work and the
  preview. Statement is still plain Markdown (textarea, `consigna.md`); TinyMCE only used under features/courses.
  Practical-challenges tests: 5 failures, all because upstream now defines `CREATABLE_WORKSPACE_TYPES =
SUPPORTED_PRACTICAL_MODALITIES` (models.ts:272), so adding the architecture type to the supported list also
  exposes it in the creation form. Pending parent decision.
- T8 (uncommitted): "Vista previa" tab (id `preview`, after Contenido) in `template-authoring-v2-page`, present
  only when `supportsStatementPreview(challenge.type)`. Panel renders `app-markdown-viewer` over the working copy
  of any `consigna.md` (400 ms debounce, seeded at once per file path); empty -> muted hint. Specs in
  `template-authoring-v2-page.statement-preview.spec.ts`. RED observed on the first (inline-panel) iteration
  (3/5 failed); the tab spec was rewritten together with the implementation, so its own RED was not observed.
  GREEN: page specs + dictionaries spec 4 files / 188 tests; `ng lint` 0 errors; prettier clean.

## Next step

Delegate T1-T5 to one writer; parent reviews and commits by work unit using `git commit --only <paths>` so the
pre-staged unrelated spec is never included.
