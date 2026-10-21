---
name: ui-standardization
description: Execute a UI standardization task from the plans A, B1, B2 and B3 (task IDs like T-06, CO-11, CC-01, MK-02, AU-01, CH-05, AD-06, PR-04, CL-02, NO-01, CHT-01, IG-01, AC-01, AS-01) or bring any screen in line with the "one way per problem" UI standard of `docs/audits/ui-standardization/`. Fixes the exact parameters every swap must use (kit component per problem, variants, sizes, tones, page size 10/12, loading/empty/error, confirmations, status tones, tabs, back links). Use it whenever someone says "estandarizar", "plan A/B", a task ID from those plans, "pasar a GenericX", legacy tones, `GenericBackLink [href]`, hand-made confirmations or "align this screen with the kit", even if they do not name the skill. Never applies to the roadmap feature (`src/app/features/roadmap/**`, route `/roadmap`, tasks RM-01 and RM-03 to RM-08): skip it.
---

Read and follow [`docs/skills/ui-standardization/SKILL.md`](../../../docs/skills/ui-standardization/SKILL.md).
It holds the workflow, the scope rule and the references; this file only lets the agent find it.

The rules that matter most:

- **The roadmap is excluded.** Do not edit, audit or report anything under `src/app/features/roadmap/`.
- **Visual and component changes only.** Server-side search or pagination, URL state, debounce,
  error/toast routing, form logic, moving pages out of modals, deleting dead code and i18n-only
  migrations stay out unless the person asks for them.
