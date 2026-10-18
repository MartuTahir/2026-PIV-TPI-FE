import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { PendingSurvey } from '../../data-access/survey.models';
import { SurveysService } from '../../data-access/surveys.service';

/**
 * Lists pending academic evaluation surveys for the student.
 * If only one survey is pending, automatically forwards to it.
 */
@Component({
  selector: 'app-survey-list-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericCard,
    GenericCallout,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    TPipe,
  ],
  template: `
    <section class="surveys-list-page">
      <header class="page-header">
        <generic-title [level]="1">{{ 'surveys.list.title' | t }}</generic-title>
        <p class="page-subtitle">{{ 'surveys.list.subtitle' | t }}</p>
      </header>

      @if (loading()) {
        <div class="loading-state">
          <generic-spinner [label]="'surveys.list.loading' | t" />
        </div>
      } @else if (error()) {
        <generic-callout tone="danger" [title]="'surveys.list.errorTitle' | t">
          <p>{{ error() }}</p>
          <generic-button variant="ghost" size="sm" (click)="loadPendingSurveys()">
            {{ 'surveys.list.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (pendingSurveys().length === 0) {
        <generic-empty-state
          [title]="'surveys.list.emptyTitle' | t"
          [description]="'surveys.list.emptyDescription' | t"
        />
      } @else {
        <div class="surveys-grid">
          @for (survey of pendingSurveys(); track survey.surveyId) {
            <generic-card class="survey-card">
              <div class="card-content">
                <div class="card-titles">
                  <span class="subject-badge">{{ survey.subjectName }}</span>
                  <generic-title [level]="3" class="survey-card-title">
                    {{ survey.title }}
                  </generic-title>
                  @if (survey.description) {
                    <p class="survey-card-desc">{{ survey.description }}</p>
                  }
                </div>

                <div class="card-actions">
                  <generic-button
                    variant="primary"
                    [routerLink]="['/courses', survey.cohortId, 'survey']"
                  >
                    {{ 'surveys.list.startSurvey' | t }}
                  </generic-button>
                </div>
              </div>
            </generic-card>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem 0;
    }

    .surveys-list-page {
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
      max-width: 900px;
      margin: 0 auto;
    }

    .page-header {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .page-subtitle {
      margin: 0;
      color: var(--tpi-text-muted, #64748b);
      font-size: 0.9375rem;
    }

    .loading-state {
      display: flex;
      justify-content: center;
      padding: 3rem 1rem;
    }

    .surveys-grid {
      display: grid;
      gap: 1rem;
    }

    .card-content {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.25rem;
    }

    .card-titles {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .subject-badge {
      display: inline-block;
      align-self: flex-start;
      padding: 0.25rem 0.5rem;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      background: var(--accent-primary-fill, #e0f2fe);
      color: var(--tpi-primary, #0284c7);
      border-radius: var(--radius-control, 4px);
    }

    .survey-card-title {
      margin: 0;
      font-size: 1.125rem;
    }

    .survey-card-desc {
      margin: 0;
      font-size: 0.875rem;
      color: var(--tpi-text-muted, #64748b);
    }

    .card-actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyListPageComponent implements OnInit {
  private readonly surveysService = inject(SurveysService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly pendingSurveys = signal<PendingSurvey[]>([]);

  ngOnInit(): void {
    this.loadPendingSurveys();
  }

  loadPendingSurveys(): void {
    this.loading.set(true);
    this.error.set(null);

    this.surveysService.refreshPendingSurveys().subscribe({
      next: surveys => {
        this.pendingSurveys.set(surveys);
        this.loading.set(false);
        // If single pending survey, automatically forward the student to it
        if (surveys.length === 1) {
          void this.router.navigate(['/courses', surveys[0].cohortId, 'survey']);
        }
      },
      error: () => {
        this.error.set('No se pudieron cargar las encuestas pendientes.');
        this.loading.set(false);
      },
    });
  }
}
