# Course goals and streak settings

The course settings editor separates daily goals, daily streaks and challenge streaks into
three UI-kit tabs. Each tab groups its threshold, rewards and optional XP boosts, and shows a
student-facing explanation derived from the current draft. Disabled and invalid settings have
their own preview states. Text is available in Spanish, English and Portuguese.

## Contract and persistence

The editor remains presentational: its inputs, outputs, full settings payload, numeric limits,
platform time zone and deferred application of changes are preserved. Saving remains owned by
the course settings container. Switching tabs does not save data or discard another group's draft.
Submitting invalid settings opens the first affected tab and focuses its first invalid control;
server validation follows the same path. Existing contextual help definitions are preserved.

## Verification

- Targeted editor and `course-streaks.view` suites: 42 tests passed.
- `npm run ui:review:pr -- --json`: no findings, inactive rules or regressions.
- Keyboard: Left Arrow moved from challenge streaks to daily streaks and selected its panel.
- Tab labels expose active/inactive text; tab and panel ARIA identifiers are covered by tests.
- Preview, invalid-field focus and unsaved-change behavior are covered by the component suite.
- Desktop capture: [challenge streak settings](desktop.png).
- Mobile inspection uses an emulated 390 CSS-pixel viewport in Orca, not a physical device.

## Design audit

Impeccable audit reviewed accessibility, performance, theming, responsive layout and implementation
integrity. The editor composes `GenericTabs`, `GenericInput`, `GenericSwitch`, `GenericSelect`,
`GenericCard`, `GenericBadge`, `GenericIcon` and the existing confirmation modal. Colors, typography,
spacing and motion use kit tokens; reduced motion disables the opacity transition.

The mobile pass found intrinsic tab width expanding the editor's grid. An explicit
`minmax(0, 1fr)` grid track constrains the form to its available width. No generic component was
duplicated and no backend contract was changed.

Nielsen severity scores (0 = no observed issue, 4 = task blocked): status visibility 0;
real-world language 1; control and freedom 0; consistency 0; error prevention 0;
recognition 0; efficiency 0; minimalism 0; error recovery 0; help 0.
The minor language finding is plural wording with a threshold of one, such as "1 días";
it does not affect the saved value or rule.

Screen-reader operation, measured theme contrast and a physical-device touch pass remain manual
review items. The PR stays a draft while CI and those release checks are pending.
