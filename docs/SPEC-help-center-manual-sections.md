# SDD — Help Center fed by the role manual

> **Status:** PROPOSAL (nothing implemented). **Date:** 2026-11-10.
> **Branch:** `feature/help-center-manual-sections` → PR against `develop` (Draft).
> **Reads first:** `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md`,
> `docs/skills/ui-standardization/SKILL.md`, `src/app/features/help/HANDOFF.md`.
> **Depends on:** branch `feature/admin-manuales-ayuda` (help chat + manuals admin, not yet in
> `develop`) and a read-only endpoint in `llm-service` that does not exist yet (§5).

## 1. Context

The Help Center (`/help`, `src/app/features/help/`) shows guides written by hand: the registry is
`HELP_GUIDES` in `data-access/help-guides.ts` and the texts live in `helpCenter.guides.<id>` of
`src/assets/i18n/{es,en,pt}.json`. Each guide has to be kept in sync with the product, in three
languages, by a person.

In parallel, `llm-service` (repo `tpi-llm`, branch `develop`) already ingests one PDF manual per
audience (`STUDENT`, `PROFESSOR`, `GESTOR`, `ADMIN`) for the help chatbot:

- `HelpManualParser` splits the manual into **group** (chapter), **feature** (`12.3`) and five fixed
  **blocks** (`HelpBlockType`: `LOGICA`, `UBICACION`, `PROCEDIMIENTO`, `RESULTADO`, `ERRORES`).
- Each block is stored as a `HelpManualChunk` with its text, page, embedding and a `HelpSectionRef`
  (`groupNumber`, `groupTitle`, `featureNumber`, `featureTitle`, `blockType`).
- The repository already has the structured reads `listFeatures(audience, org, group)` and
  `findFeatureBlocks(audience, org, featureNumber)`. Only the chat uses them; no HTTP endpoint
  exposes them.
- The audience is resolved on the server from the help permissions (`llm.help-{admin,gestor,
professor,student}.read`, `HelpAudienceResolver`). The front never sends a role.

**Idea:** the Help Center renders the manual of the person's audience, so the chatbot and the screen
say the same thing and a manual upload updates both. The structured read does not need the RAG
(similarity search); the RAG stays for the chat and, later, for the search box.

## 2. Goals and non-goals

**Goals**

1. A list of guides grouped by chapter, with search and a chapter filter.
2. Chapters are collapsible; two buttons expand or collapse all.
3. Two ways to see the guides: cards and list (list by default).
4. An open guide that shows the five manual blocks, an index of the page and a way to ask the
   assistant.
5. Shipping the UI without waiting for the backend, behind one data port (§6.3).

**Non-goals**

- Changing the chatbot, its UI (`assistant-chat`) or the manuals admin screen.
- Editing the manual from the front.
- Showing the original PDF in the Help Center (`/help/manuals/{id}/file` is an admin endpoint).
- Semantic search in the search box (follow-up, §11).
- Touching the roadmap feature.

## 3. Decisions taken so far

| #   | Decision                                                                                                                                                                                 | Source                 |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| D1  | Sections are read from the parsed manual, not built with the RAG.                                                                                                                        | Analysis of `tpi-llm`  |
| D2  | The audience is resolved by the backend from the session.                                                                                                                                | `HelpAudienceResolver` |
| D3  | Chapters (`groupNumber`/`groupTitle`) are collapsible with `GenericDisclosure`; all open by default; a search opens the chapters that have matches even if the person closed them.       | Mock review            |
| D4  | "Expand all" / "Collapse all" are `GenericButton variant="secondary" size="sm"`, not links.                                                                                              | Mock review            |
| D5  | The list defaults to the **list** layout; cards are available through `GenericViewToggle`.                                                                                               | Mock review            |
| D6  | The open guide shows blocks in this order: how it works, step by step, what to expect, errors and limits. "Where to find it" is not a section: it is the location strip under the title. | Mock review            |
| D7  | Keep the route `/help` and the query parameter `?article=<id>` (already used by the page and by existing links).                                                                         | `help-center-page`     |
| D8  | Keep the local guides as a fallback while the migration lasts.                                                                                                                           | Risk control           |

## 4. UX specification

A static HTML mock exists from the design session; attach screenshots of it (both themes, 1280 and
400 px) to the PR. It is a reference, not a source of code.

### 4.1 List view (`/help`)

- Header: eyebrow "Ayuda", `h1` "Centro de ayuda", one-line description, `GenericBadge` with the
  audience ("Manual de administradores") and the manual status.
