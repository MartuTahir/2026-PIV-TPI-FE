## Description

[Provide a brief description of the changes introduced by this PR]

## Context / Motivation

[Why is this change needed? What problem does it solve?]

## Type of Change

- [ ] Fix (bug fix)
- [ ] Feature (new user-facing functionality)
- [ ] Refactor / Chore (code improvements, cleanup, or maintenance)
- [ ] Docs (documentation update)
- [ ] Breaking change (fix or feature that breaks backwards compatibility)

## Scope

- Angular Frontend

## How to Test

1. [Step 1]
2. [Step 2]
3. [Step 3]

## Screenshots / Evidence

[If applicable, attach screenshots or video recordings]

## Risks & Mitigation

[Are there any risks associated with deploying this change? How are they mitigated?]

## Checklist

- [ ] `npm run verify` passes locally and the `local-verify` status is green on the last commit (published by `git push`, or run `npm run verify:push`)
- [ ] Only `@2026-p4-fe/ui` components and `--tpi-*` / `--fs-*` / `--font-*` tokens used (no hex/rgb, no literal font sizes, no native `<button>`/`<table>`/`<input>` except `<button genericButton>`)
- [ ] Anything missing from the UI kit has an issue (`npm run ui-kit:issue`) and is tagged `ui-kit#N` in the code: #___
- [ ] Ran `npm run ui:review:pr`; suggestions fixed or justified with `ui-review: <reason>`
- [ ] Accessibility reviewed (WCAG 2.2 AA, see `docs/skills/accessibility/SKILL.md`)
- [ ] Texts go through the i18n dictionaries (es/en)
- [ ] Build OK in CI (the `verify` job runs the production build; local `ng build` is not used)
- [ ] Documentation updated
- [ ] No hardcoded secrets, tokens, or backend URLs
- [ ] Commit messages follow Conventional Commits; no hook was bypassed (or each bypass has a `Harness-Bypass:` trailer with the reason)
