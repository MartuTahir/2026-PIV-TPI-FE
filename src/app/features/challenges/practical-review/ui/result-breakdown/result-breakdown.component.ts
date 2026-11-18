import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericConfirmModal,
  GenericDataList,
  GenericDataValue,
  GenericIcon,
  GenericInput,
  GenericTextarea,
  type GenericDataItem,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { I18nParams, I18nPort, TPipe } from '../../../../../core/i18n';

import {
  BreakdownRow,
  BreakdownRowState,
  BreakdownSuite,
  ResultBreakdown,
} from '../../data-access/attempt-feedback.rules';
import { FeedbackSeverity } from '../../data-access/attempt-feedback.models';
import {
  GradeCriterionScore,
  GradeDimensionScore,
  GradeRectificationChange,
} from '../../data-access/code-review.models';
import { breakdownRowName, rowNamers } from '../../data-access/breakdown-row-name';
import { feedbackLanguageNote, nonBlank } from '../../data-access/feedback-language';
import { findingLocation, findingText } from '../../data-access/finding-text';
import { RubricWeightSliderComponent } from '../../../practical-challenges/ui/rubric-weight-slider/rubric-weight-slider.component';
import { breakdownColor } from './breakdown-colors';

/** Lines of evidence a row shows before "show more"; the rest stays one click away. */
const VISIBLE_LINES = 4;

/** Keeps a preview number to two decimals, the precision a criterion score is stored with. */
const roundTwo = (value: number): number => Math.round(value * 100) / 100;

/** Strict decimal pattern: optional sign, digits, optional decimal part with dot or comma. */
const DECIMAL_INPUT_PATTERN = /^-?\d+(?:[.,]\d+)?$/;

type NumberValidationError = 'required' | 'invalid' | 'range' | 'precision';

type NumberValidationResult =
  | { readonly valid: true; readonly value: number }
  | { readonly valid: false; readonly error: NumberValidationError };

function validateBoundedDecimal(
  raw: string,
  min: number,
  max: number,
  maxDecimals: number | null = 2,
): NumberValidationResult {
  const trimmed = raw.trim();
  if (trimmed === '') return { valid: false, error: 'required' };
  if (!DECIMAL_INPUT_PATTERN.test(trimmed)) return { valid: false, error: 'invalid' };
  const normalized = trimmed.replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return { valid: false, error: 'invalid' };
  if (parsed < min || parsed > max) return { valid: false, error: 'range' };
  if (maxDecimals !== null) {
    const dotIndex = normalized.indexOf('.');
    if (dotIndex >= 0 && normalized.length - dotIndex - 1 > maxDecimals) {
      return { valid: false, error: 'precision' };
    }
  }
  return { valid: true, value: parsed };
}

interface EditingState {
  readonly id: string;
  /** Canonical score text (0..100, up to 2 decimals) edited by the teacher. */
  readonly scoreText: string;
  /** Contribution text shown in the contribution box. */
  readonly contributionText: string;
  /** Local explanation draft; kept independent of grade rectification. */
  readonly feedback: string;
  /** Whether the teacher explicitly touched the score/contribution controls. */
  readonly scoreDirty: boolean;
}

interface SavedRowEdit {
  readonly score: number;
  readonly scoreChanged: boolean;
  readonly feedback: string;
}

/** Prefix of every text of the breakdown. */
const KEY = 'practicalReview.resultBreakdown';

/** Columns of the table, in order; the numeric ones are right-aligned. */
const COLUMNS = ['name', 'weight', 'score', 'contribution', 'xp'] as const;
const NUMERIC_COLUMNS: ReadonlySet<string> = new Set(['weight', 'contribution', 'xp']);
/** The name is not sortable: only the figures are. */
const SORTABLE_COLUMNS: ReadonlySet<string> = new Set(['weight', 'score', 'contribution', 'xp']);

const SEVERITY_TONES: Readonly<Record<string, 'danger' | 'gold' | 'primary'>> = {
  ERROR: 'danger',
  WARNING: 'gold',
  INFO: 'primary',
};

/** Colour of a component that did not score, so its state reads without relying on text alone. */
const COMPONENT_TONES: Readonly<Record<string, 'danger' | 'gold' | 'neutral'>> = {
  doesNotScore: 'neutral',
  failedCompile: 'danger',
  timedOut: 'gold',
  outOfMemory: 'gold',
  unknown: 'neutral',
};

/** One line of "what we found": a measurement, a published explanation or a finding. */
interface LineView {
  readonly key: string;
  readonly text: string;
  readonly location: string | null;
  /** Severity of a finding; null for measurements. */
  readonly severity: FeedbackSeverity | null;
  readonly tone: 'danger' | 'gold' | 'primary' | null;
}

/** Whether a row met its minimum (`success`), stayed under it (`danger`), or has none. */
type RowTone = 'success' | 'danger' | null;

/** One component of a run graded in parts: its name, its state and the points it earned. */
interface ComponentView {
  readonly id: string;
  readonly state: string;
  /** What happened to it, or null when it was graded normally and its points say it. */
  readonly stateText: string | null;
  readonly tone: 'danger' | 'gold' | 'neutral' | null;
  readonly pointsText: string | null;
  readonly lines: readonly LineView[];
}

/** Column the table can be ordered by, and which way: biggest first, or smallest first. */
interface SortState {
  readonly key: string;
  readonly direction: 'asc' | 'desc';
}

/** One column header of the table. */
interface ColumnView {
  readonly key: string;
  readonly header: string;
  readonly numeric: boolean;
  readonly sortable: boolean;
}