- Toolbar, in the order the UI standard "Filters and search" asks: search first, then the chapter
  filter, then the controls on the right. Reuse `app-list-filter-bar` (`shared/ui/list-filter-bar`),
  which already follows that standard.
  - Search: `GenericSearchField`; matches number, title and purpose, folding accents (reuse
    `normalizeHelpSearch`).
  - Chapter filter: `GenericFilter` (as `help-center-page` does today).
  - Result count with `aria-live="polite"`.
  - "Expand all" / "Collapse all": `GenericButton variant="secondary" size="sm"`.
  - Layout: `GenericViewToggle` (`ViewMode = 'cards' | 'list'`).
- Body: one `GenericDisclosure` per chapter. `title` = chapter title, `count` = number of guides,
  `summary` = optional chapter subtitle, `[(open)]` bound to a `Set` of closed chapters kept in the
  page. Inside it, the guides in the selected layout:
  - **Cards:** `GenericCard` with number, type badge, title, purpose.
  - **List:** one row per guide: number, title with purpose below, `GenericBadge` and a chevron.
    The whole row is one link; do not wrap headings or paragraphs in a `<button>`.
- Footer: `GenericCallout` + `genericButton` "Preguntale al asistente" that opens the help chat.
- States: loading (`GenericSkeleton`), no result (`GenericEmptyState` with a "clear search" action),
  request failure (`ErrorStateComponent` with retry), no active manual for the audience
  (`GenericEmptyState`, no retry).

### 4.2 Open guide (`/help?article=<id>`)

- `GenericButton variant="link"` "Volver al Centro de ayuda" (clears `article`, as today).
- Header: chapter + number as eyebrow, `h1` = feature title, "Para qué sirve" lead, and the
  **location strip**: the `UBICACION` text as a path plus an "open screen" `a[genericButton]` when a
  route is known (§5.4).
- Blocks, each a `section` with an `h2`:
  1. **Cómo funciona** (`LOGICA`): `GenericDataList` with two columns (label → text).
  2. **Paso a paso** (`PROCEDIMIENTO`): numbered `ol`, as `help-center-page` does (keep the
     `ui-review` comment about instructional steps).
  3. **Qué esperar** (`RESULTADO`): `GenericCallout tone="info"`.
  4. **Errores comunes, límites y reversibilidad** (`ERRORES`): `GenericDisclosure` per error and a
     `GenericCallout` for the limit; `tone="danger"` when the text says the action cannot be undone.
- Side: sticky "En esta guía" index (hidden under 860 px) and a "Preguntale al asistente" button.
- Footer: related guides (cross-references resolved to links, §5.5) and "Fuente: Manual de …,
  sección 12.3".

### 4.3 Responsive and themes

Phone width (400 px) stacks everything into one column; the index and the layout toggle collapse
below the search. Both themes come from the kit tokens (`--tpi-*`); no hex, rgb or literal font
values.

## 5. Backend contract (PROPOSED, to agree with `llm-service`)

Read-only, silent for the toast interceptor (`skipErrorToast`), under `API_BASE/api/llm/v1/help`.
The permission is the audience's own (`llm.help-*.read`); no new permission.

### 5.1 Endpoints

| Method | Path                       | Returns                                     | Backed by today                            |
| ------ | -------------------------- | ------------------------------------------- | ------------------------------------------ |
| GET    | `/help/features?group=<n>` | `HelpFeatureSummary[]` of the active manual | `listFeatures(audience, org, group)`       |
| GET    | `/help/features/{slug}`    | `HelpFeatureDetail`                         | `findFeatureBlocks(audience, org, number)` |

### 5.2 Shapes (camelCase after the case interceptor)

```ts
interface HelpFeatureSummary {
  slug: string; // stable id, see 5.3
  number: string; // "12.3", display only
  groupNumber: number;
  groupTitle: string;
  title: string;
  purpose: string; // first sentence of the LOGICA purpose
  kind: 'consult' | 'configure' | 'irreversible' | 'reference' | null;
}

interface HelpFeatureDetail extends HelpFeatureSummary {
  manualVersion: number;
  blocks: ReadonlyArray<{
    type: 'LOGICA' | 'UBICACION' | 'PROCEDIMIENTO' | 'RESULTADO' | 'ERRORES';
    text: string;
  }>;
  route: string | null; // app route of the screen, see 5.4
  references: ReadonlyArray<{ slug: string | null; label: string }>; // "ver 12.17"
}
```

### 5.3 Stable identifier

`featureNumber` is unique inside a manual but changes when a chapter is reordered, which would break
`?article=` links. The backend should give each feature a `slug` that survives re-uploads (for
example derived from the title and kept when the number moves). Until it exists, the front uses the
number as the id and documents the risk.

