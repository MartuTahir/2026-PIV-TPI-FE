import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { isNotApplicableAmount } from '../../data-access/ai-consumption-users-format';
import {
  CONSUMPTION_UUID_VISIBLE,
  abbreviateUuid,
  courseLabelOf,
  moneyOf,
} from '../../data-access/ai-consumption-format';
import { ConsumptionRole, UserConsumption } from '../../data-access/ai-consumption.models';

/** Prefix of the translation keys of every visible column. */
const COLUMN_KEYS = 'admin.aiConsumption.users.columns';

/**
 * Presentational table of the users consumption screen: one row per user of a page, ordered by the
 * service (highest consumption first). Amounts print from exact strings, so no decimal is lost; a
 * professor's allocated and remaining fields come in the "not applicable" sentinel and show "No
 * aplica" instead of a zero balance. User ids are UUIDs: the row shows the name the caller resolved
 * in `userNames`, or "Usuario <abbreviated id>" while it is on its way or when it cannot be read.
 * The abbreviated id always stays under the name, so two people with the same name are told apart,
 * and the whole id stays in the accessible title of the cell.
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
    >
      <ng-template genericTableCell="user" let-row>
        <div class="user-cell" [attr.title]="row.fullId ?? ''">
          <span class="user-name">{{ row.user }}</span>
          @if (row.fullId) {
            <span class="user-id">{{ row.id }}</span>
          }
        </div>
      </ng-template>

      <ng-template genericTableCell="allocated" let-row>
        <span [class.no-applicable]="row.allocatedNoApplicable">{{ row.allocated }}</span>
      </ng-template>

      <ng-template genericTableCell="remaining" let-row>
        <span [class.no-applicable]="row.remainingNoApplicable">{{ row.remaining }}</span>
      </ng-template>
    </generic-table>
  `,
  styles: `
    :host {
      display: block;
    }
    .user-cell {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
    }
    .user-name {
      font-weight: 600;
    }
    .user-id {
      color: var(--tpi-text-secondary);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.75rem;
    }
    .no-applicable {
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersTableComponent {
  private readonly i18n = inject(I18nPort);

  /** Rows of the page, as the service returned them (already ordered). */
  readonly users = input.required<UserConsumption[]>();

  /** Rows per page the table paginates; mirrors the query size. */
  readonly pageSize = input(50);

  /** Role of the tab that asked for them; eases the "not applicable" wording. */
  readonly role = input<ConsumptionRole>('PROFESSOR');

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Resolved user names by id, when the caller has them. */
  readonly userNames = input<ReadonlyMap<string, string>>(new Map());

  /** Rows the generic table renders, with the phrases already translated. */
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const locale = this.i18n.locale();
    const isProfessor = this.role() === 'PROFESSOR';
    const courseNames = this.courseNames();
    const userNames = this.userNames();
    return this.users().map(user => ({
      user: this.userLabel(user.userId, userNames),
      fullId: user.userId,
      id: abbreviateUuid(user.userId, CONSUMPTION_UUID_VISIBLE),
      course: courseLabelOf(user.courseCohortId, courseNames),
      allocated: this.moneyCell(user.allocatedUsd, isProfessor, locale),
      allocatedNoApplicable: isProfessor && isNotApplicableAmount(user.allocatedUsd),
      consumed: this.moneyCell(user.consumedUsd, false, locale),
      remaining: this.moneyCell(user.remainingUsd, isProfessor, locale),
      remainingNoApplicable: isProfessor && isNotApplicableAmount(user.remainingUsd),
      calls: String(user.calls),
      tokens: String(user.tokens),
    }));
  });

  /** Each column with its translated header; amount columns align right. */
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'user', header: this.t('user') },
      { key: 'allocated', header: this.t('allocated'), align: 'right' },
      { key: 'consumed', header: this.t('consumed'), align: 'right' },
      { key: 'remaining', header: this.t('remaining'), align: 'right' },
      { key: 'calls', header: this.t('calls'), align: 'right' },
      { key: 'tokens', header: this.t('tokens'), align: 'right' },
      { key: 'course', header: this.t('course') },
    ];
  });

  /** Label of a user: its resolved name, or an abbreviated id with the full one in the title. */
  private userLabel(userId: string, userNames: ReadonlyMap<string, string>): string {
    const name = userNames.get(userId);
    if (name) {
      return name;
    }
    return this.i18n.t('admin.aiConsumption.users.userNameless', {
      id: abbreviateUuid(userId, CONSUMPTION_UUID_VISIBLE),
    });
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
