# SDD — Help Center fed by the role manual (frontend)

> **Status:** IMPLEMENTED in `feature/help-center-manual-sections` → PR against `develop`. **Date:** 2026-11-12 (rev. 4).
> **Branch:** `feature/help-center-manual-sections` → PR against `develop` (Draft).
> **Reads first:** `AGENTS.md`, `docs/design/SKILL.md`, `docs/skills/accessibility/SKILL.md`,
> `docs/skills/ui-standardization/SKILL.md`, `src/app/features/help/HANDOFF.md`.
> **Backend counterpart:** SDD "Lectura estructurada de los manuales para el Centro de ayuda"
> (`15-sdd-lectura-estructurada-manuales-centro-de-ayuda.md`, to be filed in `tpi-llm` under
> `docs/03-capacidades-de-ia/rag-e-ingesta/`). That document owns the contract; §5 here mirrors it.
> **Screen routes:** SDD "Ruta de la pantalla de cada guía" (`16-sdd-rutas-de-pantalla-centro-de-ayuda.md`,
> same destination): the backend stores and returns `route` (option B). It needs a Flyway migration and
> a contract change that the backend team still has to approve; until then §6.4 describes the fallback.
> **Depends on:** PR #2359 (`feature/admin-manuales-ayuda`: help chat and manuals admin, open, not in
> `develop`) for the "ask the assistant" action only, and on the two backend endpoints for phase 2.
> **Kit version checked:** `@2026-p4-fe/ui` 0.17.0.

## 1. Context

The Help Center (`/help`, `src/app/features/help/`) shows guides written by hand: the registry is
`HELP_GUIDES` in `data-access/help-guides.ts` and the texts live in `helpCenter.guides.<id>` of
`src/assets/i18n/{es,en,pt}.json`. A person keeps each guide in sync with the product, in three
languages.

`llm-service` (repo `tpi-llm`, `develop`) already ingests one PDF manual per audience (`STUDENT`,
`PROFESSOR`, `GESTOR`, `ADMIN`) for the help chatbot and stores it structured: **group** (chapter),
**feature** (`12.3`) and five fixed **blocks** (`LOGICA`, `UBICACION`, `PROCEDIMIENTO`, `RESULTADO`,
`ERRORES`). The audience is resolved on the server from the help permissions
(`llm.help-{admin,gestor,professor,student}.read`); the front never sends a role.

**Idea:** the Help Center renders the manual of the person's audience, so the chatbot and the screen
say the same thing and one manual upload updates both.

## 2. Goals and non-goals

**Goals**

1. A list of guides grouped by chapter, with search and a chapter filter.
2. Collapsible chapters; two buttons expand or collapse all.
3. Two layouts for the guides: list (default) and cards.
4. An open guide with its purpose, where the screen is, the four content blocks, an in-page index,
   related guides and a way to ask the assistant.
5. The UI ships before the backend, behind one data port (§6.3).

**Non-goals**

- Changing the chatbot, `assistant-chat` or the manuals admin screen.
- Editing the manual from the front, or showing the original PDF.
- Semantic search in the search box.
- The roadmap feature.

## 3. Decisions

| #   | Decision                                                                                                                                                             | Source                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| D1  | Guides are read from the parsed manual, not built with the RAG.                                                                                                      | `tpi-llm` code         |
| D2  | The audience is resolved by the backend from the session.                                                                                                            | `HelpAudienceResolver` |
| D3  | Chapters are `GenericDisclosure`; all open by default; a search opens the chapters with matches even if the person closed them, and clearing it restores them.       | Mock                   |
| D4  | "Expand all" / "Collapse all" are `GenericButton variant="secondary" size="sm"`.                                                                                     | Mock                   |
| D5  | Default layout is **list**; cards through `GenericViewToggle`. The mock's third "index" layout is not built (the kit toggle has two modes).                          | Mock + kit             |
| D6  | Block order: how it works, step by step, what to expect, errors and limits. "Where to find it" is the location strip under the title, not a section.                 | Mock                   |
| D7  | Route `/help` and query parameter `?article=<id>` stay. For manual guides the id is the feature number (`12.3`).                                                     | Current page           |
| D8  | The hand-written guides stay as a fallback while the migration lasts.                                                                                                | Risk control           |
| D9  | The type badge of the mock ("Consulta", "Configuración", "Acción definitiva", "Referencia") and the chapter subtitle are **dropped**: the manual does not hold them. | Backend SDD §5         |
| D10 | The front never parses manual text. Blocks arrive split into items; the front only maps items to kit components.                                                     | Backend SDD §4         |

