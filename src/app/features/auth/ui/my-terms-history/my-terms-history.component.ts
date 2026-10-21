import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericPagination,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { PAGE_SIZE } from '../../../../core/pagination';
import { TermsService } from '../../data-access/terms.service';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** The caller's own ACCEPTED/REVOKED terms acceptance log, oldest first (DEC-T13/T14). */
@Component({
  selector: 'app-my-terms-history',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    DatePipe,
    GenericBadge,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericPagination,
    GenericSpinner,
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
  protected readonly historyResource = this.termsService.myHistoryResource(
    this.page,
    this.pageSize,
  );
}
