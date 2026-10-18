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
            <span class="required-star" [attr.title]="'surveys.matrix.required' | t">*</span>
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
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    .nps-box {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .nps-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 0.75rem;
      flex-wrap: wrap;
    }

    .header-left {
      display: flex;
      align-items: baseline;
      gap: 0.25rem;
      flex: 1;
    }

    .prompt-text {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--text-primary);
      line-height: 1.45;
    }

    .required-star {
      color: var(--accent-danger, #ef4444);
      margin-left: 0.25rem;
      font-weight: 700;
    }

    .nps-segmented-container {
      width: 100%;
    }

    :host ::ng-deep .nps-segmented {
      width: 100%;
      display: flex;
    }

    :host ::ng-deep .nps-segmented .tpi-seg {
      width: 100%;
      display: flex;
      background: var(--bg-surface-elevated, var(--bg-surface));
      border: var(--border-width, 1px) solid var(--border-subtle);
      border-radius: var(--radius-control);
    }

    :host ::ng-deep .nps-segmented .tpi-seg button {
      flex: 1;
      min-width: 0;
      height: 44px;
      padding: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1.05rem;
      font-weight: 700;
      color: var(--text-primary);
      transition: all 0.15s ease;
      border-right: 1px solid var(--border-subtle, rgba(125, 125, 125, 0.2));
    }

    :host ::ng-deep .nps-segmented .tpi-seg button:last-child {
      border-right: none;
    }

    :host ::ng-deep .nps-segmented .tpi-seg button:hover {
      background: var(--hover-fill, rgba(125, 125, 125, 0.12));
    }

    :host ::ng-deep .nps-segmented .tpi-seg button[aria-pressed='true'] {
      background: var(--accent-primary-fill) !important;
      color: var(--on-accent-primary) !important;
      font-weight: 800;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
    }

    .nps-legend {
      display: flex;
      justify-content: space-between;
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--text-muted);
      padding: 0 0.25rem;
    }

    @media (max-width: 640px) {
      :host ::ng-deep .nps-segmented .tpi-seg {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
      }
      :host ::ng-deep .nps-segmented .tpi-seg button {
        height: 38px;
        border-bottom: 1px solid var(--border-subtle, rgba(125, 125, 125, 0.2));
      }
    }
  `,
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
