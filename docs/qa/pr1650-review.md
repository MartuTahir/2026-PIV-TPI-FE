# Audit diff review — PR #1650

## Scope and corrections

The change presents stored audit fields and known codes with translated labels. Stored payloads,
HTTP contracts and exports remain the source of the original data.

- **P1 — Prototype names could break the detail.** Record-based registries inherited names such
  as `constructor` and `toString`; a field with either name could call `.find()` on a function.
  Read-only `Map` registries now distinguish declared codes from unknown audit data. Regression
  tests also cover inherited-looking status codes and reasons.
- **P2 — Formatting could hide the difference.** Numeric and string validation limits could both
  read `Minimum: 3`, despite the changed badge. When readable labels collide for different stored
  values, the comparison keeps the original representations. This also covers a known status
  code whose label matches a literal stored value.
- **P2 — Technical names needed keyboard access.** Native `title` attributes were replaced with
  the installed `GenericTooltip`. Translated field names are focusable with a visible token-based
  outline; the tooltip describes the focused name and Escape dismisses it without closing the
  drawer. Unknown field names remain directly visible.

## Validation

- All **302 tests in the 17 audit-slice spec files passed**. Coverage includes the wire-to-page
  integration, prototype-name fallbacks, type distinctions, runtime ES/EN translation, focus,
  `aria-describedby`, and Escape cleanup.
- Chromium exercised `/admin/audit` using intercepted synthetic API responses. No real backend
  data was changed. Four cases passed: ES/EN at 1360 px in light/sober appearance, and ES/EN at
  320 px in dark/arcade appearance.
- Narrow layouts were tested with emulated Chromium viewports. Physical devices, touch gestures
  and a screen-reader pass were not exercised.
- In every browser case, Tab reached the technical-name trigger, the stored `param_key` appeared,
  Escape closed the tooltip while leaving the drawer open, and the two rule types stayed visibly
  different. There were no runtime JavaScript errors or unmatched mock API requests.
- Axe reported **zero violations in `app-audit-diff`** for the WCAG A/AA tags checked, in all four
  cases. This is scoped automated evidence, not a screen-reader or whole-application certification.
- Visual inspection confirmed readable text, visible focus, and no clipping or horizontal overflow
  inside the changed component at the tested widths. CSS reuses UI-kit tokens; no new base control,
  HTTP request, animation, dependency or protected configuration was introduced.

### Existing shell limitation outside this diff

At 320 px, the shared navbar already made the document wider before the drawer opened: 503 px in
Spanish and 468 px in English. These widths did not increase after opening the drawer, focusing the
tooltip, or dismissing it. The audit diff itself occupied 274 px (x=24 through x=298), with matching
client/scroll widths. The unrelated navbar layout is not changed or claimed fixed by this PR.

### Scoped design review

Impeccable audit dimensions: accessibility uses the kit tooltip and tested keyboard behavior;
performance retains computed presentation and has no new queries; theming uses existing tokens;
responsive evidence is scoped to the changed detail; implementation preserves unknown data and
the distinctions needed to interpret an audit entry. No full-screen visual score is asserted.

Nielsen severity scores for the changed detail (0=no observed issue, 4=critical): H1=0, H2=0 after
preserving colliding representations, H3=0, H4=0, H5=0, H6=0, H7=0, H8=0, H9=0, H10=0 after making
technical names keyboard-accessible. The existing navbar limitation is outside these scoped scores.

## Screenshots

The tooltip is open through keyboard focus. The title and reason are synthetic user-entered data,
so they intentionally keep their original language.

### Spanish, desktop, light/sober

![Spanish desktop audit detail](pr1650-review/es-1360-light.png)

### Spanish, mobile, dark/arcade

![Spanish mobile audit detail](pr1650-review/es-320-dark.png)

### English, desktop, light/sober

![English desktop audit detail](pr1650-review/en-1360-light.png)

### English, mobile, dark/arcade

![English mobile audit detail](pr1650-review/en-320-dark.png)
