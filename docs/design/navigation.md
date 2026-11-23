# Navigation: destinations, breadcrumb, tabs and back links

How a screen tells the user where they are and how to get out of it. Applies to every feature; checked in part by `npm run lint:all` (`scripts/check-back-links.mjs`).

## One job each

| Element         | Job                                                                     | Where it comes from                              |
| --------------- | ----------------------------------------------------------------------- | ------------------------------------------------ |
| **Rail**        | Move between the sections of a role that has many. Admin and manager.   | `NAVIGATION_BY_ROLE` (`core/layout/navigation/`) |
| **Breadcrumb**  | Where am I, and go up the hierarchy. On its own line under the top bar. | `BreadcrumbService` (`core/layout/breadcrumb/`)  |
| **Page header** | Where am I, back link, title and actions in one header.                 | `<app-page>` (`core/layout/page/`)               |
| **Tabs**        | Move between siblings of one section. Hidden on detail screens.         | `<generic-nav-tabs>` / `generic-tabs`            |

## Where each destination lives

What belongs to one course lives inside that course, not in the global navigation.

| Role                  | Global navigation           | Course tabs                                                                                   | Course menu ("Administrar curso")                     |
| --------------------- | --------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| **Student**           | No rail: home and courses   | General, Mi progreso, Ranking, Mercado, Inventario, Comunidad                                 | None                                                  |
| **Professor**         | No rail: home and courses   | General, Resumen, Participantes, Asistencias, Calificaciones, Ranking, Comunidad, Mercado, IA | Configuración, Grupos, Parámetros, Banco de preguntas |
| **Admin and manager** | Rail with Backoffice groups | The professor's, minus the tabs their permission pack does not grant                          | Same, plus Asignar profesores for the manager         |

- **Inventario** is its own course tab, separate from Mercado, and holds the wallet, the equipment and the movements.
- **Mi progreso** groups the student's attempts, attendance and wellbeing.
- The rail hides by itself once a role has only the home and the courses, so moving a destination into the course is what removes it.
- The submissions to review have no tab: they open from Calificaciones. The old `integrity` URL redirects to them.
- The permission pack is the organization's: `hiddenTabs` in `cohort-layout-page` removes the tabs it does not grant, so no tab opens on a 403.

This is the target. The Ranking and Inventario tabs, Mi progreso and the removal of the rail land with #2011; until then `develop` keeps the previous place. The PR that moves a destination also redirects its old URLs.

## When a back link exists

Classify every back link before adding or keeping it:

- **P, the parent.** The destination is the parent in the hierarchy. Handled **automatically** by `<app-page>` using the parent crumb (`BreadcrumbService.parent()`).
- **S, state or origin.** The destination needs something the breadcrumb link drops: a tab (`?tab=`), filters, or "where I came from". Pass `[backLink]` and `[backQueryParams]` to `<app-page>`.
- **F, leave a flow.** Cancel a form, leave an exercise, previous step of a wizard. **Keep it**, worded as the action ("Cancelar", "Salir", the step name), not as "Volver".

## How to write the ones that stay

Use `<app-page>` (`core/layout/page/`) where a screen needs a way back: detail and inner screens, in any area. It gives the back link, the `h1`, optional subtitle and actions in one header that stays in view under the top bar while the page scrolls (WCAG 1.4.10: sticky only when viewport height > 40rem).

It is optional on a section's main screens, which the rail, the tabs and the breadcrumb already cover: do not migrate a screen only to adopt it.

Exception: a screen drawn inside the course layout (the community under `/courses/:id/community/...`) does not own the `h1`: the course header does. Its `<app-page>` takes `[titleLevel]="2"`, so the page title is an `h2` and the screen has exactly one `h1`. Any other screen keeps the default `h1`.

The back link is **automatic**: with no `backLink` input it goes to the parent crumb (`BreadcrumbService.parent()`), naming its destination (`‹ Funcionalidades`). Its accessible name is `Volver a {name}` (`common.actions.backTo`). A section home (no parent crumb) shows no back link.

```html
<!-- Automatic back to parent crumb -->
<app-page [title]="'features.userList.title' | t">
  <div actions><generic-button>{{ 'common.actions.create' | t }}</generic-button></div>
  <!-- page content -->
</app-page>

<!-- Keeping a tab, filters or custom origin: pass backLink and backQueryParams -->
<app-page
  [title]="'admin.aiConsumption.domains.title' | t"
  [backLink]="['/admin/ai-consumption']"
  [backQueryParams]="{ period: '7d' }"
>
  <!-- page content -->
</app-page>
```

A help button (`app-help-hint`) that explains the screen goes beside the title: mark it `titleAside` inside `<app-page>`.

Pass `backLink` (+ `backQueryParams`) only when the way back needs state the crumb drops (class S: a tab, filters, origin). The destination name still comes from the parent crumb, so `backLabel` is only needed when the destination is not the parent.

