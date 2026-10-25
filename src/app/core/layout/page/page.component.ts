import {
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { Params, UrlTree } from '@angular/router';

import { GenericSubtitle, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort } from '../../i18n';
import { BackLinkComponent } from '../../../shared/ui/back-link/back-link.component';
import { BreadcrumbService } from '../breadcrumb/breadcrumb.service';
import { RouteTabsComponent } from '../route-tabs/route-tabs.component';
import { PAGE_TABS_HOST } from './page-tabs';

let nextInstanceId = 0;

/**
 * Root of a screen (T-06): the back link, the `h1` with its actions, the layout's URL tabs, then the
 * content. The back link and the tabs stay in view under the top bar while the page scrolls; the
 * title row scrolls away. The back link goes to the parent crumb by default, so every screen gets
 * one in the same place; pass `backLink` only when the way back needs something the crumb drops (a
 * tab, filters). Under a layout with URL tabs (`PAGE_TABS_HOST`), `tabsInHeader` draws them under
 * the title, and the screen is a section home with no back link: the tabs are the way across, the
 * breadcrumb the way up. See `docs/design/navigation.md`.
 *
 * TODO(ui-kit#251): replace with GenericPageHeader once the kit ships it.
 */
@Component({
  selector: 'app-page',
  imports: [BackLinkComponent, GenericSubtitle, GenericTitle, RouteTabsComponent],
  template: `
    <section class="page" [attr.aria-labelledby]="titleId">
      <!-- The back link and the tabs stay in view while the page scrolls; the title and actions go. -->
      @if (back(); as back) {
        <app-back-link
          class="pinned"
          [to]="back.to"
          [queryParams]="back.queryParams"
          [label]="back.label"
          [ariaLabel]="back.ariaLabel"
        />
      }
      <header class="head">
        <div class="title-row">
          <div class="titles">
            <!-- The help sits beside the h1, never inside it, so the page keeps its own name. -->
            <div class="heading">
              <generic-title [attr.id]="titleId" [level]="1">{{ title() }}</generic-title>
              <ng-content select="[help]" />
            </div>
            @if (subtitle()) {
              <generic-subtitle>{{ subtitle() }}</generic-subtitle>
            }
          </div>
          <div class="actions"><ng-content select="[actions]" /></div>
        </div>
      </header>
      @if (tabs(); as tabs) {
        <app-route-tabs
          class="pinned"
          [items]="tabs.items"
          [activeId]="tabs.activeId"
          [navLabel]="tabs.navLabel"
        />
      }
      <ng-content />
    </section>
  `,
  styleUrl: './page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageComponent {
  private readonly breadcrumb = inject(BreadcrumbService);
  private readonly i18n = inject(I18nPort);
  private readonly tabsHost = inject(PAGE_TABS_HOST, { optional: true });

  /** The `h1`, already translated. */
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  /** Where back goes when the parent crumb is not enough; leave out to use the parent crumb. */
  readonly backLink = input<string | readonly unknown[] | UrlTree>();
  /** Name of the `backLink` destination ("Funcionalidades"); leave out for a plain "Back". */
  readonly backLabel = input<string>();
  /** Query `backLink` keeps (a tab, filters). Leave out when `backLink` is a `UrlTree`. */
  readonly backQueryParams = input<Params | null>(null);
  /** Draws the layout's URL tabs under the title instead of above the screen. */
  readonly tabsInHeader = input(false, { transform: booleanAttribute });

  protected readonly titleId = `app-page-title-${nextInstanceId++}`;

  protected readonly tabs = computed(() =>
    this.tabsInHeader() ? (this.tabsHost?.tabs() ?? null) : null,
  );

  constructor() {
    // While this page draws the tabs, the layout leaves its own out.
    effect(onCleanup => {
      const host = this.tabsHost;
      if (!host || !this.tabsInHeader()) return;
      host.taken.update(count => count + 1);
      onCleanup(() => host.taken.update(count => count - 1));
    });
  }

  /** The link shows the destination's name; its accessible name says the action. */
  protected readonly back = computed(() => {
    this.i18n.lang();
    // A screen with tabs is a section home: its siblings are the tabs, not a step back.
    if (this.tabs()) return null;
    const parent = this.breadcrumb.parent();
    const explicit = this.backLink();
    const to = explicit ?? parent?.path;
    if (to === undefined) return null;
    // An explicit destination is not the parent crumb, so the parent's name must not stand in for it.
    const name = explicit ? this.backLabel() : parent?.label;
    return {
      to,
      queryParams: explicit ? (this.backQueryParams() ?? null) : null,
      label: name ?? this.i18n.t('common.actions.back'),
      ariaLabel: name ? this.i18n.t('common.actions.backTo', { name }) : undefined,
    };
  });
}