## 4. UX specification

The static mock of the design session (`centro-ayuda-mock.html`) is a reference for layout and
behaviour, not a source of code or of visual values. Attach screenshots of the real screen (both
themes, 1280 and 400 px) to the PR.

### 4.1 List view (`/help`)

- Header: `GenericPageHeader` with the title "Centro de ayuda" and the one-line description. Under
  it two `GenericBadge`: the audience ("Manual de administradores", from `manual.audience`) and the
  version ("Versión 3", from `manual.version`).
- Toolbar: `app-list-filter-bar` (`shared/ui/list-filter-bar`), which already follows the "Filters
  and search" standard: `GenericSearchField` first, then `GenericFilter` with one group (chapter).
  The mock's chip row is replaced by this filter, as the current page already does.
  - Search matches number, title, purpose and chapter title, folding accents (`normalizeHelpSearch`).
  - Result count with `aria-live="polite"`.
  - "Expand all" / "Collapse all" and `GenericViewToggle` on the right.
- Body: one `GenericDisclosure` per chapter: `title` = chapter title, `count` = guides shown,
  `titleVariant="heading"`, `[(open)]` derived from the page state (§6.2).
  - **List:** a plain `ul`; each row has the number, the title as an `a` that covers the row, the
    purpose and a chevron `GenericIcon`. One focusable control per row.
  - **Cards:** `GenericCard` with number, title link and purpose.
- Footer: `GenericCallout tone="info"` with the "Preguntale al asistente" `GenericButton`.
- States: loading (`GenericSkeleton`), no search result (`GenericEmptyState` with a "clear search"
  action), request failure (`ErrorStateComponent` with retry), no active manual
  (`GenericEmptyState`, no retry).

### 4.2 Open guide (`/help?article=12.3`)

- `GenericBackLink` "Volver al Centro de ayuda" with `[link]` (never `[href]`).
- Header: eyebrow "chapter · number", `h1` = feature title (`tabindex="-1"`, receives focus), lead
  "Para qué sirve" = `purpose`.
- **Location strip:** `location[]` as an ordered list of segments with a decorative separator
  (`aria-hidden`), and an `a[genericButton] variant="secondary" size="sm"` "Abrir pantalla" when
  the guide has a valid route (§6.4). It is not a `GenericBreadcrumb`: the segments are not links and
  must not be announced as navigation.
- Blocks, each a `section` with an `h2` taken from the block `label`:
  1. **Cómo funciona** (`LOGICA`): `GenericDataList [columns]="2" dense`. An item with `children`
     joins them into its value as a list below the text.
  2. **Paso a paso** (`PROCEDIMIENTO`): native `ol`. An item with `label` and `children` is a
     sub-heading (`h3`) followed by its own `ol`; `children` of a step are a nested `ul`.
  3. **Qué esperar** (`RESULTADO`): first item in `GenericCallout tone="info"` with its label as
     title; the rest as paragraphs.
  4. **Errores comunes, límites y reversibilidad** (`ERRORES`): the children of "Resolución de
     Errores Frecuentes" as one `GenericDisclosure density="compact"` each (title = message, body =
     what to do); "Límites de Capacidad" and "Reversibilidad" together in one `GenericCallout
tone="warning"`. No `danger` tone in v1: nothing in the contract says an action is
     irreversible (backend open question P2).
- Side: sticky `nav` "En esta guía" with in-page links to the blocks present (hidden under 860 px)
  and the "Preguntale al asistente" button.
- Footer: related guides (`references[]`) as `a[genericButton] variant="secondary" size="sm"`
  links to `?article=<number>`, and "Fuente: Manual de administradores, sección 12.3".
- A block that is missing from the response is not rendered and is left out of the index.

### 4.3 Responsive and themes

At 400 px everything stacks into one column; the index is hidden and the toolbar controls wrap
below the search. Colors, spacing and type come from `--tpi-*` tokens only.

## 5. Backend contract (mirror of the backend SDD §4)

