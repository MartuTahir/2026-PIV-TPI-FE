# Navigation: breadcrumb, tabs and back links

How a screen tells the user where they are and how to get out of it. Applies to every feature; checked in part by `npm run lint:all` (`scripts/check-back-links.mjs`).

## One job each

| Element                  | Job                                                                                                    | Where it comes from                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| **Breadcrumb** (top bar) | Where am I, and go up the hierarchy. Always present.                                                   | `BreadcrumbService` (`core/layout/breadcrumb/`)     |
| **Tabs**                 | Move between siblings of one section. Hidden on a screen that hangs from a section (a record, a form). | `generic-nav-tabs` / `generic-tabs`                 |
| **Back link**            | Return to where the user came from, with its context. Only when the breadcrumb cannot.                 | `generic-back-link` or a quiet `genericButton` link |

## When a back link exists

Classify every back link before adding or keeping it:

- **P, the parent.** The destination is the parent in the hierarchy. **Remove it**: the breadcrumb already goes there. Complete the breadcrumb first, or the screen is left with no way up.
- **S, state or origin.** The destination needs something the breadcrumb link drops: a tab (`?tab=`), filters, or "where I came from". **Keep it**, as an in-app link.
- **F, leave a flow.** Cancel a form, leave an exercise, previous step of a wizard. **Keep it**, worded as the action ("Cancelar", "Salir", the step name), not as "Volver".

## How to write the ones that stay

One component draws every back link, so they look the same and sit in the same place: `<app-back-link>` (`shared/ui/back-link`). A quiet button with the kit arrow, at the start of the page, **before the title**.

```html
<app-back-link [to]="backHref()" [label]="'some.back' | t" />

<!-- keeping a tab or filters: pass the query, or a ready UrlTree as `to` -->
<app-back-link
  [to]="['/courses', id, 'settings', 'calibration']"
  [queryParams]="{ tab: 'rubric' }"
  [label]="..."
/>
```

Do not write a back link by hand (a button, `generic-back-link`, or an arrow drawn in SVG): `scripts/check-back-links.mjs` rejects the kit `<generic-back-link>` and hand-drawn arrows. The kit one takes no `queryParams`, and `[href]` on it is a native link that reloads the whole app. When the kit accepts the query, `<app-back-link>` becomes a thin wrapper of it.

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
