# Marketplace catalog review evidence

The screenshots cover the storefront card front and back in the four UI Kit appearance/theme combinations. They were captured against the Angular development server using browser-only network fixtures. The capture runner lives outside the repository; no test user, course, API override or production mock is introduced by this PR.

| Appearance | Theme | Front                           | Back                          |
| ---------- | ----- | ------------------------------- | ----------------------------- |
| Arcade     | Light | [Front](arcade-light-front.png) | [Back](arcade-light-back.png) |
| Arcade     | Dark  | [Front](arcade-dark-front.png)  | [Back](arcade-dark-back.png)  |
| Sober      | Light | [Front](sober-light-front.png)  | [Back](sober-light-back.png)  |
| Sober      | Dark  | [Front](sober-dark-front.png)   | [Back](sober-dark-back.png)   |

## Content and responsive checks

- [Long description at 1000 px](long-description-1000.png).
- [Long description at 390 px](long-description-390.png).
- Card height follows the larger face before flipping; cards stretch equally within each grid row. Flipping does not change row height.
- Full descriptions remain readable through normal page scrolling. Cards have no internal scroll container, fixed maximum height or clipping.
- The grid adds columns only when at least 20rem is available per card.
- The sober coin offer uses the UI Kit `upload` line icon. The price counter retains the kit's `pts` rendering.
- Search has a visible, associated label and filters offer names. It ignores case and vowel accents, preserves ñ and resets when changing courses.
