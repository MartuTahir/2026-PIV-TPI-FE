import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';

import {
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericPagination,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { Role } from '../../../../core/models/auth.model';
import { PAGE_SIZE } from '../../../../core/pagination';
import { TermsService } from '../../data-access/terms.service';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/**
 * Public, discreet, collapsed-by-default list of every retired terms version
 * (DEC-T14). Each row expands to its own full text, fetched lazily. Not a
 * primary navigation item — just a transparency drawer in the profile.
 */
@Component({
  selector: 'app-terms-history',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericPagination,
    GenericSpinner,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './terms-history.component.html',
  styleUrl: './terms-history.component.css',
})
export class TermsHistoryComponent {
  private readonly termsService = inject(TermsService);

  /** Section shown when a past version is expanded. */
  readonly role = input.required<Role>();

  protected readonly pageSize = PAGE_SIZE.list;
  protected readonly page = signal(0);
  protected readonly historyResource = this.termsService.historyResource(this.page, this.pageSize);

  protected readonly openVersionCode = signal<string | null>(null);
  protected readonly versionResource = this.termsService.versionResource(this.openVersionCode);

  protected toggleVersion(versionCode: string, open: boolean): void {
    this.openVersionCode.set(open ? versionCode : null);
  }
}
