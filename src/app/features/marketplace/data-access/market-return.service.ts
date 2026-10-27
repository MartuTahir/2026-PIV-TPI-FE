import { Injectable, inject, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, UrlTree } from '@angular/router';
import { filter, map } from 'rxjs';

import { safeReturnUrl } from '../../../core/utils/safe-return-url';

/** Query parameter the 3D world adds when it opens a course market (#1369). */
export const MARKET_RETURN_PARAM = 'returnTo';

/** A 3D world unit: `/roadmap/play/:courseId` or `/roadmap/play/:courseId/:sectionId`, with its query. */
const WORLD_URL = /^\/roadmap\/play\/[^/?#]+(\/[^/?#]+)?(\?[^#]*)?$/;

interface MarketReturn {
  readonly courseId: string;
  readonly url: string;
}

/**
 * The 3D world unit a course market was opened from, if any. `returnTo` travels in the query
 * string, so only a local world URL is accepted (no open redirect).
 * @param raw value of the `returnTo` query parameter
 * @returns the world URL, or null when it is missing or not a world unit
 */
export function worldReturnUrl(raw: string | null | undefined): string | null {
  const url = safeReturnUrl(raw ?? null);
  return url && WORLD_URL.test(url) ? url : null;
}

/**
 * Remembers the world unit a student came from while they browse the tabs of that course's
 * market, which drop the query string. Leaving the course market, or switching to another
 * course, forgets it, so a market entered any other way offers no way back to the world.
 */
@Injectable({ providedIn: 'root' })
export class MarketReturnService {
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  private readonly remembered = linkedSignal<string, MarketReturn | null>({
    source: this.url,
    computation: (url, previous) => this.follow(this.router.parseUrl(url), previous?.value ?? null),
  });

  /**
   * The world URL to go back to from this course's market.
   * @param courseId course of the market page
   * @returns the world URL, or null when the market was not opened from the world
   */
  returnUrlFor(courseId: string): string | null {
    const remembered = this.remembered();
    return remembered?.courseId === courseId ? remembered.url : null;
  }

  private follow(tree: UrlTree, previous: MarketReturn | null): MarketReturn | null {
    const [feature, scope, courseId] = (tree.root.children['primary']?.segments ?? []).map(
      segment => segment.path,
    );
    if (feature !== 'marketplace' || scope !== 'course' || !courseId) return null;
    const url = worldReturnUrl(tree.queryParamMap.get(MARKET_RETURN_PARAM));
    if (url) return { courseId, url };
    return previous?.courseId === courseId ? previous : null;
  }
}
