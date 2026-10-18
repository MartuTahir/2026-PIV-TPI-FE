import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSpinner,
  GenericStep,
  GenericStepper,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  AnswerSubmission,
  EvaluationFormResponse,
  FormQuestion,
  FormSection,
} from '../../data-access/survey.models';
import { SurveysService } from '../../data-access/surveys.service';
import { SurveyFrequencyMatrixComponent } from '../../ui/survey-frequency-matrix/survey-frequency-matrix.component';
import { SurveyHeaderComponent } from '../../ui/survey-header/survey-header.component';
import { SurveyImportanceOptionsComponent } from '../../ui/survey-importance-options/survey-importance-options.component';
import { SurveyMatrixComponent } from '../../ui/survey-matrix/survey-matrix.component';
import { SurveyNpsComponent } from '../../ui/survey-nps/survey-nps.component';
import { SurveyProfessorTabsComponent } from '../../ui/survey-professor-tabs/survey-professor-tabs.component';

/**
 * Page where the student completes the mandatory academic evaluation survey.
 * Provides a low-click matrix interface, professor evaluation tabs, and
 * enforces completion of all mandatory questions before unblocking the student.
 */
@Component({
  selector: 'app-survey-respond-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericSpinner,
    GenericStepper,
    GenericTextarea,
    GenericTitle,
    SurveyHeaderComponent,
    SurveyMatrixComponent,
    SurveyFrequencyMatrixComponent,
    SurveyImportanceOptionsComponent,
    SurveyNpsComponent,
    SurveyProfessorTabsComponent,
    TPipe,
  ],
  template: `
    <div class="survey-respond-page">
      @if (loading()) {
        <div class="loading-state">
          <generic-spinner [label]="'surveys.respond.loading' | t" />
        </div>
      } @else if (loadError()) {
        <generic-callout tone="danger" [title]="'surveys.respond.errorTitle' | t">
          <p>{{ loadError() }}</p>
          <generic-button variant="ghost" size="sm" (click)="loadForm()">
            {{ 'surveys.respond.retry' | t }}
          </generic-button>
        </generic-callout>
      } @else if (form(); as surveyForm) {
        <app-survey-header [title]="surveyForm.title" [subjectName]="surveyForm.subjectName" />

        @if (steps().length > 1) {
          <div class="stepper-bar">
            <generic-stepper
              [steps]="steps()"
              [currentIndex]="currentStepIndex()"
              (stepClick)="onStepClick($event.index)"
            />
          </div>
        }

        @if (currentSection(); as section) {
          <section class="section-card">
            <header class="section-header">
              <generic-title [level]="2" class="section-title">
                {{ section.title }}
              </generic-title>
              @if (section.description) {
                <p class="section-description">{{ section.description }}</p>
              }
            </header>

            <div class="section-content">
              @if (section.sectionType === 'PER_PROFESSOR') {
                @if (surveyForm.professors.length > 0) {
                  <app-survey-professor-tabs
                    [professors]="surveyForm.professors"
                    [questions]="section.questions"
                    [answers]="answers()"
                    (answerSelected)="onAnswerSelected($event)"
                  />
                } @else {
                  <generic-callout tone="neutral" [title]="'surveys.respond.noProfessorsTitle' | t">
                    <p>{{ 'surveys.respond.noProfessorsText' | t }}</p>
                  </generic-callout>
                }
              } @else {
                <!-- Standard Likert questions grouped into matrix -->
                @if (getStandardQuestions(section).length > 0) {
                  <app-survey-matrix
                    [questions]="getStandardQuestions(section)"
                    [answers]="answers()"
                    (answerSelected)="onAnswerSelected($event)"
                  />
                }

                <!-- Frequency questions grouped into matrix -->
                @if (getFrequencyQuestions(section).length > 0) {
                  <app-survey-frequency-matrix
                    [questions]="getFrequencyQuestions(section)"
                    [answers]="answers()"
                    (answerSelected)="onAnswerSelected($event)"
                  />
                }

                <!-- Importance questions -->
                @for (q of getImportanceQuestions(section); track q.questionId) {
                  <app-survey-importance-options
                    [question]="q"
                    [selectedOption]="getAnswerOption(q.questionId)"
                    (answerSelected)="onAnswerSelected($event)"
                  />
                }

                <!-- NPS 1-10 question -->
                @for (q of getNpsQuestions(section); track q.questionId) {
                  <app-survey-nps
                    [question]="q"
                    [selectedValue]="getAnswerNumeric(q.questionId)"
                    (answerSelected)="onAnswerSelected($event)"
                  />
                }

                <!-- Qualitative text questions -->
                @for (q of getTextQuestions(section); track q.questionId) {
                  <div class="text-question-card">
                    <generic-textarea
                      [label]="q.questionText"
                      [required]="q.required"
                      [rows]="3"
                      [placeholder]="'surveys.respond.textPlaceholder' | t"
                      [value]="getAnswerText(q.questionId)"
                      (valueChange)="onTextAnswerChange(q.questionId, $event)"
                    />
                  </div>
                }
              }
            </div>
          </section>
        }

        <!-- Sticky progression and action bar -->
        <footer class="survey-action-bar">
          <div class="action-bar-inner">
            <div class="progress-info">
              @if (requiredMissingCount() === 0) {
                <generic-badge tone="success">
                  {{ 'surveys.respond.allCompleted' | t }}
                </generic-badge>
              } @else {
                <generic-badge tone="primary">
                  {{ 'surveys.respond.missingRequired' | t: { count: requiredMissingCount() } }}
                </generic-badge>
              }
            </div>

            <div class="step-controls">
              @if (currentStepIndex() > 0) {
                <generic-button variant="ghost" (click)="prevStep()" [disabled]="submitting()">
                  {{ 'surveys.respond.prevStep' | t }}
                </generic-button>
              }

              @if (currentStepIndex() < steps().length - 1) {
                <generic-button variant="primary" (click)="nextStep()" [disabled]="submitting()">
                  {{ 'surveys.respond.nextStep' | t }}
                </generic-button>
              } @else {
                <generic-button
                  variant="primary"
                  [disabled]="!canSubmit() || submitting()"
                  (click)="submitSurvey()"
                >
                  @if (submitting()) {
                    {{ 'surveys.respond.submitting' | t }}
                  } @else {
                    {{ 'surveys.respond.submit' | t }}
                  }
                </generic-button>
              }
            </div>
          </div>
        </footer>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding-bottom: 5rem;
    }

    .survey-respond-page {
      max-width: 960px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .loading-state {
      display: flex;
      justify-content: center;
      padding: 4rem 1rem;
    }

    .stepper-bar {
      margin-bottom: 0.5rem;
    }

    .section-card {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      padding: 1.5rem;
      border: 1px solid var(--tpi-border, #cbd5e1);
      border-radius: var(--radius-card, 8px);
      background: var(--tpi-surface, #ffffff);
    }

    .section-header {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .section-title {
      margin: 0;
      font-size: 1.125rem;
    }

    .section-description {
      margin: 0;
      font-size: 0.875rem;
      color: var(--tpi-text-muted, #64748b);
    }

    .section-content {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .text-question-card {
      width: 100%;
    }

    .survey-action-bar {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      background: var(--tpi-surface, #ffffff);
      border-top: 1px solid var(--tpi-border, #cbd5e1);
      padding: 0.875rem 1.5rem;
      box-shadow: 0 -4px 6px -1px rgba(0, 0, 0, 0.05);
      z-index: 100;
    }

    .action-bar-inner {
      max-width: 960px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .step-controls {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyRespondPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly surveysService = inject(SurveysService);
  private readonly toast = inject(ToastService);

  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly submitting = signal(false);

  readonly form = signal<EvaluationFormResponse | null>(null);
  readonly cohortId = signal<string>('');
  readonly currentStepIndex = signal(0);

  /** Map of answers keyed by `${questionId}` or `${questionId}_${targetProfessorId}` */
  readonly answers = signal<Record<string, AnswerSubmission>>({});

  readonly steps = computed<GenericStep[]>(() => {
    const f = this.form();
    if (!f?.sections) return [];
    return f.sections.map((s, idx) => ({
      id: s.sectionId,
      label: s.title || `Sección ${idx + 1}`,
    }));
  });

  readonly currentSection = computed<FormSection | null>(() => {
    const f = this.form();
    if (!f?.sections) return null;
    return f.sections[this.currentStepIndex()] ?? null;
  });

  /**
   * Computes the number of mandatory questions remaining to be answered.
   */
  readonly requiredMissingCount = computed<number>(() => {
    const f = this.form();
    if (!f?.sections) return 0;

    const answersMap = this.answers();
    let missing = 0;

    for (const section of f.sections) {
      if (section.sectionType === 'PER_PROFESSOR') {
        const profs = f.professors ?? [];
        for (const q of section.questions) {
          if (!q.required) continue;
          for (const prof of profs) {
            const key = `${q.questionId}_${prof.professorId}`;
            const ans = answersMap[key];
            if (!ans?.selectedOption) {
              missing++;
            }
          }
        }
      } else {
        for (const q of section.questions) {
          if (!q.required) continue;
          const ans = answersMap[q.questionId];
          if (!ans) {
            missing++;
            continue;
          }
          if (q.questionType === 'TEXT') {
            if (!ans.textValue?.trim()) missing++;
          } else if (q.questionType === 'SCALE_NPS_1_10') {
            if (ans.numericValue === null || ans.numericValue === undefined) missing++;
          } else {
            if (!ans.selectedOption) missing++;
          }
        }
      }
    }

    return missing;
  });

  readonly canSubmit = computed<boolean>(() => {
    return this.requiredMissingCount() === 0;
  });

  ngOnInit(): void {
    const param =
      this.route.snapshot.paramMap.get('cohortId') ??
      this.route.snapshot.paramMap.get('surveyId') ??
      '';
    this.cohortId.set(param);
    this.loadForm();
  }

  loadForm(): void {
    const id = this.cohortId();
    if (!id) {
      this.loadError.set('Identificador de cohorte no especificado.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.loadError.set(null);

    this.surveysService.getSurveyForm(id).subscribe({
      next: data => {
        this.form.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('No se pudo cargar la evaluación de la cohorte.');
        this.loading.set(false);
      },
    });
  }

  getStandardQuestions(section: FormSection): FormQuestion[] {
    return section.questions.filter(q => q.questionType === 'SCALE_UTN_STANDARD');
  }

  getFrequencyQuestions(section: FormSection): FormQuestion[] {
    return section.questions.filter(q => q.questionType === 'SCALE_FREQUENCY');
  }

  getImportanceQuestions(section: FormSection): FormQuestion[] {
    return section.questions.filter(q => q.questionType === 'SCALE_IMPORTANCE');
  }

  getNpsQuestions(section: FormSection): FormQuestion[] {
    return section.questions.filter(q => q.questionType === 'SCALE_NPS_1_10');
  }

  getTextQuestions(section: FormSection): FormQuestion[] {
    return section.questions.filter(q => q.questionType === 'TEXT');
  }

  getAnswerOption(questionId: string): string | null {
    return this.answers()[questionId]?.selectedOption ?? null;
  }

  getAnswerNumeric(questionId: string): number | null {
    return this.answers()[questionId]?.numericValue ?? null;
  }

  getAnswerText(questionId: string): string {
    return this.answers()[questionId]?.textValue ?? '';
  }

  onAnswerSelected(answer: AnswerSubmission): void {
    const key = answer.targetProfessorId
      ? `${answer.questionId}_${answer.targetProfessorId}`
      : answer.questionId;
    this.answers.update(prev => ({
      ...prev,
      [key]: answer,
    }));
  }

  onTextAnswerChange(questionId: string, text: string): void {
    this.answers.update(prev => ({
      ...prev,
      [questionId]: {
        questionId,
        textValue: text,
      },
    }));
  }

  onStepClick(index: number): void {
    this.currentStepIndex.set(index);
  }

  prevStep(): void {
    if (this.currentStepIndex() > 0) {
      this.currentStepIndex.update(i => i - 1);
    }
  }

  nextStep(): void {
    if (this.currentStepIndex() < this.steps().length - 1) {
      this.currentStepIndex.update(i => i + 1);
    }
  }

  submitSurvey(): void {
    if (!this.canSubmit() || this.submitting()) return;

    this.submitting.set(true);
    const answersList = Object.values(this.answers());

    this.surveysService.submitResponses(this.cohortId(), { answers: answersList }).subscribe({
      next: () => {
        this.toast.success(
          '¡Encuesta enviada con éxito!',
          'Muchas gracias por tu evaluación. Has completado todas las encuestas obligatorias.',
        );
        void this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.submitting.set(false);
        this.toast.error(
          'Error al enviar la evaluación',
          'Por favor verifica que todas las preguntas obligatorias estén respondidas e intenta nuevamente.',
        );
      },
    });
  }
}