`<app-back-link>` (`shared/ui/back-link`) is used exclusively inside `<app-page>`: do not use `<app-back-link>` directly in screens (`scripts/check-back-links.mjs` enforces this). Do not write a back link by hand (a button, `generic-back-link`, or an arrow drawn in SVG): `scripts/check-back-links.mjs` rejects the kit `<generic-back-link>` and hand-drawn arrows.

Tabs that change the URL use the kit `<generic-nav-tabs>` with `link` (and `queryParams`) on each item: it renders in-app `routerLink` tabs and marks the tab of the current URL (the longest match wins, so a parent tab never shadows its children). Pass `activeId` only when the current tab is not the URL match. Draw it only with two tabs or more: wrap it in `@if (tabs().length > 1)`. Detail screens have no tabs: they have the back link.

Leaving a flow (cancel, exit, previous step) is **not** a back link: it is an action button, worded as the action ("Cancelar", "Salir", the step name).

## How to give a screen its breadcrumb

### Challenge entry screens

Challenge screens use `NavigationHistoryService` for the actual screen that opened them.
The service captures the outgoing URL, label and breadcrumb trail at `NavigationStart`,
and records the entry only after successful navigation. This prevents an editor's
new title from becoming the label of the course URL it was opened from.

The challenge's immediate parent crumb and back arrow honor an explicit, validated
same-organization `returnUrl` first (preserving its query and section fragment),
falling back to `NavigationHistoryService` when no `returnUrl` is carried.
Nested challenge screens unwind the stack to any revisited location instead of
bouncing between editors, navigating up from a cold-loaded child to an ancestor
does not push the child onto the stack, transient `replaceUrl` redirects are not
pushed, and breadcrumbs collapse repeated locations on both warm and cold loads
so they always represent location rather than a navigation log. Course-level
sections (such as `question-bank`, `settings`, `groups`, and `grades/appeals`)
always show their location hierarchy and return to their logical parent rather
than to a previously visited sibling tab. Course crumbs always link to
`/courses/:cohortId/general` (preserving `#section-...` when `returnUrl` is that
page), and any crumb or back link targeting a different `returnUrl` names that
actual destination. Shared `<app-back-link>` targets are scoped to the active
`/o/:slug` organization prefix. Query-only changes do not create another screen;
cancelled navigation does not change the stack, and changing organization or language clears it.

This applies to challenge creation, editing, tracking, theory and practical content,
attempt reviews, and question-bank sub-screens / manual correction screens. Shared
back links and the review pages' own arrows consume the same origin. Internal wizard
steps, undo actions, and confirmations for unsaved work keep their own behavior.

On a direct link or browser reload there is no in-memory entry screen: keep the
existing explicit return context or parent route as the fallback. A crumb whose
URL is the current challenge page is never treated as its own parent.

The service builds the trail from the section of the shell menu that owns the URL, then every route of the active branch that has a `title`, then the crumbs a page binds.

1. **Give the route a `title`**: `title: () => inject(I18nPort).t('feature.screen.title')`. It is resolved on each navigation, so it follows the language.
2. **Nest routes so each level adds its crumb.** A parent with `children` and a `title` adds its crumb; children with `path: ''` inherit the parent params. A route titled like the previous crumb is not repeated, so a list and its group can share a title.
3. **A group with no URL of its own** (`path: ''`) sets `data: { breadcrumbPath: '/where/its/crumb/goes' }`, because its own URL is not the screen it stands for. Examples: `theoretical-challenges.routes.ts` (bank, generator, quizzes), `profile.routes.ts`, `ia-governance.routes.ts`.
4. **A name that comes from loaded data** (a course, a section, a source) is added by the page with `inject(BreadcrumbService).bindPageCrumbs(() => [...], 'before' | 'after')`. See `cohort-layout-page`, `course-market-header`, `ingestion-monitor-page`.
5. **A detail with its own URL beats a signal inside the page.** If opening a card shows a different view, give that view a route (`ingestion/:team`): the breadcrumb is then the way back and the browser Back button works.

Each feature tests its routes so a screen without a breadcrumb fails: `admin.routes.spec.ts`, `courses.routes.spec.ts`, `challenges.routes.spec.ts`.

## Cases that stay today

| Screen                                                                        | Back link                                                | Class |
| ----------------------------------------------------------------------------- | -------------------------------------------------------- | ----- |
| Calibration: presets, rubric packs, rubric editor, golden-set editor          | to the Calibration tab it was opened from                | S     |
| Calibration: run detail                                                       | to the history                                           | S     |
| Theoretical attempt review                                                    | to the attempt                                           | S     |
| Practical attempt review, evidence panel                                      | to my attempts / the student breakdown, with its context | S     |
| Roadmap course editor                                                         | to the course, which is not in its trail                 | S     |
| Submission tracking, AI consumption domain, active sessions, wallet movements | to a page that keeps context in the query                | S     |
| Challenge create / edit                                                       | "Cancelar"                                               | F     |
| Offer form, quiz composer                                                     | previous step                                            | F     |
| Theoretical attempt, practical launch                                         | exit to the roadmap                                      | F     |
| Map not found, access denied, forbidden                                       | the action of an error or empty state                    | F     |
| Auth screens                                                                  | back to login (no top bar)                               | F     |
