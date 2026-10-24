# Branch naming convention

Use these branch names for work in this repository:

- Pull requests targeting `develop`: `feature/<description>` for features and `fix/<description>` for bug fixes.
- Pull requests targeting `main`: `release/<version>` or `hotfix/<description>`.
- Write descriptions in English and use kebab-case, for example `fix/roadmap-sync-empty-message`.

CI validates branch names. For `develop`, it accepts `feature/`, `fix/`, or `backport/`; for `main`, it accepts `release/` or `hotfix/`.

These conventions are documented in `README.md` and `AGENTS.md` and enforced by `.github/workflows/branching-name-check.yml`.
