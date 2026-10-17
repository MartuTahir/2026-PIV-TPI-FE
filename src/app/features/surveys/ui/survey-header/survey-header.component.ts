import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericCallout, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Institutional UTN FRC header banner displayed at the top of the evaluation survey.
 * Provides context on the subject, cohort, and anonymity guarantee.
 */
@Component({
  selector: 'app-survey-header',
  standalone: true,
  imports: [GenericCallout, GenericTitle, TPipe],
  template: `
    <header class="survey-header">
      <div class="institution-branding">
        <span class="institution-name">{{ 'surveys.header.institution' | t }}</span>
        <span class="institution-faculty">{{ 'surveys.header.faculty' | t }}</span>
      </div>

      <div class="survey-titles">
        <generic-title [level]="1" class="survey-main-title">
          {{ title() || ('surveys.header.defaultTitle' | t) }}
        </generic-title>
        <div class="survey-meta">
          <span class="meta-item">
            <span class="meta-label">{{ 'surveys.header.subject' | t }}:</span>
            <span class="meta-value">{{ subjectName() }}</span>
          </span>
        </div>
      </div>

      <generic-callout tone="info" [title]="'surveys.header.anonymityTitle' | t">
        <p>{{ 'surveys.header.anonymityText' | t }}</p>
      </generic-callout>
    </header>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 2rem;
    }

    .survey-header {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .institution-branding {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      border-bottom: 2px solid var(--tpi-border, #e2e8f0);
      padding-bottom: 0.75rem;
    }

    .institution-name {
      font-size: 0.8125rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--tpi-primary, #0284c7);
    }

    .institution-faculty {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--tpi-text-muted, #64748b);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .survey-titles {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .survey-main-title {
      margin: 0;
    }

    .survey-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem;
      font-size: 0.9375rem;
    }

    .meta-item {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      padding: 0.25rem 0.625rem;
      background: var(--tpi-surface-variant, #f1f5f9);
      border-radius: var(--radius-control, 6px);
      border: 1px solid var(--tpi-border, #cbd5e1);
    }

    .meta-label {
      font-weight: 600;
      color: var(--tpi-text-muted, #64748b);
    }

    .meta-value {
      font-weight: 700;
      color: var(--tpi-text, #0f172a);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyHeaderComponent {
  readonly title = input<string>('');
  readonly subjectName = input<string>('');
}
