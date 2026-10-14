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

## Related

- Backend ODD: `C:/Users/frach/orca/workspaces/tpi-market/fix-offer-name-max-50/odd/tasks/fix-offer-name-max-50.md`
- Iterations: `C:/Users/frach/dev/javaWorkspace/tpi/mercado-coordination/nombre-50-iterations.md`

## Next step

Coordinator visual QA (24/25/50, 50 without spaces, legacy > 50; desktop/mobile; themes), then PR to `develop`
(human decision).
