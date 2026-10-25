import { ChangeDetectionStrategy, Component, computed, inject, input, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Params, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

import {
  GenericNavTabItem,
  GenericNavTabLink,
  GenericNavTabs,
  GenericTabsAlign,
} from '@2026-p4-fe/ui';

/**
 * Shared tab bar for tabs that change the URL (T-06 / SPEC-navigation-page-header §4).
 * Renders nothing when there are fewer than two tabs.
 *
 * TODO(ui-kit#K13): GenericNavTabs in-app routes (routerLink + queryParams per item and active state).
 */
@Component({
  selector: 'app-route-tabs',
  imports: [GenericNavTabLink, GenericNavTabs, RouterLink],
  template: `
    @if (items().length >= 2) {
      <generic-nav-tabs
        [items]="navItems()"
        [activeId]="effectiveActiveId()"
        [align]="align()"
        [navLabel]="navLabel()"
      >
        <ng-template genericNavTabLink let-item let-active="active">
          <a
            class="tpi-tab"
            [routerLink]="item.href"
            [queryParams]="queryParams() ?? null"
            [attr.aria-current]="active ? 'page' : null"
          >
            {{ item.label }}
            @if (item.count !== undefined) {
              <span class="tpi-count">{{ item.count }}</span>
            }
          </a>
        </ng-template>
      </generic-nav-tabs>
    }
  `,
  styles: `
    :host {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteTabsComponent {
  private readonly router = inject(Router, { optional: true });

  private readonly url = ((): Signal<string> | undefined => {
    const router = this.router;
    return router
      ? toSignal(
          router.events.pipe(
            filter((event): event is NavigationEnd => event instanceof NavigationEnd),
            map(() => router.url),
            startWith(router.url),
          ),
          { initialValue: router.url },
        )
      : undefined;
  })();

  /** Tab destinations; renders nothing with fewer than two tabs. */
  readonly items = input<readonly GenericNavTabItem[]>([]);
  /** Accessible name for this navigation landmark. */
  readonly navLabel = input.required<string>();
  /** Horizontal alignment forwarded to generic-nav-tabs. */
  readonly align = input<GenericTabsAlign>('start');
  /** Explicit active tab ID when the active tab is not the URL match. */
  readonly activeId = input<string>();
  /** Query params forwarded to each link. */
  readonly queryParams = input<Params | null>(null);

  protected readonly navItems = computed(() => this.items() as GenericNavTabItem[]);

  protected readonly effectiveActiveId = computed(() => {
    const explicit = this.activeId();
    if (explicit !== undefined) return explicit;
    const url = this.url?.()?.split(/[?#]/)[0] ?? '';
    // Longest matching href wins, so a parent tab does not shadow its child tabs.
    const item = this.items()
      .filter(i => i.href !== undefined && (i.href === url || url.startsWith(`${i.href}/`)))
      .sort((a, b) => (b.href?.length ?? 0) - (a.href?.length ?? 0))[0];
    return item?.id ?? '';
  });
}
