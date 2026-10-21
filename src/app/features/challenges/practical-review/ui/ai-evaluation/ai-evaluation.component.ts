import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { AiEvaluation } from '../../data-access/ai-evaluation.models';

/** Displays published criterion explanations without reconstructing the evaluator's reasoning. */
@Component({
  selector: 'app-ai-evaluation',
  imports: [TPipe],
  templateUrl: './ai-evaluation.component.html',
  styleUrl: './ai-evaluation.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiEvaluationComponent {
  private readonly i18n = inject(I18nPort);
  readonly evaluation = input.required<AiEvaluation>();
  readonly evaluatedAt = computed(() => {
    const date = new Date(this.evaluation().evaluatedAt);
    return Number.isNaN(date.getTime())
      ? null
      : new Intl.DateTimeFormat(this.i18n.locale(), {
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(date);
  });

  formatWeight(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 2 }).format(value);
  }
}
