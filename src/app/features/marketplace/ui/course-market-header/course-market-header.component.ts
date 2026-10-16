import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { GenericItemIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { EconomyBreadcrumbComponent } from '../../../../core/layout/economy-breadcrumb/economy-breadcrumb.component';
import { I18nPort, TPipe } from '../../../../core/i18n';

/** A section of the course market, under `/marketplace/course/:courseId`. */
export interface CourseMarketSection {
  readonly path: '' | 'auctions' | 'goals' | 'inventory' | 'orders';
  readonly label: string;
}

export const COURSE_MARKET_SECTIONS: readonly CourseMarketSection[] = [
  { path: '', label: 'marketplace.misc.header.section.showcase' },
  { path: 'auctions', label: 'marketplace.misc.header.section.auctions' },
  { path: 'goals', label: 'marketplace.misc.header.section.goals' },
  { path: 'inventory', label: 'marketplace.misc.header.section.inventory' },
  { path: 'orders', label: 'marketplace.purchases.title' },
];

/**
 * Head of every page of the course market hub: the breadcrumb
 * (which carries the course name), what its coins are for, the wallet of the student in that course
 * and the navigation between the market sections. Every section page renders
 * it, so the course stays in sight.
 */
@Component({
  selector: 'app-course-market-header',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    EconomyBreadcrumbComponent,
    GenericItemIcon,
    GenericTooltip,
    TPipe,
  ],
  template: `
    <div class="head-block">
      <app-economy-breadcrumb
        [section]="{ label: marketLabel(), href: '/marketplace' }"
        [course]="displayName()"
      />

      <header class="page-head">
        <div class="head-text">
          <h1 class="sr-only">{{ displayName() }}</h1>
          <p class="subtitle">{{ 'marketplace.misc.header.subtitle' | t }}</p>
        </div>
        @if (wallet(); as coins) {
          <div class="head-tools">
            <generic-tooltip [text]="'marketplace.misc.header.walletTitle' | t">
              <a class="wallet" routerLink="/accounting">
                <generic-item-icon kind="coin" [size]="20" />
                <span>
                  <b class="num">{{ coins.amount }}</b>
                  {{ ' ' }}
                  {{ coins.unit }}
                </span>
              </a>
            </generic-tooltip>
          </div>
        }
      </header>
    </div>

    <nav class="tpi-tabs" [attr.aria-label]="'marketplace.misc.header.sectionsAria' | t">
      @for (section of visibleSections(); track section.path) {
        <a
          class="tpi-tab"
          [routerLink]="links()[section.path]"
          routerLinkActive
          [routerLinkActiveOptions]="{ exact: true }"
          ariaCurrentWhenActive="page"
        >
          {{ section.label | t }}
        </a>
      }
    </nav>
  `,
  styleUrl: './course-market-header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseMarketHeaderComponent {
  readonly courseId = input.required<string>();

  /** Display name of the course; `null` while unknown (loading or failed). */
  readonly courseName = input<string | null>(null);

  /** Whether to offer "Mi inventario"; only students have an own inventory. */
  readonly showInventory = input(true);

  /** Coins of the student in this course; the wallet chip hides while it is unknown (`undefined`/`null`). */
  readonly balance = input<number | null | undefined>(undefined);

  private readonly i18n = inject(I18nPort);

  readonly sections = COURSE_MARKET_SECTIONS;

  protected readonly marketLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('marketplace.misc.header.market');
  });

  readonly visibleSections = computed(() =>
    this.sections.filter(
      section =>
        (section.path !== 'inventory' && section.path !== 'orders') || this.showInventory(),
    ),
  );

  readonly displayName = computed(() => {
    this.i18n.lang();
    const name = this.courseName();
    return name !== null && name !== '' ? name : this.i18n.t('marketplace.misc.header.course');
  });

  protected readonly wallet = computed(() => {
    this.i18n.lang();
    const coins = this.balance();
    return typeof coins === 'number'
      ? {
          amount: new Intl.NumberFormat(this.i18n.locale()).format(coins),
          unit: this.i18n.t(`marketplace.misc.header.${coins === 1 ? 'coinOne' : 'coinMany'}`),
        }
      : null;
  });

  /** Link of every section, rebuilt only when the course changes. */
  readonly links = computed(() => {
    const base = ['/marketplace/course', this.courseId()];
    return Object.fromEntries(
      this.sections.map(section => [section.path, section.path ? [...base, section.path] : base]),
    ) as Record<CourseMarketSection['path'], string[]>;
  });
}
