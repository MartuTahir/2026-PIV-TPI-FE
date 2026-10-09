import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericPagination,
  GenericSpinner,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HTML_LANG } from '../../../../core/i18n/i18n.models';
import { AccessHistoryEntry, AccessHistoryPage } from '../../data-access/access-history.models';
import { AccessHistoryService } from '../../data-access/access-history.service';

const PAGE_SIZE = 10;

/**
 * "Access history" of the security tab: the caller's own successful logins, newest first,
 * with the place the IP was located at. Read-only and server-paged. It reads its own data,
 * so it only makes a request where it is rendered.
 */
@Component({
  selector: 'app-access-history-panel',
  standalone: true,
  imports: [
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericPagination,
    GenericSpinner,
    GenericTable,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-card>
      <section class="panel" aria-labelledby="profile-access-history-title">
        <h2 id="profile-access-history-title">{{ 'profile.accessHistory.title' | t }}</h2>
        <p class="lead">{{ 'profile.accessHistory.lead' | t }}</p>
        @if (retentionDays(); as days) {
          <p class="lead">{{ 'profile.accessHistory.retention' | t: { days } }}</p>
        }

        @if (loading()) {
          <generic-spinner size="sm" [label]="'profile.accessHistory.loading' | t" />
        } @else if (failed()) {
          <generic-empty-state
            [title]="'profile.accessHistory.errorTitle' | t"
            [description]="'profile.accessHistory.errorDescription' | t"
          />
          <generic-button variant="secondary" size="sm" (click)="retry()">
            {{ 'profile.accessHistory.retry' | t }}
          </generic-button>
        } @else if (entries().length === 0) {
          <p class="empty" role="status">{{ 'profile.accessHistory.empty' | t }}</p>
        } @else {
          <generic-table
            [columns]="columns()"
            [rows]="rows()"
            [searchable]="false"
            [pageSize]="rows().length"
          />

          <generic-pagination
            [total]="total()"
            [page]="page()"
            (pageChange)="page.set($event)"
            [pageSize]="pageSize"
            [noun]="'profile.accessHistory.noun' | t"
            [showingLabel]="'profile.accessHistory.showing' | t"
            [ofLabel]="'profile.accessHistory.of' | t"
            [navLabel]="'profile.accessHistory.nav' | t"
            [previousLabel]="'profile.accessHistory.previous' | t"
            [nextLabel]="'profile.accessHistory.next' | t"
            [pageLabel]="'profile.accessHistory.page' | t"
          />
        }
      </section>
    </generic-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .lead {
      margin-bottom: 12px;
      font-size: var(--fs-ui);
      color: var(--text-muted);
    }

    .empty {
      padding: 18px 0;
      text-align: center;
      color: var(--text-muted);
    }
  `,
})
export class AccessHistoryPanelComponent {
  private readonly i18n = inject(I18nPort);

  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(0);

  private readonly resource = inject(AccessHistoryService).historyResource(
    () => this.page(),
    () => PAGE_SIZE,
  );

  /**
   * The last page that arrived. A new `page` makes the resource drop its value while it
   * loads, so rendering from it would swap the table and the pager for a spinner and the
   * focus on the button just pressed would be lost.
   */
  private readonly lastPage = linkedSignal<
    AccessHistoryPage | undefined,
    AccessHistoryPage | undefined
  >({
    source: () => (this.resource.hasValue() ? this.resource.value() : undefined),
    computation: (next, previous) => next ?? previous?.value,
  });

  protected readonly entries = computed(() => this.lastPage()?.content ?? []);
  protected readonly total = computed(() => this.lastPage()?.totalElements ?? 0);
  protected readonly retentionDays = computed(() => this.lastPage()?.retentionDays);

  /** Only the first load blocks the table; changing page keeps the previous rows in place. */
  protected readonly loading = computed(() => this.resource.isLoading() && !this.lastPage());
  protected readonly failed = computed(() => !!this.resource.error());

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'when', header: this.i18n.t('profile.accessHistory.columns.when') },
      { key: 'place', header: this.i18n.t('profile.accessHistory.columns.place') },
      { key: 'ip', header: this.i18n.t('profile.accessHistory.columns.ip') },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    const locale = HTML_LANG[this.i18n.lang()];
    return this.entries().map(entry => ({
      when: new Date(entry.loggedInAt).toLocaleString(locale),
      place: this.placeOf(entry),
      ip: entry.ipAddress,
    }));
  });

  protected retry(): void {
    this.resource.reload();
  }

  /** "City, CC"; just the part that is known; "unknown" when the IP could not be located. */
  private placeOf(entry: AccessHistoryEntry): string {
    const place = [entry.city, entry.country].filter(Boolean).join(', ');
    return place || this.i18n.t('profile.accessHistory.unknownPlace');
  }
}