interface RowView {
  readonly id: string;
  readonly name: string;
  readonly row: BreakdownRow;
  readonly tone: RowTone;
  /** Colour of the row: its dot here and its segment in the summary bar. */
  readonly color: string;
  readonly stateText: string | null;
  /** When the AI tries a pending criterion again; null when it is not pending or no try is set. */
  readonly nextAttemptText: string | null;
  readonly scoreText: string | null;
  readonly originalScoreText: string | null;
  readonly weightText: string | null;
  readonly contributionText: string | null;
  readonly originalContributionText: string | null;
  readonly experienceText: string | null;
  readonly experienceSuppressed: boolean;
  readonly description: string | null;
  readonly scoringGuidance: string | null;
  readonly strengths: readonly string[];
  readonly improvements: readonly string[];
  readonly feedbackLanguageNote: string | null;
  readonly lines: readonly LineView[];
  /** Components of the run, when the correction graded it in parts. */
  readonly components: readonly ComponentView[];
  readonly facts: GenericDataItem[];
  readonly graderText: string | null;
  readonly graderHelp: string | null;
  /** Why the row has no usable score, in the reader's language; null when the back gave no reason. */
  readonly reasonText: string | null;
  /** The row shows a saved teacher preview that was not published yet. */
  readonly unpublished?: boolean;
}

/**
 * How the result of the attempt was computed: one row per evaluation with its weight, what it
 * scored and the points it added, and under each row the evidence the correction reported and the
 * account that turns the score into points. Every number comes from the back as is.
 *
 * The table is drawn here, as in the mock, because `GenericTable` has no footer row, row dot nor
 * in-place detail yet (ui-kit#270).
 */
