import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { BankService } from '../../data-access/bank.service';
import { CourseInventoryCardComponent } from '../../ui/course-inventory-card/course-inventory-card.component';
import { UserInventorySummaryComponent } from '../../ui/user-inventory-summary/user-inventory-summary.component';

/** Container page: inventory of the current user, one full-width card per course. */
@Component({
  selector: 'app-inventory-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    CourseInventoryCardComponent,
    UserInventorySummaryComponent,
  ],
  templateUrl: './inventory-page.component.html',
  styleUrl: './inventory-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryPageComponent {
  protected readonly bankService = inject(BankService);
  readonly inventory = this.bankService.userInventory;
}
