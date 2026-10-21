# Dyslexia font: choice, weight and layout check

Taiga: US #9184, tasks #9500 (choose the font and measure its weight) and #9505 (review layouts that break with it). Date: 2026-10-18.

The mode shipped in #718 (`DyslexiaModeService`, `data-dyslexia="on"`, rules in `src/styles.css`). Since this branch it can also be turned on from Profile → Appearance, next to the color blind mode (#9504).

## 1. Choice (#9500)

The story names two candidates. Both were compared at `@fontsource` 5.3.0, the latin subset:

|                                                      | OpenDyslexic                                                             | Atkinson Hyperlegible                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Purpose                                              | Designed for dyslexia: heavier bottoms so letters do not flip (b/d, p/q) | Designed for low vision: letters that cannot be mistaken (I/l/1, O/0) |
| License                                              | OFL-1.1                                                                  | OFL-1.1                                                               |
| Weights / styles                                     | 400, 700, normal and italic                                              | 400, 700, normal and italic                                           |
| woff2 per file (400 / 700 / 400 italic / 700 italic) | 112.6 / 117.5 / 109.7 / 113.3 KB                                         | 16.8 / 17.1 / 17.9 / 18.1 KB                                          |
| All four files                                       | **453.1 KB**                                                             | **69.8 KB**                                                           |
| Width of a Spanish sentence vs Inter, same size      | 1.53×                                                                    | 0.93×                                                                 |
| Capital height vs Inter                              | 1.16×                                                                    | 0.93×                                                                 |

**Chosen: OpenDyslexic.** The story asks for "a font designed for reading with dyslexia", and OpenDyslexic is the one built for that. Atkinson is about telling look-alike characters apart, which helps low vision more than dyslexia. OpenDyslexic is 6.5 times heavier and much wider, but both costs are handled:

- **Weight**: `styles.css` only declares the `@font-face` rules, so the browser downloads a file the first time a text needs it. Measured on the dashboard: with the mode off, **0 requests** for the font; with it on, 3 files (400, 700, 400 italic), **339.8 KB**. Students who do not use the mode never pay for it (scenario 2 of the story).
- **Width**: `font-size-adjust: 0.48` scales the glyphs to Inter's capital height without touching `rem`/`em`, so the layout keeps its sizes (§2).

Studies have not found that OpenDyslexic makes people with dyslexia read faster or with fewer errors (for example Wery and Diliberto, 2017). Some readers simply prefer it. That is why this is an opt-in mode. If user testing (US #6100) shows that students do not find it useful, Atkinson is the drop-in alternative: same license and the same four files, and only the `--font-dyslexic` value in `styles.css` would change.

## 2. Layout check (#9505)

### Method

- `ng serve` with `mock-server` (auth only), Chromium via Playwright, at **320 px** and **1280 px**, in arcade dark and sober light.
- 18 screens: login, the 14 student screens (dashboard, courses, challenges at `/attempts`, ranking, wallet, inventory, marketplace, chat, AI tutor, surveys, notifications, profile, profile → appearance, roadmap), professor dashboard and courses, and admin. 72 runs (18 screens × 2 widths × 2 themes), each with the mode off and on.
- On each run: horizontal page scroll (`scrollWidth > clientWidth`), and every element with text whose content overflows a box that hides it (`overflow: hidden/clip`), with and without an ellipsis. Only what the mode **adds** compared with the same screen without it is reported. The computed `font-family` of body, buttons and inputs was also checked (CA2).

### Results

- **Font everywhere (CA2)**: body, buttons and inputs render in OpenDyslexic on every screen, including the public `/login`.
- **Horizontal scroll**: none, on any screen, in either width or theme.
- **Cut text**: none at 1280 px. At 320 px, the mobile bottom bar gives each label 64 px:
  - In Spanish, "Economía" needed 66 px and showed "Econom…". **Fixed** in `bottom-nav`: with the mode on, the labels use `--font-dyslexic-adjust: 0.44` instead of 0.48, so the glyphs are a little smaller and the letter spacing the font relies on stays as it is. `--fs-micro` is already the smallest size token. "Economía" now takes 60 / 64 px.
  - **Still open, in English**: "Dashboard" (69 px) and "Challenges" (72 px) do not fit even with the smaller glyphs, and "Challenges" is already cut in sober without the mode (65 px). Making them fit by size alone would need about 20% smaller glyphs, too small for a reading mode. Hyphenation fixes "Econo-mía" but Chromium has no English hyphenation, so it does not help here. Shorter English labels for the bottom bar (for example "Home") are the clean fix; that belongs to the layout owners.
  - At 360 px and 390 px every label fits in both languages.
- Profile → Appearance at 320 px: the accent picker laid its six palettes in three columns, which left 32 px per name. Five names were already cut without the mode ("Cyber Clan", "Hacker", "Oro Épico", "Violeta", "Carmesí") and the mode added "Neón". **Fixed** in `accent-picker`: two columns up to 480 px, and names wrap between words instead of ending in "…". Checked at 320 px and 1280 px, mode on and off: no name overflows, and on desktop it keeps three columns.

**Limit**: only the auth API is mocked, so screens that need other services showed their empty or error state, not long course titles or full tables. Scenario 3 of the story (a card with a long title) could not be checked with real data. Repeat this pass against the shared environment when it is available.

## How to repeat

Profile → Appearance → "Modo dislexia" (or the account menu). Check at 320 px in DevTools device mode. In DevTools → Network, filter by `opendyslexic`: with the mode off nothing should load.
