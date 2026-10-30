import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButtonStyle, GenericCallout, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CourseAccountingService } from '../../../accounting/data-access/course-accounting.service';
import { BackpackSummaryComponent } from '../../../accounting/ui/backpack-summary/backpack-summary.component';
import { CourseAuctionsStudentService } from '../../data-access/course-auctions-student.service';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { GoalStudentCardComponent } from '../../ui/goal-student-card/goal-student-card.component';
import { CatalogPageComponent } from '../catalog-page/catalog-page.component';
import { CourseChestsStudentPageComponent } from '../course-chests-student-page/course-chests-student-page.component';

/**
 * The student's course store on one page: the live auction (only while there is one), the shop,
 * the chests and the course goal, with the course backpack beside them. Auctions and goals keep
 * their own pages behind "Ver todas"; arranging the backpack stays on the equipment screen.
 */
@Component({
  selector: 'app-course-store-page',
  imports: [
    RouterLink,
    GenericButtonStyle,
    GenericCallout,
    GenericTitle,
    TPipe,
    BackpackSummaryComponent,
    CatalogPageComponent,
    CourseChestsStudentPageComponent,
    GoalStudentCardComponent,
  ],
  template: `
    <section class="store">
      @if (liveAuction(); as auction) {
        <generic-callout
          tone="info"
          [title]="
            auction.lot?.name
              ? ('marketplace.store.liveAuction' | t: { name: auction.lot?.name })
              : ('marketplace.store.liveAuctionUnnamed' | t)
          "
        >
          <div class="strip">
            <p>{{ 'marketplace.store.liveAuctionHint' | t }}</p>
            <a genericButton variant="primary" size="sm" routerLink="auctions">
              {{ 'marketplace.store.bid' | t }}
            </a>
          </div>
        </generic-callout>
      }

      <div class="columns">
        <div class="main">
          <section class="block" aria-labelledby="store-shop-title">
            <header class="block-head">
              <generic-title class="tpi-sr-only" [level]="2" id="store-shop-title">
                {{ 'marketplace.store.shopTitle' | t }}
              </generic-title>
              <p class="hint">{{ 'marketplace.store.shopSubtitle' | t }}</p>
            </header>
            <app-catalog-page [courseId]="courseId()" [embedded]="true" />
          </section>

          <!-- ponytail: chests stay their own block until the team decides whether they mix with the offers. -->
          <app-course-chests-student-page [courseId]="courseId()" [embedded]="true" />

          @if (openGoal(); as goal) {
            <section class="block" aria-labelledby="store-goal-title">
              <header class="block-head">
                <generic-title [level]="2" id="store-goal-title">
                  {{ 'marketplace.store.goalTitle' | t }}
                </generic-title>
                <a genericButton variant="link" size="sm" routerLink="goals">
                  {{ 'marketplace.dashboard.viewGoals' | t }}
                </a>
              </header>
              <app-goal-student-card [courseId]="courseId()" [goal]="goal" />
            </section>
          }
        </div>

        @if (backpack(); as course) {
          <aside class="block backpack" aria-labelledby="store-backpack-title">
            <generic-title [level]="2" id="store-backpack-title">
              {{ 'marketplace.store.backpackTitle' | t }}
            </generic-title>
            <app-backpack-summary [course]="course" />
            <nav class="backpack-links" [attr.aria-label]="'marketplace.store.backpackTitle' | t">
              <a genericButton variant="secondary" size="sm" routerLink="inventory/equipment">
                {{ 'marketplace.store.backpackArrange' | t }}
              </a>
              <a genericButton variant="link" size="sm" routerLink="inventory/movements">
                {{ 'accounting.movements.title' | t }}
              </a>
              <a genericButton variant="link" size="sm" routerLink="orders">
                {{ 'marketplace.purchases.title' | t }}
              </a>
            </nav>
          </aside>
        }
      </div>
    </section>
  `,
  styleUrl: './course-store-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseStorePageComponent {
  readonly courseId = input.required<string>();

  private readonly auctions = inject(CourseAuctionsStudentService).openAuctions(() =>
    this.courseId(),
  );
  private readonly goals = inject(CourseGoalsStudentService).list(
    () => this.courseId(),
    () => ({ page: 0, size: 1, statuses: ['OPEN'], sort: 'CLOSES_AT' }),
  );

  /** The open auction that closes first (the service orders them by nearest close). */
  protected readonly liveAuction = computed(
    () => (this.auctions.value() ?? []).find(auction => auction.status === 'OPEN') ?? null,
  );

  /** The course backpack, only for whoever has one here (a student). */
  private readonly hasBackpack = inject(CourseMarketContextService).canSeeOwnInventory;
  private readonly accounting = inject(CourseAccountingService).courseAccounting(() =>
    this.hasBackpack() ? this.courseId() : undefined,
  );
  protected readonly backpack = computed(() => this.accounting.value() ?? null);

  /** The open goal that closes first; the block is left out when there is none. */
  protected readonly openGoal = computed(() => this.goals.value()?.content[0] ?? null);
}
