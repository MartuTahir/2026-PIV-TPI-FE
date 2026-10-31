import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericCheckbox,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { RetestCandidate } from '../../data-access/challenge-retest.models';

/**
 * The submitted attempts of a challenge and whether each can be graded again.
 *
 * Presentational: it shows the attempts and reports which ones the professor chooses. The name of the student is
 * the label of its checkbox, so every control has an accessible name without repeating text in the row. An
 * attempt that cannot run says why in its own row, in words that tell the professor what to do.
 */
@Component({
  selector: 'tpi-retest-candidates',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericTable, GenericTableCell, GenericCheckbox, GenericBadge, TPipe],
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      rowKey="id"
      [pageSize]="10"
      [caption]="'challengeRetest.candidates.caption' | t"
      [emptyMessage]="'challengeRetest.candidates.empty' | t"
    >
      <ng-template genericTableCell="student" let-row>
        <generic-checkbox
          [label]="row['student'] + ''"
          [checked]="isSelected(row['id'] + '')"
          [disabled]="!row['eligible']"
          (checkedChange)="toggle(row['id'] + '', $event)"
        />
      </ng-template>
      <ng-template genericTableCell="tests" let-row>
        <generic-badge [tone]="row['outdated'] ? 'gold' : 'success'">
          {{
            (row['outdated']
              ? 'challengeRetest.candidates.outdated'
              : 'challengeRetest.candidates.current'
            ) | t
          }}
        </generic-badge>
      </ng-template>
      <ng-template genericTableCell="rubric" let-row>
        <generic-badge [tone]="row['rubricOutdated'] ? 'gold' : 'success'">
          {{
            (row['rubricOutdated']
              ? 'challengeRetest.candidates.outdated'
              : 'challengeRetest.candidates.current'
            ) | t
          }}
        </generic-badge>
      </ng-template>
      <ng-template genericTableCell="status" let-row>
        @if (row['eligible']) {
          {{ 'challengeRetest.candidates.eligible' | t }}
        } @else {
          {{ 'challengeRetest.skipReason.' + row['skip'] | t }}
        }
      </ng-template>
    </generic-table>
  `,
})
export class RetestCandidatesComponent {
  private readonly i18n = inject(I18nPort);

  /** The submitted attempts of the challenge. */
  readonly candidates = input.required<readonly RetestCandidate[]>();

  /** The attempts the professor chose. */
  readonly selectedIds = input.required<ReadonlySet<string>>();

  /** Reports the choice every time the professor changes it. */
  readonly selectionChange = output<ReadonlySet<string>>();

  /** The columns of the table, with their translated headers. */
  protected readonly columns = computed<GenericTableColumn[]>(() => [
    {
      key: 'student',
      header: this.i18n.t('challengeRetest.candidates.column.student'),
      sortable: true,
    },
    {
      key: 'grade',
      header: this.i18n.t('challengeRetest.candidates.column.grade'),
      align: 'right',
    },
    { key: 'tests', header: this.i18n.t('challengeRetest.candidates.column.tests') },
    {
      key: 'rubric',
      header: this.i18n.t('challengeRetest.candidates.column.rubric'),
      priority: 'secondary',
    },
    { key: 'status', header: this.i18n.t('challengeRetest.candidates.column.status') },
  ]);

  /** One row per attempt: plain values only, the cells that need markup are templates. */
  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.candidates().map(candidate => ({
      id: candidate.attemptId,
      student: candidate.studentId ?? this.i18n.t('challengeRetest.candidates.unknownStudent'),
      grade:
        candidate.currentQuality === null
          ? this.i18n.t('challengeRetest.candidates.noGrade')
          : candidate.currentQuality.toFixed(2),
      outdated: candidate.outdated,
      rubricOutdated: candidate.rubricOutdated,
      eligible: candidate.eligible,
      skip: candidate.skipReason,
    })),
  );

  /**
   * Tells whether an attempt is chosen.
   * @param attemptId the attempt
   * @returns true when the professor chose it
   */
  protected isSelected(attemptId: string): boolean {
    return this.selectedIds().has(attemptId);
  }

  /**
   * Adds or removes an attempt from the choice.
   * @param attemptId the attempt
   * @param chosen whether it is chosen now
   */
  protected toggle(attemptId: string, chosen: boolean): void {
    const next = new Set(this.selectedIds());
    if (chosen) {
      next.add(attemptId);
    } else {
      next.delete(attemptId);
    }
    this.selectionChange.emit(next);
  }
}