Base `API_BASE/api/llm/v1/help`. Both requests are read-only and quiet (`skipErrorToast()`). The
server sends `snake_case`; the case interceptor delivers the shapes below.

| Method | Path                      | Returns             |
| ------ | ------------------------- | ------------------- |
| GET    | `/help/features`          | `HelpFeatureIndex`  |
| GET    | `/help/features/{number}` | `HelpFeatureDetail` |

```ts
interface HelpManualInfo {
  audience: 'STUDENT' | 'PROFESSOR' | 'GESTOR' | 'ADMIN';
  version: number;
  activatedAt: string;
}

interface HelpFeatureIndex {
  manual: HelpManualInfo | null; // null: no active manual, still a 200
  groups: ReadonlyArray<{
    number: number;
    title: string;
    features: ReadonlyArray<{ number: string; title: string; purpose: string }>;
  }>;
}

type HelpBlockType = 'LOGICA' | 'UBICACION' | 'PROCEDIMIENTO' | 'RESULTADO' | 'ERRORES';

interface HelpBlockItem {
  label: string | null;
  text: string;
  children: readonly string[];
}

interface HelpFeatureDetail {
  route: string | null; // app path relative to the organization; null when none is loaded
  number: string;
  title: string;
  purpose: string;
  group: { number: number; title: string };
  manual: HelpManualInfo;
  location: readonly string[];
  blocks: ReadonlyArray<{
    type: HelpBlockType;
    label: string;
    page: number;
    items: readonly HelpBlockItem[];
  }>;
  references: ReadonlyArray<{ number: string; title: string }>;
}
```

Errors: `400` malformed number, `401`, `403` no help permission, `404` unknown guide or no active
manual (detail only). All text is plain; it is rendered through interpolation, never `innerHTML`.

**Known limits accepted for v1:** the id is the number, so a reordered manual breaks old
`?article=` links (they land on "guide not found"); no type badge. The route comes from the server (`route`) once the backend ships it; until then from the local fallback table (§6.4).

## 6. Frontend design

### 6.1 Structure (same vertical slice)

```
features/help/
  data-access/
    help-manual.models.ts        // shapes of §5 + view models (HelpGuideSummary, HelpGuideView)
    help-manual.service.ts       // HttpGenericService.resource() over API.helpFeatures / helpFeature
    help-source.ts               // port + injection token
    help-source.local.ts         // adapter over HELP_GUIDES + i18n (fallback)
    help-source.manual.ts        // adapter over HelpManualService
    help-screen-routes.ts        // feature number → app route, per audience (§6.4)
  pages/help-center-page/        // container: query, filters, layout, chapters, article id
  ui/
    help-guide-list/             // chapters and both layouts
    help-article/                // header, location strip, index, related guides
    help-block/                  // one block: switches on type, maps items to kit components
core/config/api.config.ts        // helpFeatures, helpFeature(number)
```

`ui/` components use `input()` / `output()` only and inject nothing but `I18nPort`. Every signal,
input and output is `readonly`. No `NgModule`, no decorators for inputs, no constructor DI.

### 6.2 State (page)

- `query`, `filters` (`GenericFilterSelection`), `layout` (`ViewMode`, initial `'list'`),
  `closedChapters` (`ReadonlySet<number>`) are signals.
- `article` comes from `ActivatedRoute.queryParamMap` through `toSignal`, as today.
- A chapter is open when `query` is not empty or its number is not in `closedChapters`. Toggling
  while searching does not write to `closedChapters`.
- `layout` may be remembered in `localStorage` (a view preference, not a token); reads and writes
  are guarded.
- The index and the detail are resources; the detail request tracks `article()` and is skipped
  when it is null. No manual `subscribe` for GETs.

### 6.3 Data port

```ts
interface HelpSource {
  readonly index: Signal<HelpIndexState>; // loading | ready | empty | forbidden | failed
  guide(id: Signal<string | null>): Signal<HelpGuideState>; // + notFound
  reload(): void;
}
```

The page injects `HELP_SOURCE`, never the HTTP service. `help.routes.ts` provides one adapter,
chosen by a single constant. The local adapter maps today's guides to the same view model
(categories become chapters), so phase 1 ships with no backend.

### 6.4 "Open screen" route

The route is data of the backend (`HelpFeatureDetail.route`, SDD 16): the platform loads it per guide,
it survives manual uploads and goes back to `null` when the guide's title changes. The front never
trusts it blindly:

