import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { courseLabelOf, moneyOf } from '../../data-access/ai-consumption-format';
import { UserConsumption } from '../../data-access/ai-consumption.models';

/** Prefix of the translation keys of the professors table. */
const KEYS = 'admin.aiConsumption.users.professors';

/**
 * Presentational table of the "Profesores" tab: one row per professor and course, as the service
 * pages them (highest cost first). It drops the allocated and remaining columns of the students
 * table on purpose: a professor never has an allocation, so those columns only repeated "No
 * aplica". The order is the service's, highest cost first across every page; no header sorts on
 * the client, because with 10 rows per page it would only reorder the page on screen and hide the
 * cheapest professors, who live in the last pages. Each row offers "Ver detalle",
 * named after the professor for screen readers, which the page answers with the detail drawer.
 * Professors and courses show their names, or an "unnamed" text: a UUID is never shown.
 */
@Component({
  selector: 'app-professors-table',
  standalone: true,
  imports: [GenericButton, GenericTable, GenericTableCell, TPipe],
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      [searchable]="false"
      [pageSize]="pageSize()"
      [caption]="'admin.aiConsumption.users.professors.caption' | t"
      rowKey="key"
    >
      <ng-template genericTableCell="professor" let-row>
        <span class="name" [class.unnamed]="row.unnamed">{{ row.professor }}</span>
      </ng-template>

      <ng-template genericTableCell="cost" let-row>
        <span class="amount">{{ row.costLabel }}</span>
      </ng-template>

      <ng-template genericTableCell="calls" let-row>
        <span class="amount">{{ row.callsLabel }}</span>
      </ng-template>

      <ng-template genericTableCell="tokens" let-row>
        <span class="amount">{{ row.tokensLabel }}</span>
      </ng-template>

      <ng-template genericTableCell="detail" let-row>
        <generic-button
          variant="quiet"
          size="sm"
          [ariaLabel]="
            'admin.aiConsumption.users.professors.detailFor' | t: { name: row.professor }
          "
          (click)="onDetailClick(row.userId)"
        >
          {{ 'admin.aiConsumption.users.professors.detail' | t }}
        </generic-button>
      </ng-template>
    </generic-table>
  `,
  styles: `
    :host {
      display: block;
    }
    .name {
      font-weight: 600;
    }
    .name.unnamed {
      color: var(--tpi-text-secondary);
      font-weight: 400;
    }
    .amount {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfessorsTableComponent {
  private readonly i18n = inject(I18nPort);

  /** Rows of the page, as the service returned them (already ordered by cost). */
  readonly professors = input.required<UserConsumption[]>();

  /** Rows per page; mirrors the query size, so the table never paginates on its own. */
  readonly pageSize = input(10);

  /** Resolved course names by id, when the caller has them. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Resolved user names by id, when the caller has them. */
  readonly userNames = input<ReadonlyMap<string, string>>(new Map());

  /** Emits the id of the professor whose detail the admin asked for. */
  readonly detailRequested = output<string>();

  /**
   * Asks for the detail of the professor of a row. The table hands the cell value with the loose
   * type of every cell, so it is checked here instead of silencing the template type check.
   *
   * @param userId id the row carries.
   */
  protected onDetailClick(userId: GenericTableRow[string]): void {
    if (typeof userId === 'string' && userId !== '') {
      this.detailRequested.emit(userId);
    }
  }

  /** Rows the generic table renders, with the labels already translated. */
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const locale = this.i18n.locale();
    const numbers = new Intl.NumberFormat(locale);
    const courseNames = this.courseNames();
    const userNames = this.userNames();
    const unnamedProfessor = this.t('unnamed');
    const unnamedCourse = this.i18n.t('admin.aiConsumption.users.courseUnnamed');
    return this.professors().map(row => ({
      key: `${row.userId}:${row.courseCohortId}`,
      userId: row.userId,
      professor: userNames.get(row.userId) ?? unnamedProfessor,
      unnamed: !userNames.has(row.userId),
      course: courseLabelOf(row.courseCohortId, courseNames, unnamedCourse),
      cost: row.consumedUsd,
      costLabel: moneyOf(row.consumedUsd, locale),
      calls: row.calls,
      callsLabel: numbers.format(row.calls),
      tokens: row.tokens,
      tokensLabel: numbers.format(row.tokens),
      detail: '',
    }));
  });

  /** Columns with their translated headers; numbers align right. */
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'professor', header: this.t('columns.professor') },
      { key: 'course', header: this.t('columns.course') },
      { key: 'cost', header: this.t('columns.cost'), align: 'right' },
      { key: 'calls', header: this.t('columns.calls'), align: 'right' },
      { key: 'tokens', header: this.t('columns.tokens'), align: 'right' },
      { key: 'detail', header: this.t('columns.detail'), align: 'right' },
    ];
  });

  private t(key: string): string {
    return this.i18n.t(`${KEYS}.${key}`);
  }
}
