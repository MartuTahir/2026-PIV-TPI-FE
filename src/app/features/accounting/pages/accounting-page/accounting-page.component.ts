import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AccountingService } from '../../data-access/accounting.service';
import { CourseAccountingCardComponent } from '../../ui/course-accounting-card/course-accounting-card.component';
import { UserAccountingSummaryComponent } from '../../ui/user-accounting-summary/user-accounting-summary.component';

/** Container page: accounting of the current user, one full-width card per course. */
@Component({
  selector: 'app-accounting-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    CourseAccountingCardComponent,
    UserAccountingSummaryComponent,
  ],
  templateUrl: './accounting-page.component.html',
  styleUrl: './accounting-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccountingPageComponent {
  protected readonly accountingService = inject(AccountingService);
  readonly accounting = this.accountingService.userAccounting;
}
