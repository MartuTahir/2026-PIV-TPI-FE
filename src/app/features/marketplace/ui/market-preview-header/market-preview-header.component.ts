import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  GenericBreadcrumb,
  GenericBreadcrumbItem,
  GenericDropdown,
  GenericIcon,
  GenericItemIcon,
  GenericMenuItem,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { PREVIEW_COURSES, PREVIEW_RESERVED_COINS } from '../../data-access/market-preview.models';

type PreviewSection = 'showcase' | 'store' | 'goals' | 'auctions' | 'chests' | 'orders';

const SECTION_LABELS: Record<PreviewSection, string> = {
  showcase: 'marketplace.misc.header.section.showcase',
  store: 'marketplace.preview.tabs.store',
  auctions: 'marketplace.misc.header.section.auctions',
  goals: 'marketplace.misc.header.section.goals',
  chests: 'marketplace.preview.tabs.chests',
  orders: 'marketplace.purchases.title',
};

/** Mock route of each section that takes the course as a path param. */
const SECTION_PATHS: Record<Exclude<PreviewSection, 'showcase'>, string> = {
  store: '/market-preview/shop',
  auctions: '/market-preview/auctions',
  goals: '/market-preview/goals',
  chests: '/market-preview/chests',
  orders: '/market-preview/orders',
};

interface PreviewTabLink {
  readonly id: string;
  readonly label: string;
  readonly link: string[];
  readonly query?: Record<string, string>;
}

/**
 * Head shared by the preview's Vitrina, Tienda, Metas and Mis compras: Inicio › course › section, the course
 * switcher and the coins on one line, then the market tabs. Only the last crumb and the
 * selected tab change between the two pages. Switching course navigates, so the URL holds it.
 */
@Component({
  selector: 'app-market-preview-header',
  imports: [
    GenericBreadcrumb,
    GenericDropdown,
    GenericIcon,
    GenericItemIcon,
    GenericTooltip,
    RouterLink,
    TPipe,
  ],
  template: `
    <header class="head">
      <generic-breadcrumb
        [items]="crumbs()"
        [showHome]="true"
        (homeClick)="go('/dashboard')"
        (itemClick)="go($event.href)"
      />
      <div class="tools">
        <!-- The trigger reads as the current course; the group says what it switches. -->
        <div role="group" [attr.aria-label]="'marketplace.preview.courseSelect' | t">
          <generic-dropdown
            [label]="course().name"
            [items]="courseItems()"
            align="right"
            (itemSelect)="changeCourse($event.id)"
          >
            <generic-icon name="book" [size]="18" />
          </generic-dropdown>
        </div>
        <!-- Available coins (already net of the reserved ones) and, only when there are
             any, the coins held by purchases still in progress. -->
        <generic-tooltip
          [text]="'marketplace.preview.wallet.tooltip' | t"
          [disabled]="reserved() === 0"
          position="bottom"
        >
          <a class="wallet" routerLink="/accounting">
            <span class="part">
              <generic-item-icon kind="coin" [size]="20" />
              @if (reserved() > 0) {
                {{ 'marketplace.preview.wallet.available' | t: { n: balance() } }}
              } @else {
                {{ 'marketplace.preview.store.coins' | t: { n: balance() } }}
              }
            </span>
            @if (reserved() > 0) {
              <span class="part reserved">
                <generic-icon name="lock" [size]="16" />
                {{ 'marketplace.preview.wallet.reserved' | t: { n: reserved() } }}
              </span>
            }
          </a>
        </generic-tooltip>
      </div>
    </header>
    <h1 class="tpi-sr-only">{{ heading() }}</h1>
    <nav class="tpi-tabs" [attr.aria-label]="'marketplace.misc.header.sectionsAria' | t">
      @for (tab of tabs(); track tab.id) {
        <a
          class="tpi-tab"
          [routerLink]="tab.link"
          [queryParams]="tab.query"
          [attr.aria-current]="tab.id === section() ? 'page' : null"
        >
          {{ tab.label | t }}
        </a>
      }
    </nav>
  `,
  styleUrl: './market-preview-header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewHeaderComponent {
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);

  readonly courseId = input.required<string>();
  readonly section = input.required<PreviewSection>();
  readonly balance = input.required<number>();
  /** Coins held by purchases in progress; the mock takes them from its orders. */
  readonly reserved = input(PREVIEW_RESERVED_COINS);

  /** The trigger names the current course: the menu lists the other ones. */
  protected readonly courseItems = computed((): GenericMenuItem[] =>
    PREVIEW_COURSES.filter(course => course.id !== this.courseId()).map(course => ({
      id: course.id,
      label: course.name,
    })),
  );

  protected readonly course = computed(
    () => PREVIEW_COURSES.find(course => course.id === this.courseId()) ?? PREVIEW_COURSES[0],
  );

  private readonly sectionLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t(SECTION_LABELS[this.section()]);
  });

  /** Inicio › course › section; in the mock the course opens its showcase. */
  protected readonly crumbs = computed((): GenericBreadcrumbItem[] => [
    {
      id: 'course',
      label: this.course().name,
      href: `/market-preview?course=${encodeURIComponent(this.courseId())}`,
    },
    { id: 'section', label: this.sectionLabel() },
  ]);

  protected readonly heading = computed(() => `${this.sectionLabel()} · ${this.course().name}`);

  protected readonly tabs = computed((): PreviewTabLink[] => {
    const id = this.courseId();
    return [
      {
        id: 'showcase',
        label: 'marketplace.misc.header.section.showcase',
        link: ['/market-preview'],
        query: { course: id },
      },
      { id: 'store', label: 'marketplace.preview.tabs.store', link: ['/market-preview/shop', id] },
      {
        id: 'auctions',
        label: 'marketplace.misc.header.section.auctions',
        link: ['/market-preview/auctions', id],
      },
      {
        id: 'goals',
        label: 'marketplace.misc.header.section.goals',
        link: ['/market-preview/goals', id],
      },
      {
        id: 'chests',
        label: 'marketplace.preview.tabs.chests',
        link: ['/market-preview/chests', id],
      },
      { id: 'orders', label: 'marketplace.purchases.title', link: ['/market-preview/orders', id] },
    ];
  });

  protected changeCourse(id: string): void {
    const section = this.section();
    if (section === 'showcase') {
      void this.router.navigate(['/market-preview'], { queryParams: { course: id } });
    } else {
      void this.router.navigate([SECTION_PATHS[section], id]);
    }
  }

  protected go(href: string | undefined): void {
    if (href) void this.router.navigateByUrl(href);
  }
}
