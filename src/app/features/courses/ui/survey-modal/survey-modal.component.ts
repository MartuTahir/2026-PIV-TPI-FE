import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericModal,
  GenericSpinner,
  GenericStep,
  GenericStepper,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  AnswerSubmission,
  EvaluationFormResponse,
  FormQuestion,
  FormSection,
  PendingSurvey,
} from '../../data-access/survey.models';
import { SurveysService } from '../../data-access/surveys.service';
import { SurveyFrequencyMatrixComponent } from '../survey-frequency-matrix/survey-frequency-matrix.component';
import { SurveyImportanceOptionsComponent } from '../survey-importance-options/survey-importance-options.component';
import { SurveyMatrixComponent } from '../survey-matrix/survey-matrix.component';
import { SurveyNpsComponent } from '../survey-nps/survey-nps.component';
import { SurveyProfessorTabsComponent } from '../survey-professor-tabs/survey-professor-tabs.component';

/**
 * Floating modal dialog for completing academic evaluation surveys.
 * Built using GenericModal from the UI library, with top floating placement,
 * low-click question matrices, and mandatory questions tracking.
 */
@Component({
  selector: 'app-survey-modal',
  standalone: true,
  imports: [
    GenericModal,
    OverlayFocusDirective,
    GenericButton,
    GenericBadge,
    GenericCallout,
    GenericSpinner,
    GenericStepper,
    GenericTextarea,
    GenericTitle,
    SurveyMatrixComponent,
    SurveyFrequencyMatrixComponent,
    SurveyImportanceOptionsComponent,
    SurveyNpsComponent,
    SurveyProfessorTabsComponent,
    TPipe,
  ],
  template: `
    <generic-modal
      [(open)]="open"
      [title]="modalTitle()"
      [subtitle]="modalSubtitle()"
      size="lg"
      [dismissable]="true"
      closeLabel="Cerrar"
      (closed)="onModalClosed()"
    >
      <div class="survey-modal-content">
        @if (loading()) {
          <div class="modal-loading-state">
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
          <div class="survey-body">
            <generic-callout tone="info" [title]="'surveys.header.anonymityTitle' | t">
              <p>{{ 'surveys.header.anonymityText' | t }}</p>
            </generic-callout>

            @if (steps().length > 1) {
              <div class="stepper-container">
                <generic-stepper
                  [steps]="steps()"
                  [currentIndex]="currentStepIndex()"
                  (stepClick)="onStepClick($event.index)"
                />
              </div>
            }

            @if (currentSection(); as section) {
              <section class="section-container">
                <header class="section-head">
                  <generic-title [level]="3" class="section-title">
                    {{ section.title }}
                  </generic-title>
                  @if (section.description) {
                    <p class="section-desc">{{ section.description }}</p>
                  }
                </header>

                <div class="section-questions">
                  @if (section.sectionType === 'PER_PROFESSOR') {
                    @if (surveyForm.professors.length > 0) {
                      <app-survey-professor-tabs
                        [professors]="surveyForm.professors"
                        [questions]="section.questions"
                        [answers]="answers()"
                        (answerSelected)="onAnswerSelected($event)"
                      />
                    } @else {
                      <generic-callout
                        tone="neutral"
                        [title]="'surveys.respond.noProfessorsTitle' | t"
                      >
                        <p>{{ 'surveys.respond.noProfessorsText' | t }}</p>
                      </generic-callout>
                    }
                  } @else {
                    @if (getStandardQuestions(section).length > 0) {
                      <app-survey-matrix
                        [questions]="getStandardQuestions(section)"
                        [answers]="answers()"
                        (answerSelected)="onAnswerSelected($event)"
                      />
                    }

                    @if (getFrequencyQuestions(section).length > 0) {
                      <app-survey-frequency-matrix
                        [questions]="getFrequencyQuestions(section)"
                        [answers]="answers()"
                        (answerSelected)="onAnswerSelected($event)"
                      />
                    }

                    @for (q of getImportanceQuestions(section); track q.questionId) {
                      <app-survey-importance-options
                        [question]="q"
                        [selectedOption]="getAnswerOption(q.questionId)"
                        (answerSelected)="onAnswerSelected($event)"
                      />
                    }

                    @for (q of getNpsQuestions(section); track q.questionId) {
                      <app-survey-nps
                        [question]="q"
                        [selectedValue]="getAnswerNumeric(q.questionId)"
                        (answerSelected)="onAnswerSelected($event)"
                      />
                    }

                    @for (q of getTextQuestions(section); track q.questionId) {
                      <div class="text-question-wrapper">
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
          </div>
        }
      </div>

      <div footer class="survey-modal-footer">
        <div class="footer-progress">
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

        <div class="footer-buttons">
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
    </generic-modal>
  `,
  styles: `
    :host {
      display: contents;
    }

    :host ::ng-deep .overlay {
      align-items: flex-start !important;
      padding-top: 2rem !important;
      padding-bottom: 2rem !important;
    }

    :host ::ng-deep .panel {
      max-height: calc(100vh - 4rem) !important;
      display: flex !important;
      flex-direction: column !important;
      overflow: hidden !important;
    }

    :host ::ng-deep .tpi-modal-body {
      overflow-y: auto !important;
      max-height: calc(100vh - 13rem) !important;
      padding-right: 0.5rem;
    }

    .survey-modal-content {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .modal-loading-state {
      display: flex;
      justify-content: center;
      padding: 3rem 1rem;
    }

    .survey-body {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .stepper-container {
      margin-bottom: 0.25rem;
    }

    .section-container {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .section-head {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .section-title {
      margin: 0;
      font-size: 1.0625rem;
    }

    .section-desc {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--tpi-text-muted, #64748b);
    }

    .section-questions {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }

    .text-question-wrapper {
      width: 100%;
    }

    .survey-modal-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      gap: 1rem;
      flex-wrap: wrap;
    }

    .footer-progress {
      display: flex;
      align-items: center;
    }

    .footer-buttons {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-left: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyModalComponent {
  private readonly surveysService = inject(SurveysService);
  private readonly toast = inject(ToastService);

  readonly open = model<boolean>(false);
  readonly survey = input<PendingSurvey | null>(null);
  readonly cohortId = input<string>('');

  readonly submitted = output<void>();
  readonly closed = output<void>();

  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly form = signal<EvaluationFormResponse | null>(null);
  readonly currentStepIndex = signal(0);
  readonly answers = signal<Record<string, AnswerSubmission>>({});

  readonly effectiveCohortId = computed(() => {
    return this.survey()?.cohortId ?? this.cohortId();
  });

  readonly modalTitle = computed(() => {
    const f = this.form();
    let raw = f?.title ?? this.survey()?.title ?? 'Encuesta de Satisfacción';
    raw = raw.replace(/\s+y\s+NPS/gi, '').trim();
    return raw || 'Encuesta de Satisfacción';
  });

  readonly modalSubtitle = computed(() => {
    const f = this.form();
    const s = this.survey();
    const subject = f?.subjectName ?? s?.subjectName ?? '';
    return subject ? `${subject} • UTN FRC` : 'Universidad Tecnológica Nacional';
  });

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

  constructor() {
    effect(
      () => {
        const isOpen = this.open();
        const cid = this.effectiveCohortId();
        if (isOpen && cid) {
          this.loadForm();
        }
      },
      { allowSignalWrites: true },
    );
  }

  loadForm(): void {
    const cid = this.effectiveCohortId();
    if (!cid) return;

    this.loading.set(true);
    this.loadError.set(null);

    this.surveysService.getSurveyForm(cid).subscribe({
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

  onModalClosed(): void {
    this.closed.emit();
  }

  submitSurvey(): void {
    const cid = this.effectiveCohortId();
    if (!cid || !this.canSubmit() || this.submitting()) return;

    this.submitting.set(true);
    const answersList = Object.values(this.answers());

    this.surveysService.submitResponses(cid, { answers: answersList }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.open.set(false);
        this.toast.success(
          '¡Encuesta enviada con éxito!',
          'Muchas gracias por tu evaluación. Has completado la encuesta obligatoria.',
        );
        this.submitted.emit();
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
