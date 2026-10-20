import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { isNotApplicableAmount } from '../../data-access/ai-consumption-users-format';
import { courseLabelOf, moneyOf } from '../../data-access/ai-consumption-format';
import { ConsumptionRole, UserConsumption } from '../../data-access/ai-consumption.models';
import { UsersSort, toUsersSort } from '../../data-access/users-sort';

/** Prefix of the translation keys of every visible column. */
const COLUMN_KEYS = 'admin.aiConsumption.users.columns';

/**
 * Presentational table of the users consumption screen: one row per user of a page. Every column
 * has a sort arrow; the table reports the column and direction and the page sorts every row of the
 * role (not only the page) before handing it the page to draw, so the arrow on the header and the
 * rows always agree. Each row carries its raw value for that sort (numbers for amounts and counts,
 * the name on screen for text) and prints the formatted one in its cell. Amounts print from exact
 * strings, so no decimal is lost; a professor's allocated and remaining fields come in the "not
 * applicable" sentinel and show "No aplica" instead of a zero balance. Users and courses show the
 * names the caller resolved, or an "unnamed" text: a UUID is never shown, not even abbreviated.
 */
@Component({
  selector: 'app-users-table',
  standalone: true,
  imports: [GenericTable, GenericTableCell, TPipe],
  template: `
    <generic-table
      class="users-table"
      [columns]="columns()"
      [rows]="rows()"
      [searchable]="false"
      [pageSize]="pageSize()"
      [caption]="'admin.aiConsumption.users.tableCaption' | t"
      (sortChange)="onSortChange($event.key, $event.direction)"
    >
      <ng-template genericTableCell="user" let-row>
        <span class="user-name" [class.unnamed]="row.unnamed">{{ row.user }}</span>
      </ng-template>

      <ng-template genericTableCell="allocated" let-row>
        <span class="amount" [class.no-applicable]="row.allocatedNoApplicable">
          {{ row.allocatedLabel }}
        </span>
      </ng-template>

      <ng-template genericTableCell="consumed" let-row>
        <span class="amount">{{ row.consumedLabel }}</span>
      </ng-template>

      <ng-template genericTableCell="remaining" let-row>
        <span class="amount" [class.no-applicable]="row.remainingNoApplicable">
          {{ row.remainingLabel }}
        </span>
      </ng-template>

      <ng-template genericTableCell="calls" let-row>
        <span class="amount">{{ row.callsLabel }}</span>
      </ng-template>

      <ng-template genericTableCell="tokens" let-row>
        <span class="amount">{{ row.tokensLabel }}</span>
      </ng-template>
    </generic-table>
  `,
  styles: `
    :host {
      display: block;
    }
    .user-name {
      font-weight: 600;
    }
    .user-name.unnamed {
      color: var(--tpi-text-secondary);
      font-weight: 400;
    }
    .amount {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .no-applicable {
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersTableComponent {
  private readonly i18n = inject(I18nPort);

  /** Rows of the page, already in the order the page sorted them. */
  readonly users = input.required<UserConsumption[]>();

  /** Rows per page; the page passes exactly one page, so the table never pages on its own. */
  readonly pageSize = input(10);

  /** Role of the tab that asked for them; eases the "not applicable" wording. */
  readonly role = input<ConsumptionRole>('PROFESSOR');

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Resolved user names by id, when the caller has them. */
  readonly userNames = input<ReadonlyMap<string, string>>(new Map());

  /** The admin clicked a column header: the page sorts every row of the role by it. */
  readonly sortChange = output<UsersSort>();

  /** Rows the generic table renders: sort values plus the labels already translated. */
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const locale = this.i18n.locale();
    const numbers = new Intl.NumberFormat(locale);
    const isProfessor = this.role() === 'PROFESSOR';
    const courseNames = this.courseNames();
    const userNames = this.userNames();
    const unnamedUser = this.i18n.t('admin.aiConsumption.users.userNameless');
    const unnamedCourse = this.i18n.t('admin.aiConsumption.users.courseUnnamed');
    return this.users().map(user => ({
      key: `${user.userId}:${user.courseCohortId}`,
      user: userNames.get(user.userId) ?? unnamedUser,
      unnamed: !userNames.has(user.userId),
      course: courseLabelOf(user.courseCohortId, courseNames, unnamedCourse),
      // The exact order is decided by the page with the decimal strings; the number only lets the
      // table keep that order when it re-sorts the page it was given.
      allocated: Number(user.allocatedUsd) || 0,
      allocatedLabel: this.moneyCell(user.allocatedUsd, isProfessor, locale),
      allocatedNoApplicable: isProfessor && isNotApplicableAmount(user.allocatedUsd),
      consumed: Number(user.consumedUsd) || 0,
      consumedLabel: this.moneyCell(user.consumedUsd, false, locale),
      remaining: Number(user.remainingUsd) || 0,
      remainingLabel: this.moneyCell(user.remainingUsd, isProfessor, locale),
      remainingNoApplicable: isProfessor && isNotApplicableAmount(user.remainingUsd),
      calls: user.calls,
      callsLabel: numbers.format(user.calls),
      tokens: user.tokens,
      tokensLabel: numbers.format(user.tokens),
    }));
  });

  /** Each column with its translated header and a sort arrow; amount columns align right. */
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'user', header: this.t('user'), sortable: true },
      { key: 'allocated', header: this.t('allocated'), align: 'right', sortable: true },
      { key: 'consumed', header: this.t('consumed'), align: 'right', sortable: true },
      { key: 'remaining', header: this.t('remaining'), align: 'right', sortable: true },
      { key: 'calls', header: this.t('calls'), align: 'right', sortable: true },
      { key: 'tokens', header: this.t('tokens'), align: 'right', sortable: true },
      { key: 'course', header: this.t('course'), sortable: true },
    ];
  });

  /** Reports the column and direction the admin picked on a header. */
  protected onSortChange(key: string, direction: string): void {
    const sort = toUsersSort(key, direction);
    if (sort) {
      this.sortChange.emit(sort);
    }
  }

  /** Amount to print, honoring the "not applicable" sentinel of a professor. */
  private moneyCell(amount: string, isProfessor: boolean, locale: string): string {
    return isProfessor && isNotApplicableAmount(amount)
      ? this.i18n.t('admin.aiConsumption.users.noApplicable')
      : moneyOf(amount, locale);
  }

  /** Header of a column of the users table. */
  private t(
    column: 'user' | 'allocated' | 'consumed' | 'remaining' | 'calls' | 'tokens' | 'course',
  ): string {
    return this.i18n.t(`${COLUMN_KEYS}.${column}`);
  }
}
