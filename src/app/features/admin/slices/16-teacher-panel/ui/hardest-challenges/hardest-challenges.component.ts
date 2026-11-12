import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericTable, GenericTableColumn, GenericTableRow } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { HARDEST_CHALLENGES_PAGE_SIZE, InsightStatus } from '../../data-access/course-insights';
import { TeacherPanelInsightBlockComponent } from '../insight-block/insight-block.component';

/** Dictionary prefix of the block. */
const KEY = 'admin.teacherPanel.insights.challenges';

/**
 * "Hardest challenges of the course": every challenge with its failure and approval rates, how
 * many students tried it and its average resolution time, from the worst to the best. The page orders and words the rows; the
 * columns are not sortable, so the order on screen is always the one the heading promises.
 */
@Component({
  selector: 'app-teacher-panel-hardest-challenges',
  imports: [GenericTable, TeacherPanelInsightBlockComponent, TPipe],
  templateUrl: './hardest-challenges.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherPanelHardestChallengesComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the block has data to draw, or why it has none. */
  readonly status = input.required<InsightStatus>();

  /** Challenges from the worst to the best, as `toChallengeRows` builds them. */
  readonly rows = input<GenericTableRow[]>([]);

  /** The teacher asked to read the block again after a failure. */
  readonly retry = output<void>();

  protected readonly pageSize = HARDEST_CHALLENGES_PAGE_SIZE;

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'challenge', header: this.i18n.t(`${KEY}.columns.challenge`) },
      {
        key: 'failureRate',
        header: this.i18n.t(`${KEY}.columns.failureRate`),
        help: this.i18n.t(`${KEY}.help.failureRate`),
        align: 'right',
      },
      {
        key: 'approvalRate',
        header: this.i18n.t(`${KEY}.columns.approvalRate`),
        help: this.i18n.t(`${KEY}.help.approvalRate`),
        align: 'right',
      },
      {
        key: 'students',
        header: this.i18n.t(`${KEY}.columns.students`),
        help: this.i18n.t(`${KEY}.help.students`),
        align: 'right',
      },
      {
        key: 'avgTime',
        header: this.i18n.t(`${KEY}.columns.avgTime`),
        help: this.i18n.t(`${KEY}.help.avgTime`),
        align: 'right',
      },
    ];
  });
}
