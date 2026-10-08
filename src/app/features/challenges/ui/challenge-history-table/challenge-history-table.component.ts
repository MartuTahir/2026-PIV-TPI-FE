import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

/** Display contract shared by the history page and its presentational table. */
export interface ChallengeHistoryRow {
  id: string;
  version: string;
  date: string;
  author: string;
  summary: string;
  current: boolean;
}

@Component({
  selector: 'app-challenge-history-table',
  imports: [GenericBadge, GenericButton, GenericTable, GenericTableCell, TPipe],
  template: `
    <section [attr.aria-label]="'challengeHistory.title' | t">
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [pageSize]="pageSize()"
        [searchable]="false"
      >
        <ng-template genericTableCell="version" let-row>
          <generic-badge
            [tone]="row.current ? 'primary' : 'neutral'"
            [appearance]="row.current ? 'solid' : 'outline'"
          >
            {{ row.version }}
            @if (row.current) {
              <span class="current-label">· {{ 'challengeHistory.current' | t }}</span>
            }
          </generic-badge>
        </ng-template>
        <ng-template genericTableCell="date" let-row>
          <span class="date">{{ row.date }}</span>
        </ng-template>
        <ng-template genericTableCell="author" let-row>
          <span class="author" [title]="row.author">{{ row.author }}</span>
        </ng-template>
        <ng-template genericTableCell="action" let-row>
          <generic-button
            variant="ghost"
            size="sm"
            [ariaLabel]="'challengeHistory.detailNamed' | t: { version: row.version }"
            (click)="detail.emit(row.id)"
          >
            {{ 'challengeHistory.detail' | t }}
          </generic-button>
        </ng-template>
      </generic-table>
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .date {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .author {
      overflow-wrap: anywhere;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeHistoryTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly versions = input.required<readonly ChallengeHistoryRow[]>();
  readonly detail = output<string>();
  readonly rows = computed(() => this.versions().map(version => ({ ...version, action: '' })));
  readonly pageSize = computed(() => Math.max(1, this.versions().length));
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['version', 'date', 'author', 'summary', 'action'].map(key => ({
      key,
      header: this.i18n.t('challengeHistory.columns.' + key),
      ...(key === 'action' ? { align: 'right' as const } : {}),
    }));
  });
}
