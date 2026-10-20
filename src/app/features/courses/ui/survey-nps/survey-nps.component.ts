import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericSegmented, GenericSegmentedOption } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { AnswerSubmission, FormQuestion } from '../../data-access/survey.models';

/**
 * Net Promoter Score (NPS) 1 to 10 rating component.
 * Composes GenericSegmented and GenericCard from the UI library,
 * ensuring accessible contrast ratios and theme-consistent typography.
 */
@Component({
  selector: 'app-survey-nps',
  standalone: true,
  imports: [GenericBadge, GenericSegmented, TPipe],
  template: `
    <div class="nps-box" [class.is-answered]="isAnswered()">
      <header class="nps-header">
        <div class="header-left">
          <span class="prompt-text">{{ question().questionText }}</span>
          @if (question().required) {
            <span class="required-star" aria-hidden="true">*</span>
          }
        </div>

        @if (selectedValue(); as score) {
          <generic-badge [tone]="scoreBadgeTone()">{{ score }} / 10</generic-badge>
        }
      </header>

      <div class="nps-segmented-container">
        <generic-segmented
          class="nps-segmented"
          [label]="question().questionText"
          [options]="scoreOptions"
          [value]="selectedScoreString()"
          (valueChange)="onScoreChanged($event)"
        />
      </div>

      <footer class="nps-legend">
        <span class="legend-detractor">1 • {{ 'surveys.nps.notLikely' | t }}</span>
        <span class="legend-promoter">10 • {{ 'surveys.nps.veryLikely' | t }}</span>
      </footer>
    </div>
  `,
  styleUrl: './survey-nps.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyNpsComponent {
  readonly question = input.required<FormQuestion>();
  readonly selectedValue = input<number | null>(null);

  readonly answerSelected = output<AnswerSubmission>();

  readonly scoreOptions: GenericSegmentedOption[] = [
    { value: '1', label: '1' },
    { value: '2', label: '2' },
    { value: '3', label: '3' },
    { value: '4', label: '4' },
    { value: '5', label: '5' },
    { value: '6', label: '6' },
    { value: '7', label: '7' },
    { value: '8', label: '8' },
    { value: '9', label: '9' },
    { value: '10', label: '10' },
  ];

  readonly selectedScoreString = computed(() => {
    const val = this.selectedValue();
    return val !== null && val !== undefined ? String(val) : '';
  });

  isAnswered(): boolean {
    return this.selectedValue() !== null && this.selectedValue() !== undefined;
  }

  scoreBadgeTone(): 'danger' | 'primary' | 'success' {
    const score = this.selectedValue();
    if (score === null || score === undefined) return 'primary';
    if (score <= 6) return 'danger';
    if (score <= 8) return 'primary';
    return 'success';
  }

  onScoreChanged(val: string): void {
    const num = parseInt(val, 10);
    if (!isNaN(num)) {
      this.answerSelected.emit({
        questionId: this.question().questionId,
        numericValue: num,
      });
    }
  }
}
