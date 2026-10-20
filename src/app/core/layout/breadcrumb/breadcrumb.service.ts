import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter, map } from 'rxjs';

import type { GenericBreadcrumbItem } from '@2026-p4-fe/ui';

import { I18nPort } from '../../i18n';
import { TokenStoreService } from '../../services/token-store.service';
import { NAVIGATION_BY_ROLE, isNavItemActive, primaryRole } from '../navigation/navigation';

const HOME_PATHS = new Set(Object.values(NAVIGATION_BY_ROLE).map(nav => nav.primary[0]?.path));

interface CrumbSource {
  crumbs: () => readonly PageCrumb[];
  leading: boolean;
}

/** A crumb a page adds for data only it knows (a course or section name). */
export interface PageCrumb {
  readonly label: string;
  /** Route the crumb goes to; leave it out for the current page. */
  readonly path?: string;
}

/**
 * Trail shown in the top bar, so no screen draws its own breadcrumb.
 *
 * Built from the router: the shell section that owns the URL, then every route of the active
 * branch that declares a `title` (resolved at navigation time, so it follows the language on the
 * next navigation). A route that only groups others sets `data: { breadcrumbPath }` so its crumb
 * goes to the screen it stands for, not to the URL it happens to sit at. A page whose label comes from loaded data (a course name) adds it with
 * `bindPageCrumbs`.
 */
@Injectable({ providedIn: 'root' })
export class BreadcrumbService {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly tokenStore = inject(TokenStoreService);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** One source per page that adds crumbs, in the order the pages were created (outer first). */
  private readonly sources = signal<readonly CrumbSource[]>([]);
  private readonly paths = new Map<string, string>();

  /** Items for `generic-breadcrumb`; empty on the section's own home page and on unknown routes. */
  readonly items = computed<GenericBreadcrumbItem[]>(() => {
    const url = this.url();
    this.i18n.lang();
    this.paths.clear();
    const trail: PageCrumb[] = [];

    // The menu of this session: a section of another role's menu (the Backoffice groups, for a
    // professor on a screen both open) is not one the user can see, so it is not in their trail.
    const menu = NAVIGATION_BY_ROLE[primaryRole(this.tokenStore.roles())];
    const section = [...menu.primary, ...menu.secondary].find(item => isNavItemActive(item, url));
    // The home shortcut already is the role's first destination: do not say it twice.
    if (section && !HOME_PATHS.has(section.path))
      trail.push({ label: this.i18n.t(section.labelKey), path: section.path });

    const sources = this.sources();
    trail.push(...sources.filter(s => s.leading).flatMap(s => s.crumbs()));

    for (const crumb of this.routeCrumbs(this.router.routerState.snapshot.root)) {
      // A route titled like the section it hangs from would repeat it.
      if (crumb.label !== trail.at(-1)?.label) trail.push(crumb);
    }
    trail.push(...sources.filter(s => !s.leading).flatMap(s => s.crumbs()));

    // The last crumb is the current page: no link.
    return trail.map((crumb, index) => {
      const id = String(index);
      if (crumb.path && index < trail.length - 1) this.paths.set(id, crumb.path);
      return { id, label: crumb.label };
    });
  });

  /**
   * Adds the crumbs of `crumbs` after the route ones, kept in sync and removed when the caller is
   * destroyed. `before` puts them ahead of the route titles (a course the routes below belong to). A layout and the page inside it can both add theirs. Call in an injection context.
   */
  bindPageCrumbs(
    crumbs: () => readonly PageCrumb[],
    placement: 'before' | 'after' = 'after',
  ): void {
    const source: CrumbSource = { crumbs, leading: placement === 'before' };
    this.sources.update(list => [...list, source]);
    inject(DestroyRef).onDestroy(() => this.sources.update(list => list.filter(s => s !== source)));
  }

  /** Navigates to the ancestor behind a clicked item. */
  go(item: GenericBreadcrumbItem): void {
    const path = this.paths.get(item.id);
    if (path) void this.router.navigateByUrl(path);
  }

  private routeCrumbs(node: ActivatedRouteSnapshot, parent = ''): PageCrumb[] {
    const path = [parent, ...node.url.map(segment => segment.path)].filter(Boolean).join('/');
    // A grouping route (`path: ''`) has no URL of its own: `data.breadcrumbPath` says where its crumb goes.
    const target = node.routeConfig?.data?.['breadcrumbPath'] as string | undefined;
    const own = node.title ? [{ label: node.title, path: target ?? `/${path}` }] : [];
    return node.firstChild ? [...own, ...this.routeCrumbs(node.firstChild, path)] : own;
  }
}
