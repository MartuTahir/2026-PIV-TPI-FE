import { Injectable, signal } from '@angular/core';

/**
 * Media query that marks a device as a desktop device for the practical
 * resolution space.
 */
export const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';

/**
 * Evaluates a media query against the current viewport.
 * @param query media query to evaluate
 * @returns whether the query currently matches
 */
export const matchesMediaQuery = (query: string): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(query).matches;

/**
 * Exposes the current viewport as a signal so components can gate the
 * practical resolution space to desktop devices. Defaults to desktop when the
 * viewport API is unavailable.
 */
@Injectable({ providedIn: 'root' })
export class ViewportService {
  /**
   * Whether the current viewport is a desktop viewport.
   */
  readonly isDesktop = signal(matchesMediaQuery(DESKTOP_MEDIA_QUERY));

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      window.matchMedia(DESKTOP_MEDIA_QUERY).addEventListener('change', event => {
        this.isDesktop.set(event.matches);
      });
    }
  }
}