### 5.4 Screen route

The manual only says where a screen is in words ("Menú lateral › Monitoreo › Alertas"). Options:
a `route` field filled at upload time (preferred), or a table in the front keyed by slug. The "open
screen" button is hidden when there is no route.

### 5.5 Block text

`PROCEDIMIENTO`, `LOGICA` and `ERRORES` are stored as plain text extracted from the PDF. The front
needs steps, definitions and errors separately. Preferred: the backend returns each block already
split into items (`text` with one item per line, or `items: string[]`). If not, the front parses
lines in one pure, unit-tested function (`splitBlockItems`) and falls back to showing the block as
paragraphs when it cannot split it. The parser must never build HTML from the text.

## 6. Frontend design

### 6.1 Structure (vertical slice, no new feature)

```
features/help/
  data-access/
    help-manual.models.ts        // shapes of §5.2 + view models
    help-manual.service.ts       // httpResource over API.helpFeatures / API.helpFeature
    help-source.ts               // port: HelpSource (guides(), guide(id)); two adapters
    help-source.local.ts         // adapter over today's HELP_GUIDES + i18n (fallback)
    help-source.manual.ts        // adapter over HelpManualService
    block-items.ts               // splitBlockItems(): pure
  pages/help-center-page/        // container: query, filters, layout, closed chapters, article id
  ui/
    help-guide-list/             // chapters + layouts (cards | list)
    help-chapter/                // GenericDisclosure wrapper
    help-article/                // header, location strip, blocks, index
    help-block-*/                // one per block type if they grow
core/config/api.config.ts        // helpFeatures, helpFeature(slug)
```

`ui/` components receive data through `input()` and emit through `output()`; only the page injects
services. All signals are `readonly`.

### 6.2 State

- `query`, `filters`, `layout` (`ViewMode`), `closedChapters` (`Set<number>`) are signals in the page.
- `article` comes from `ActivatedRoute.queryParamMap`, as today.
- The list and the detail are `HttpGenericService.resource()` calls; no manual subscriptions.
- A search opens every chapter with matches without writing to `closedChapters`, so clearing the
  search restores what the person had.

### 6.3 Data port

`HelpSource` hides where guides come from. The page asks the port, never the HTTP service. The
local adapter keeps today's behaviour so the UI can ship and be reviewed before the endpoint exists.
The switch between adapters is a provider in `help.routes.ts`, decided by one constant, not by
scattered `if`s.

### 6.4 Kit components

| Need                    | Component                                                     | Notes                                                             |
| ----------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------- |
| Chapter                 | `GenericDisclosure`                                           | `title`, `count`, `[(open)]`                                      |
| Search                  | `GenericSearchField` in `app-list-filter-bar`                 | existing shared bar                                               |
| Chapter filter          | `GenericFilter`                                               | as in the current page                                            |
| Cards / list            | `GenericViewToggle`                                           | only `'cards' \| 'list'`                                          |
| Guide card              | `GenericCard`                                                 |                                                                   |
| Guide row               | `GenericDataList` or plain `ul`                               | decide in review; no hand-made table (`GenericTable` is for data) |
| Block 1                 | `GenericDataList` (`columns=2`)                               |                                                                   |
| Callouts                | `GenericCallout`                                              | `tone` info / warning / danger                                    |
| Error items             | `GenericDisclosure`                                           |                                                                   |
| Buttons and links       | `GenericButton`, `a[genericButton]`                           | never a `generic-button` inside an `a`                            |
| Loading / empty / error | `GenericSkeleton`, `GenericEmptyState`, `ErrorStateComponent` |                                                                   |

**Kit gap:** a third "index" layout does not exist in `GenericViewToggle`. v1 ships cards + list. If
the team wants the compact index, open an issue in `2026-P4-FE/2026-PIV-TPI-UI-KIT` (`npm run
ui-kit:issue`) and reference it as `ui-kit#N`; do not build a local toggle.

### 6.5 i18n and copy

- New UI copy goes under `helpCenter.*` in `es.json`, `en.json` and `pt.json`, English camelCase keys.
  `dictionaries.spec.ts` fails if a key is missing in one of them.
- The guides' own text comes from the manual and is in Spanish only. For `en`/`pt` sessions show a
  `GenericCallout` saying the guide is available in Spanish (open question Q3).
- Backend error texts are never shown; failures map to translated messages (`FORBIDDEN #12, #14`).

### 6.6 Errors

Requests carry `skipErrorToast()` and the page shows each failure itself: 403 → "no access to this
manual", 404 on a slug → "guide not found" with a link back, 5xx/network → `ErrorStateComponent`
with retry. Run `npm run check:error-toasts`.

