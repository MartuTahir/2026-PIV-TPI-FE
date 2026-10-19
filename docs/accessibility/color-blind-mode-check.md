# Color blind mode under simulation

Taiga: US #9182, task #9495 (test the color blind mode with simulators). Date: 2026-10-18.

The mode itself shipped in #608 and #715, with the palette from ui-kit#106 and ui-kit#142 (kit 0.10.0). This page checks CA2 of the story ("success, error, warning and badges can be told apart under protanopia, deuteranopia and tritanopia") and scenario 3 (contrast stays AA in sober dark). [`color-blindness-review.md`](./color-blindness-review.md) covers the other half: states that never depended on color.

## Method

- `ng serve` with `mock-server` (auth only), Chromium via Playwright, `develop` at `7bc920773`.
- For each of the four combinations arcade/sober × light/dark, with the mode off and on, the page read the computed value of the status tokens (`--accent-success`, `--accent-danger`, `--accent-gold`, `--accent-primary`, `--badge-*-text`, `--badge-*-bg`, `--bg-surface`). Badge backgrounds are 15% tints in dark, so they were composited over the surface first.
- Each color was passed through the Machado, Oliveira and Fernandes (2009) matrices at full severity (the same model Chrome uses for DevTools → Rendering → Emulate vision deficiencies) and each pair was compared with **CIEDE2000**. As a rule of thumb, below about 10 two small marks are hard to tell apart; above 20 they are clearly different.
- 48 screenshots with Chrome's emulation (`Emulation.setEmulatedVisionDeficiency`) of the screens the task names (dashboard, courses, challenges at `/attempts`, Profile → Appearance), mode on, in the four combinations and three deficiencies. The mode-off pass of the same screens is in [`color-blindness-review.md`](./color-blindness-review.md) §2.

## Results

ΔE2000 as protanopia / deuteranopia / tritanopia. **Bold** is below 10.

| Pair                   | Combination  | Mode off                    | Mode on                |
| ---------------------- | ------------ | --------------------------- | ---------------------- |
| Success / danger       | arcade light | **7.8** / 18.4 / 60.7       | 22.2 / 27.5 / 58.1     |
|                        | arcade dark  | 23.1 / **9.9** / 70.8       | 25.2 / 23.8 / 70.1     |
|                        | sober light  | 10.3 / 12.8 / 61.8          | 22.2 / 27.5 / 58.1     |
|                        | sober dark   | 21.9 / 14.2 / 70.2          | 25.2 / 23.8 / 70.1     |
| Success / danger badge | arcade light | 20.2 / **2.8** / 60.5       | 19.9 / 20.0 / 56.3     |
| text                   | arcade dark  | 20.3 / **5.8** / 69.2       | 28.5 / 24.8 / 66.6     |
|                        | sober light  | 15.2 / 17.8 / 57.7          | 19.9 / 20.0 / 56.3     |
|                        | sober dark   | 12.5 / **5.0** / 58.3       | 28.5 / 24.8 / 66.6     |
| Success / warning      | arcade light | 14.6 / 21.0 / 55.9          | 30.0 / 36.8 / 55.8     |
|                        | sober light  | **8.6** / 11.7 / 57.7       | 30.0 / 36.8 / 55.8     |
| Danger / warning       | arcade light | 16.1 / **7.6** / **9.5**    | 24.0 / 16.2 / **9.6**  |
|                        | sober light  | **6.5** / **3.5** / **9.7** | 24.0 / 16.2 / **9.6**  |
|                        | dark (both)  | ≥ 16.2 / ≥ 16.2 / ≥ 22.3    | ≥ 21.6 / ≥ 21.6 / 18.8 |
| Danger / warning badge | light (both) | ≥ 10.9 / **5.8** / **6.8**  | 28.9 / 21.6 / 13.7     |
| text                   | dark (both)  | ≥ 26.7 / 20.0 / 15.3        | 36.2 / 24.9 / 26.6     |
| Success / primary      | arcade light | 36.2 / 31.9 / 12.8          | 23.8 / 19.4 / 14.0     |
|                        | arcade dark  | 39.0 / 35.3 / **8.7**       | 25.5 / 18.2 / **5.7**  |
|                        | sober (both) | ≥ 46.9 / ≥ 42.1 / 14.4      | ≥ 23.8 / ≥ 19.4 / 14.0 |

Contrast with the mode on (WCAG 1.4.11 needs 3:1 for UI parts, 1.4.3 needs 4.5:1 for badge text):

| Combination  | Success / danger / warning on surface | Badge text on its tint (success / danger / warning) |
| ------------ | ------------------------------------- | --------------------------------------------------- |
| arcade light | 4.81 / 8.02 / 5.02                    | 4.86 / 7.97 / 4.51                                  |
| arcade dark  | 9.43 / 4.89 / 9.15                    | 10.34 / 4.81 / 9.97                                 |
| sober light  | 4.81 / 8.02 / 5.02                    | 4.86 / 7.97 / 4.84                                  |
| sober dark   | 9.43 / 4.89 / 9.15                    | 10.34 / 4.81 / 9.97                                 |

## Conclusions

- **CA2 is met for success, error and badges.** With the mode on, success and danger stay above 22 in every combination and deficiency, where the normal palette dropped to 7.8 (protanopia, arcade light) and 2.8 for badge text (deuteranopia). Success against warning also goes from 8.6 to 30 in sober light.
- **Scenario 3 is met.** In sober dark, every status color is at least 4.89:1 on the surface and every badge text at least 4.81:1.
- **Danger against warning under tritanopia, in light themes: 9.6.** It is the same with the mode off (9.5 / 9.7), because the mode does not touch the gold. The badge text pair is fine (13.7), and warning callouts already carry their own icon, so no information is lost. It is still the closest pair left.
- **Success against the arcade dark primary under tritanopia: 5.7** (8.7 with the mode off). ui-kit#142 moved the arcade light primary away from the success teal, but not the arcade dark one: `#2dd4bf` and `#38bdf8` look almost the same to a tritanope. In the screenshots, the active sidebar item looks like a success state; it is still told apart by its frame. Reported as [ui-kit#173](https://github.com/2026-P4-FE/2026-PIV-TPI-UI-KIT/issues/173).
- CA1 (option in Appearance) and CA3 (kept after logging out) are met: the switch is in Profile → Appearance and in the account menu, the choice lives in `localStorage` (`tpi-vision`) and logout does not clear it, and `index.html` applies it before Angular boots.

## How to repeat

Chrome DevTools → ⋮ → More tools → **Rendering** → **Emulate vision deficiencies**, with Profile → Appearance → "Modo daltonismo" on, in arcade and sober, light and dark.
