# Copilot instructions

Read and strictly follow [`AGENTS.md`](../AGENTS.md) before generating or modifying any code. It is the single source of truth.

Essentials (details and the rule → check map live in `AGENTS.md`):

- Angular 22 standalone, zoneless, signals only. No `NgModule`, no `@Input/@Output`, no constructor injection.
- UI: only `@2026-p4-fe/ui` `Generic*` components and `--tpi-*` / `--fs-*` / `--font-*` tokens. No hex/rgb, no literal font sizes, no native `<button>/<table>/<input>`.
- Missing component or token: run `npm run ui-kit:issue`, tag the workaround `ui-kit#N`. Never hardcode silently.
- UI work: read `docs/design/SKILL.md` and `docs/skills/accessibility/SKILL.md` first.
- Never bypass hooks (`--no-verify`). Run `npm run check:fast` while iterating and `npm run verify` before pushing.
