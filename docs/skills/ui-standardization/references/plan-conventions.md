# Plan conventions (A, B1, B2, B3)

Base of all four plans: audit `docs/audits/ui-standardization/` (branch
`feature/ui-standardization-audit`, `develop` at `aa5f9614f`, `@2026-p4-fe/ui` 0.10.0). Backlog: 116
tasks, split by **whole feature** so nobody touches someone else's screens.

## Task line format

```
- [ ] **CO-04** Agregar `scope="col"` en los `th` de invitaciones (`cohort-invitations-page.component.html:142-150`)
  - `S` · `P1` · temas 02 · courses
  - Bloqueo: ...      (optional)
  - Desbloquea: ...   (optional)
```

- **Size:** `S` = 1 day, `M` = 2, `L` = 4. L tasks list their parts separated by `;`; in Taiga each L
  task is one story with one subtask per part.
- **Priority:** `P1` (broken or fails accessibility today), `P2`, `P3` (cross-cutting debt).
- **Themes** (`temas NN`) are the audit reports: 00 screen map, 01 layout and spacing, 02 tables and
  lists, 03 pagination, 04 loading, 05 empty and error, 06 filters and search, 07 selection
  controls, 08 forms, 09 buttons and actions, 10 overlays, 11 feedback, 12 status and navigation.
- **Blockers:** `después de tu T-xx` (your own earlier task), `espera T-xx de la persona X` (a shared
  piece from someone else), `espera kit: Kn` or `#N` (a kit gap, see kit-gaps.md), `aprobación del
equipo`, `contrato de backend`.

## ID prefixes

| Prefix | Feature                                                                                                          | Plan      |
| ------ | ---------------------------------------------------------------------------------------------------------------- | --------- |
| `T-`   | core (cross-cutting)                                                                                             | A, B2, B3 |
| `CO-`  | courses                                                                                                          | A         |
| `CC-`  | course-calibration                                                                                               | A         |
| `RM-`  | roadmap (RM-01, RM-03 to RM-08: **excluded**, see SKILL.md); ranking (RM-02, RM-09) and harbor (RM-10): in scope | A         |
| `MK-`  | marketplace                                                                                                      | A         |
| `AU-`  | auth                                                                                                             | A         |
| `DB-`  | dashboard                                                                                                        | A         |
| `ON-`  | onboarding                                                                                                       | A         |
| `CH-`  | challenges (CH-13, CH-16 belong to B3)                                                                           | B1        |
| `AD-`  | admin                                                                                                            | B2        |
| `PR-`  | profile                                                                                                          | B3        |
| `CL-`  | core/layout                                                                                                      | B3        |
| `NO-`  | notifications                                                                                                    | B3        |
| `CHT-` | chat                                                                                                             | B3        |
| `IG-`  | ia-governance                                                                                                    | B3        |
| `AC-`  | accounting                                                                                                       | B3        |
| `AS-`  | ai-tutor, surveys                                                                                                | B3        |

## Order of work

1. **Phase 1, quick wins:** small fixes for what looks broken or fails accessibility.
2. **Phase 2, shared pieces:** what other features use. Finish before phase 3.
3. **Phase 3, per feature:** inside each feature P1 first, then P2 and P3, and last the tasks that
   wait for the kit.
4. **Phase 4, cross-cutting debt (P3):** interleave when a feature is blocked by the kit.

## Shared pieces and their owners

Check the code before treating one as missing; some may have landed already.

| Task | Piece                                                                          | Owner | Used by                                                |
| ---- | ------------------------------------------------------------------------------ | ----- | ------------------------------------------------------ |
| T-01 | docs aligned with kit 0.10.0 and audit 0.3                                     | A     | T-04                                                   |
| T-02 | common i18n keys (`common.actions/states/forms/filters/toast`)                 | B3    | CO-11, AD-05, AU-01                                    |
| T-03 | one error channel (`resource()` marks `SKIP_ERROR_TOAST`)                      | B3    | CO-12, AD-04, PR-06, MK-03, AU-02                      |
| T-06 | `core/layout/page` (`app-page`)                                                | A     | CO-05, AD-07, AD-13, CH-15, CC-06, RM-08, PR-08, MK-08 |
| T-07 | `core/pagination` (`PAGE_SIZE`, `SpringPage<T>`, `pageState`, `lastPageIndex`) | A     | CO-03, CH-10, MK-06                                    |
| T-08 | `shared/util/list-query` + `shared/ui/list-filter-bar`                         | B3    | AD-09, CH-09, NO-02                                    |
| T-09 | `core/ui/status/status-tone.ts`                                                | A     | CO-14, CC-08, RM-07, MK-05                             |
| T-10 | `core/forms` + single `unsavedChangesGuard`                                    | A     | CO-08, CO-13, CH-11, MK-03                             |
| T-11 | shared error state in `core/ui`                                                | A     | CH-08, CC-03, MK-09, AC-01                             |
| T-12 | drop `core/ui/row-actions-menu` for `actionsMode="menu"`                       | B2    |                                                        |
| T-13 | `AnnouncerService` on `LiveAnnouncer`                                          | B3    |                                                        |
| T-14 | date/number formatter from `I18nPort`                                          | A     |                                                        |
| T-15 | `persisted-view-mode` in `core`                                                | A     |                                                        |
| T-16 | `app-searchable-select`, `app-multi-select-dropdown` to `shared/ui`            | B2    |                                                        |
| T-17 | retire `OverlayFocusDirective` after checking `useDialogFocus`                 | A     |                                                        |
| T-18 | clean stale `ui-kit#N` references                                              | A     | MK-02                                                  |

RM-07 and RM-08 appear in the "Used by" column but are roadmap tasks, excluded from this skill.

If a piece is not in `develop` yet, do the tasks that do not depend on it first. Do not build a local
copy of someone else's shared piece.

## Coordination

- Shared files: `src/assets/i18n/es.json` and `en.json`, `AGENTS.md`, `docs/design/SKILL.md` and the
  harness baselines. Announce before touching them and keep those PRs small.
- Every PR carries the task ID and, if it touches a kit gap, the `ui-kit#N` once the issue is
  published.
