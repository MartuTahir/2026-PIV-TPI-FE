import { NgTemplateOutlet } from '@angular/common';
import { injectStudentMarketLink } from '../../data-access/student-market-link';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import { TPipe } from '../../../../core/i18n';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { MarketResourcesBarComponent } from '../../ui/market-resources-bar/market-resources-bar.component';
import { MarketSectionCardComponent } from '../../ui/market-section-card/market-section-card.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { CatalogPageComponent } from '../catalog-page/catalog-page.component';

/** Course showcase using the catalog's purchase flow and the student's Accounting resources. */
@Component({
  selector: 'app-market-dashboard-page',
  host: { 'data-market-viewport': '' },
  imports: [
    NgTemplateOutlet,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericEmptyState,
    GenericSkeleton,
    RouterLink,
    MarketResourcesBarComponent,
    CatalogPageComponent,
    MarketHeaderComponent,
    MarketSectionCardComponent,
  ],
  template: `
    <section class="showcase">
      <app-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showInventory()"
      >
        <ng-container [ngTemplateOutlet]="catalog()?.purchaseTracking() ?? null" />
      </app-market-header>
      @if (showInventory()) {
        <section
          class="resources"
          aria-live="polite"
          [attr.aria-label]="'marketplace.resources.summary' | t"
          [attr.aria-busy]="accountLoading() || inventory.isLoading()"
        >
          @if (accountLoading() || inventory.isLoading()) {
            <generic-skeleton variant="text" [lines]="2" aria-hidden="true" />
            <p class="tpi-sr-only">{{ 'marketplace.misc.inventory.loading' | t }}</p>
          } @else if (accountError() || inventory.error()) {
            <generic-empty-state
              [title]="'marketplace.misc.inventory.loadFailedTitle' | t"
              [description]="'marketplace.misc.inventory.loadFailedDescription' | t"
            >
              <generic-button action variant="ghost" size="sm" (click)="retryResources()">
                {{ 'marketplace.misc.inventory.retry' | t }}
              </generic-button>
            </generic-empty-state>
          } @else if (account(); as state) {
            <app-market-resources-bar
              [lives]="state.currentLives"
              [maxLives]="state.maxLives"
              [shields]="shields()"
              [items]="ownedItems().length"
            />
          }
        </section>
      }
      <div class="dashboard" [class.no-shop]="!showInventory() && !canManageCatalog()">
        @if (showInventory()) {
          <generic-card class="shop-widget" padding="md">
            <app-catalog-page
              [courseId]="courseId()"
              [showcase]="true"
              (resourcesChanged)="retryResources()"
            />
          </generic-card>
        } @else if (canManageCatalog()) {
          <generic-card class="shop-widget manage-widget" padding="md">
            <generic-empty-state
              [title]="'marketplace.manage.heading' | t"
              [description]="'marketplace.manage.subtitle' | t"
            >
              <a
                genericButton
                action
                variant="gold"
                size="sm"
                [routerLink]="['/marketplace/manage', courseId()]"
              >
                {{ 'marketplace.misc.vitrina.manage' | t }}
              </a>
            </generic-empty-state>
          </generic-card>
        }

        <app-market-section-card
          icon="clock"
          [heading]="'marketplace.dashboard.teasers.auction' | t"
          [description]="'marketplace.dashboard.auctionDescription' | t"
          [link]="marketLink(courseId(), 'auctions')"
          [linkLabel]="'marketplace.dashboard.viewAuctions' | t"
          [helpTopic]="helpTopics.auctions"
        />
        <app-market-section-card
          icon="users"
          [heading]="'marketplace.dashboard.teasers.community' | t"
          [description]="'marketplace.dashboard.communityDescription' | t"
          [link]="marketLink(courseId(), 'goals')"
          [linkLabel]="'marketplace.dashboard.viewGoals' | t"
          [helpTopic]="helpTopics.communityGoals"
        />
        <app-market-section-card
          icon="key"
          [heading]="'marketplace.dashboard.teasers.chest' | t"
          [description]="'marketplace.dashboard.chestsDescription' | t"
          [helpTopic]="helpTopics.chests"
        />
      </div>
    </section>
  `,
  styleUrl: './market-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketDashboardPageComponent {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  protected readonly catalog = viewChild(CatalogPageComponent);
  readonly marketLink = injectStudentMarketLink();
  private readonly headerData = inject(MarketHeaderDataService);
  private readonly context = inject(CourseMarketContextService);

  readonly courseId = input.required<string>();
  readonly courseName = this.context.courseName(() => this.courseId());
  readonly showInventory = this.context.canSeeOwnInventory;
  readonly canManageCatalog = this.context.canManageCatalog;
  private readonly ownCourse = (): string | undefined =>
    this.showInventory() ? this.courseId() : undefined;
  readonly account = computed(() => this.headerData.accountOf(this.ownCourse()));
  readonly accountLoading = computed(() => this.headerData.accountLoadingOf(this.ownCourse()));
  readonly accountError = computed(() => this.headerData.accountErrorOf(this.ownCourse()));
  private readonly api = inject(AccountingApiService);
  readonly inventory = this.api.myItemsResource(this.ownCourse);
  readonly ownedItems = computed(() =>
    this.inventory.error()
      ? []
      : (this.inventory.value()?.items ?? []).filter(item => item.status !== 'CONSUMED'),
  );
  readonly shields = computed(
    () => this.ownedItems().filter(item => item.itemType === 'SHIELD').length,
  );

  protected retryResources(): void {
    this.headerData.reloadAccount();
    this.inventory.reload();
  }
}
