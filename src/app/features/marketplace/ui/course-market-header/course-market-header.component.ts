import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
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
import { filter, map } from 'rxjs';

/** A section of the course market, under `/marketplace/course/:courseId`. */
export interface CourseMarketSection {
  readonly path: '' | 'catalog' | 'auctions' | 'goals' | 'chests' | 'inventory' | 'orders';
  readonly label: string;
}

export const COURSE_MARKET_SECTIONS: readonly CourseMarketSection[] = [
  { path: '', label: 'marketplace.misc.header.section.showcase' },
  { path: 'catalog', label: 'marketplace.header.tabs.store' },
  { path: 'auctions', label: 'marketplace.misc.header.section.auctions' },
  { path: 'goals', label: 'marketplace.misc.header.section.goals' },
  { path: 'chests', label: 'marketplace.header.tabs.chests' },
  { path: 'inventory', label: 'marketplace.misc.header.section.inventory' },
  { path: 'orders', label: 'marketplace.purchases.title' },
];

/** Shared market header using the approved preview layout and real course data. */
@Component({
  selector: 'app-course-market-header',
  imports: [
    RouterLink,
    RouterLinkActive,
    GenericBreadcrumb,
    GenericDropdown,
    GenericIcon,
    GenericItemIcon,
    GenericTooltip,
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
        <div role="group" [attr.aria-label]="'marketplace.header.courseSelect' | t">
          <generic-dropdown
            [label]="displayName()"
            [items]="courseItems()"
            align="right"
            (itemSelect)="changeCourse($event.id)"
          >
            <generic-icon name="book" [size]="18" />
          </generic-dropdown>
        </div>
        <!-- Available coins (already net of the reserved ones) and, only when there are
             any, the coins held by purchases still in progress. -->
        @if (hasWallet()) {
          <generic-tooltip
            [text]="'marketplace.header.wallet.tooltip' | t"
            [disabled]="reserved() === 0"
            position="bottom"
          >
            <a class="wallet" routerLink="/accounting">
              <span class="part">
                <generic-item-icon kind="coin" [size]="20" />
                @if (reserved() > 0) {
                  {{ 'marketplace.header.wallet.available' | t: { n: coins() } }}
                } @else {
                  {{ 'marketplace.header.coins' | t: { n: coins() } }}
                }
              </span>
              @if (reserved() > 0) {
                <span class="part reserved">
                  <generic-icon name="lock" [size]="16" />
                  {{ 'marketplace.header.wallet.reserved' | t: { n: reservedText() } }}
                </span>
              }
            </a>
          </generic-tooltip>
        }
      </div>
    </header>
    <h1 class="tpi-sr-only">{{ heading() }}</h1>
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
  readonly courseName = input<string | null>(null);
  readonly showInventory = input(true);
  readonly balance = input<number | null | undefined>(undefined);
  readonly reservedBalance = input<number | null | undefined>(undefined);
  readonly courses = input<readonly { readonly id: string; readonly name: string }[]>([]);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  readonly sections = COURSE_MARKET_SECTIONS;
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly visibleSections = computed(() =>
    this.sections.filter(
      section => !['orders', 'inventory'].includes(section.path) || this.showInventory(),
    ),
  );
  readonly displayName = computed(() => {
    this.i18n.lang();
    const given = this.courseName();
    if (given) return given;
    return (
      this.courses().find(course => course.id === this.courseId())?.name ??
      this.i18n.t('marketplace.misc.header.course')
    );
  });
  protected readonly courseItems = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    // The trigger already names the current course: the menu lists the other enrolled ones.
    const courses = this.courses();
    const otherCourses = courses
      .filter(course => course.id !== this.courseId())
      .map(course => ({ id: course.id, label: course.name }));

    if (otherCourses.length > 0 || courses.length !== 1) return otherCourses;

    return [
      {
        id: 'no-other-courses',
        label: this.i18n.t('marketplace.header.noOtherCourses'),
        disabled: true,
      },
    ];
  });
  protected readonly crumbs = computed((): GenericBreadcrumbItem[] => {
    this.i18n.lang();
    const section = this.sections.find(section => section.path === this.currentSection());
    return [
      {
        id: 'course',
        label: this.displayName(),
        href: '/marketplace/course/' + encodeURIComponent(this.courseId()),
      },
      {
        id: 'section',
        label: this.i18n.t(section?.label ?? 'marketplace.misc.header.section.showcase'),
      },
    ];
  });
  /** The wallet chip is hidden while the balance is unknown or unavailable. */
  protected readonly hasWallet = computed(() => typeof this.balance() === 'number');
  protected readonly coins = computed(() => this.format(this.balance() ?? 0));
  protected readonly reserved = computed(() => this.reservedBalance() ?? 0);
  protected readonly reservedText = computed(() => this.format(this.reserved()));
  protected readonly heading = computed(() => {
    this.i18n.lang();
    const section = this.sections.find(candidate => candidate.path === this.currentSection());
    const label = this.i18n.t(section?.label ?? 'marketplace.misc.header.section.showcase');
    return `${label} · ${this.displayName()}`;
  });
  readonly links = computed(() => {
    const base = ['/marketplace/course', this.courseId()];
    return Object.fromEntries(
      this.sections.map(section => [section.path, section.path ? [...base, section.path] : base]),
    ) as Record<CourseMarketSection['path'], string[]>;
  });
  private format(amount: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(amount);
  }
  private currentSection(): CourseMarketSection['path'] {
    const path = this.currentUrl().split('?')[0].split('/')[4] ?? '';
    if (path === 'offers') return 'catalog';
    return this.sections.find(section => section.path === path)?.path ?? '';
  }
  protected changeCourse(id: string): void {
    const section = this.currentSection();
    void this.router.navigate(['/marketplace/course', id, ...(section ? [section] : [])]);
  }
  protected go(href: string | undefined): void {
    if (href) void this.router.navigateByUrl(href);
  }
}
