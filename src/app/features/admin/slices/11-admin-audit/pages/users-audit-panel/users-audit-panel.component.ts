import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  ResourceRef,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { switchMap, timer } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericCombobox,
  GenericComboboxOption,
  GenericInput,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';
import { MultiSelectDropdownComponent } from '../../../../../../shared/ui/multi-select-dropdown/multi-select-dropdown.component';
import type { MultiSelectOption } from '../../../../../../shared/ui/multi-select-dropdown/multi-select-dropdown.models';
import { todayIsoDate } from '../../../../utils/date-range.util';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { UserLookupService } from '../../../../data-access/user-lookup.service';
import { AuditErrorView, describeAuditError } from '../../data-access/audit-error';
import {
  AuditPerson,
  USERS_AUDIT_PAGE_SIZE,
  USER_AUDIT_KINDS,
  UserAuditQuery,
} from '../../data-access/users-audit.models';
import { userAuditActorLabel, userAuditKindLabel } from '../../data-access/users-audit.labels';
import { refreshWhileVisible } from '../../data-access/audit-live-refresh';
import { UsersAuditService } from '../../data-access/users-audit.service';
import { userAuditPersonIds } from '../../data-access/users-audit.view';
import {
  DEFAULT_PERIOD,
  PERIOD_OPTIONS,
  calculatePeriodBounds,
  customRangeError,
} from '../../ui/admin-audit-filters/admin-audit-filters.component';
import {
  PreviousStateStatus,
  UsersAuditDrawerComponent,
} from '../../ui/users-audit-drawer/users-audit-drawer.component';
import { UsersAuditTableComponent } from '../../ui/users-audit-table/users-audit-table.component';

/** How long the people search waits after the last key before it asks. */
export const PEOPLE_SEARCH_DEBOUNCE_MS = 300;

/** Fewest characters the people search asks for: one letter matches half the directory. */
const PEOPLE_SEARCH_MIN_CHARS = 2;

/**
 * Users and access tab of the audit screen: the history users-service keeps of accounts, the
 * whitelist, access requests, staff invitations, service clients, Git links and settings
 * (`GET /api/users/admin/audit`). users-service orders, filters and counts the whole log, so the
 * tab pages on the server. The page that hosts it provides the name lookup, so both tabs share the
 * names already read.
 */
