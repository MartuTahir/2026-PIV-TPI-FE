import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { GenericNavTabItem, GenericNavTabLink, GenericNavTabs } from '@2026-p4-fe/ui';
import { filter, map } from 'rxjs';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { pollEvery } from '../../../../core/utils/poll-every';
import { injectStudentMarketLink } from '../../data-access/student-market-link';
import { COURSE_MARKET_SECTIONS } from '../../ui/course-market-header/course-market-header.component';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { MarketReturnService } from '../../data-access/market-return.service';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';

/** Milliseconds between silent wallet balance polls for students in the market. */
export const MARKET_BALANCE_POLL_MS = 15_000;

/** One data boundary for the header of every course market tab. */
@Component({
  selector: 'app-market-header',
  imports: [
    NgTemplateOutlet,
    CourseMarketHeaderComponent,
    GenericNavTabs,
    GenericNavTabLink,
    RouterLink,
    TPipe,
  ],
  template: `
    <ng-template #purchaseTracking><ng-content /></ng-template>
    @if (embedded) {
      <header class="head">
        <p class="eyebrow">{{ 'marketplace.professor.nav.eyebrow' | t }}</p>
        <generic-nav-tabs
          class="tabs"
          [items]="items()"
          [activeId]="activeSection()"
          [navLabel]="'marketplace.misc.header.sectionsAria' | t"
        >
          <ng-template genericNavTabLink let-item let-active="active">
            <a
              class="tpi-tab"
              [routerLink]="item.href"
              [attr.aria-current]="active ? 'page' : null"
            >
              {{ item.label }}
            </a>
          </ng-template>
        </generic-nav-tabs>
        <div class="purchase-tracking"><ng-container [ngTemplateOutlet]="purchaseTracking" /></div>
      </header>
      <h1 class="tpi-sr-only">{{ heading() }}</h1>
    } @else {
      <app-course-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showInventory()"
        [courses]="data.courses()"
        [coursesLoading]="data.assigned.isLoading()"
        [balance]="balance()"
        [reservedBalance]="reserved()"
        [returnTo]="returnTo()"
        [walletFailed]="data.accountErrorOf(courseId())"
        (retryWallet)="data.reloadAccount()"
      >
        <ng-container [ngTemplateOutlet]="purchaseTracking" />
      </app-course-market-header>
    }
  `,
  styleUrl: '../../ui/manage-market-header/manage-market-header.component.css',
  styles: `
    :host {
      display: block;
    }
    .purchase-tracking {
      grid-column: 3;
      justify-self: end;
      min-width: 0;
    }
    @media (width <= 64rem) {
      .purchase-tracking {
        grid-column: 1;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketHeaderComponent {
  protected readonly embedded = !!inject(ActivatedRoute).snapshot.data['embedded'];
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly link = injectStudentMarketLink();
  private readonly url = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  protected readonly activeSection = computed(() => {
    // The segment after `market`: an organisation prefix (`/o/tup/courses/...`) shifts the indexes.
    const segments = this.url().split(/[?#]/)[0].split('/');
    const market = segments.indexOf('market');
    const path = market < 0 ? '' : (segments[market + 1] ?? '');
    return path === 'offers' ? 'catalog' : path || 'showcase';
  });
  protected readonly items = computed<GenericNavTabItem[]>(() => {
    this.i18n.lang();
    return COURSE_MARKET_SECTIONS.filter(
      section => !['inventory', 'orders'].includes(section.path),
    ).map(section => ({
      id: section.path || 'showcase',
      label: this.i18n.t(section.label),
      href: this.link(this.courseId(), ...(section.path ? [section.path] : [])).join('/'),
    }));
  });
  protected readonly heading = computed(() => {
    this.i18n.lang();
    const section = COURSE_MARKET_SECTIONS.find(item => item.path === this.activeSection());
    return `${this.i18n.t(section?.label ?? 'marketplace.misc.header.section.showcase')} · ${this.courseName() ?? ''}`;
  });
  readonly courseId = input.required<string>();
  readonly courseName = input<string | null>(null);
  /** Personal money and purchase history are only available to students. */
  readonly showInventory = input(true);
  protected readonly data = inject(MarketHeaderDataService);
  private readonly wallet = computed(() => this.data.walletOf(this.courseId()));
  protected readonly balance = computed(() => this.wallet()?.available ?? null);
  protected readonly reserved = computed(() => this.wallet()?.reserved ?? null);
  private readonly marketReturn = inject(MarketReturnService);
  /** The 3D world unit the market was opened from (#1369). */
  protected readonly returnTo = computed(() => this.marketReturn.returnUrlFor(this.courseId()));

  constructor() {
    effect(() => {
      const courseId = this.showInventory() ? this.courseId() : undefined;
      if (courseId !== undefined && untracked(() => this.data.accountOf(courseId) !== undefined)) {
        this.data.refreshOpenAccount();
      }
      this.data.openAccount(courseId);
    });

    pollEvery(
      () => {
        if (this.showInventory()) {
          this.data.refreshOpenAccount();
        }
      },
      {
        intervalMs: MARKET_BALANCE_POLL_MS,
        isBusy: () => this.data.accountLoadingOf(this.courseId()),
      },
    );
  }
}