1. `route` is a path relative to the organization. Before using it as a `routerLink`, the front checks
   that it is a plain path of the app: starts with `/`, only `[A-Za-z0-9._~/-]`, no scheme, host, `//`
   or `..`, at most 200 characters. Anything else is treated as "no route". The router config is **not**
   walked: the app's screens are lazy children of `o/:slug`, which a config walk cannot see until they
   load. A stale path lands on the app's own `**` (not found) route instead.
2. With a valid route the path is scoped with `scopeOrganizationPath` and shown as "Abrir la pantalla".
3. With `route: null` or an invalid one the button is hidden.

`help-screen-routes.ts` stays only as a **fallback while the backend does not return `route`**: the
detail's `route ?? helpScreenRoute(audience, number)`. When the backend field is live in every
environment, the table and its spec are deleted. The check lives in one pure function (`resolveHelpScreenPath(route)`) with its own spec.

### 6.5 Kit components (0.17.0)

| Need                    | Component                                                     | Notes                                               |
| ----------------------- | ------------------------------------------------------------- | --------------------------------------------------- |
| Page header             | `GenericPageHeader`                                           |                                                     |
| Audience and version    | `GenericBadge`                                                |                                                     |
| Search and filter       | `app-list-filter-bar` (`GenericSearchField`, `GenericFilter`) | existing shared bar                                 |
| Chapter                 | `GenericDisclosure`                                           | `title`, `count`, `[(open)]`, `titleVariant`        |
| Layout switch           | `GenericViewToggle`                                           | `ViewMode` is `'cards' \| 'list'` only              |
| Guide card              | `GenericCard`                                                 |                                                     |
| Back                    | `GenericBackLink` with `[link]`                               |                                                     |
| Block 1                 | `GenericDataList`                                             | `columns`, `dense`                                  |
| Callouts                | `GenericCallout`                                              | `tone` info / warning; `titleLevel` to keep outline |
| Error entries           | `GenericDisclosure`                                           | `density="compact"`                                 |
| Buttons and links       | `GenericButton`, `a[genericButton]`                           | never a `generic-button` inside an `a`              |
| Loading / empty / error | `GenericSkeleton`, `GenericEmptyState`, `ErrorStateComponent` |                                                     |
| Icons                   | `GenericIcon`                                                 | decorative ones `aria-hidden`                       |

**Not in the kit, built with native elements and tokens** (no local component that imitates a kit
one): the numbered steps (`ol`; `GenericStepper` is a wizard and `GenericTimeline` a history, do
not use them), the in-page index (`nav` + `ol` of anchors), the location strip, the guide rows.
If review asks for any of these as a shared component, open an issue with `npm run ui-kit:issue`
and reference it as `ui-kit#N`; the same goes for a third "index" mode in `GenericViewToggle`.

### 6.6 i18n and copy

- UI copy under `helpCenter.*` in `es.json`, `en.json` and `pt.json`. Block headings come from
  i18n keyed by block `type`, not from the server `label`, so they are translated.
- Guide text comes from the manual, in Spanish. In `en` / `pt` sessions a `GenericCallout
tone="info"` says the guide is available in Spanish only.
- Backend error texts are never shown; each failure maps to a translated message.

### 6.7 Errors

`403` → "you have no access to this manual"; `404` on a guide → "guide not found" with the back
link; `5xx` / network → `ErrorStateComponent` with retry; `manual: null` → empty state. The
requests carry `skipErrorToast()`; run `npm run check:error-toasts`.

### 6.8 Ask the assistant

The button opens the help chat of PR #2359. Until that PR is in `develop`, the button is not
rendered (one `computed` on the presence of the help offer). Opening the chat "with this guide as
context" needs a backend change (backend open question P3); v1 opens it with the draft prefilled
with the guide title.

## 7. Accessibility (WCAG 2.2 AA)

- Chapters are the kit disclosure: keyboard operable, state exposed, visible focus.
- One `h1` per view; chapter and block titles are headings in order; opening a guide moves focus to
  its `h1`, and going back returns it to the row that opened it.
- Result count and search outcome announced with `aria-live="polite"`.
- One focusable control per row or card; no heading or paragraph inside a `button`.
- Meaning never depends on color: callouts carry a title and an icon.
- In-page index links move focus to the section; smooth scroll only without
  `prefers-reduced-motion: reduce`.