@Component({
  selector: 'app-users-audit-panel',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    GenericButton,
    GenericCallout,
    GenericCombobox,
    GenericInput,
    GenericPagination,
    GenericSelect,
    GenericSkeleton,
    MultiSelectDropdownComponent,
    TPipe,
    UsersAuditDrawerComponent,
    UsersAuditTableComponent,
  ],
  templateUrl: './users-audit-panel.component.html',
  styleUrl: './users-audit-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersAuditPanelComponent {
  private readonly service = inject(UsersAuditService);
  private readonly i18n = inject(I18nPort);
  protected readonly userLookup = inject(UserLookupService);

  readonly pageSize = USERS_AUDIT_PAGE_SIZE;
  /** Modules chosen; none means every module. */
  readonly kinds = signal<string[]>([]);
  readonly period = signal(DEFAULT_PERIOD);
  /** Days of the custom range (`yyyy-MM-dd`, local), used only when the period is `custom`. */
  readonly customFrom = signal('');
  readonly customTo = signal('');
  readonly page = signal(0);
  /** Account id of the responsible person chosen, or '' for anyone. */
  readonly actorId = signal('');
  /** Account id whose own changes are chosen, or '' for any. */
  readonly accountId = signal('');

  // users-service has no text search over its audit: the ADMIN finds an active account by name,
  // email or file number in the directory, and the history is filtered by its id on the server.
  // TODO(ui-kit): GenericCombobox has no output for the typed text; its public `query` is read.
  private readonly actorPicker = viewChild('actorPicker', { read: GenericCombobox });
  private readonly accountPicker = viewChild('accountPicker', { read: GenericCombobox });
  private readonly actorSearch = this.peopleSearch(() => this.actorPicker());
  private readonly accountSearch = this.peopleSearch(() => this.accountPicker());
  /** The people chosen, kept so their names stay on screen after a new search. */
  private readonly actorPerson = signal<AuditPerson | null>(null);
  private readonly accountPerson = signal<AuditPerson | null>(null);

  readonly actorOptions = computed(() =>
    this.personOptions(this.actorSearch.value() ?? [], this.actorPerson()),
  );
  readonly accountOptions = computed(() =>
    this.personOptions(this.accountSearch.value() ?? [], this.accountPerson()),
  );

  readonly kindOptions = computed<MultiSelectOption[]>(() => {
    this.i18n.lang();
    return USER_AUDIT_KINDS.map(kind => ({
      value: kind,
      label: userAuditKindLabel(this.i18n, kind),
    }));
  });

  readonly periodOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return PERIOD_OPTIONS.map(option => ({
      value: option.value,
      label: this.i18n.t(option.labelKey),
    }));
  });

  /** i18n key of what is wrong with the custom range, or '' (the same rules as the other tab). */
  readonly rangeError = computed(() =>
    this.period() === 'custom'
      ? customRangeError(this.customFrom(), this.customTo(), todayIsoDate())
      : '',
  );

  /** The request of the tab; none while the custom range is invalid, so nothing wrong is asked. */
  readonly query = computed<UserAuditQuery | undefined>(() => {
    if (this.rangeError() !== '') {
      return undefined;
    }
    const { from, to } = calculatePeriodBounds(this.period(), this.customFrom(), this.customTo());
    return {
      kinds: this.kinds(),
      from,
      to,
      page: this.page(),
      actor: this.actorId(),
      account: this.accountId(),
    };
  });

  readonly auditResource = this.service.usersAuditResource(() => this.query());

  /** Only the first load shows the skeleton: a refresh keeps the table on screen. */
  readonly loading = computed(
    () => this.auditResource.isLoading() && this.auditResource.value() === undefined,
  );
  readonly entries = computed(() => this.auditResource.value()?.items ?? []);
  readonly total = computed(() => this.auditResource.value()?.total ?? 0);

  readonly failure = computed<AuditErrorView | null>(() => {
    const error: unknown = this.auditResource.error();
    this.i18n.lang();
    return error ? describeAuditError(error, this.i18n) : null;
  });

  /** Full name of each account read so far, by account id. */
  readonly names = computed<ReadonlyMap<string, string>>(
    () =>
      new Map(
        [...this.userLookup.users()].map(([id, user]) => [
          id,
          `${user.firstNames} ${user.lastNames}`.trim(),
        ]),
      ),
  );

  constructor() {
    // No service pushes audit events: the tab asks again by itself, keeping what is on screen.
    refreshWhileVisible(() => {
      if (!this.auditResource.isLoading()) {
        this.auditResource.reload();
      }
    });
    // The actors and the people inside the snapshots of the page on screen are asked by name.
    effect(() => this.userLookup.request(userAuditPersonIds(this.entries())));
  }

  readonly rangeLabel = computed(() => {
    const count = this.entries().length;
    if (count === 0) {
      return '';
    }
    const first = this.page() * this.pageSize + 1;
    this.i18n.lang();
    if (this.total() === 1) {
      return this.i18n.t('admin.backoffice.audit.table.rangeSingle');
    }
    return this.i18n.t('admin.backoffice.audit.users.table.range', {
      from: first,
      to: first + count - 1,
      total: this.total(),
    });
  });

  /** `rowId` of the entry whose detail is open. */
  readonly openRowId = signal<string | null>(null);
  readonly openEntry = computed(
    () => this.entries().find(entry => entry.rowId === this.openRowId()) ?? null,
    // A refresh brings new objects for the same rows: the open detail does not read its previous
    // state again.
    { equal: (a, b) => a?.rowId === b?.rowId },
  );

  /** The record's state right before the open entry, read only when a detail is open. */
  readonly previousResource = rxResource({
    params: () => this.openEntry() ?? undefined,
    stream: ({ params }) => this.service.previousState(params),
  });

  readonly previousStatus = computed<PreviousStateStatus>(() => {
    if (this.openEntry() === null) {
      return 'idle';
    }
    if (this.previousResource.isLoading()) {
      return 'loading';
    }
    return this.previousResource.error() ? 'failed' : 'loaded';
  });

  readonly previous = computed(() =>
    this.previousResource.error() ? null : (this.previousResource.value() ?? null),
  );

  readonly openActor = computed(() => {
    this.i18n.lang();
    const entry = this.openEntry();
    if (!entry || (!entry.actorUser && !entry.actorService)) {
      return '';
    }
    return userAuditActorLabel(this.i18n, entry, {
      names: this.names(),
      resolving: this.userLookup.pending(),
    });
  });

  /** A new filter starts from the first page and closes the open detail. */
  setKinds(kinds: string[]): void {
    this.kinds.set(kinds);
    this.restart();
  }

  /** A preset drops the days of the custom range, so they are never sent by mistake. */
  setPeriod(period: string): void {
    this.period.set(period);
    if (period !== 'custom') {
      this.customFrom.set('');
      this.customTo.set('');
    }
    this.restart();
  }

  /** Filters by who wrote the states; '' for anyone. */
  setActor(id: string): void {
    this.actorPerson.set(this.findPerson(this.actorSearch.value(), id));
    this.actorId.set(id);
    this.restart();
  }

  /** Filters by the account whose own changes are wanted; '' for any. */
  setAccount(id: string): void {
    this.accountPerson.set(this.findPerson(this.accountSearch.value(), id));
    this.accountId.set(id);
    this.restart();
  }

  goToPage(index: number): void {
    this.openRowId.set(null);
    this.page.set(Math.max(0, index));
  }

  showDetail(rowId: string): void {
    this.openRowId.set(rowId);
  }

  closeDetail(): void {
    this.openRowId.set(null);
  }

  retry(): void {
    this.auditResource.reload();
  }

  private restart(): void {
    this.openRowId.set(null);
    this.page.set(0);
  }

  /** Searches the directory with what is typed in a picker, once the typing stops. */
  private peopleSearch(
    picker: () => GenericCombobox | undefined,
  ): ResourceRef<AuditPerson[] | undefined> {
    return rxResource({
      params: () => {
        const text = picker()?.query().trim() ?? '';
        return text.length >= PEOPLE_SEARCH_MIN_CHARS ? text : undefined;
      },
      // A newer text cancels the wait, so only the last one is asked for.
      stream: ({ params }) =>
        timer(PEOPLE_SEARCH_DEBOUNCE_MS).pipe(switchMap(() => this.service.searchPeople(params))),
    });
  }

  /** "Anyone" first, then the person already chosen, then the matches of the last search. */
  private personOptions(found: AuditPerson[], chosen: AuditPerson | null): GenericComboboxOption[] {
    this.i18n.lang();
    const people =
      chosen && !found.some(person => person.id === chosen.id) ? [chosen, ...found] : found;
    return [
      { value: '', label: this.i18n.t('admin.backoffice.audit.users.filters.anyone') },
      ...people.map(person => ({
        value: person.id,
        label: person.name || (person.email ?? person.id),
        description: [person.email, person.legajo].filter(Boolean).join(' · '),
      })),
    ];
  }

  private findPerson(found: AuditPerson[] | undefined, id: string): AuditPerson | null {
    return id === '' ? null : (found?.find(person => person.id === id) ?? null);
  }
}
