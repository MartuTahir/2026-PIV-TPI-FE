import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericPagination,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../core/format';
import { TPipe } from '../../../../core/i18n';
import { TermsAcceptanceEventType } from '../../../../core/models/auth.model';
import { HelpHintBesideTitleDirective } from '../../../../core/ui/help-hint/help-hint-beside-title.directive';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PAGE_SIZE } from '../../../../core/pagination';
import { TermsService } from '../../data-access/terms.service';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** The caller's own ACCEPTED/REVOKED terms acceptance log, oldest first (DEC-T13/T14). */
@Component({
  selector: 'app-my-terms-history',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    LocalDateTimePipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericPagination,
    GenericSpinner,
    HelpHintBesideTitleDirective,
    HelpHintComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-terms-history.component.html',
  styleUrl: './my-terms-history.component.css',
})
export class MyTermsHistoryComponent {
  private readonly termsService = inject(TermsService);

  protected readonly pageSize = PAGE_SIZE.list;
  protected readonly page = signal(0);
  /** Badge colour of an event: accepted is good, withdrawn is not, and a voided one is neither. */
  protected tone(type: TermsAcceptanceEventType): 'success' | 'danger' | 'neutral' {
    if (type === 'ACCEPTED') return 'success';
    return type === 'REVOKED' ? 'danger' : 'neutral';
  }

  /** First event on the page being shown, 1-based. */
  protected rangeFrom(): number {
    return this.page() * this.pageSize + 1;
  }

  /** Last event on the page being shown, 1-based. */
  protected rangeTo(total: number): number {
    return Math.min((this.page() + 1) * this.pageSize, total);
  }

  protected readonly historyResource = this.termsService.myHistoryResource(
    this.page,
    this.pageSize,
  );
}
