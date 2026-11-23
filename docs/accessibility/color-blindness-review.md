# Color blindness review (WCAG 1.4.1 Use of Color)

Taiga: US #6101, tasks #6102 (find where color is the only cue), #6103 (simulate protanopia, deuteranopia and tritanopia) and #6104 (add a second cue). Date: 2026-10-18.

Acceptance criteria of #6101:

- No important information is conveyed by color alone (there is always an icon, text or pattern).
- The app was checked under protanopia, deuteranopia and tritanopia and no critical information was lost.

## 1. Inventory of color-only states (#6102)

Every template and component stylesheet in `src/app` was reviewed for states, statuses and categories that change only a color, background or border: status dots, `--success/--danger/--warning` modifiers, `[style.*]`/`[class.*]` bindings driven by a status, `GenericBadge` tones, charts, legends, quiz and form states. About 45 candidates already pair color with a second cue (text, icon, glyph, shape or pattern). These 13 did not:

| #   | Screen / component                                                   | State told apart only by color                                     | Status                    |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------- |
| A1  | Attendance, manual table (`attendance-manual-table`)                 | Alert level HIGH / MEDIUM / LOW (badge tone; text was the type)    | Fixed                     |
| A2  | Economy inventory (`GenericItemTile` via `accounting-item-slot`)     | Item scope: general / practice / theory / LLM (6 px corner marker) | UI kit (ui-kit#172)       |
| A3  | Theory attempt, question navigator (`attempt-question-nav`)          | Answered vs pending question (and its legend)                      | Fixed                     |
| A4  | Practical evidence, composition chart (`evidence-dashboard-options`) | Which bar or slice is which category                               | Fixed for bars, see notes |
| A5  | Profile accent picker and cohort color picker                        | Invalid hex code (red border / red text only)                      | Fixed                     |
| A6  | Harbor sidebar (`harbor-course-card`)                                | Current cohort (1.5 px primary border)                             | Fixed                     |
| A7  | Roadmap unit node list (`unit-node-list`)                            | Node where the student stands (same border as hover/focus)         | Fixed                     |
| A8  | Practical evidence timeline, rows and dots                           | Row opened from a flag vs selected row (warning vs primary)        | Fixed                     |
| A9  | Practical evidence, confidence filter cards                          | Active filter (border color and 10% tint)                          | Fixed                     |
| A10 | Admin support console (`admin-support-page`)                         | Selected user (1 px border color)                                  | Fixed                     |
| A11 | Rosco wheel (`rosco-wheel`)                                          | Pending vs passed letter                                           | Not fixed: unused         |
| A12 | Rosco letter wheel legend                                            | Ready vs pending swatch (the wheel nodes already have ✓ / ✕)       | Fixed                     |
| A13 | Golden Set editor, case count rule                                   | Count within range (green) vs out of range (warning)               | Fixed                     |

Already fine and worth keeping as references: presence dot (filled vs hollow ring), wallet movements (+/− signs), ranking zones and badges (text), course and cohort status badges (icon + text), marketplace order status (icon + label), roadmap course map (emoji per kind, dashed ring for visited, ✅ for passed), password strength (label), evidence gap bands (dashed + label), lives (hearts plus `x/3`).

## 2. Simulation (#6103)

Chrome's vision deficiency emulation (`Emulation.setEmulatedVisionDeficiency`, the same engine as DevTools → Rendering) was applied with Playwright to 10 screens in light mode: student dashboard, courses, challenges, ranking, accounting, marketplace, chat and notifications in arcade, and professor dashboard and courses in sober. Each screen was captured under **protanopia, deuteranopia, tritanopia** and, as an extra, **achromatopsia** (40 captures).

Results:

- **Navigation and shell**: the active sidebar item keeps a frame and a fill-shape change, so it stays visible in all four simulations. Theme and notification buttons are icon + frame.
- **Tabs**: the active tab keeps its underline bar, so the selection survives every simulation.
- **States**: error callouts carry the alert icon and a title, and empty states carry a title and a dashed frame. Nothing depends on telling red from green.
- **Badges**: course status and activity badges have text, so tone changes are redundant.
- **Primary actions**: in sober + light the "Crear curso" button (red in the professor palette) turns dark olive under protanopia. Its label still says what it does, so no information is lost.

**Limit**: only the auth API is mocked, so data-heavy screens (attendance, evidence panel, inventory with items, theory attempt) rendered their loading, empty or error state. For those, the result comes from the code inventory in §1 and the fixes in §3, not from a capture with real data. Repeat the emulation on them against the shared environment when it is available.

No other critical information was lost in the simulations. The only problems found were the ones the code inventory had already flagged.

## 3. Second cue added (#6104)

| #   | Change                                                                                                                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | The badge now reads `<level> · <type>` (e.g. "Alta · Dispositivo compartido"), as the QR attendance page already did.                                                                                                                             |
| A3  | Answered cells and the "answered" legend swatch carry a check icon (`GenericIcon name="check"`).                                                                                                                                                  |
| A4  | The bar view shows the category names on the axis. The pie keeps its hidden labels on purpose (a spec fixes that design). It always sits next to the text key list with name and value, so the data is readable without telling the slices apart. |
| A5  | Both pickers show "El código tiene que tener 6 caracteres hexadecimales (0-9, A-F)." with an alert icon, linked to the field with `aria-describedby`. Both hex fields and the cohort hue slider also gained a visible focus outline (2.4.7).      |
| A6  | The active cohort card shows a "Estás acá" badge with a map icon and sets `aria-current="true"`.                                                                                                                                                  |
| A7  | The current node shows "Estás acá" with a map icon.                                                                                                                                                                                               |
| A8  | Rows and dots opened from a flag get a dashed frame, a different shape from the solid selection.                                                                                                                                                  |
| A9  | The active confidence card gets a check icon and a 2 px frame.                                                                                                                                                                                    |
| A10 | The selected user gets a check icon and a 2 px frame.                                                                                                                                                                                             |
| A12 | The "ready" legend swatch shows the same ✓ as the ready letters.                                                                                                                                                                                  |
| A13 | The case count shows a check icon when within range and an alert icon when not.                                                                                                                                                                   |

New i18n keys (both dictionaries): `profile.appearance.hexInvalid`, `courses.colorPicker.hexInvalid`, `courses.studentCard.currentCohort`, `unitNodeList.here`.

### Pending

- **A2, `GenericItemTile` scope**: the marker is drawn by the kit (`.tpi-item-tile::before`), so the fix belongs there: a scope initial or glyph, a shape per scope, or an optional visible label. Filed as [ui-kit#172](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/172). Until then, the wallet panel keeps its color legend and the scope name appears in the item detail.
- **A11, `rosco-wheel`**: not imported anywhere. Add a glyph (as `rosco-letter-wheel` does) if it is used again, or delete it.
- The platform's color blindness mode (`VisionService`, Appearance) remaps success and danger, but it does not replace these second cues: both are needed.

## How to repeat the check

1. Chrome DevTools → ⋮ → More tools → **Rendering** → **Emulate vision deficiencies**: protanopia, deuteranopia, tritanopia, achromatopsia.
2. For each screen, ask: can I still tell every state, status and category apart? If the answer depends on a hue, add text, an icon or a shape (see [`../skills/accessibility/SKILL.md`](../skills/accessibility/SKILL.md) §1.4).
