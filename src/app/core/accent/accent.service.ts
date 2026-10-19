import { Injectable, effect, inject, signal } from '@angular/core';
import { ThemeService } from '@2026-p4-fe/ui';

import { VisionService } from '../a11y/vision.service';
import { contrastOn, normalizeHex, sidebarBackground } from './accent-color';

const STORAGE_KEY = 'generic-ui-accent';

/** Properties written on `<html>` while a custom accent is active. */
const ACCENT_PROPERTIES = [
  '--accent-primary',
  '--accent-primary-fill',
  '--on-accent-primary',
  '--border-highlight',
  '--sidebar-active',
  '--sidebar-bg',
] as const;

/**
 * Custom accent colour of the platform (mock: "Personalización de color de acento").
 *
 * Overrides the accent tokens on `<html>` and persists the choice in `localStorage`.
 * `null` means the theme's own accent. Same shape as the service the ui-kit will ship,
 * so moving it there is a copy, not a rewrite.
 *
 * In color blind mode the saved accent stays saved but is not applied: any color could clash
 * with the ui-kit's color blind palette, so the theme's accent is used until the mode is off.
 */
@Injectable({ providedIn: 'root' })
export class AccentService {
  private readonly themeService = inject(ThemeService);
  private readonly visionService = inject(VisionService);

  /** Saved accent as `#rrggbb`, or `null` for the theme default. */
  readonly accent = signal<string | null>(this.read());
  /** Colour on screen: the saved one, or the one being previewed. */
  readonly active = signal<string | null>(this.accent());

  constructor() {
    // The sidebar tint depends on the theme and the color blind mode drops the accent, so the
    // accent is applied again when either changes (apply() reads the vision mode).
    effect(() => {
      this.themeService.theme();
      this.apply(this.active());
    });
  }

  /** Shows `hex` without saving it. */
  preview(hex: string): void {
    const value = normalizeHex(hex);
    if (!value) return;
    this.active.set(value);
    this.apply(value);
  }

  /** Applies `hex` and saves it in this browser. */
  set(hex: string): void {
    const value = normalizeHex(hex);
    if (!value) return;
    this.accent.set(value);
    this.active.set(value);
    this.apply(value);
    this.write(value);
  }

  /** Drops the custom accent and goes back to the theme's. */
  reset(): void {
    this.accent.set(null);
    this.active.set(null);
    this.apply(null);
    this.write(null);
  }

  /** Puts back the saved accent, discarding an unsaved preview. */
  discardPreview(): void {
    this.active.set(this.accent());
    this.apply(this.accent());
  }

  private apply(hex: string | null): void {
    if (typeof document === 'undefined') return;
    const style = document.documentElement.style;
    if (!hex || this.visionService.mode() === 'colorblind') {
      ACCENT_PROPERTIES.forEach(name => style.removeProperty(name));
      return;
    }
    style.setProperty('--accent-primary', hex);
    style.setProperty('--accent-primary-fill', hex);
    style.setProperty('--on-accent-primary', contrastOn(hex));
    style.setProperty('--border-highlight', hex);
    style.setProperty('--sidebar-active', hex);
    style.setProperty('--sidebar-bg', sidebarBackground(hex, this.themeService.theme()));
  }

  private read(): string | null {
    try {
      return normalizeHex(localStorage.getItem(STORAGE_KEY));
    } catch {
      return null;
    }
  }

  private write(hex: string | null): void {
    try {
      if (hex) localStorage.setItem(STORAGE_KEY, hex);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage blocked: the accent still applies for this session */
    }
  }
}
