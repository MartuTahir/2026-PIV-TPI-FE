import { effect, inject, untracked } from '@angular/core';
import { AccentService, AppearanceService, ThemeService } from '@2026-p4-fe/ui';

import { VisionService } from './vision.service';

/** Properties the kit's `AccentService` writes on `<html>` for a custom accent. */
const ACCENT_PROPERTIES = [
  '--accent-primary',
  '--accent-primary-text',
  '--accent-primary-fill',
  '--on-accent-primary',
  '--border-highlight',
  '--focus-glow',
  '--badge-bg',
  '--badge-text',
  '--badge-border',
  '--sidebar-active',
  '--sidebar-bg',
] as const;

/**
 * ui-kit#287: in color blind mode the saved accent stays saved but is not applied, because any
 * colour could clash with the kit's color blind palette. The kit's `AccentService` only skips the
 * sober appearance, so this bridge removes what it writes while the mode is on, and makes it write
 * again when the mode goes off. Delete it once the kit suspends the accent itself.
 *
 * Call it from an injection context after `AccentService` exists, so this effect runs after the
 * kit's one when the theme or the appearance change.
 */
export function suspendAccentInColorBlindMode(): void {
  const accent = inject(AccentService);
  const theme = inject(ThemeService);
  const appearance = inject(AppearanceService);
  const vision = inject(VisionService);
  let suspended = false;

  effect(() => {
    theme.theme();
    appearance.appearance();
    const active = accent.active();
    const colorBlind = vision.mode() === 'colorblind';
    untracked(() => {
      if (typeof document === 'undefined') return;
      if (colorBlind) {
        const style = document.documentElement.style;
        ACCENT_PROPERTIES.forEach(name => style.removeProperty(name));
        suspended = true;
        return;
      }
      if (!suspended) return;
      suspended = false;
      // The kit skips a state it has already written, so it is shown another colour first.
      if (active) {
        accent.preview(active === '#000000' ? '#ffffff' : '#000000');
        accent.preview(active);
      }
    });
  });
}
