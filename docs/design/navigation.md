# Navigation: breadcrumb, tabs and back links

How a screen tells the user where they are and how to get out of it. Applies to every feature; checked in part by `npm run lint:all` (`scripts/check-back-links.mjs`).

## One job each

| Element                  | Job                                                             | Where it comes from                             |
| ------------------------ | --------------------------------------------------------------- | ----------------------------------------------- |
| **Breadcrumb** (top bar) | Where am I, and go up the hierarchy. Always present.            | `BreadcrumbService` (`core/layout/breadcrumb/`) |
| **Page header**          | Where am I, back link, title (`h1`) and actions in one header.  | `<app-page>` (`core/layout/page/`)              |
| **Tabs**                 | Move between siblings of one section. Hidden on detail screens. | `<app-route-tabs>` / `generic-tabs`             |

## When a back link exists

Classify every back link before adding or keeping it:

- **P, the parent.** The destination is the parent in the hierarchy. Handled **automatically** by `<app-page>` using the parent crumb (`BreadcrumbService.parent()`).
- **S, state or origin.** The destination needs something the breadcrumb link drops: a tab (`?tab=`), filters, or "where I came from". Pass `[backLink]` and `[backQueryParams]` to `<app-page>`.
- **F, leave a flow.** Cancel a form, leave an exercise, previous step of a wizard. **Keep it**, worded as the action ("Cancelar", "Salir", the step name), not as "Volver".

## How to write the ones that stay

Every screen starts with `<app-page>` (`core/layout/page/`). Its header is one band on the surface, under the top bar: the back link (when there is one), the `h1` with its help (`[help]`, beside the title) and actions (`[actions]`, on the right), then the layout's tabs (when there are any). While the page scrolls the back link and the tabs stay in view; the title row scrolls away (WCAG 1.4.10: pinned only when viewport height > 40rem). Only the title shows in the title row: what the screen is about goes in its "i" (`[help]`, or `subtitle`, which `<app-page>` turns into an "i" when the screen brings none), so the header keeps one height across tabs. Controls that work on the content shown, such as a search or an export, stay with that content in a toolbar above it, not in the header. The screen's main action ("+ Crear parámetro", "+ Agregar proveedor", "Nuevo usuario") always goes in `[actions]`, even when a child component owns its logic: the child exposes the method and the disabled state, and the page draws the button. Actions of one section of the screen, form submits and an empty state's first action stay with their content.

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

Pass `backLink` (+ `backQueryParams`) only when the way back needs state the crumb drops (class S: a tab, filters, origin). The destination name still comes from the parent crumb, so `backLabel` is only needed when the destination is not the parent.

`<app-back-link>` (`shared/ui/back-link`) is used exclusively inside `<app-page>`: do not use `<app-back-link>` directly in screens (`scripts/check-back-links.mjs` enforces this). Do not write a back link by hand (a button, `generic-back-link`, or an arrow drawn in SVG): `scripts/check-back-links.mjs` rejects the kit `<generic-back-link>` and hand-drawn arrows.

Tabs that change the URL use `<app-route-tabs>` (`core/layout/route-tabs/`). It renders `<generic-nav-tabs>` with in-app `routerLink` tabs and renders nothing when there are fewer than two tabs. Detail screens have no tabs: they have the back link.

A layout whose sections are tabs (the Backoffice shell) does not draw them itself: it provides `PAGE_TABS` (`core/layout/page/page-tabs.ts`) and the routed screen's `<app-page>` draws them under the title, left-aligned. On those screens the `h1` names the **group** ("Configuración") and the active tab names the screen ("Parámetros de cursos"), so nothing is said twice, and there is no back link: the tabs are the way across, the breadcrumb the way up. The screen's own `title` still shows where it has no tabs (its detail views, tests).

Leaving a flow (cancel, exit, previous step) is **not** a back link: it is an action button, worded as the action ("Cancelar", "Salir", the step name).

## How to give a screen its breadcrumb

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
