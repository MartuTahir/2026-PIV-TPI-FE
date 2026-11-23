---
name: ui-review
description: Audit how Angular screens use @2026-p4-fe/ui (generic components, tokens) and the project design rules. Use it when a team wants to audit its feature module, before opening a pull request that touches templates or styles, or to review a pull request for UI-kit and design compliance. Read-only, never edits code.
---

# UI review

Every finding answers **where** (file and line), **what the code uses today** and **what to use
instead**. The rules live in [`rules.md`](./rules.md). The script reads the installed kit on each
run, so it follows kit releases with no edits. It never blocks: blocking stays in the harness
(`npm run lint:all`).

Before running, make sure the installed kit matches `package.json` (`npm ls @2026-p4-fe/ui`; if it
says `invalid`, run `npm install`).

## Module audit

1. `npm run ui:review -- <feature> --out docs/skills/ui-review/reports/<feature>-<YYYY-MM-DD>.md`
   (`<feature>` is a folder of `src/app/features/`; any path under `src/app/` also works).
2. Open 2–3 files of the biggest rules and confirm the hits are real. A false positive gets a
   `ui-review: <reason>` comment in the code only if the code is right; otherwise note it under
   the table in the report. Never delete rows.
3. Do the **Revisión humana** checklist on 2–3 representative screens, ticking what holds and
   adding one line per problem found (screen, what, what to do).
4. Give the user the report path and a one-line summary (blocking, suggestions, first PR).

## Pull request check

1. `npm run ui:review:pr -- --out docs/skills/ui-review/reports/pr.md` (base `origin/develop`;
   `-- --base <ref>` for another one; run `git fetch origin` first).
2. It lists only the lines the branch adds or edits, plus new harness violations. Fix what applies
   before opening the PR; justify the rest with `ui-review: <reason>`.
3. To post it on the PR, show the comment to the user and ask first (it is public). One comment per
   PR, edited on later runs:
   - Find the earlier one: `gh api repos/{owner}/{repo}/issues/<n>/comments --jq '.[] | select(.body | startswith("<!-- ui-review -->")) | .id'`
   - Found: `gh api -X PATCH repos/{owner}/{repo}/issues/comments/<id> -F body=@docs/skills/ui-review/reports/pr.md`
   - Not found: `gh pr comment <n> --body-file docs/skills/ui-review/reports/pr.md`

## Notes

- `--json` prints raw findings; `--strict` exits 1 when there are findings (for local gates only).
- Inactive rules are listed in the report header with the reason (the installed kit lacks what they
  need). Upgrading the kit turns them on.
- Regex based: it can miss cases and it can be wrong on unusual markup. The human checklist covers
  what it cannot judge.
- Related skills: [`docs/design`](../../design/SKILL.md), [`accessibility`](../accessibility/SKILL.md),
  [`overlays-and-disclosure`](../overlays-and-disclosure/SKILL.md), [`list-views`](../list-views/SKILL.md).
