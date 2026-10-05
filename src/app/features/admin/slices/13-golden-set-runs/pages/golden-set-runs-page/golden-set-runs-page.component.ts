import { HttpErrorResponse } from '@angular/common/http';
import { formatDate, formatNumber } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
} from '@2026-p4-fe/ui';

import { LlmModelsService } from '../../../10-llm-models/data-access/llm-models.service';
import {
  CalibrationCaseScore,
  CalibrationRun,
  CreateCalibrationRunRequest,
  GoldenSetCase,
} from '../../data-access/calibration-run.models';
import { CalibrationRunsService } from '../../data-access/calibration-runs.service';
import { CalibrationVerdictBadgeComponent } from '../../ui/calibration-verdict-badge/calibration-verdict-badge.component';

/** Local-time format of the run dates, readable and unambiguous in Spanish UI. */
const RUN_DATE_FORMAT = 'dd/MM/yyyy HH:mm';

/** Score format: one to two decimals, so a MAE of 4.96 is not shown as the 5 tolerance. */
const SCORE_FORMAT = '1.0-2';

/** Inclusive bounds a model score may take. */
const MIN_SCORE = 0;
const MAX_SCORE = 100;

/**
 * Golden set runs page (S13, HU06): the ADMIN creates a calibration run over
 * the golden set cases and sees the verdict, the errors computed by the
 * Backoffice facade and the per-case detail.
 */
