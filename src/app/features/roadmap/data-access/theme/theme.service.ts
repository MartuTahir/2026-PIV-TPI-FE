import { Injectable, signal } from '@angular/core';

export type EnvironmentTheme = 'tabletop' | 'arcade';

const ENV_STORAGE_KEY = 'educa_theme_env';
const EFFECTS_KEY = 'educa_effects_on';

/** Roadmap-specific environment and visual-effects preferences. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly environment = signal<EnvironmentTheme>('tabletop');
  readonly effects = signal<boolean>(true);

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        // TODO: remove legacy mock-theme cleanup after the next major release.
        localStorage.removeItem('mock-theme');
        const saved = localStorage.getItem(ENV_STORAGE_KEY) as EnvironmentTheme | null;
        if (saved === 'arcade' || saved === 'tabletop') {
          this.environment.set(saved);
        }
        const fx = localStorage.getItem(EFFECTS_KEY);
        if (fx === '0') this.effects.set(false);
      } catch {
        /* ignore */
      }
    }
  }

  setEnvironment(theme: EnvironmentTheme): void {
    this.environment.set(theme);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(ENV_STORAGE_KEY, theme);
      } catch {
        /* Storage unavailable (private mode): the preference just is not persisted. */
      }
    }
  }

  toggleEnvironment(): EnvironmentTheme {
    const next = this.environment() === 'tabletop' ? 'arcade' : 'tabletop';
    this.setEnvironment(next);
    return next;
  }

  setEffects(on: boolean): void {
    this.effects.set(on);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(EFFECTS_KEY, on ? '1' : '0');
      } catch {
        /* Storage unavailable (private mode): the preference just is not persisted. */
      }
    }
  }

  toggleEffects(): boolean {
    const next = !this.effects();
    this.setEffects(next);
    return next;
  }
}
