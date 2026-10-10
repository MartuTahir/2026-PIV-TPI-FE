import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  model,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericDisclosure,
  GenericDropdown,
  GenericEmptyState,
  GenericMenuItem,
  GenericPagination,
  GenericSpinner,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { HTML_LANG } from '../../../../core/i18n/i18n.models';
import { AccessHistoryEntry, AccessHistoryPage } from '../../data-access/access-history.models';
import { isRejectedPage } from '../../data-access/access-history.errors';
import { AccessHistoryService } from '../../data-access/access-history.service';
import { formatDevice } from '../../data-access/user-agent.parser';

const PAGE_SIZE_OPTIONS = [5, 10, 50] as const;
const DEFAULT_PAGE_SIZE = 10;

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
    GenericDisclosure,
    GenericDropdown,
    GenericEmptyState,
    GenericPagination,
    GenericSpinner,
    GenericTable,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-disclosure
      [title]="'profile.accessHistory.title' | t"
      [summary]="'profile.accessHistory.summary' | t"
      [count]="count()"
      [(open)]="open"
    >
      <p class="lead">{{ 'profile.accessHistory.lead' | t }}</p>
      @if (retentionDays(); as days) {
        <p class="lead">{{ retentionKey() | t: { days } }}</p>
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
        <div role="status">
          <generic-empty-state [description]="'profile.accessHistory.empty' | t" />
        </div>
      } @else {
        <div class="toolbar">
          <generic-dropdown
            [label]="'profile.accessHistory.pageSizeButton' | t: { size: pageSize() }"
            align="right"
            [items]="sizeItems()"
            (itemSelect)="setPageSize($event)"
          />
        </div>
        <div class="rows" [attr.aria-busy]="refreshing() ? 'true' : null">
          <generic-table
            [columns]="columns()"
            [rows]="rows()"
            [searchable]="false"
            [pageSize]="rows().length"
          />
        </div>

        <generic-pagination
          #pager
          [total]="total()"
          [page]="page()"
          (pageChange)="goTo($event)"
          [pageSize]="pageSize()"
          [noun]="'profile.accessHistory.noun' | t"
          [showingLabel]="'profile.accessHistory.showing' | t"
          [ofLabel]="'profile.accessHistory.of' | t"
          [navLabel]="'profile.accessHistory.nav' | t"
          [previousLabel]="'profile.accessHistory.previous' | t"
          [nextLabel]="'profile.accessHistory.next' | t"
          [pageLabel]="'profile.accessHistory.page' | t"
        />
      }
    </generic-disclosure>
  `,
  styles: `
    :host {
      display: block;
    }

    .toolbar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 8px;
    }

    .lead {
      margin-bottom: 12px;
      font-size: var(--fs-ui);
      color: var(--text-muted);
    }

    /* The rows of the previous page stay until the new one arrives; this says they are stale. */
    .rows[aria-busy='true'] {
      opacity: 0.7;
    }

    /*
     * Summary on the left, page buttons in the middle of the row (the empty third column keeps
     * them centred whatever the summary's width), a rem below the table.
     * TODO: drop this once GenericPagination supports this alignment natively.
     */
    :host ::ng-deep generic-pagination .tpi-pager {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 12px 24px;
      margin-top: 1rem;
    }

    :host ::ng-deep generic-pagination .tpi-pager-controls {
      grid-column: 2;
      justify-content: center;
    }

    @media (width <= 640px) {
      :host ::ng-deep generic-pagination .tpi-pager {
        grid-template-columns: 1fr;
      }

      :host ::ng-deep generic-pagination .tpi-pager-controls {
        grid-column: 1;
      }
    }
  `,
})
export class AccessHistoryPanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly pager = viewChild<unknown, ElementRef<HTMLElement>>('pager', {
    read: ElementRef,
  });

  protected readonly pageSize = signal<number>(DEFAULT_PAGE_SIZE);
  /** The size in use is marked with a check; the menu has no notion of a selected entry. */
  protected readonly sizeItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return PAGE_SIZE_OPTIONS.map(size => {
      const label = this.i18n.t('profile.accessHistory.pageSizeOption', { size });
      return { id: String(size), label: size === this.pageSize() ? `✓ ${label}` : label };
    });
  });
  /**
   * Collapsed by default: the list is secondary to the account actions around it. A model so
   * the page can expand it, e.g. when "View history" is pressed on the details card.
   */
  readonly open = model(false);
  protected readonly page = signal(0);

  private readonly resource = inject(AccessHistoryService).historyResource(
    () => this.page(),
    () => this.pageSize(),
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
    source: () =>
      this.resource.hasValue() && !this.pastTheEnd() ? this.resource.value() : undefined,
    computation: (next, previous) => next ?? previous?.value,
  });

  protected readonly entries = computed(() => this.lastPage()?.content ?? []);
  protected readonly total = computed(() => this.lastPage()?.totalElements ?? 0);
  /** Unknown (no badge) until the first page arrives. */
  protected readonly count = computed(() => (this.lastPage() ? this.total() : undefined));
  protected readonly retentionDays = computed(() => this.lastPage()?.retentionDays);
  /** There is no plural in the dictionaries, so "1 day" has its own sentence. */
  protected readonly retentionKey = computed(() =>
    this.retentionDays() === 1
      ? 'profile.accessHistory.retentionOne'
      : 'profile.accessHistory.retention',
  );

  /** Only the first load blocks the table; changing page keeps the previous rows in place. */
  protected readonly loading = computed(() => this.resource.isLoading() && !this.lastPage());
  /** A new page is on its way while the previous rows are still shown. */
  protected readonly refreshing = computed(() => this.resource.isLoading() && !!this.lastPage());

  /**
   * users-service answers 400 (not an empty list) when the asked page no longer exists, e.g. the
   * history shrank after the retention purge. Going back to the first page is the way out, so
   * it is not shown as a failure.
   */
  private readonly rejectedPage = computed(
    () => this.page() > 0 && isRejectedPage(this.resource.error()),
  );

  /** An older backend answers an empty page past the end instead of the 400. */
  private readonly pastTheEnd = computed(() => {
    const received = this.resource.hasValue() ? this.resource.value() : undefined;
    return (
      this.page() > 0 && !!received && received.content.length === 0 && received.totalElements > 0
    );
  });

  protected readonly failed = computed(() => !!this.resource.error() && !this.rejectedPage());

  constructor() {
    effect(() => {
      if (this.rejectedPage() || this.pastTheEnd()) {
        this.page.set(0);
      }
    });
  }

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'when', header: this.i18n.t('profile.accessHistory.columns.when') },
      { key: 'place', header: this.i18n.t('profile.accessHistory.columns.place') },
      { key: 'device', header: this.i18n.t('profile.accessHistory.columns.device') },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() => {
    const locale = HTML_LANG[this.i18n.lang()];
    const unknownDevice = this.i18n.t('profile.accessHistory.unknownDevice');
    return this.entries().map(entry => ({
      when: this.whenOf(entry.loggedInAt, locale),
      place: this.placeOf(entry),
      device: formatDevice(entry.userAgent, unknownDevice),
    }));
  });

  /** A different size changes where every page starts, so it goes back to the first one. */
  protected setPageSize(item: GenericMenuItem): void {
    const size = Number(item.id);
    if (!PAGE_SIZE_OPTIONS.some(option => option === size) || size === this.pageSize()) {
      return;
    }
    this.pageSize.set(size);
    this.page.set(0);
  }

  protected retry(): void {
    this.resource.reload();
  }

  /**
   * Moves to `next`. The pager updates its own page on the click, so the arrow that was just
   * pressed is disabled in that same render when the target is the first or the last page, and
   * the browser drops the focus from a disabled button. The numbered buttons are never disabled,
   * so the focus goes to the current one instead of being lost.
   */
  protected goTo(next: number): void {
    const pager = this.pager()?.nativeElement;
    const hadFocus = !!pager && pager.contains(this.document.activeElement);
    this.page.set(next);
    if (hadFocus) {
      afterNextRender(() => this.keepFocusInPager(), { injector: this.injector });
    }
  }

  private keepFocusInPager(): void {
    const pager = this.pager()?.nativeElement;
    const active = this.document.activeElement;
    const usable =
      active instanceof HTMLElement &&
      !!pager?.contains(active) &&
      !(active instanceof HTMLButtonElement && active.disabled);
    if (!usable) {
      pager?.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
    }
  }

  /** Short date and time in the user's language; "unknown" for a missing or malformed value. */
  private whenOf(value: string | null | undefined, locale: string): string {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) {
      return this.i18n.t('profile.accessHistory.unknownDate');
    }
    return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  }

  /** "City, CC"; just the part that is known; "unknown" when the IP could not be located. */
  private placeOf(entry: AccessHistoryEntry): string {
    const place = [entry.city, entry.country].filter(Boolean).join(', ');
    return place || this.i18n.t('profile.accessHistory.unknownPlace');
  }
}
