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
import {
  CaseComparison,
  CriterionDifference,
  differenceTone,
  RUN_STATUS_TONE,
  RunStatus,
} from '../../data-access/calibration-history-view';
import { MAX_FINAL_MAE } from '../../data-access/calibration.models';

/** What the drawer shows of one run, already resolved by the page. */
export interface RunDetail {
  id: string;
  status: RunStatus;
  runs?: { id: string; status: RunStatus }[];
  rubric: string;
  date: string;
  /** Average distance to the teacher's scores, in points; null while there is none. */
  difference: number | null;
  progress: number | null;
  caseCount: number | null;
  criteria: string[];
  byCriterion: (CriterionDifference & { name: string })[];
  byCase: CaseComparison[];
  /** The run page, where a passed run is activated. */
  runLink: string[];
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
    GenericDisclosure,
    GenericDrawer,
    GenericSpinner,
    GenericTable,
    GenericTableCell,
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
  readonly changeRubric = output<void>();
  readonly relaunch = output<void>();

  protected readonly tone = RUN_STATUS_TONE;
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
    const points = (value: number) => {
      const count = new Intl.NumberFormat(this.i18n.locale(), {
        maximumFractionDigits: 1,
      }).format(value);
      return this.i18n.t(`calibrationFlow.history.points.${count === '1' ? 'one' : 'many'}`, {
        count,
      });
    };
    return [
      {
        label: this.i18n.t('calibrationFlow.history.difference'),
        value:
          detail.difference === null
            ? this.i18n.t(
                detail.status === 'running'
                  ? 'calibrationFlow.history.noResultYet'
                  : 'calibrationFlow.history.noResult',
              )
            : points(detail.difference),
      },
      { label: this.i18n.t('calibrationFlow.history.maxToPass'), value: points(MAX_FINAL_MAE) },
      {
        label: this.i18n.t('calibrationFlow.history.cases'),
        value: detail.caseCount ?? '—',
      },
      {
        label: this.i18n.t('calibrationFlow.history.criteria'),
        value: detail.criteria.length
          ? `${detail.criteria.length} (${detail.criteria.join(', ')})`
          : '—',
        wide: true,
      },
    ];
  });

  protected readonly worst = computed(() => this.detail()?.byCriterion[0] ?? null);

  protected readonly caseColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'case', header: this.i18n.t('calibrationFlow.history.case') },
      { key: 'teacher', header: this.i18n.t('calibrationFlow.history.yourScore'), align: 'right' },
      {
        key: 'evaluator',
        header: this.i18n.t('calibrationFlow.history.evaluator'),
        align: 'right',
      },
      { key: 'difference', header: this.i18n.t('calibrationFlow.history.gap'), align: 'right' },
    ];
  });

  protected readonly caseRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.detail()?.byCase ?? []).map((item, index) => ({
      id: item.caseId,
      case: this.i18n.t('calibrationFlow.cases.caseNumber', { n: index + 1 }),
      teacher: item.teacher,
      evaluator: item.evaluator,
      difference: (item.difference > 0 ? '+' : '') + item.difference,
      tone: item.tone,
    }));
  });

  protected criterionTone(points: number): string {
    return differenceTone(points);
  }

  protected badgeTone(tone: unknown): 'success' | 'gold' | 'danger' {
    return tone === 'success' ? 'success' : tone === 'warning' ? 'gold' : 'danger';
  }

  /** Bar length: 0 points is a full bar, 20 or more points an empty one. */
  protected barWidth(points: number): number {
    return Math.max(4, 100 - points * 5);
  }
}
