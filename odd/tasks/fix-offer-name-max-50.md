# fix-offer-name-max-50 — frontend (2026-PIV-TPI-FE, marketplace)

## Objective

Offer name capped at 50 characters in the offer form (typing and paste), legacy names longer than 50
preserved unless renamed, and a preview/card that wraps and grows vertically to show the full name.

## Problem and why

The name input has no `maxLength` (`offer-form.component.ts:211-216`), so typing continues past the
current 150 check (`:1015-1019`), and the preview breaks above ~24 characters (user report). Product
decision: central plan `C:/Users/frach/dev/javaWorkspace/tpi/mercado-coordination/plan-validaciones-maximos.md`,
Field 1, rev N2, approved 2026-10-14 («acepto el plan que comience con el ODD ejecutando la skill y
actualizando el vault»).

## Scope (authorized)

- Name input: hard cap of 50 for typing and paste, the same way the description uses `[maxLength]="500"`
  (`:224`), after verifying the INSTALLED `@2026-p4-fe/ui` API supports it on the name input. No UI kit change.
- Validator: required + max 50 on the entered text; the intact original name of a legacy offer (> 50)
  is exempt. Space policy (N2): keep the current trim on submit; validate length on the entered text.
- Edit payload omits `customName` when it is unchanged (today it is always sent, `:1610`).
- Preview and card: wrap the full name (also words without spaces and legacy names), grow vertically,
  no ellipsis or clipping, no fixed heights, inside the container; local styles and tokens only.
- Out of scope: other fields, description, template names, UI kit, dependencies, global styles, other features.

## Constraints

