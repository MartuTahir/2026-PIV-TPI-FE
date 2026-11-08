import { Injectable, computed, signal } from '@angular/core';

/** `default` keeps the theme palette; `colorblind` swaps it for one safe for color vision deficiencies. */
export type VisionMode = 'default' | 'colorblind';

const STORAGE_KEY = 'tpi-vision';
const ATTRIBUTE = 'data-vision';

/**
 * Color blindness mode of the platform.
 *
 * Independent of the theme (dark/light) and the appearance (arcade/sober): it only sets
 * `data-vision="colorblind"` on `<html>`, and the ui-kit's `theme.css` remaps the success and
 * danger tokens under that attribute (ui-kit#106). The choice is a plain preference, kept in
 * `localStorage`.
 */
@Injectable({ providedIn: 'root' })
export class VisionService {
  readonly mode = signal<VisionMode>(this.read());
  /** A screen that must show the organization colour lifts the safe palette while it is on display. */
  private readonly brandOverride = signal(false);
  /** Whether the safe palette is in force: chosen by the person and not lifted by such a screen. */
  readonly safePalette = computed(() => this.mode() === 'colorblind' && !this.brandOverride());

  constructor() {
    this.apply(this.mode());
  }

  set(mode: VisionMode): void {
    this.mode.set(mode);
    this.apply(mode);
    this.write(mode);
  }

  /**
   * Lifts (or restores) the safe palette on `<html>` for the screens that always show the
   * organization colour. The saved choice is not touched, so it comes back as soon as the screen
   * goes away.
   */
  setBrandOverride(on: boolean): void {
    if (this.brandOverride() === on) return;
    this.brandOverride.set(on);
    this.apply(this.mode());
  }

  private apply(mode: VisionMode): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (mode === 'colorblind' && !this.brandOverride()) root.setAttribute(ATTRIBUTE, 'colorblind');
    else root.removeAttribute(ATTRIBUTE);
  }

  private read(): VisionMode {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'colorblind' ? 'colorblind' : 'default';
    } catch {
      return 'default';
    }
  }

  private write(mode: VisionMode): void {
    try {
      if (mode === 'colorblind') localStorage.setItem(STORAGE_KEY, mode);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* storage blocked: the mode still applies for this session */
    }
  }
}
