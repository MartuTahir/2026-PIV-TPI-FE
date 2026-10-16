import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericEmptyState, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { courseBalance } from '../../data-access/course-balance';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CourseMarketHeaderComponent } from '../../ui/course-market-header';

/** Outline icon of the section's empty state. */
export type ComingSoonIcon = 'clock' | 'users';

/**
 * Section of the course market whose backend does not exist yet (auctions,
 * collaborative goals). Keeps the hub header and says the section has nothing
 * to show yet, without mock data. The route data sets the section copy and icon.
 */
@Component({
  selector: 'app-course-market-coming-soon-page',
  standalone: true,
  imports: [GenericEmptyState, GenericIcon, CourseMarketHeaderComponent],
  template: `
    <section class="course-market-page">
      <app-course-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showInventory()"
        [balance]="balance()"
      />

      <generic-empty-state [title]="titleText()" [description]="descriptionText()">
        <generic-icon icon [name]="iconName() === 'users' ? 'users' : 'clock'" [size]="28" />
      </generic-empty-state>
    </section>
  `,
  styleUrl: './course-market-coming-soon-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseMarketComingSoonPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly context = inject(CourseMarketContextService);
  private readonly accounting = inject(AccountingService).userAccounting;

  readonly courseId = input.required<string>();

  /** Section title from the route data; see the picker page for the fallback reason. */
  readonly title = input<string>();

  /** Section description from the route data. */
  readonly description = input<string>();

  /** Section icon from the route data. */
  readonly icon = input<ComingSoonIcon>();

  readonly titleText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(this.title() ?? 'marketplace.misc.comingSoon.defaultTitle');
  });

  readonly descriptionText = computed(() => {
    this.i18n.lang();
    return this.i18n.t(this.description() ?? 'marketplace.misc.comingSoon.defaultDescription');
  });

  protected readonly iconName = computed<ComingSoonIcon>(() => this.icon() ?? 'clock');

  readonly courseName = this.context.courseName(() => this.courseId());

  readonly showInventory = this.context.canSeeOwnInventory;

  /** Coins of the student in this course, for the wallet chip of the header. */
  readonly balance = computed(() => courseBalance(this.accounting, this.courseId()));
}
