import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { GenericIcon, GenericItemIcon, GenericTooltip } from '@2026-p4-fe/ui';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
  stripOrganizationRoutePrefix,
} from '../../../../core/organization/organization-route.util';
import { CourseSwitcherComponent } from '../../../../shared/ui/course-switcher/course-switcher.component';
import { filter, map } from 'rxjs';

/** A section of the course market, under `/courses/:courseId/market`. */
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
    GenericIcon,
    RouterLink,
    CourseSwitcherComponent,
    GenericItemIcon,
    GenericTooltip,
    TPipe,
  ],
  template: `
    <header class="head">
      <div class="tools">
        <!-- Available coins (already net of the reserved ones) and, only when there are
             any, the coins held by purchases still in progress. -->
        @if (hasWallet()) {
          <generic-tooltip
            [text]="'marketplace.header.wallet.tooltip' | t"
            [disabled]="reserved() === 0"
            position="bottom"
          >
            <a class="wallet" routerLink="/accounting" [queryParams]="{ course: courseId() }">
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
                  <generic-item-icon kind="coin" [size]="16" aria-hidden="true" />
                  <generic-icon name="lock" [size]="16" />
                  {{ 'marketplace.header.wallet.reserved' | t: { n: reservedText() } }}
                </span>
              }
            </a>
          </generic-tooltip>
        }
        <!-- Only once the courses are known: an empty list while they load would show the
             name as text and then jump to the dropdown. -->
        @if (!coursesLoading()) {
          <app-course-switcher
            [courses]="courses()"
            [courseId]="courseId()"
            [currentName]="displayName()"
            (courseChange)="changeCourse($event)"
          />
        }
      </div>
    </header>
    <div class="purchase-tracking"><ng-content /></div>
    <h1 class="tpi-sr-only">{{ heading() }}</h1>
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
  /** True while the student's courses load; the course switcher waits for them. */
  readonly coursesLoading = input(false);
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
  readonly displayName = computed(() => {
    this.i18n.lang();
    const given = this.courseName();
    if (given) return given;
    return (
      this.courses().find(course => course.id === this.courseId())?.name ??
      this.i18n.t('marketplace.misc.header.course')
    );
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
  /** `/courses` inside the active organization, like the course tabs, so no link leaves /o/:slug. */
  private readonly coursesPath = computed(() =>
    scopeOrganizationPath(organizationPathPrefix(this.currentUrl()), '/courses'),
  );
  private format(amount: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(amount);
  }
  protected currentSection(): CourseMarketSection['path'] {
    // `/courses/:courseId/market/<section>` once the /o/:slug prefix is off.
    const path = stripOrganizationRoutePrefix(this.currentUrl()).split('/')[4] ?? '';
    if (path === 'offers') return 'catalog';
    return this.sections.find(section => section.path === path)?.path ?? '';
  }
  protected changeCourse(id: string): void {
    const section = this.currentSection();
    void this.router.navigate([this.coursesPath(), id, 'market', ...(section ? [section] : [])]);
  }
  protected go(href: string | undefined): void {
    if (href) void this.router.navigateByUrl(href);
  }
}
