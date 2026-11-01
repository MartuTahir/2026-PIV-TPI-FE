# Help center content handoff

This is a working help center with starter guides, not a complete documentation catalogue. The
next agent should replace or expand the content with instructions verified against the current
product screens and the permissions required by each task. Keep the existing sidebar and routes
unless a new request explicitly changes them.

## Where content lives

- `data-access/help-guides.ts`: `HELP_GUIDES` is the catalogue and its order controls the order of
  categories and tasks. Each entry has a stable `id`, a `category`, required `capabilities`, and a
  `preview` kind. Existing article links contain the ID, so keep IDs stable when editing copy.
- `src/assets/i18n/{es,en,pt}.json`: each dictionary has a `helpCenter.categories` object and a
  `helpCenter.guides` object. Spanish is Rioplatense voseo. Add the same keys in all three languages;
  the app supports Portuguese as well as Spanish and English.
- `pages/help-center-page/help-center-page.component.ts` and `.html`: render the catalogue,
  category filters, search and article. Search indexes the translated title, goal, tip, all step
  titles and bodies, and the category title. A direct article link is
  `/o/<organization-slug>/help?article=<guide-id>` (or `/help?article=<guide-id>` in the legacy
  namespace).
- `ui/help-preview/help-preview.component.{ts,html,css}`: example views. They are rendered inside
  `inert` and `aria-hidden`, with a translated caption and fictional data. Reuse presentational
  components from the actual feature and `@2026-p4-fe/ui`; do not mount page containers, fetch real
  data, or expose actions from an example. The text of the steps must explain the important content
  independently, since assistive technology does not read the decorative preview.
- `data-access/help-guides.spec.ts`: availability, search normalization and dictionary coverage.
  `src/app/core/layout/sidebar/sidebar.component.spec.ts` covers the scoped navigation entry.

## Add a guide

1. Verify the actual flow in its feature and the route guards. Decide which existing capabilities
   from `src/app/core/services/permissions.service.ts` the person needs. Each catalogue entry uses
   **all-of** semantics (`every`): every capability listed must pass `PermissionsService.can()`.
   This follows the existing permission snapshot and role fallback; do not branch on role names or
   treat visibility as backend authorization. Resource-specific access may still vary per course.
2. Add an entry to `HELP_GUIDES`, for example:

   ```ts
   {
     id: 'example-task',
     category: 'courses',
     capabilities: ['listOwnCohorts'],
     preview: 'course',
   },
   ```

3. Add `helpCenter.guides.example-task` in **each** of `es.json`, `en.json`, and `pt.json` with
   this exact shape. The page currently renders exactly three steps and puts the example on step 1
   (the second step); change `steps` in the page and its tests deliberately if the product needs a
   different structure, rather than adding keys that are never shown.

   ```json
   {
     "title": "How to perform the task",
     "goal": "the result the person will achieve.",
     "tip": "A useful limitation or next action.",
     "steps": {
       "0": { "title": "Open the screen", "body": "Describe the first action." },
       "1": { "title": "Complete the task", "body": "Describe what to do." },
       "2": { "title": "Finish", "body": "Explain how to confirm the result." }
     }
   }
   ```

4. For a new category, add its ID to the `HelpGuide.category` union and add matching
   `helpCenter.categories.<id>.title` and `.description` keys to all three dictionaries. A category
   appears only when at least one of its guides is available to the current account.
5. Reuse an appropriate `preview` kind. To add one, extend `HelpGuide.preview`, add a matching
   `@case` in the preview HTML, import the presentational component and provide fictional data in
   the preview TypeScript. Translate any new labels in all dictionaries. Example views render only
   on the second step. Components that inject services, open overlays, write to the clipboard or
   fetch data need careful review; `inert` blocks user input but does not prevent initialization
   effects or network requests.
6. Extend the permission tests for the new capability combination, and verify the guide is absent
   when a required capability is missing. The dictionary test checks that every registered guide has
   all three steps and that the help keys match across languages. Check real labels and behavior in
   the feature before publishing a guide; do not invent product behavior or article counts.

## Validate

Follow `AGENTS.md` and `docs/design/SKILL.md` for UI changes. Before **each** test or verify command,
check `free -m`: frontend requires at least 3 GB of available RAM. Run each test or verify inside a
user systemd scope limited to 8 GB RAM, 2 GB swap and 2 CPUs; stop and report if `systemd-run` is
unavailable. For example:

```sh
free -m
systemd-run --user --scope -p MemoryMax=8G -p MemorySwapMax=2G -p CPUQuota=200% -- \
  npx vitest run src/app/features/help/data-access/help-guides.spec.ts --maxWorkers=1
free -m
systemd-run --user --scope -p MemoryMax=8G -p MemorySwapMax=2G -p CPUQuota=200% -- \
  npm test -- --include 'src/app/core/layout/sidebar/sidebar.component.spec.ts'
free -m
systemd-run --user --scope -p MemoryMax=8G -p MemorySwapMax=2G -p CPUQuota=200% -- \
  npm run verify
```

The Angular runner is required for component specs; invoking the sidebar spec directly with
`vitest run` does not initialize Angular's TestBed. `npm run verify` is static verification and
checks lint, formatting, UI-kit usage, tokens, i18n literals and commits. Do not run `ng build`.

Run a browser check with representative accounts, including a person without the capability:
search, category filtering, direct links, switching language, keyboard navigation, inert example
controls and narrow-screen reflow. The existing global dictionary spec had a pre-existing mismatch:
Portuguese contained ten unrelated keys absent from Spanish at the time this handoff was written.
Recheck the current baseline if it fails; the help-specific spec separately checks the new keys.