## 7. Accessibility (WCAG 2.2 AA)

- Chapters are real disclosure widgets: keyboard operable, `aria-expanded` from the kit, visible focus.
- One `h1` per view; chapter titles and block titles are headings in order; the open guide moves
  focus to its `h1` (`tabindex="-1"`) like `help-center-page` does.
- The result count and the search outcome are announced (`aria-live="polite"`).
- Rows and cards have one focusable control; no heading or paragraph inside a `<button>`.
- Meaning never depends on color: the "irreversible" callout also has its title and icon.
- Usable at 200% zoom and 400 px; the sticky index disappears below 860 px.
- Run `/impeccable audit` on both views and fix its findings before marking the PR ready.

## 8. Tests (Vitest, `provideFakeI18n()`)

- `block-items.spec.ts`: splits numbered steps, definitions with `:` and errors; falls back to paragraphs; never returns markup.
- `help-source.manual.spec.ts`: maps the DTO to the view model; 403/404/5xx to the right failure.
- `help-center-page.component.spec.ts`: filter by chapter; accent-insensitive search; a search opens closed chapters and restores them; expand/collapse all; layout switch; `?article=` opens the guide and "back" clears it; empty, error and no-manual states.
- `help-article.component.spec.ts`: five blocks in order; location strip without route hides the button; danger callout on the irreversible case.
- `help-guides.spec.ts` keeps passing while the local adapter exists.
- `dictionaries.spec.ts` for the new keys.

## 9. Phases

1. **UI on the local adapter.** Page restructure, chapters, layouts, article view, states, i18n, tests. No backend dependency. Ships and can be reviewed.
2. **Contract.** Agree §5 with `llm-service` (slug, route, block items). Add `API.helpFeatures` / `API.helpFeature` and the manual adapter.
3. **Switch and migrate.** Turn the manual adapter on; compare chapter by chapter; remove the local texts of a chapter once the manual covers it (lower the i18n baseline with `npm run check:i18n:update`).
4. **Cleanup.** Update `HANDOFF.md`: the "help follows capabilities, not roles" rule becomes "the audience is decided by the backend"; delete the fallback when no guide depends on it.

Phase 1 is the PR of this branch. Phases 2 to 4 are separate PRs.

## 10. Definition of done

- `npm run verify` passes (lint, tokens, UI kit, i18n, commits); `npm run check:error-toasts` passes.
- No hand-made button, badge, card, modal or toggle; no hex/rgb or literal font values.
- Specs of §8 written; both themes and 400 px checked; screenshots in the PR.
- `docs/skills/accessibility/SKILL.md` Definition of Done satisfied.
- `HANDOFF.md` updated.

## 11. Open questions

| #   | Question                                                                         | Default if nobody answers                                  |
| --- | -------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Q1  | Who in `llm-service` owns the two read endpoints, and when?                      | Phase 1 only                                               |
| Q2  | Can the backend return a stable `slug`, a `route` and block items already split? | Front uses the number, a route table and `splitBlockItems` |
| Q3  | Will the manuals exist in `en` and `pt`?                                         | Spanish only, with a notice                                |
| Q4  | Do we ship the third "index" layout (needs a kit issue)?                         | No, cards + list                                           |
| Q5  | Do chapters start open or closed when a manual has many?                         | All open; revisit with real manuals                        |
| Q6  | Should every screen get a "help about this screen" button that opens its guide?  | Out of scope; needs the screen → guide map                 |

## 12. Git workflow

The branch name must match the pre-push hook (`feature|fix|bugfix|hotfix|release|backport/<name>`).
Commits are Conventional Commits in English and carry **no** `Co-Authored-By` or AI attribution
line (`AGENTS.md`). Never use `--no-verify`.

```bash
# 1. Start from an up-to-date develop
git fetch origin
git switch develop
git pull --ff-only origin develop

# 2. Create the branch
git switch -c feature/help-center-manual-sections

# 3. Commit only this document (the working tree may hold other changes)
git add docs/SPEC-help-center-manual-sections.md
git commit -m "docs(help): add SDD for the manual-driven help center"

# 4. Publish. The pre-push hook runs `npm run verify` and posts `local-verify`
git push -u origin feature/help-center-manual-sections

# 5. Open the PR as a Draft and complete .github/pull_request_template.md
gh pr create --draft --base develop \
  --title "docs(help): SDD for the manual-driven help center" \
  --body-file .github/pull_request_template.md
```

Edit the body to fill the checklist before marking the PR ready for review.
