# fix-remove-item-validity — frontend (2026-PIV-TPI-FE, marketplace)

Taiga: US #9323 · Task #9330. Plan: `plan-vigencia-compra-cohorte.md` revision 2, approved by the human on 2026-10-16
(«si»). Branch `fix/tema-09-remove-item-validity` from `origin/develop` `6809c8ac`. Delivery strategy: `single-pr`
(one PR per repository; this repository only; no push, PR, merge or deploy without a specific human authorization).

## Specs

- **S1** — The create and edit offer form does not show or send any validity after purchase: no
  «Vigencia después de la compra (días)» field, no `item_validity_days` in the publish or update request.
- **S2** — No offer card, offer view or preview shows an item expiry row («Vence a los N días»).
- **S3** — The marketplace feature has no remaining reference to `itemValidityDays` / `item_validity_days` /
  `validityOf` for items, and no orphan i18n key (`offerForm.validityLabel`, `noExpiry`, `validityLocked`,
  `error.validityInvalid`, `shop.validityOne`, `shop.validityMany` unless still used by another feature),
  in both `es.json` and `en.json`.
- **S4** — The offer publication duration (`publicationTtlMinutes`, «Publicación visible por (días)»,
  «Disponible hasta DD/MM/AAAA», the `validity` of shop and detail views) is unchanged. Its behavior after the
  end of the cohort belongs to Task #9331 and is not touched here.
- **S5** — Specs cover the removal: the form neither renders nor sends validity, and cards/previews show no
  expiry row. Existing specs of everything else keep passing.
- **S6** — No payload or contract of another microservice changes. The backend stays as is: `item_validity_days`
  was removed in US-5225/Task-5229 (`fda3fca4`) and four backend tests keep that absence.

## Constraints

- Scope: `src/app/features/marketplace` and the two dictionaries. No UI Kit change, no dependency update, no
  form API migration, no other feature.
- Gate: `npm run verify` (never a local `ng build`, never a bypass). Conventional commits, no attribution.
- Skills consulted (SkillHub v1, not copied): `angular-forms`, `angular-http`, `angular-testing`.
- Repository rules: root `Generic*` imports from `@2026-p4-fe/ui`, i18n keys in both dictionaries,
  English identifiers and comments.

## Tasks

| ID                                                                                                                                      | Spec  | Path                                                              | Commit      |
| --------------------------------------------------------------------------------------------------------------------------------------- | ----- | ----------------------------------------------------------------- | ----------- |
| F1 — remove item validity from form, models, service, views and dictionaries (route: delegated, 1 Codex worker via Orca, concurrency 1) | S1–S5 | `src/app/features/marketplace/**`, `src/assets/i18n/{es,en}.json` | `64a490a9`  |
| F2 — record evidence in this document                                                                                                   | —     | `odd/tasks/fix-remove-item-validity.md`                           | this commit |

## Log

- **L6 (2026-10-16)** — PR review follow-up (CHANGES_REQUESTED). Renamed `CatalogOfferView.validity` to
  `publicationExpiry` (shop card and detail modal set it; the management catalog leaves it null) and fixed the stale
  doc comments. Replaced tests that could never fail: the form specs now assert the absence of the
  `itemValidityDays` key in the publish request instead of an i18n text whose key was deleted; the preview fixture no
  longer carries an expiry text; a shop-mode spec asserts «Disponible hasta» is shown. Not done on purpose: showing the
  publication expiry in the professor catalog and the preview. It never existed there (the catalog `validity` came only
  from the item validity) and it belongs to Task #9331. Marketplace specs: 66 files, 973 tests passed.
- **L5 (2026-10-16)** — Coordinator verification at `f8dad3ec`. `VITEST_MAX_WORKERS=4 npm run verify`: exit 0 (ESLint
  0 errors / 43 warnings, Stylelint and Prettier passed, overlay coverage, token and UI kit baselines reported
  below their frozen debt, commit-message check); tests 732 files passed, 9413 passed / 1 expected fail / 3 todo.
  Backend untouched: `ItemValidityIgnoredAcceptanceTest` (4), `ItemValidityRemovedTest` (3), `SnakeCaseContractTest`
  (5) and `StorefrontCatalogControllerTest` (8) passed on `tpi-market@ac05a77f`, 20 tests, 0 failures. RDD is on:
  `gentle-ai review assess --base-ref origin/develop --committed-only --untracked-scope=exclude` returned medium
  (`executable_change`), 13 paths, 200 lines, `review_due=false` (`under_budget`), so no native review is due for
  this slice. Vault: DEC-029 on branch `feature/dec-029-items-sin-vencimiento`, local commit `afc36ff`, lint OK.
  No push, PR, merge or deploy.
- **L4 (2026-10-16)** — Coordinator acceptance of F1. Orca Run `run_1a2f4d3aba46`, task `task_edd5b8f12748`,
  dispatch `ctx_a473ee9a99ae`, agent codex, model requested/effective `null` (configured default; terminal showed
  GPT-5.6-Sol medium). The first prompt stayed unsent in the composer and the coordinator submitted it with Enter
  only. `worker_done` validated against the active task and dispatch (outcome succeeded), worker released, delivery
  `delivery_d742730dc149` acknowledged. Worker evidence: RED first on the touched specs, focused tests 179/179, full
  suite 9413 passed / 1 expected fail / 3 todo, residual scan with no hits. Diff reviewed: 12 files, +24 / −119; the
  `validity` field of the shared card view stays because the shop card and the detail modal use it for the
  publication expiry (S4). The worker's `npm run verify` stopped only on Prettier for this document, which it was not
  allowed to edit; the coordinator formatted it and reran the aggregate gate (see L5).
- **L3 (2026-10-16)** — F1 dispatched to one Codex worker (concurrency 1), spec at the Run task `task_edd5b8f12748`.
- **L2 (2026-10-16)** — Orca-managed worktree created from `origin/develop` `6809c8ac` (the frontend base moved
  from `adeaacb8`; the new base already carries the order-cancellation marketplace changes, so residual references
  were rescanned on it: 10 files, 34 matches). Own CodeGraph index initialized.
- **L1 (2026-10-15)** — Original request (Task #9330, textual): «limitar **Vigencia después de la compra (días)**
  por la duración restante de la cohorte». Superseded the same day by the human: «ya no hay vigencia de los items
  ni vencimiento, solo se conserva la duracion de la oferta» (decided with Accounting and the Mercado team).
