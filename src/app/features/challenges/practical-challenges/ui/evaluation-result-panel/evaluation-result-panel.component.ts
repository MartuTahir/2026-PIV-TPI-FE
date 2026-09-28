import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericCallout, GenericSpinner, type GenericCalloutTone } from '@2026-p4-fe/ui';

import { EvaluationViewState } from '../../data-access/attempt-workspace.state';
import {
  EVALUATION_STATUS_LABELS,
  EVALUATION_VERDICT_LABELS,
  EvaluationStatus,
  EvaluationVerdict,
} from '../../data-access/practical-challenges.models';

/**
 * Presentational panel that presents the evaluation of a submitted attempt.
 *
 * While the evaluation is pending it shows an "evaluating" indicator; once the
 * verdict is available it shows the outcome only. It is a dumb component: the
 * container resolves the state and passes it down.
 */
@Component({
  selector: 'app-evaluation-result-panel',
  imports: [GenericCallout, GenericSpinner],
  template: `
    @switch (state()) {
      @case ('evaluating') {
        <section class="result-panel result-panel--evaluating" aria-live="polite">
          <generic-spinner size="md" [label]="evaluatingMessage()" />
          <p class="result-panel__status">{{ evaluatingMessage() }}</p>
        </section>
      }
      @case ('evaluated') {
        <generic-callout [tone]="verdictTone()" [title]="verdictTitle()">
          @if (qualityLabel(); as grade) {
            <p class="result-panel__grade">Nota: {{ grade }}</p>
          }
          <p>{{ verdictMessage() }}</p>
          @if (feedback()?.length) {
            <ul class="result-panel__feedback">
              @for (item of feedback() ?? []; track $index) {
                <li>{{ item }}</li>
              }
            </ul>
          }
        </generic-callout>
      }
      @case ('unavailable') {
        <generic-callout tone="neutral" title="No pudimos obtener el resultado">
          <p>La evaluación todavía no está disponible. Volvé a intentarlo en unos minutos.</p>
        </generic-callout>
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .result-panel {
        display: flex;
        justify-content: center;
        padding: 1rem 0;
      }

      .result-panel--evaluating {
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
      }

      .result-panel__status {
        margin: 0;
      }

      .result-panel__grade {
        margin: 0 0 0.25rem;
        font-weight: 600;
      }

      .result-panel__feedback {
        margin: 0.5rem 0 0;
        padding-left: 1.25rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvaluationResultPanelComponent {
  /**
   * Evaluation presentation state resolved by the container.
   */
  readonly state = input.required<EvaluationViewState>();

  /**
   * Status of the evaluation, or null while it is still pending. It lets the
   * panel tell apart a completed verdict from a compile failure or a runner
   * that could not evaluate the delivery.
   */
  readonly status = input<EvaluationStatus | null>(null);

  /**
   * Verdict of the evaluation, or null while it is still pending.
   */
  readonly verdict = input<EvaluationVerdict | null>(null);

  /**
   * Overall quality (grade, 0-100) of the evaluation, or null while it is still
   * pending or when the correction closed without a grade.
   */
  readonly quality = input<number | null>(null);

  /**
   * Student-facing feedback of the evaluation, or null while it is still
   * pending or when the correction has none.
   */
  readonly feedback = input<readonly string[] | null>(null);

  /**
   * Grade rendered with two decimals out of 100, or null when there is none.
   */
  readonly qualityLabel = computed(() => {
    const quality = this.quality();
    return quality === null ? null : `${quality.toFixed(2)} / 100`;
  });

  /**
   * Message shown while the evaluation is still running.
   */
  readonly evaluatingMessage = computed(
    () => EVALUATION_STATUS_LABELS[EvaluationStatus.PartialPending],
  );

  /**
   * Tone of the verdict callout: success when passed, warning when the runner
   * could not evaluate, danger otherwise.
   */
  readonly verdictTone = computed<GenericCalloutTone>(() => {
    if (this.verdict() === EvaluationVerdict.Passed) {
      return 'green';
    }
    if (this.status() === EvaluationStatus.Error) {
      return 'gold';
    }
    return 'red';
  });

  /**
   * Title of the verdict callout: the compile/runner failure when the
   * evaluation could not complete, the verdict label otherwise.
   */
  readonly verdictTitle = computed(() => {
    const status = this.status();
    if (status === EvaluationStatus.NoCompile) {
      return EVALUATION_STATUS_LABELS[EvaluationStatus.NoCompile];
    }
    if (status === EvaluationStatus.Error) {
      return EVALUATION_STATUS_LABELS[EvaluationStatus.Error];
    }
    const verdict = this.verdict();
    return verdict ? EVALUATION_VERDICT_LABELS[verdict] : 'Resultado de la entrega';
  });

  /**
   * Short message that explains the outcome to the student.
   */
  readonly verdictMessage = computed(() => {
    const status = this.status();
    if (status === EvaluationStatus.NoCompile) {
      return 'Tu entrega tiene errores de compilación.';
    }
    if (status === EvaluationStatus.Error) {
      return 'No pudimos completar la evaluación. Quedó pendiente de revisión.';
    }
    return this.verdict() === EvaluationVerdict.Passed
      ? 'Tu entrega pasó las pruebas automáticas del desafío.'
      : 'Tu entrega no pasó las pruebas automáticas del desafío.';
  });
}
