import { Injectable, effect, signal } from '@angular/core';

export type Skin = 'sobrio' | 'gamer';

const STORAGE_KEY = 'tpi-skin';

/**
 * Second, independent visual axis on top of @2026-p4-fe/ui's own light/dark
 * ThemeService: 'sobrio' is the institutional look the library ships by
 * default (in both its themes), 'gamer' leans into the pixel/arcade fonts
 * and tokens the library already defines but never applies on its own
 * (--font-retro, --font-pixel). Writes `data-skin` on <html>; see
 * :root[data-skin='gamer'] in styles.css for what that actually changes.
 */
@Injectable({ providedIn: 'root' })
export class SkinService {
  private readonly _skin = signal<Skin>(this.read());
  readonly skin = this._skin.asReadonly();

  constructor() {
    effect(() => {
      const skin = this._skin();
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-skin', skin);
      }
      try {
        localStorage.setItem(STORAGE_KEY, skin);
      } catch {
        /* Storage unavailable (private mode): the preference just isn't persisted. */
      }
    });
  }

  toggle(): void {
    this._skin.set(this._skin() === 'gamer' ? 'sobrio' : 'gamer');
  }

  private read(): Skin {
    try {
      const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
      return stored === 'gamer' ? 'gamer' : 'sobrio';
    } catch {
      return 'sobrio';
    }
  }
}
