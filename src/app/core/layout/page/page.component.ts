import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  contentChild,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Params, UrlTree } from '@angular/router';

import { GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort } from '../../i18n';
import { BackLinkComponent } from '../../../shared/ui/back-link/back-link.component';
import { HelpHintComponent } from '../../ui/help-hint/help-hint.component';
import { BreadcrumbService } from '../breadcrumb/breadcrumb.service';
import { RouteTabsComponent } from '../route-tabs/route-tabs.component';
import { PAGE_TABS } from './page-tabs';

let nextInstanceId = 0;

/**
 * Root of a screen (T-06): one header band (the back link, the `h1` with its actions, the layout's
 * URL tabs) that stays in view under the top bar while the page scrolls, then the content. Content
 * that is sticky itself reads `--page-header-bottom` to sit under the band. The back link goes to the parent crumb by default, so every screen gets
 * one in the same place; pass `backLink` only when the way back needs something the crumb drops (a
 * tab, filters). Under a layout with URL tabs (`PAGE_TABS`), the tabs go under the title, the `h1`
 * names their group (the active tab already names the screen) and there is no back link: the tabs
 * are the way across, the breadcrumb the way up. See `docs/design/navigation.md`.
 *
 * TODO(ui-kit#251): replace with GenericPageHeader once the kit ships it.
 */
@Component({
  selector: 'app-page',
  imports: [BackLinkComponent, GenericTitle, HelpHintComponent, RouteTabsComponent],
  template: `
    <section class="page" [attr.aria-labelledby]="titleId">
      <!-- The whole band stays in view while the page scrolls. It is the header element, so the page
           adds no div ahead of the screen's own content (its :first-of-type selectors keep working). -->
      <header #band class="band">
        @if (back(); as back) {
          <app-back-link
            [to]="back.to"
            [queryParams]="back.queryParams"
            [label]="back.label"
            [ariaLabel]="back.ariaLabel"
          />
        }
        <div class="head">
          <div class="title-row">
            <div class="titles">
              <!-- Only the title shows: what the screen is about goes in the "i" beside it, never
                 inside the h1, so the page keeps its own name and the header keeps one height. -->
              <div class="heading">
                <generic-title [attr.id]="titleId" [level]="1">{{ heading() }}</generic-title>
                <ng-content select="[help]" />
                @if (subtitle() && !ownHelp()) {
                  <app-help-hint [title]="heading()" [steps]="[subtitle()!]" />
                }
              </div>
            </div>
            <div class="actions"><ng-content select="[actions]" /></div>
          </div>
        </div>
        @if (tabs(); as tabs) {
          <app-route-tabs
            [items]="tabs.items"
            [activeId]="tabs.activeId"
            [navLabel]="tabs.navLabel"
          />
        }
      </header>
      <ng-content />
    </section>
  `,
  styleUrl: './page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageComponent {
  private readonly breadcrumb = inject(BreadcrumbService);
  private readonly i18n = inject(I18nPort);
  private readonly layoutTabs = inject(PAGE_TABS, { optional: true });

  /** The `h1`, already translated; under a layout with tabs, the group's name shows instead. */
  readonly title = input.required<string>();
  /** What the screen is about, shown in an "i" beside the title (not under it) when the screen
   *  brings no help of its own; with its own help, that help should already say it. */
  readonly subtitle = input<string>();
  /** Where back goes when the parent crumb is not enough; leave out to use the parent crumb. */
  readonly backLink = input<string | readonly unknown[] | UrlTree>();
  /** Name of the `backLink` destination ("Funcionalidades"); leave out for a plain "Back". */
  readonly backLabel = input<string>();
  /** Query `backLink` keeps (a tab, filters). Leave out when `backLink` is a `UrlTree`. */
  readonly backQueryParams = input<Params | null>(null);

  protected readonly titleId = `app-page-title-${nextInstanceId++}`;

  private readonly band = viewChild.required<ElementRef<HTMLElement>>('band');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // Sticky content of the screen sits under the band: the band's bottom edge, kept up to date as
    // the band changes height (a wrapped title row, a back link that appears).
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const band = this.band().nativeElement;
      const publish = (): void => {
        const top = parseFloat(getComputedStyle(band).top) || 0;
        this.host.nativeElement.style.setProperty(
          '--page-header-bottom',
          `${top + band.offsetHeight}px`,
        );
      };
      publish();
      // Without ResizeObserver (old browsers, test DOMs) the first measure stays.
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(publish);
      observer.observe(band);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected readonly ownHelp = contentChild(HelpHintComponent);

  protected readonly tabs = computed(() => this.layoutTabs?.() ?? null);

  protected readonly heading = computed(() => this.tabs()?.title ?? this.title());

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