@Component({
  selector: 'app-golden-set-runs-page',
  standalone: true,
  imports: [
    FormsModule,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSelect,
    GenericSpinner,
    CalibrationVerdictBadgeComponent,
  ],
  templateUrl: './golden-set-runs-page.component.html',
  styleUrl: './golden-set-runs-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetRunsPageComponent {
  private readonly service = inject(CalibrationRunsService);
  private readonly modelsService = inject(LlmModelsService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);

  /** Sequence of the last detail request, to drop out-of-order responses. */
  private detailRequestId = 0;

  /** Reactive query of the calibration runs, newest first. */
  readonly runs = this.service.runsResource();

  /** Reactive query of the golden set cases scored by the run form. */
  readonly cases = this.service.goldenSetCasesResource();

  /** Reactive query of the deployed evaluator models, the run candidates. */
  readonly models = this.modelsService.modelsResource();

  /** Id of the candidate model selected in the run form. */
  readonly selectedModelId = signal('');

  /** Model score entered per golden set case, keyed by case id. */
  readonly scoreEntries = signal<Record<string, number>>({});

  /** JSON text to import scores from, `{"caseId": score}`. */
  readonly jsonImport = signal('');

  /** Run selected for the per-case detail. */
  readonly selectedRun = signal<CalibrationRun | null>(null);

  /** Last operation error, shown as a callout. */
  readonly errorMessage = signal<string | null>(null);

  /** Confirmation shown after a successful creation. */
  readonly successMessage = signal<string | null>(null);

  /** Whether a creation request is in flight. */
  readonly isSubmitting = signal(false);

  /** Candidate model options for the run form. */
  readonly modelOptions = computed<GenericSelectOption[]>(() =>
    (this.models.value() ?? []).map(model => ({
      value: model.id,
      label: `${model.modelName} ${model.modelVersion}`,
    })),
  );

  /** Golden set cases, empty while loading. */
  readonly caseRows = computed<GoldenSetCase[]>(() => this.cases.value() ?? []);

  /** Whether every case has a score, so the run can be created. */
  readonly allCasesScored = computed<boolean>(
    () =>
      this.caseRows().length > 0 &&
      this.caseRows().every(caseItem => this.scoreEntries()[caseItem.id] !== undefined),
  );

  /**
   * Updates the score of a golden set case from the form input.
   *
   * @param caseId the case id.
   * @param event the input event carrying the raw value.
   */
  setScore(caseId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.scoreEntries.update(entries => {
      const parsed = Number(value);
      const next = { ...entries };
      if (value.trim() === '') {
        delete next[caseId];
      } else if (Number.isFinite(parsed)) {
        next[caseId] = parsed;
      }
      return next;
    });
  }

  /**
   * Keeps the imported JSON text in sync with the textarea.
   *
   * @param event the input event carrying the text.
   */
  onJsonImport(event: Event): void {
    this.jsonImport.set((event.target as HTMLTextAreaElement).value);
  }

  /**
   * Applies the imported JSON scores, `{"caseId": score}`, over the form.
   * Scores for cases that are not in the golden set are ignored and counted.
   */
  applyJsonImport(): void {
    const raw = this.jsonImport().trim();
    if (!raw) {
      this.errorMessage.set('Pegá el JSON con los puntajes por caso antes de aplicar.');
      return;
    }
    let imported: Record<string, unknown>;
    try {
      imported = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      this.errorMessage.set('El JSON no es válido: se espera {"<caseId>": <puntaje>}.');
      return;
    }
    const knownIds = new Set(this.caseRows().map(caseItem => caseItem.id));
    const next = { ...this.scoreEntries() };
    let ignored = 0;
    for (const [caseId, score] of Object.entries(imported)) {
      if (typeof score === 'number' && Number.isFinite(score) && knownIds.has(caseId)) {
        next[caseId] = score;
      } else {
        ignored++;
      }
    }
    this.scoreEntries.set(next);
    this.errorMessage.set(
      ignored > 0 ? `Se ignoraron ${ignored} caso(s) que no pertenecen al golden set.` : null,
    );
  }

  /**
   * Creates a calibration run for the selected model and the entered scores.
   */
  create(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const modelId = this.selectedModelId();
    if (!modelId) {
      this.errorMessage.set('Seleccioná un modelo para calibrar.');
      return;
    }
    const scores: CalibrationCaseScore[] = [];
    for (const caseItem of this.caseRows()) {
      const modelScore = this.scoreEntries()[caseItem.id];
      if (modelScore === undefined) {
        this.errorMessage.set('Completá el puntaje del modelo en todos los casos del golden set.');
        return;
      }
      if (modelScore < MIN_SCORE || modelScore > MAX_SCORE) {
        this.errorMessage.set(`Cada puntaje debe estar entre ${MIN_SCORE} y ${MAX_SCORE}.`);
        return;
      }
      scores.push({ goldenSetCaseId: caseItem.id, modelScore });
    }
    this.isSubmitting.set(true);
    const request: CreateCalibrationRunRequest = { modelId, scores };
    this.service
      .create(request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: run => {
          this.isSubmitting.set(false);
          this.runs.reload();
          this.successMessage.set(
            `Corrida ${run.modelName} ${run.modelVersion}: MAE ${this.formatScore(run.maeFinal)} · ${run.verdict}.`,
          );
          this.selectedModelId.set('');
          this.scoreEntries.set({});
          this.jsonImport.set('');
        },
        error: error => {
          this.isSubmitting.set(false);
          this.errorMessage.set(this.messageOf(error));
        },
      });
  }

  /**
   * Loads the per-case detail of a run. A newer call wins: responses that
   * arrive after a later click are dropped.
   *
   * @param run the run to inspect.
   */
  showDetail(run: CalibrationRun): void {
    const requestId = ++this.detailRequestId;
    this.errorMessage.set(null);
    this.selectedRun.set(null);
    this.service
      .getRun(run.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: detail => {
          if (requestId === this.detailRequestId) {
            this.selectedRun.set(detail);
          }
        },
        error: error => {
          if (requestId === this.detailRequestId) {
            this.errorMessage.set(this.messageOf(error));
          }
        },
      });
  }

  /**
   * Formats a run date in local time.
   *
   * @param iso the ISO-8601 instant.
   * @returns the formatted date.
   */
  formatRunDate(iso: string): string {
    return formatDate(iso, RUN_DATE_FORMAT, this.locale);
  }

  /**
   * Formats a score with one to two decimals.
   *
   * @param score the score.
   * @returns the score text.
   */
  formatScore(score: number): string {
    return formatNumber(score, this.locale, SCORE_FORMAT);
  }

  /**
   * Extracts a readable message from an unknown error, preferring the
   * backend problem+json `detail` or `message` over a generic text.
   *
   * @param error the thrown value.
   * @returns the message.
   */
  private messageOf(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { message?: string; detail?: string } | null;
      return body?.detail ?? body?.message ?? `La solicitud falló (${error.status}).`;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'La solicitud falló.';
  }
}