- Usable at 200% zoom and at 400 px.
- Run `/impeccable audit` on both views before marking the PR ready.

## 8. Tests (Vitest, `provideFakeI18n()`)

- `help-source.manual.spec.ts`: DTO → view model; `manual: null` → empty; 403 / 404 / 5xx → the
  right state; the detail is not requested without an article.
- `help-source.local.spec.ts`: today's guides map to chapters; capability filtering is kept.
- `help-center-page.component.spec.ts`: chapter filter; accent-insensitive search; a search opens
  closed chapters and clearing restores them; expand / collapse all; layout switch; `?article=`
  opens the guide and back clears it; every state of §4.1.
- `help-block.component.spec.ts`: each block type with labels, children and sub-headings; a block
  with no items renders nothing; text with `<` is shown as text.
- `help-article.component.spec.ts`: missing blocks are left out of the body and the index; no
  route hides "open screen"; references link to `?article=`.
- `resolve-help-screen-path.spec.ts`: accepts a plain path; rejects `http://x`, `//x`, `javascript:x`, `..`,
  spaces and a query string; `null` stays `null`.
- `help-screen-routes.spec.ts` (fallback table, removed with it): every path exists in the router.
- `help-guides.spec.ts` and `dictionaries.spec.ts` keep passing.

## 9. Phases

1. **UI on the local adapter** (this branch): page restructure, chapters, layouts, article view,
   states, i18n, tests. No backend dependency.
2. **Manual adapter**: `API.helpFeatures` / `API.helpFeature`, service, adapter, `proxy.conf`
   check; a mock server (`mock-server/`) with the shapes of §5 until the endpoints are deployed.
3. **Switch and migrate**: turn the manual adapter on per audience; compare chapter by chapter;
   delete the local texts the manual covers (`npm run check:i18n:update`).
   _Status (2026-11-22)_: the switch is on for every audience at once (`helpFromManual: true` in
   `environment.ts` and `environment.production.ts`), because the front has a single switch and
   the endpoints are already in `llm-service` (`HelpFeatureController`). An audience with no active
   manual sees the "no manual yet" state, not the local guides; turning the switch off brings
   them back. The chapter comparison and the deletion of the local texts are still pending.
4. **Cleanup**: delete `help-screen-routes.ts` once the backend returns `route` everywhere; update `HANDOFF.md` ("help follows capabilities" becomes "the backend decides the
   audience"); delete the fallback when nothing depends on it.

## 10. Definition of done

- `npm run verify` passes; `npm run test` passes for the specs of §8.
- No hand-made button, badge, card, modal, toggle or callout; no hex / rgb or literal font values;
  no Tailwind-style classes.
- Both themes and 400 px checked; screenshots in the PR.
- `docs/skills/accessibility/SKILL.md` Definition of Done satisfied.
- `HANDOFF.md` updated.

## 11. Open questions

| #   | Question                                                         | Default if nobody answers                                   |
| --- | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| Q1  | Who in `llm-service` implements the two endpoints, and when?     | Phase 1 only                                                |
| Q2  | Is a stable `slug` worth a backend migration?                    | No; the number is the id                                    |
| Q3  | Will the manuals exist in `en` and `pt`?                         | Spanish only, with a notice                                 |
| Q4  | Do we want the type badge back (needs the manual to carry it)?   | No badge                                                    |
| Q5  | Third "index" layout (needs a kit issue)?                        | No, list + cards                                            |
| Q6  | Who loads the routes in the backend after each manual upload?    | The person who uploads the manual, from the manuals console |
| Q7  | Do chapters start open or closed when a manual has many?         | All open; revisit with real manuals                         |
| Q8  | Does the manuals console (PR #2359) get a screen to edit routes? | Yes, own PR after SDD 16 is approved                        |

## 12. Git workflow

Branch name must match the pre-push hook. Commits are Conventional Commits in English with **no**
`Co-Authored-By` or AI attribution line (`AGENTS.md`). Never use `--no-verify`.

```bash
git add docs/SPEC-help-center-manual-sections.md
git commit -m "docs(help): align the help center SDD with the backend contract"
git push   # pre-push runs `npm run verify` and posts `local-verify`
```