- GitFlow (`project-gitflow-guard` v3): branch `fix/tema-09-offer-name-max-50` from `origin/develop`
  (af7ab25d, includes #555), PR later to `develop` (human decision, no push now).
- `frontend-ui-kit-compliance` v3 is mandatory: single entry point, `Generic*` components as AGENTS.md says.
  Known conflict: the skill's examples import `Tpi*` from secondary subpaths; follow the repo policy and the
  installed API, and record the conflict.
- Feature structure: container/presentational/data-access, Signals, current control flow, a11y, keyboard,
  focus, themes, responsive.
- Gate: `npm run verify` (no local `ng build`).

## Tasks

- [x] **S2 — form cap, legacy exemption, payload, preview wrap** (route: delegated, 1 writer; trigger:
      component + template + styles + tests). Worker: Claude Code (Orca task `task_9ed0a4d6f57e`).
  - Tests: 1/24/25/50 accepted, typing/paste beyond 50 blocked, blank rejected, legacy > 50 kept and
    saved without `customName`, renamed legacy must satisfy 50.
  - Visual QA through the local front (`C:/Users/frach/dev/javaWorkspace/tpi/frontend`, dev overlay,
    `FE_DIR` pointed at this worktree): 24/25/50, 50 without spaces, legacy > 50; desktop and mobile;
    themes. Screenshots saved as evidence. **Pending: done by the coordinator after the commit.**
  - Gate green; work-unit commit with a Conventional Commit message.

- [x] **S3 — limit-reached notice on the name input** (route: delegated, 1 writer; trigger: component +
      template + i18n + specs). Authorized directly by the human after manual QA (central plan, section
      «Ajuste autorizado tras QA manual»); base `894e6188`. Worker: Claude Code.
  - When the entered name length reaches 50, show next to the input: «Llegaste al máximo de 50 caracteres. No podés
    escribir más.» (es; en equivalent). It is informational, not an error: a 50-char name stays valid and submittable.
  - Hide it below 50. Do not show it for an intact legacy name (> 50, exempt). Keep real validation/backend errors.
  - Accessible (announced politely, linked to the input), UI kit components/props only, i18n, no global styles.
  - Specs: shown at 50 (typing and paste), hidden at 49, not shown for intact legacy, 50 still submits, errors unchanged.
  - Human manual QA (2026-10-14) done with this observation; it does not imply acceptance of every criterion.

### S2 implementation

- Installed API check: `@2026-p4-fe/ui` 0.7.1 `GenericInput` exposes `maxlength` (lowercase, forwarded to
  the native attribute); `GenericTextarea` uses `maxLength`. The name input binds `[maxlength]="maxNameLength"` (50).
- Validator: required on the trimmed text; max 50 on the entered (untrimmed) text; exempt while the name
  equals the loaded offer's (`nameUnchanged`). `nameTooLong` now takes `{{ max }}` (es/en).
- Edit payload: `customName` omitted while `nameUnchanged()`; create still sends it trimmed.
- Wrap: the kit `.tpi-offer-name` has no break rule and `.tpi-offer-card` clips (`overflow: hidden`), so an
  unbroken word was hidden. `overflow-wrap: anywhere` (inherited) on the `generic-offer-card` host in
  `offer-preview` and `catalog-offer` (cards view), on `.name` in the catalog list row, on the detail modal
  `h3` and on the detail page `h1`. No fixed heights, ellipsis, global styles or kit changes.
- Files: `ui/offer-form/offer-form.component.ts`, `ui/offer-form/offer-form.component.spec.ts`,
  `ui/offer-preview/offer-preview.component.{ts,spec.ts}`, `ui/catalog-offer/catalog-offer.component.{ts,spec.ts}`,
  `ui/offer-detail-modal/offer-detail-modal.component.ts`, `ui/offer-detail/offer-detail.component.ts`
  (all under `src/app/features/marketplace`), `src/assets/i18n/{es,en}.json`.
- Existing spec updated: "keeps the update payload shape..." expected `customName` on an untouched edit;
  under the new contract it is omitted.
- Not changed (follow-up candidates): inventory item names and purchase order names render elsewhere
  (`course-inventory-page`, `student-orders-page`), outside this task's preview/card/detail scope.

### S2 evidence (2026-10-14)

- RED: `npx ng test --no-watch --include` on offer-form/offer-preview/catalog-offer: 9 new specs failed for the
  expected reasons (no 50 message, `maxlength` null, `customName` present on unchanged edit, `overflowWrap: normal`).
- GREEN: marketplace specs 62 files / 876 tests passed.
- `npm run verify`: exit 1 at `prettier --check .` only, on untracked `.atl/skill-registry.md` (known, untouched)
  and this document (formatted with Prettier before commit). `ng lint`: 0 errors, 46 pre-existing warnings;
  ESLint on changed `.ts` files: 0 problems.
- Remaining steps run individually: `stylelint "src/**/*.{css,scss}"` exit 0; `prettier --check` on changed
  files: clean; `node scripts/check-overlay-focus-coverage.mjs`: OK (403 components); `npm run test`: exit 0,
  682 files, 8638 passed, 1 expected fail, 3 todo.
- Not run: local `ng build` (forbidden by AGENTS.md), browser visual QA (coordinator), native RDD review.
- Commit: `894e6188084809c1a066794e17ce1c3b4979ed4f` —
  `fix(marketplace): cap offer name at 50 characters and wrap it in the preview` (not pushed).

### S3 implementation

- Installed API check: `@2026-p4-fe/ui` 0.7.1 `GenericInput` has a `hint` input, rendered as `.tpi-hint` and
  referenced by the native control's `aria-describedby`; when `error` is set the kit renders the error instead.
  The hint span is created under `@if` and has no live-region role, so it alone is not announced.
- `nameLimitNotice` (computed): the `marketplace.offerForm.nameLimitReached` text with `{{ max }}` when the
  name length is exactly 50 and `customNameRawError()` is empty (create or edit, intact or edited); otherwise `''`.
  Above 50 there is none: it is either the too-long error or an intact legacy name (exempt). Bound to `[hint]`
  on the name input (linked, no `aria-invalid`, no error styling).
- Coordinator correction before delivery: the first guard also hid the notice for every intact name
  (`nameUnchanged()`); it now only exempts an intact legacy name longer than 50. The first local commit
  (`94dc1bda`, not pushed) was amended so S3 stays one commit.
- Announcement: a local `.sr-only` `<p role="status" aria-live="polite">` on the general step, always rendered,
  whose text is `nameLimitNotice()`. Local component style only; no kit change, no global styles.
- Errors, backend errors, payload and preview from S2 untouched.
- Files: `src/app/features/marketplace/ui/offer-form/offer-form.component.{ts,spec.ts}`,
  `src/assets/i18n/{es,en}.json`.

### S3 evidence (2026-10-14)

- RED: `npx ng test --no-watch --include .../offer-form.component.spec.ts`: 108 tests, 8 new specs failed (no hint,
  no live region); the submit-at-50 and backend-error guards passed already.
- GREEN: same command, 108/108 passed.
- Guard correction: 2 new specs (intact original of 50 shows on load; 49 hides and back to the original 50 shows)
  RED 2 failed / 108 passed; GREEN 110/110 passed. Intact legacy 60 still shows none.
- `npm run verify` (after the correction): exit 1 at `prettier --check .` only, on untracked
  `.atl/skill-registry.md` (known, untouched); `ng lint` 0 errors / 46 pre-existing warnings and `stylelint`
  passed inside it. ESLint on changed `.ts` files: exit 0.
- Remaining steps run individually: `stylelint "src/**/*.{css,scss}"` exit 0; `prettier --check` on changed
  files: clean; `node scripts/check-overlay-focus-coverage.mjs`: OK (403 components).
- `npm run test` (before the guard correction, the only full run): exit 1, 682 files, 8640 passed, 8 failed,
  1 expected fail, 3 todo. The 8 failures were timeouts ("Hook timed out in 10000ms" / "Test timed out in
  5000ms") in unrelated features (auth, chat, profile, challenges, admin) during a 6232 s run under machine load;
  those 8 files rerun in isolation: 8 files / 73 tests passed. Per coordinator, no further full-suite rerun.
- Not run: local `ng build` (forbidden), browser visual QA (coordinator), native RDD review.
- Commit: `0e4458991b603693f06b46202ba868832796b77d` —
  `feat(marketplace): show a notice when the offer name reaches 50 characters` (not pushed).

## Acceptance criteria

See the central plan, Field 1 N2, "Evidencia de aceptación prevista" (frontend and preview rows).

## Skills applied (live SkillHub, 2026-10-14)

| slug                               | version | origin                                                      | how applied                   |
| ---------------------------------- | ------- | ----------------------------------------------------------- | ----------------------------- |
| project-gitflow-guard              | 3       | SkillHub                                                    | branch name and base          |
| project-quality-gate               | 3       | SkillHub                                                    | gate before commit            |
| frontend-ui-kit-compliance         | 3       | SkillHub (fetched before dispatch)                          | input/card reuse, entry point |
| angular-forms                      | 1       | SkillHub (candidate, applicability checked before dispatch) | form validation               |
| local-front-through-tailscale-mesh | 6       | SkillHub (synced current)                                   | visual QA environment         |

## Progress and evidence

- 2026-10-14: worktree `C:/Users/frach/orca/workspaces/2026-PIV-TPI-FE/fix-offer-name-max-50` created from
  origin/develop af7ab25d. Orca Run `run_95fb3331d08e` (coordinator `term_986e143b`).

## Manual QA and native review evidence (2026-10-14)

- Native RDD review of S2 + S3 (`af7ab25d..0e445899`, 11 files, 589 lines): approved and acknowledged
  (lineage `review-4a47f5b2a29d69f3`, authority burned). Two informational suggestions, R3-001 and R3-002, were not
  applied and are not accepted as done.
- Human manual QA of S1 + S2 (cap and preview): done, with one observation that led to S3.
- Human manual QA of S3 (limit notice): **passed**. Run on `http://localhost:8000`, with the local front dev server
  mounting this worktree at HEAD `5cbd3a33` (contains `0e445899`) and the served `es.json` carrying `nameLimitReached`.
  The human was asked whether the notice shows at 50, disappears on delete and still allows saving, or whether
  there was a problem, and answered «Pasó correctamente».
- Not covered: integration with a deployed backend (the shared platform does not run S1), and the per-item marks
  of the HTML QA checklist (stored only in the human's browser and not read).

## Related

- Backend ODD: `C:/Users/frach/orca/workspaces/tpi-market/fix-offer-name-max-50/odd/tasks/fix-offer-name-max-50.md`
- Iterations: `C:/Users/frach/dev/javaWorkspace/tpi/mercado-coordination/nombre-50-iterations.md`

## Next step

PR to `develop` (human decision). Manual QA passed and the native review is approved; see above.
