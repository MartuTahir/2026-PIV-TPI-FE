import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import {
  GenericBadge,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

/** One row of the table, with every value already formatted for display. */
export interface TimeseriesTableRow extends GenericTableRow {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly cost: string;
  readonly calls: string;
  readonly tokensIn: string;
  readonly tokensOut: string;
  /** Translated status: "Parcial" or "Cerrado". */
  readonly status: string;
  readonly isPartial: boolean;
}

/** Periods per table page: a month of days fits in one page. */
const ROWS_PER_PAGE = 31;

/**
 * Table of the periods of the series: the accessible alternative of the chart, with the exact
 * figures. The status is a text badge, never only a color.
 */
@Component({
  selector: 'app-timeseries-table',
  standalone: true,
  imports: [GenericBadge, GenericTable, GenericTableCell],
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      [searchable]="false"
      [pageSize]="rowsPerPage"
      [emptyMessage]="emptyMessage()"
    >
      <ng-template genericTableCell="status" let-row>
        <generic-badge [tone]="row.isPartial ? 'gold' : 'neutral'" appearance="outline" size="sm">
          {{ row.status }}
        </generic-badge>
      </ng-template>
    </generic-table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeseriesTableComponent {
  /** Columns with translated headers; their keys match `TimeseriesTableRow`. */
  readonly columns = input.required<GenericTableColumn[]>();

  readonly rows = input.required<TimeseriesTableRow[]>();

  /** Text shown when there are no periods. */
  readonly emptyMessage = input('');

  protected readonly rowsPerPage = ROWS_PER_PAGE;
}
