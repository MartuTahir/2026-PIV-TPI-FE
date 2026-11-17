# Course chest settings

Teachers can configure the reward, time between attempts and whether students see the countdown. The existing course ownership and capability checks still apply.

## Durations and compatibility

Each duration has an **Hours** field and a **Minutes** remainder from 0 to 59. For example, 0 hours and 30 minutes is valid. The combined cooldown must be at least one minute. A limited availability window must also be positive; turning its switch off sends `expirationHours: null` and `expirationMinutes: 0`.

Hours retain the existing API integer range: the form does not cap cooldown at 168 hours or availability at 72 hours. Only the minute remainder is bounded to 0–59; it is not a maximum total duration.

The API uses snake_case through the shared case-conversion interceptor:

| Form / domain field | Wire field           | Compatibility default  |
| ------------------- | -------------------- | ---------------------- |
| `cooldownHours`     | `cooldown_hours`     | Existing saved hours   |
| `cooldownMinutes`   | `cooldown_minutes`   | `0`                    |
| `expirationHours`   | `expiration_hours`   | `null` means unlimited |
| `expirationMinutes` | `expiration_minutes` | `0`                    |
| `showCountdown`     | `show_countdown`     | `true` when omitted    |

Deploy the matching Roadmap backend and its additive V111 migration before enabling this frontend. The UI preserves the configured `jitterPercent`; individual waits still vary according to the server's existing calculation.

## Student presentation

When `showCountdown` is false, the island HUD says the chest is recharging and invites the student to return later. It does not display a duration. Availability and the refresh timer still use the server's status: hiding the countdown does not let a student open a chest early. Older status responses without this preference retain the visible countdown.

## Layout and accessibility

The form uses two columns above 640 CSS pixels and one column below that width. The optional explanation is a `GenericDisclosure`; required controls and Save remain visible. Controls and tokens come from `@2026-p4-fe/ui`; all copy is translated in Spanish, English and Portuguese.

An isolated browser fixture with the actual component and UI kit was checked at 1366 × 768 and 1280 × 720 with limited availability enabled: no vertical overflow. At 390 × 844 and 320 × 568 it reflows without horizontal overflow. Narrow screens and enlarged text retain accessible vertical scrolling instead of clipping controls. These measurements cover the component fixture, not the complete authenticated app shell.

- [Desktop evidence](screenshots/chest-settings-desktop.png)
- [Mobile evidence](screenshots/chest-settings-mobile.png)

## Regression coverage

- `course-chest-settings.component.spec.ts`: legacy defaults, zero-duration rejection, sub-hour save, minute-only availability load without phantom changes, disabling expiration, server resynchronization and failures.
- `http-chest-game.adapter.spec.ts`: snake_case conversion, explicit false countdown preference, and the legacy visible default.
- Existing roadmap suites cover the chest game, board sizing, world HUD and course editor.

Run `ng test --no-watch --include '**/features/roadmap/**/*.spec.ts'`, `npm run verify` and `npm run ui:review:pr`. The production build runs in CI; do not run `ng build` locally.

## Cross-service inventory

No new Kafka events or outgoing backend calls are introduced. The existing gateway routes for chest configuration and student status carry the additional fields. No permission catalogue, roles, scopes or organization ownership rules change.

### Two different periods

**Wait after playing** starts when an attempt ends and determines when the next chest appears. **Expire unopened chests** optionally limits how long an available chest waits to be opened. For example, a one-hour wait and a two-hour availability window means the chest appears after about one hour, stays available for two hours and, if unopened, enters another waiting period. The first-ever attempt remains immediately available under the existing backend rules.
