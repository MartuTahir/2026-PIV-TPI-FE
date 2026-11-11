# Relative 3D podium verification

The student occupies the left pedestal beside the immediately preceding student in the centre and the following student on the right. A student leading the ranking keeps the traditional top-three podium. Missing neighbours leave an empty, disabled pedestal.

## Evidence

Captured in Chrome using the running Angular app with local API fixtures for a 100-student course. These captures verify frontend rendering, not deployment through the real gateway.

| Scenario                           | Left / centre / right | Capture                              |
| ---------------------------------- | --------------------- | ------------------------------------ |
| Student ranked 87                  | 87 / 86 / 88          | [Desktop](middle-desktop.png)        |
| Last student                       | 100 / 99 / empty      | [Desktop](last-desktop.png)          |
| First student                      | 2 / 1 / 3             | [Desktop](first-desktop.png)         |
| Student ranked 87, narrow viewport | 87 / 86 / 88          | [Mobile viewport](middle-mobile.png) |

Desktop viewport: 1600 × 950. Mobile viewport: 390 × 844. Reduced motion was enabled in both. All four cases passed browser assertions with no JavaScript errors or horizontal page overflow. Focusing the student's left-pedestal button and pressing Enter opened that student's detail.

## Automated checks

- 170 tests passed across the ranking page, 3D component and scene after merging develop.
- 5 cinematic presentation tests passed.
- Cases include first, second, intermediate, penultimate and last place, one/two students, ties, missing own row, refreshed score values and detail selection.
- Integration readiness: 0 errors and 0 warnings before and after the merge. After-merge code ref: `017068ee2b7d`; develop: `6b38537cd1b9`; files read from the commit ref.
- UI review: no new harness blockers or suggestions on changed lines. Four findings belong to unchanged lines.

## Focused design and accessibility audit

The existing scene layout, materials, heights, tokens and controls are preserved. The text alternative now announces the ranking podium and the actual global places; medal symbols follow real positions. Empty slots stay disabled, and the own-row label supplements its visual highlight.

Nielsen checks for this change: visibility of position 4/4, match to the ranking 4/4, consistency with the existing scene 4/4, keyboard access to own detail 4/4. These are focused task checks, not a full accessibility certification. Contrast, vision-deficiency simulation and 200% zoom were not remeasured because the change adds no colors or layout rules.
