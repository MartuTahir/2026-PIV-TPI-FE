import {
  Injectable,
  Injector,
  effect,
  inject,
  runInInjectionContext,
  untracked,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import {
  ActivatedRouteSnapshot,
  PRIMARY_OUTLET,
  ResolveFn,
  RouterStateSnapshot,
  TitleStrategy,
} from '@angular/router';

import { I18nPort } from './i18n.port';

/**
 * Sets the browser tab title from the route `title`, like Angular's default strategy, and
 * writes it again when the language changes. The router resolves a title once per navigation,
 * so without this the tab keeps the language it was opened in until the next navigation.
 */
@Injectable({ providedIn: 'root' })
export class LocalizedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly injector = inject(Injector);
  private readonly i18n = inject(I18nPort);
  /**
   * The document's own title (`index.html`), for a screen whose routes declare none. Without it the
   * tab would keep the title of the previous screen, which names a page the person left.
   */
  private readonly defaultTitle = this.title.getTitle();
  private snapshot: RouterStateSnapshot | null = null;

  constructor() {
    super();
    effect(() => {
      this.i18n.lang();
      untracked(() => this.refresh());
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.snapshot = snapshot;
    this.title.setTitle(this.buildTitle(snapshot) ?? this.defaultTitle);
  }

  /** Evaluates the `title` functions of the current route chain again, in the active language. */
  private refresh(): void {
    const snapshot = this.snapshot;
    if (!snapshot) return;
    let title: string | undefined;
    let route: ActivatedRouteSnapshot | undefined = snapshot.root;
    while (route) {
      title = this.evaluate(route, snapshot) ?? title;
      route = route.children.find(child => child.outlet === PRIMARY_OUTLET);
    }
    // Without a route title the tab shows what the page set itself (a post title) or the default
    // from the navigation: a language change leaves it as it is.
    if (title !== undefined) this.title.setTitle(title);
  }

  private evaluate(
    route: ActivatedRouteSnapshot,
    snapshot: RouterStateSnapshot,
  ): string | undefined {
    const config = route.routeConfig?.title;
    // A class resolver (has `resolve`) and a static string keep what the router resolved.
    const isFunction =
      typeof config === 'function' &&
      !(config as { prototype?: { resolve?: unknown } }).prototype?.resolve;
    if (isFunction) {
      try {
        const value = runInInjectionContext(this.injector, () =>
          (config as ResolveFn<string>)(route, snapshot),
        );
        if (typeof value === 'string') return value;
      } catch {
        // The title needs a provider only its route has: keep the one the router resolved.
      }
    }
    return this.getResolvedTitleForRoute(route);
  }
}
