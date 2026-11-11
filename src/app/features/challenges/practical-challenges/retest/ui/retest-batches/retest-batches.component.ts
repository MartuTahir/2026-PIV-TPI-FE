import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../../../core/pagination';
import { RetestBatch } from '../../data-access/challenge-retest.models';

/**
 * Every batch the challenge already had, so the professor can go back to one or ask for another without losing
 * the open one.
 *
 * Presentational: it lists the headers the backend returns (state, request time and reason) and reports the
 * batch the professor wants to open. The page owns the navigation and the reads.
 */
@Component({
  selector: 'tpi-retest-batches',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericButton, GenericTable, GenericTableCell, TPipe],
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      rowKey="id"
      [(pageSize)]="pageSize"
      [pageSizeOptions]="pageSizeOptions"
      allowCustomPageSize
      [caption]="'challengeRetest.batches.caption' | t"
      [emptyMessage]="'challengeRetest.batches.caption' | t"
    >
      <ng-template genericTableCell="status" let-row>
        <generic-badge [tone]="row['status'] === 'open' ? 'gold' : 'success'">
          {{ 'challengeRetest.batches.status.' + row['status'] | t }}
        </generic-badge>
      </ng-template>
      <ng-template genericTableCell="action" let-row>
        @if (row['current']) {
          <span>{{ 'challengeRetest.batches.current' | t }}</span>
        } @else {
          <generic-button
            variant="quiet"
            size="sm"
            [ariaLabel]="'challengeRetest.batches.openOne' | t: { date: row['requestedAt'] }"
            (click)="open.emit(row['id'] + '')"
          >
            {{ 'challengeRetest.batches.column.open' | t }}
          </generic-button>
        }
      </ng-template>
    </generic-table>
  `,
})
export class RetestBatchesComponent {
  protected readonly pageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;

  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  /** The batches of the challenge, newest first. */
  readonly batches = input.required<readonly RetestBatch[]>();

  /** The batch the page is showing, if any. */
  readonly currentBatchId = input<string | null>(null);

  /** The professor wants to open one of the batches. */
  readonly open = output<string>();

  /** The columns of the table, with their translated headers. */
  protected readonly columns = computed<GenericTableColumn[]>(() => [
    { key: 'status', header: this.i18n.t('challengeRetest.batches.column.status') },
    {
      key: 'requestedAt',
      header: this.i18n.t('challengeRetest.batches.column.requestedAt'),
      sortable: true,
    },
    { key: 'reason', header: this.i18n.t('challengeRetest.batches.column.reason') },
    { key: 'action', header: this.i18n.t('challengeRetest.batches.column.open') },
  ]);

  /** One row per batch: plain values only, the cells that need markup are templates. */
  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.batches().map(batch => {
      const requestedAt = this.format.dateTime(batch.requestedAt);
      return {
        id: batch.batchId,
        status: batch.confirmedAt == null ? 'open' : 'confirmed',
        requestedAt,
        reason: batch.reason,
        current: batch.batchId === this.currentBatchId(),
      };
    }),
  );
}