@Component({
  selector: 'app-result-breakdown',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericConfirmModal,
    GenericDataList,
    GenericDataValue,
    GenericIcon,
    GenericInput,
    GenericTextarea,
    RubricWeightSliderComponent,
    TPipe,
  ],
  templateUrl: './result-breakdown.component.html',
  styleUrl: './result-breakdown.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultBreakdownComponent {
  private readonly i18n = inject(I18nPort);
  private readonly namers = rowNamers(this.i18n);
  private readonly regional = inject(RegionalFormatService);

  readonly breakdown = input.required<ResultBreakdown>();
  readonly teacherPreview = input(false);
  readonly expectedRevision = input<number | null>(null);
  readonly rectificationBusy = input(false);
  readonly criteriaEditingDisabled = input(false);
  readonly rectificationReset = input(0);
  readonly rectificationRequested = output<GradeRectificationChange>();

  /** Local row editor state; cleared only on explicit `rectificationReset` from the parent. */
  readonly editing = linkedSignal<EditingState | null>(() => {
    this.rectificationReset();
    return null;
  });
  /** Saved row edits awaiting publication; preserved across `breakdown` / revision updates. */
  readonly savedPreviews = linkedSignal(() => {
    this.rectificationReset();
    return new Map<string, SavedRowEdit>();
  });
  /** Mandatory audit reason for the grade rectification. */
  readonly rectificationReason = linkedSignal(() => {
    this.rectificationReset();
    return '';
  });
  readonly reasonTouched = linkedSignal(() => {
    this.rectificationReset();
    return false;
  });
  /** Confirmation modal for publishing the saved rectifications. */
  readonly publishConfirmOpen = linkedSignal(() => {
    this.rectificationReset();
    return false;
  });

  /**
   * Only applicable rows with positive effective weight and an available score can be edited
   * (both criteria and dimensions, including deterministic rows).
   */
  canEditRow(row: BreakdownRow): boolean {
    return (
      this.teacherPreview() &&
      !this.criteriaEditingDisabled() &&
      this.variant() === 'result' &&
      row.state !== 'notApplicable' &&
      row.weight !== null &&
      row.weight > 0 &&
      row.score !== null
    );
  }

  /**
   * Effective correctness score in a `dimensions` breakdown, considering saved edits (or the live
   * edited `CORRECTNESS` row when computing `studentPreview`).
   */
  private effectiveCorrectnessState(includeLiveEditing = false): {
    threshold: number | null;
    score: number | null;
    below: boolean;
  } {
    if (this.breakdown().kind !== 'dimensions') {
      return { threshold: null, score: null, below: false };
    }
    const correctness = this.breakdown().rows.find(r => r.id === 'CORRECTNESS');
    if (correctness?.minimum === undefined || correctness.minimum === null) {
      return { threshold: null, score: null, below: false };
    }
    let score = this.savedPreviews().get('CORRECTNESS')?.score ?? correctness.score;
    if (includeLiveEditing) {
      const editing = this.editing();
      if (editing?.id === 'CORRECTNESS') {
        const parsed = validateBoundedDecimal(editing.scoreText, 0, 100, 2);
        if (parsed.valid) score = parsed.value;
      }
    }
    return {
      threshold: correctness.minimum,
      score,
      below: score !== null && score < correctness.minimum,
    };
  }

  /** Whether a non-CORRECTNESS dimension is currently capped because CORRECTNESS < threshold. */
  isRowCapped(row: BreakdownRow, includeLiveEditing = false): boolean {
    if (this.breakdown().kind !== 'dimensions' || row.id === 'CORRECTNESS') return false;
    return this.effectiveCorrectnessState(includeLiveEditing).below;
  }

  editCriterion(item: RowView): void {
    if (!this.canEditRow(item.row) || this.rectificationBusy()) return;
    const saved = this.savedPreviews().get(item.id);
    const original = this.originalRow(item.row);
    const score = saved?.score ?? original.score ?? 0;
    const weight = original.weight ?? 0;
    const capped = this.isRowCapped(original);
    const contribution = capped ? 0 : roundTwo((score * weight) / 100);
    const start: EditingState = {
      id: item.id,
      scoreText: String(score),
      contributionText: String(contribution),
      feedback: saved?.feedback ?? item.row.feedback ?? '',
      scoreDirty: saved?.scoreChanged ?? false,
    };
    this.editing.set(start);
    this.editingStart.set(start);
  }

  /** The values the editor opened with, to tell whether cancelling would lose anything. */
  private readonly editingStart = linkedSignal<EditingState | null>(() => {
    this.rectificationReset();
    return null;
  });
  /** The confirmation that the unsaved changes of the criterion will be lost. */
  readonly cancelOpen = linkedSignal(() => {
    this.rectificationReset();
    return false;
  });

  /** Cancels the edit: right away when nothing changed, after a confirmation otherwise. */
  cancelEditing(): void {
    if (this.rectificationBusy()) return;
    const editing = this.editing();
    const start = this.editingStart();
    const changed =
      !!editing &&
      (editing.scoreText !== start?.scoreText ||
        editing.contributionText !== start?.contributionText ||
        editing.feedback !== start?.feedback);
    if (changed) {
      this.cancelOpen.set(true);
      return;
    }
    this.closeEditor();
  }

  /** The teacher confirmed: the changes are dropped and the row shows its saved values again. */
  confirmCancel(): void {
    this.cancelOpen.set(false);
    this.closeEditor();
  }

  private closeEditor(): void {
    this.editing.set(null);
    this.editingStart.set(null);
  }

  savePreview(item: RowView): void {
    if (this.rectificationBusy()) return;
    const editing = this.editing();
    if (editing?.id !== item.id) return;
    const validated = this.validatedScore(item);
    if (!validated.valid || this.contributionError(item) !== '') return;
    const original = this.originalRow(item.row);
    const scoreChanged = editing.scoreDirty || validated.value !== original.score;
    this.savedPreviews.update(previous =>
      new Map(previous).set(item.id, {
        score: validated.value,
        scoreChanged,
        feedback: editing.feedback,
      }),
    );
    this.closeEditor();
  }

  changePreview(change: Partial<Pick<EditingState, 'feedback'>>): void {
    if (this.rectificationBusy()) return;
    this.editing.update(current => (current ? { ...current, ...change } : null));
  }

  /** Canonical score shown on the bar (0..100). Keeps 0 when the current input is invalid. */
  previewScore(item: RowView): number {
    const editing = this.editing();
    if (editing?.id !== item.id) return 0;
    const parsed = validateBoundedDecimal(editing.scoreText, 0, 100, 2);
    return parsed.valid ? parsed.value : 0;
  }

  /** Moves the achievement with the bar: canonical score updates and contribution follows. */
  changeScore(item: RowView, score: number): void {
    if (this.rectificationBusy()) return;
    const weight = item.row.weight;
    if (weight === null || weight <= 0) return;
    const bounded = roundTwo(Math.min(100, Math.max(0, score)));
    const capped = this.isRowCapped(item.row);
    const contribution = capped ? 0 : roundTwo((bounded * weight) / 100);
    this.editing.update(current =>
      current?.id === item.id
        ? {
            ...current,
            scoreText: String(bounded),
            contributionText: String(contribution),
            scoreDirty: true,
          }
        : current,
    );
  }

  /**
   * Exact score typed in the box: stored verbatim without silent clamping or rounding so invalid
   * values (e.g. `100.001`, `-0.01`, `25.123`, empty) surface an error and block saving.
   */
  changeScoreText(item: RowView, text: string): void {
    if (this.rectificationBusy()) return;
    const weight = item.row.weight;
    if (weight === null || weight <= 0) return;
    const validated = validateBoundedDecimal(text, 0, 100, 2);
    const capped = this.isRowCapped(item.row);
    this.editing.update(current => {
      if (current?.id !== item.id) return current;
      const contributionText = validated.valid
        ? String(capped ? 0 : roundTwo((validated.value * weight) / 100))
        : current.contributionText;
      return {
        ...current,
        scoreText: text,
        contributionText,
        scoreDirty: true,
      };
    });
  }

  /**
   * Contribution typed in the box: stored verbatim; when valid, normalizes the canonical score to
   * two decimals (`roundTwo((contribution / weight) * 100)`) so the backend never receives >2 decimals.
   */
  changeContributionText(item: RowView, text: string): void {
    if (this.rectificationBusy()) return;
    const weight = item.row.weight;
    if (weight === null || weight <= 0) return;
    const validated = validateBoundedDecimal(text, 0, weight, null);
    this.editing.update(current => {
      if (current?.id !== item.id) return current;
      const scoreText = validated.valid
        ? String(roundTwo((validated.value / weight) * 100))
        : current.scoreText;
      return {
        ...current,
        contributionText: text,
        scoreText,
        scoreDirty: true,
      };
    });
  }

  private validatedScore(item: RowView): NumberValidationResult {
    const editing = this.editing();
    if (editing?.id !== item.id) return { valid: false, error: 'required' };
    return validateBoundedDecimal(editing.scoreText, 0, 100, 2);
  }

  scoreError(item: RowView): string {
    const editing = this.editing();
    if (editing?.id !== item.id) return '';
    const result = this.validatedScore(item);
    if (result.valid) return '';
    switch (result.error) {
      case 'required':
        return this.t('editor.scoreRequired');
      case 'range':
        return this.t('editor.scoreRange');
      case 'precision':
        return this.t('editor.scorePrecision');
      default:
        return this.t('editor.scoreInvalid');
    }
  }

  contributionError(item: RowView): string {
    const editing = this.editing();
    if (editing?.id !== item.id || this.isRowCapped(item.row)) return '';
    const weight = item.row.weight;
    if (weight === null || weight <= 0) return '';
    const result = validateBoundedDecimal(editing.contributionText, 0, weight, null);
    if (result.valid) return '';
    switch (result.error) {
      case 'required':
        return this.t('editor.contributionRequired');
      case 'range':
        return this.t('editor.range', { max: item.weightText ?? String(weight) });
      default:
        return this.t('editor.contributionInvalid');
    }
  }

  canSavePreview(item: RowView): boolean {
    return (
      !this.rectificationBusy() &&
      this.validatedScore(item).valid &&
      this.contributionError(item) === ''
    );
  }

  /**
   * The achievement this criterion needs for the attempt to pass, marked on the bar. A minimum of the
   * criterion itself wins. Without one, it is the achievement that, with the other criteria as they are,
   * brings the total to the passing grade: `(threshold - others) * 100 / weight`. Nothing is marked when
   * the attempt passes even with 0 here, when not even 100 here would pass it, or when the total or the
   * threshold is unknown.
   */
  passingMark(item: RowView): { value: number; label: string; hint: string } | null {
    const row = this.originalRow(item.row);
    const at = (value: number): string => this.regional.number(value, '1.0-2');
    if (row.minimum !== null && row.minimum > 0) {
      return {
        value: row.minimum,
        label: this.t('editor.minimumMark', { minimum: at(row.minimum) }),
        hint: this.t(
          row.dimension === 'CORRECTNESS' ? 'editor.correctnessMinimumHint' : 'editor.minimumHint',
          { minimum: at(row.minimum) },
        ),
      };
    }
    const { total, passingThreshold, thresholdInclusive } = this.breakdown();
    if (
      total === null ||
      passingThreshold === null ||
      row.weight === null ||
      row.weight <= 0 ||
      row.contribution === null
    ) {
      return null;
    }
    const others = total - row.contribution;
    const needed = roundTwo(((passingThreshold - others) * 100) / row.weight);
    if (needed <= 0 || needed > 100) return null;
    return {
      value: needed,
      label: this.t('editor.passMark', { value: at(needed) }),
      hint: this.t(thresholdInclusive ? 'editor.passHint' : 'editor.passHintAbove', {
        value: at(needed),
      }),
    };
  }

  /** Whether the edited achievement stays under the mark of the bar, so the attempt would not pass. */
  previewBelowMinimum(item: RowView): boolean {
    const mark = this.passingMark(item);
    return mark !== null && this.previewScore(item) < mark.value;
  }

  /** How to use the bar, plus what the mark means when there is one (also read by screen readers). */
  scoreDescription(item: RowView): string {
    const hint = this.t('editor.scoreHint');
    const mark = this.passingMark(item);
    return mark ? `${hint} ${mark.hint}` : hint;
  }

  previewNumbers(item: RowView): { score: string; xp: string | null } | null {
    const validated = this.validatedScore(item);
    if (!validated.valid || this.contributionError(item) !== '') return null;
    const weight = item.row.weight;
    if (weight === null || weight <= 0) return null;
    const capped = this.isRowCapped(item.row);
    const contribution = capped ? 0 : roundTwo((validated.value * weight) / 100);
    return {
      score: this.regional.number(validated.value, '1.0-2'),
      xp: this.estimatedXp(item.row, contribution),
    };
  }

  /**
   * The XP of the row scaled by the edited contribution, written for the reader; null when the row has no
   * XP or no contribution to scale from. Only an estimate: Motor computes the real one.
   */
  private estimatedXp(row: BreakdownRow, contribution: number): string | null {
    const original = this.originalRow(row);
    const originalXp = this.experienceRow(original)?.xpAwarded;
    const previousContribution = original.contribution;
    return originalXp !== undefined && previousContribution !== null && previousContribution > 0
      ? this.regional.number((originalXp * contribution) / previousContribution, '1.0-2')
      : null;
  }
  readonly selectedRowId = input<string | null>(null);
  readonly activeRowId = input<string | null>(null);
  readonly hoveredBarRowId = input<string | null>(null);
  readonly selectionControlled = input(false);
  readonly focusRowRequest = input<{ id: string; seq: number } | null>(null);
  readonly rowToggled = output<string | null>();
  readonly rowHovered = output<string | null>();
  /** Whether the grade was rectified after this correction, so the rows no longer add up to it. */
  readonly rectified = input(false);
  readonly originalTotal = input<number | null>(null);
  /** Total XP awarded by Motor; the row amounts are an estimated proportional split. */
  readonly experienceRows = input<readonly { rowId: string; xpAwarded: number }[] | null>(null);
  /**
   * What the rows are: the correction of the code (`result`, the default) or the evaluation of the
   * student's use of the AI tutor (`aiUse`), which has its own texts and weighted point account.
   */
  readonly variant = input<'result' | 'aiUse'>('result');

  /** Prefix of the texts that change with the variant. */
  readonly textKey = computed(() => (this.variant() === 'aiUse' ? `${KEY}.aiUse` : `${KEY}`));

  /** A column nobody has a value for would only repeat "not available" on every row. */
  private readonly visibleRows = computed(() =>
    this.breakdown().rows.filter(row => row.state !== 'notApplicable' && row.weight !== 0),
  );

  readonly showWeight = computed(() => this.visibleRows().some(row => row.weight !== null));
  readonly showContribution = computed(() =>
    this.visibleRows().some(
      row =>
        row.contribution !== null || row.cappedByCorrectness || this.experienceRow(row) !== null,
    ),
  );
  /** The XP the backend split per criterion, only for the result (the AI use has no XP). */
  readonly showXp = computed(
    () =>
      this.variant() === 'result' &&
      (this.experienceRows() ?? []).some(entry => entry.xpAwarded !== undefined),
  );

  readonly columns = computed<ColumnView[]>(() => {
    this.i18n.lang();
    return COLUMNS.filter(
      key =>
        (key !== 'weight' || this.showWeight()) &&
        (key !== 'contribution' || this.showContribution()) &&
        (key !== 'xp' || this.showXp()),
    ).map(key => ({
      key,
      header: this.t(`columns.${key}`),
      numeric: NUMERIC_COLUMNS.has(key),
      sortable: SORTABLE_COLUMNS.has(key),
    }));
  });

  readonly views = computed<RowView[]>(() => {
    this.i18n.lang();
    const rows = this.breakdown().rows;
    const saved = this.savedPreviews();
    const correctness = this.effectiveCorrectnessState(true);
    const liveCorrectnessEditing = this.editing()?.id === 'CORRECTNESS';
    return rows.flatMap((row, index) => {
      if (row.state === 'notApplicable' || row.weight === 0) return [];
      // A saved preview shows its edited figures in the row, flagged as not published yet.
      const edit = saved.get(row.id);
      if (edit) {
        const capped =
          this.breakdown().kind === 'dimensions' && row.id !== 'CORRECTNESS' && correctness.below;
        return [
          {
            ...this.editedView(row, index, edit.score, edit.feedback, true, capped),
            unpublished: true,
          },
        ];
      }
      if (
        this.breakdown().kind === 'dimensions' &&
        row.id !== 'CORRECTNESS' &&
        (saved.has('CORRECTNESS') || liveCorrectnessEditing) &&
        row.score !== null &&
        row.weight !== null &&
        row.weight > 0
      ) {
        const capped = correctness.below;
        const contribution = capped ? 0 : roundTwo((row.score * row.weight) / 100);
        return [
          this.viewOf(
            {
              ...row,
              contribution,
              cappedByCorrectness: capped && row.score > 0,
            },
            index,
          ),
        ];
      }
      return [this.viewOf(row, index)];
    });
  });

  /**
   * The edited row as the student will read it: the same view as the table, built from the edited
   * explanation and canonical score, with contribution and minimum recalculated. While the score or
   * contribution input is invalid, the row keeps its current figures and shows only the edited explanation.
   */
  readonly studentPreview = computed<RowView | null>(() => {
    this.i18n.lang();
    const editing = this.editing();
    if (!editing) return null;
    const rows = this.breakdown().rows;
    const index = rows.findIndex(row => row.id === editing.id);
    if (index < 0) return null;
    const base = rows[index];
    const saved = this.savedPreviews().get(base.id);
    const weight = base.weight;
    const scoreValid = validateBoundedDecimal(editing.scoreText, 0, 100, 2);
    const capped = this.isRowCapped(base, true);
    const contribValid =
      capped ||
      (weight !== null &&
        weight > 0 &&
        validateBoundedDecimal(editing.contributionText, 0, weight, null).valid);
    const valid = scoreValid.valid && contribValid;
    const score = valid ? scoreValid.value : (saved?.score ?? base.score);
    return this.editedView(base, index, score, editing.feedback, valid, capped);
  });

  private editedView(
    base: BreakdownRow,
    index: number,
    score: number | null,
    feedback: string,
    valid: boolean,
    capped: boolean,
  ): RowView {
    const weight = base.weight;
    const contribution =
      valid && score !== null && weight !== null && weight > 0
        ? capped
          ? 0
          : roundTwo((score * weight) / 100)
        : base.contribution;
    const row: BreakdownRow = {
      ...base,
      feedback: nonBlank(feedback),
      score,
      contribution,
      belowMinimum: base.minimum !== null && score !== null && score < base.minimum,
      cappedByCorrectness:
        this.breakdown().kind === 'dimensions' && base.id !== 'CORRECTNESS'
          ? capped && (score ?? 0) > 0
          : base.cappedByCorrectness,
    };
    const view = this.viewOf(row, index);
    const estimatedXp =
      valid && contribution !== null ? this.estimatedXp(base, contribution) : null;
    return estimatedXp === null ? view : { ...view, experienceText: estimatedXp };
  }

  /** The row as the back sent it, before any saved preview replaced its figures. */
  private originalRow(row: BreakdownRow): BreakdownRow {
    return this.breakdown().rows.find(item => item.id === row.id) ?? row;
  }

  /** Biggest weight first until the reader picks another column. */
  readonly sort = signal<SortState>({ key: 'weight', direction: 'desc' });

  /**
   * The rows in the order the reader asked for. A row with no value in the column goes last either
   * way, and rows that tie keep the order the back sent them in.
   */
  readonly sortedViews = computed<RowView[]>(() => {
    const { key, direction } = this.sort();
    const views = this.views();
    if (!this.columns().some(column => column.key === key && column.sortable)) return views;
    const sign = direction === 'asc' ? 1 : -1;
    return [...views].sort((left, right) => {
      const a = this.sortValue(left, key);
      const b = this.sortValue(right, key);
      if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
      return sign * (a - b);
    });
  });

  readonly defaultOpenId = linkedSignal(() =>
    this.variant() === 'aiUse' ? (this.views()[0]?.id ?? null) : null,
  );

  private readonly criterionRows = viewChildren<ElementRef<HTMLTableRowElement>>('criterionRow');
  private readonly breakdownTable = viewChild<ElementRef<HTMLTableElement>>('breakdownTable');
  private readonly scrollToSelectedRow = afterRenderEffect(() => {
    const request = this.focusRowRequest();
    if (!request) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (this.criterionRows().some(row => row.nativeElement.dataset['rowId'] === request.id)) {
      this.breakdownTable()?.nativeElement.scrollIntoView?.({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  });
  private readonly focusSelectedRow = afterRenderEffect(() => {
    const req = this.focusRowRequest();
    if (!req) return;
    if (this.criterionRows().some(row => row.nativeElement.dataset['rowId'] === req.id)) {
      this.breakdownTable()?.nativeElement.focus({ preventScroll: true });
    }
  });

  /** Rows whose whole evidence list is open. */
  readonly showingAll = signal<ReadonlySet<string>>(new Set());

  private isSavedScoreValidForRow(row: BreakdownRow | undefined, score: number): boolean {
    if (!row || row.state === 'notApplicable') return false;
    if (row.weight === null || row.weight <= 0 || row.score === null) return false;
    return (
      Number.isFinite(score) &&
      score >= 0 &&
      score <= 100 &&
      validateBoundedDecimal(String(score), 0, 100, 2).valid
    );
  }

  /** Saved score edits that are no longer valid against the current breakdown snapshot. */
  readonly invalidSavedEdits = computed<readonly { id: string; name: string }[]>(() => {
    this.i18n.lang();
    const rows = this.breakdown().rows;
    const invalid: { id: string; name: string }[] = [];
    for (const [id, edit] of this.savedPreviews().entries()) {
      if (!edit.scoreChanged) continue;
      const row = rows.find(item => item.id === id);
      if (!this.isSavedScoreValidForRow(row, edit.score)) {
        invalid.push({ id, name: row ? breakdownRowName(row, this.namers) : id });
      }
    }
    return invalid;
  });

  readonly invalidSavedEditsNames = computed(() =>
    this.invalidSavedEdits()
      .map(item => item.name)
      .join(', '),
  );

  readonly savedScoreEdits = computed<readonly { id: string; score: number }[]>(() => {
    const rows = this.breakdown().rows;
    const edits: { id: string; score: number }[] = [];
    for (const [id, edit] of this.savedPreviews().entries()) {
      if (!edit.scoreChanged) continue;
      const row = rows.find(item => item.id === id);
      if (this.isSavedScoreValidForRow(row, edit.score)) {
        edits.push({ id, score: edit.score });
      }
    }
    return edits;
  });

  readonly hasSavedScoreEdits = computed(() => this.savedScoreEdits().length > 0);
  readonly hasAnySavedScoreEdits = computed(() => {
    for (const edit of this.savedPreviews().values()) {
      if (edit.scoreChanged) return true;
    }
    return false;
  });

  readonly validRevision = computed(() => {
    const revision = this.expectedRevision();
    return revision !== null && Number.isInteger(revision) && revision >= 1;
  });

  /**
   * Evaluates the full final snapshot (saved scores + current scores of unedited rows).
   * Only applies to `criteria`: dimensions have no criterion-minimum veto, zero-weight rows do not
   * participate in minimums, and global passing threshold is not a criterion minimum.
   */
  readonly anyCriterionBelowMinimum = computed(() => {
    if (this.breakdown().kind !== 'criteria') return false;
    const saved = this.savedPreviews();
    for (const row of this.breakdown().rows) {
      if (row.state === 'notApplicable' || row.weight === 0 || row.minimum === null) continue;
      const effectiveScore = saved.get(row.id)?.score ?? row.score;
      if (effectiveScore !== null && effectiveScore < row.minimum) return true;
    }
    return false;
  });

  readonly reasonError = computed(() => {
    if (!this.reasonTouched()) return '';
    return this.rectificationReason().trim() === '' ? this.t('editor.reasonRequired') : '';
  });

  readonly canPublish = computed(
    () =>
      this.teacherPreview() &&
      !this.criteriaEditingDisabled() &&
      !this.rectificationBusy() &&
      this.variant() === 'result' &&
      this.validRevision() &&
      this.editing() === null &&
      this.invalidSavedEdits().length === 0 &&
      this.hasSavedScoreEdits() &&
      this.rectificationReason().trim().length > 0,
  );

  changeReason(value: string): void {
    if (this.rectificationBusy()) return;
    this.rectificationReason.set(value);
  }

  requestPublish(): void {
    this.reasonTouched.set(true);
    if (!this.canPublish()) return;
    this.publishConfirmOpen.set(true);
  }

  confirmPublish(): void {
    if (this.rectificationBusy()) return;
    const revision = this.expectedRevision();
    const reason = this.rectificationReason().trim();
    const rows = this.breakdown().rows;
    const edits = this.savedScoreEdits();
    const allValid =
      edits.length > 0 &&
      edits.every(entry =>
        this.isSavedScoreValidForRow(
          rows.find(item => item.id === entry.id),
          entry.score,
        ),
      );
    if (
      revision === null ||
      !Number.isInteger(revision) ||
      revision < 1 ||
      reason.length === 0 ||
      this.invalidSavedEdits().length > 0 ||
      !allValid ||
      this.editing() !== null ||
      this.criteriaEditingDisabled()
    ) {
      this.publishConfirmOpen.set(false);
      return;
    }
    this.publishConfirmOpen.set(false);
    if (this.breakdown().kind === 'dimensions') {
      const dimensions: GradeDimensionScore[] = edits.map(entry => ({
        dimension: entry.id,
        score: entry.score,
      }));
      this.rectificationRequested.emit({
        reason,
        expectedRevision: revision,
        dimensions,
      });
    } else {
      const criteria: GradeCriterionScore[] = edits.map(entry => ({
        criterionId: entry.id,
        score: entry.score,
      }));
      this.rectificationRequested.emit({
        reason,
        expectedRevision: revision,
        criteria,
      });
    }
  }

  cancelPublish(): void {
    if (this.rectificationBusy()) return;
    this.publishConfirmOpen.set(false);
  }

  private liveCorrectnessContribution(): number | null {
    if (this.breakdown().kind !== 'dimensions') return null;
    const editing = this.editing();
    if (editing?.id !== 'CORRECTNESS') return null;
    const parsed = validateBoundedDecimal(editing.scoreText, 0, 100, 2);
    if (!parsed.valid) return null;
    const row = this.breakdown().rows.find(item => item.id === 'CORRECTNESS');
    if (row?.weight === undefined || row.weight === null || row.weight <= 0) return null;
    return roundTwo((parsed.value * row.weight) / 100);
  }

  readonly totalText = computed(() => {
    const liveCorrectness = this.liveCorrectnessContribution();
    if (this.hasSavedScoreEdits() || liveCorrectness !== null) {
      let sum = 0;
      let hasAny = false;
      for (const view of this.views()) {
        const contribution =
          view.id === 'CORRECTNESS' && liveCorrectness !== null
            ? liveCorrectness
            : view.row.contribution;
        if (contribution !== null) {
          sum += contribution;
          hasAny = true;
        }
      }
      return hasAny ? this.regional.number(roundTwo(sum), '1.0-2') : null;
    }
    const total = this.originalTotal() ?? this.breakdown().total;
    return total === null ? null : this.regional.number(total, '1.0-1');
  });

  readonly experienceTotalText = computed(() => {
    if (!this.showXp()) return null;
    let total = 0;
    for (const view of this.views()) {
      const entry = this.experienceRow(view.row);
      if (!entry) return null;
      total += entry.xpAwarded;
    }
    return this.t('xpTotal', { value: this.regional.number(total, '1.0-2') });
  });

  readonly totalLabelKey = computed(() => {
    if (this.variant() === 'aiUse') return `${KEY}.aiUse.total`;
    if (this.hasSavedScoreEdits() || this.liveCorrectnessContribution() !== null) {
      return `${KEY}.editor.totalEstimateLabel`;
    }
    if (this.originalTotal() !== null) return `${KEY}.total.original`;
    return this.breakdown().kind === 'dimensions'
      ? `${KEY}.total.quality`
      : `${KEY}.total.criteria`;
  });

  /** Same as every table of the kit: a new column starts smallest first, the same one flips. */
  sortBy(key: string): void {
    this.sort.update(current =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    );
  }

  /** ↕ on a column that can be sorted, ↑ / ↓ on the sorted one, as the kit tables draw it. */
  sortIcon(key: string): 'sort' | 'arrow-up' | 'arrow-down' {
    const { key: current, direction } = this.sort();
    if (current !== key) return 'sort';
    return direction === 'asc' ? 'arrow-up' : 'arrow-down';
  }

  ariaSort(key: string): 'ascending' | 'descending' | null {
    const { key: current, direction } = this.sort();
    if (current !== key) return null;
    return direction === 'asc' ? 'ascending' : 'descending';
  }

  sortLabel(header: string): string {
    return this.t('sortBy', { column: header });
  }

  private sortValue(view: RowView, key: string): number | null {
    switch (key) {
      case 'weight':
        return view.row.weight;
      case 'score':
        return view.row.score;
      case 'contribution':
        return view.row.contribution;
      case 'xp':
        return this.experienceRow(view.row)?.xpAwarded ?? null;
      default:
        return null;
    }
  }

  isOpen(id: string): boolean {
    return this.selectionControlled()
      ? this.selectedRowId() === id || this.hoveredBarRowId() === id
      : this.defaultOpenId() === id || this.hoveredBarRowId() === id;
  }

  /** Opens a row and closes the one that was open; a second click closes it. */
  toggle(id: string): void {
    const currentSelection = this.selectionControlled()
      ? this.selectedRowId()
      : this.defaultOpenId();
    const selected = currentSelection === id ? null : id;
    if (!this.selectionControlled()) this.defaultOpenId.set(selected);
    this.rowToggled.emit(selected);
  }

  /** The whole row can be clicked; its name button handles its own clicks and the keyboard. */
  onRowClick(event: MouseEvent, id: string): void {
    if ((event.target as HTMLElement | null)?.closest('button, a')) return;
    this.toggle(id);
  }

  visibleLines(view: RowView): readonly LineView[] {
    return this.showingAll().has(view.id) ? view.lines : view.lines.slice(0, VISIBLE_LINES);
  }

  hiddenCount(view: RowView): number {
    return this.showingAll().has(view.id) ? 0 : Math.max(0, view.lines.length - VISIBLE_LINES);
  }

  showAll(id: string): void {
    this.showingAll.update(ids => new Set([...ids, id]));
  }

  private viewOf(row: BreakdownRow, index: number): RowView {
    const name = breakdownRowName(row, this.namers);
    const graded = row.state === 'graded' && row.score !== null;
    const number = (value: number | null): string | null =>
      value === null ? null : this.regional.number(value, '1.0-1');
    const graderText = row.grader ? this.t(`grader.${row.grader}`) : null;
    const rowExperience = this.experienceRow(row)?.xpAwarded;
    const experienceSuppressed =
      row.belowMinimum && (rowExperience === undefined || rowExperience <= 0);
    const description =
      row.description ??
      (row.dimension ? this.i18n.t(`${KEY}.description.${row.dimension}`) : null);
    return {
      id: row.id,
      name,
      row,
      tone: row.minimum === null ? null : row.belowMinimum ? 'danger' : graded ? 'success' : null,
      color: breakdownColor(index),
      stateText: graded ? null : this.stateText(row.state),
      nextAttemptText: this.nextAttemptText(row),
      scoreText: graded
        ? this.t('scoreOf', { score: number(row.score) ?? '' })
        : this.stateText(row.state),
      originalScoreText:
        row.originalScore !== undefined && row.originalScore !== null
          ? number(row.originalScore)
          : null,
      weightText:
        row.weight === null ? null : this.t('percent', { value: number(row.weight) ?? '' }),
      contributionText: number(row.contribution),
      originalContributionText:
        row.originalContribution !== undefined && row.originalContribution !== null
          ? number(row.originalContribution)
          : null,
      experienceText:
        experienceSuppressed || rowExperience === undefined
          ? null
          : this.regional.number(rowExperience, '1.0-2'),
      experienceSuppressed,
      description: nonBlank(description),
      scoringGuidance: nonBlank(row.scoringGuidance),
      strengths: row.strengths ?? [],
      improvements: row.improvements ?? [],
      feedbackLanguageNote: row.feedback
        ? feedbackLanguageNote(this.i18n, row.feedbackLanguage)
        : null,
      lines: this.linesOf(row),
      components: this.componentsOf(row),
      facts: this.factsOf(row, name),
      graderText,
      graderHelp: row.grader ? this.t(`grader.${row.grader}Help`) : null,
      reasonText: row.reason ? this.t(`reason.${row.reason}`) : null,
    };
  }

  private nextAttemptText(row: BreakdownRow): string | null {
    if (row.state !== 'aiPending' || !row.nextAttemptAt) return null;
    const at = new Date(row.nextAttemptAt);
    if (Number.isNaN(at.getTime())) return null;
    return this.i18n.t('practicalReview.criterion.aiNextAttempt', {
      time: this.regional.dateTime(at),
    });
  }

  private stateText(state: BreakdownRowState): string {
    if (state === 'aiPending') return this.i18n.t('practicalReview.criterion.aiPending');
    return this.t(`state.${state}`);
  }

  /** Accept the documented criterion/dimension IDs and their raw equivalents. */
  private experienceRow(row: BreakdownRow): { rowId: string; xpAwarded: number } | null {
    const prefixedId =
      row.dimension === null ? `criterion-${row.id}` : `dimension-${row.dimension}`;
    return (
      this.experienceRows()?.find(item => item.rowId === prefixedId || item.rowId === row.id) ??
      null
    );
  }

  private linesOf(row: BreakdownRow): LineView[] {
    const lines: LineView[] = [];
    const add = (key: string, text: string): void => {
      lines.push({ key, text, location: null, severity: null, tone: null });
    };
    const whole = (value: number): string => this.regional.number(value, '1.0-0');
    if (row.feedback) add('feedback', row.feedback);
    if (row.testsPassed !== null && row.testsTotal !== null) {
      add(
        'tests',
        this.t('lines.tests', { passed: whole(row.testsPassed), total: whole(row.testsTotal) }),
      );
    }
    if (row.failedCases.length > 0) {
      add('failed', this.t('lines.failedCases', { cases: row.failedCases.join(', ') }));
    }
    row.suites.forEach((suite, index) => {
      const line = this.suiteLine(suite, `suite-${index}`);
      if (line) lines.push(line);
    });
    if (row.avgExecutionTimeMs !== null) {
      add(
        'time',
        this.t('lines.avgTime', { value: this.regional.number(row.avgExecutionTimeMs, '1.0-2') }),
      );
    }
    if (row.avgRamKb !== null) {
      const memory =
        row.avgRamKb >= 1024
          ? this.i18n.t('practicalReview.telemetry.megabytes', {
              value: this.regional.number(row.avgRamKb / 1024, '1.0-2'),
            })
          : this.i18n.t('practicalReview.telemetry.kilobytes', {
              value: this.regional.number(row.avgRamKb, '1.0-2'),
            });
      add('ram', this.t('lines.avgRam', { value: memory }));
    }
    if (row.timedOutCount !== null && row.timedOutCount > 0) {
      add('timeouts', this.t('lines.timeouts', { count: whole(row.timedOutCount) }));
    }
    const cyclomatic = row.cyclomaticComplexity ?? null;
    const nesting = row.maxNestingDepth ?? null;
    if (cyclomatic !== null && nesting !== null) {
      add(
        'complexity',
        this.t('lines.complexityMetrics', {
          cyclomatic: whole(cyclomatic),
          nesting: whole(nesting),
        }),
      );
    }
    // Zero is a measurement: clean code is told apart from a dimension that was not measured.
    if (row.issueCount === 0 && row.dimension === 'COMPLEXITY')
      add('clean', this.t('lines.complexityClean'));
    if (row.issueCount === 0 && row.dimension === 'STYLE') add('clean', this.t('lines.styleClean'));
    row.summaries.forEach((summary, index) => add(`summary-${index}`, summary));
    row.findings.forEach((item, index) => {
      const severity = (item.severity ?? 'INFO').toUpperCase() as FeedbackSeverity;
      lines.push({
        key: `finding-${index}`,
        text: findingText(this.i18n, item),
        location: findingLocation(this.i18n, item),
        severity: SEVERITY_TONES[severity] ? severity : 'INFO',
        tone: SEVERITY_TONES[severity] ?? 'primary',
      });
    });
    return lines;
  }

  /** One line for a suite, with its points and whether it passed; null when it shows neither. */
  private suiteLine(suite: BreakdownSuite, key: string): LineView | null {
    const parts: string[] = [];
    if (suite.earned !== null && suite.max !== null) {
      parts.push(
        this.t('lines.suitePoints', {
          earned: this.regional.number(suite.earned, '1.0-1'),
          max: this.regional.number(suite.max, '1.0-1'),
        }),
      );
    }
    if (suite.approved !== null) {
      parts.push(this.t(suite.approved ? 'lines.suiteApproved' : 'lines.suiteNotApproved'));
    }
    if (parts.length === 0) return null;
    return {
      key,
      text: this.t('lines.suite', { id: suite.id, detail: parts.join(' · ') }),
      location: null,
      severity: null,
      tone: null,
    };
  }

  /**
   * One block per component: its name, what happened to it when it did not simply score, the
   * points it earned and the suites it ran. A compile failure stays on its own component.
   */
  private componentsOf(row: BreakdownRow): ComponentView[] {
    return row.components.map((component, index) => ({
      id: component.id,
      state: component.state,
      stateText:
        component.state === 'scored' ? null : this.t(`components.state.${component.state}`),
      tone: COMPONENT_TONES[component.state] ?? null,
      pointsText:
        component.max > 0
          ? this.t('components.points', {
              earned: this.regional.number(component.earned, '1.0-1'),
              max: this.regional.number(component.max, '1.0-1'),
            })
          : null,
      lines: component.suites.flatMap((suite, suiteIndex) => {
        const line = this.suiteLine(suite, `component-${index}-suite-${suiteIndex}`);
        return line ? [line] : [];
      }),
    }));
  }

  private factsOf(row: BreakdownRow, name: string): GenericDataItem[] {
    const facts: GenericDataItem[] = [];
    if (row.grader) facts.push({ key: 'grader', label: this.t('facts.grader'), value: name });
    if (row.measuredBy) {
      const key = `${KEY}.measuredBy.${row.measuredBy}`;
      if (this.i18n.has(key)) {
        facts.push({ label: this.t('facts.measuredBy'), value: this.i18n.t(key) });
      }
    }
    if (row.minimum !== null) {
      facts.push({
        label: this.t('facts.minimum'),
        value: this.t(
          row.dimension === 'CORRECTNESS' ? 'facts.minimumCorrectness' : 'facts.minimumValue',
          {
            value: this.regional.number(row.minimum, '1.0-1'),
          },
        ),
      });
    }
    if (row.configuredWeight !== null) {
      facts.push({
        label: this.t('facts.configuredWeight'),
        value: this.t('percent', { value: this.regional.number(row.configuredWeight, '1.0-1') }),
      });
    }
    // The short facts go side by side in one row; the long texts take a full row below them.
    if (this.variant() === 'result' || row.contribution !== null) {
      facts.push({ label: this.t('facts.contribution'), value: this.accountOf(row) });
    }
    if (row.styleChecks !== null) {
      facts.push({
        label: this.t('facts.styleChecks'),
        value:
          row.styleChecks.length === 0
            ? this.i18n.t('practicalReview.rubric.styleChecksNone')
            : row.styleChecks.map(check => this.styleCheckLabel(check)).join(', '),
        wide: true,
      });
    }
    return facts;
  }

  /** "80 × 30 % = 24 points · +30 XP", or why the row does not add anything yet. */
  private accountOf(row: BreakdownRow): string {
    const weight = row.weight === null ? null : this.regional.number(row.weight, '1.0-1');
    if (row.cappedByCorrectness) return this.t('account.capped');
    if (row.state !== 'graded' || row.score === null || row.contribution === null) {
      return weight === null
        ? this.stateText(row.state)
        : this.t('account.notGraded', { state: this.stateText(row.state), weight });
    }
    const base = this.t('account.graded', {
      score: this.regional.number(row.score, '1.0-1'),
      weight: weight ?? '',
      contribution: this.regional.number(row.contribution, '1.0-1'),
    });
    if (this.variant() !== 'result') return base;
    const rowXp = this.experienceRow(row)?.xpAwarded;
    if (rowXp === undefined || (row.belowMinimum && rowXp <= 0)) return base;
    return `${base} · ${this.i18n.t('practicalReview.resultSummary.xpRow', {
      value: this.regional.number(rowXp, '1.0-2'),
    })}`;
  }

  private styleCheckLabel(check: string): string {
    const key = `rubricAuthoring.style.criteria.${check}.title`;
    return this.i18n.has(key) ? this.i18n.t(key) : check;
  }

  private t(key: string, params?: I18nParams): string {
    return this.i18n.t(`${KEY}.${key}`, params);
  }
}
