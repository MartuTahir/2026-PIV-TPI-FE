import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDisclosure,
  GenericDrawer,
  GenericSpinner,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
  GenericTableCell,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  CaseComparison,
  CriterionDifference,
  RUN_STATUS_TONE,
  RunStatus,
} from '../../data-access/calibration-history-view';
import { MAX_FINAL_MAE, MAX_INDIVIDUAL_ERROR } from '../../data-access/calibration.models';
import { CALIBRATION_HELP } from '../../help-topics';

/** What the drawer shows of one run, already resolved by the page. */
export interface RunDetail {
  id: string;
  status: RunStatus;
  rubric: string;
  date: string;
  /** Average distance to the teacher's scores, in points; null while there is none. */
  difference: number | null;
  progress: number | null;
  caseCount: number | null;
  criteria: string[];
  byCriterion: (CriterionDifference & { name: string })[];
  byCase: CaseComparison[];
  /** Each run of a start (a course runs every start 3 times), with its own difference. */
  runs?: RunAttempt[];
  /** The run page; null where there is none (activation lives in this drawer). */
  runLink: string[] | null;
}

/** One of the runs of a start, as the drawer lists them. */
export interface RunAttempt {
  id: string;
  status: RunStatus;
  difference: number | null;
  /** The largest error of one case in one criterion, in points; null while there is none. */
  maxError: number | null;
  byCriterion: (CriterionDifference & { name: string })[];
  /** Case by case and criterion by criterion: the teacher's score, the AI's and the gap. */
  rows: AttemptRow[];
}

/** One score of one case in one criterion, as a run of the detail lists it. */
export interface AttemptRow {
  key: string;
  caseLabel: string;
  criterion: string;
  teacher: number;
  evaluator: number;
  error: number;
  /** Beyond the error a single score may have. */
  over: boolean;
}

/**
 * The detail of a calibration of the history, beside the table: its state in plain words, how far
 * the evaluator was from the teacher overall, per criterion and case by case, and what to do next.
 * A failure of the server never reads as a failure of the rubric.
 */
@Component({
  selector: 'app-run-detail-drawer',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericDataList,
    GenericDataValue,
    GenericDisclosure,
    GenericDrawer,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
    HelpHintComponent,
    OverlayFocusDirective,
    RouterLink,
    TPipe,
  ],
  templateUrl: './run-detail-drawer.component.html',
  styleUrl: './run-detail-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RunDetailDrawerComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = model(false);
  readonly detail = input<RunDetail | null>(null);
  /** Whether "Cambiar esta rúbrica" can be offered (pending P2 on the server). */
  readonly canChange = input(false);
  readonly canRelaunch = input(false);
  readonly relaunching = input(false);
  /** Whether a passed run can be made the course's calibration now. */
  readonly canActivate = input(false);
  /** Why a passed run cannot be activated yet, in words; empty to say nothing. */
  readonly activateNote = input('');
  /** The case by case numbers could not be read. */
  readonly metricsError = input(false);
  readonly changeRubric = output<void>();
  readonly relaunch = output<void>();
  readonly activate = output<void>();
  readonly retryMetrics = output<void>();

  protected readonly tone = RUN_STATUS_TONE;
  protected readonly help = CALIBRATION_HELP;
  protected readonly statuses: RunStatus[] = [
    'active',
    'running',
    'passed',
    'notPassed',
    'serverFailed',
    'cancelled',
  ];

  protected readonly facts = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const detail = this.detail();
    if (!detail) return [];
    return [
      {
        label: this.i18n.t(
          (detail.runs?.length ?? 0) > 1
            ? 'calibrationFlow.history.averageDifference'
            : 'calibrationFlow.history.difference',
        ),
        value: this.pointsOrPending(detail.difference),
      },
      {
        key: 'maxToPass',
        label: this.i18n.t('calibrationFlow.history.maxToPass'),
        value: this.pointsText(MAX_FINAL_MAE),
      },
      {
        key: 'maxError',
        label: this.i18n.t('calibrationFlow.history.maxErrorAllowed'),
        value: this.pointsText(MAX_INDIVIDUAL_ERROR),
      },
      {
        label: this.i18n.t('calibrationFlow.history.cases'),
        value: detail.caseCount ?? '—',
      },
      {
        label: this.i18n.t('calibrationFlow.history.criteria'),
        value: detail.criteria.length ? detail.criteria.join(', ') : '—',
        wide: true,
      },
    ];
  });

  /** @returns "2,7 puntos": one decimal at most, in the active language */
  protected pointsText(value: number): string {
    const count = new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 1 }).format(
      value,
    );
    return this.i18n.t(`calibrationFlow.history.points.${count === '1' ? 'one' : 'many'}`, {
      count,
    });
  }

  /** @returns the points, or why there are none yet */
  protected pointsOrPending(value: number | null): string {
    if (value !== null) return this.pointsText(value);
    return this.i18n.t(
      this.detail()?.status === 'running'
        ? 'calibrationFlow.history.noResultYet'
        : 'calibrationFlow.history.noResult',
    );
  }

  protected readonly rowColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'case', header: this.i18n.t('calibrationFlow.history.case') },
      { key: 'criterion', header: this.i18n.t('calibrationFlow.history.criterion') },
      { key: 'teacher', header: this.i18n.t('calibrationFlow.history.yourScore'), align: 'right' },
      {
        key: 'evaluator',
        header: this.i18n.t('calibrationFlow.history.evaluator'),
        align: 'right',
      },
      { key: 'error', header: this.i18n.t('calibrationFlow.history.gap'), align: 'right' },
    ];
  });

  /** @returns the rows of a run's table */
  protected attemptRows(attempt: RunAttempt): GenericTableRow[] {
    return attempt.rows.map(row => ({
      id: row.key,
      case: row.caseLabel,
      criterion: row.criterion,
      teacher: row.teacher,
      evaluator: row.evaluator,
      error: row.error,
      over: row.over,
    }));
  }
}
