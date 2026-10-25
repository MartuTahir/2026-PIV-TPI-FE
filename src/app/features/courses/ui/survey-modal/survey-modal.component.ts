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
  GenericSkeleton,
  GenericStep,
  GenericStepper,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import {
  AnswerSubmission,
  EvaluationFormResponse,
  FormQuestion,
  FormSection,
  PendingSurvey,
} from '../../data-access/survey.models';
import { surveyErrorMessage } from '../../data-access/survey-error-message';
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
    GenericSkeleton,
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
      [dismissable]="!isMandatory()"
      [closeLabel]="'common.close' | t"
      (closed)="onModalClosed()"
    >
      <div class="survey-modal-content">
        @if (loading()) {
          <div class="modal-loading-state" aria-busy="true">
            <generic-skeleton variant="card" />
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
              <div class="wizard-nav">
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
                        tone="info"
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
  styleUrl: './survey-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyModalComponent {
  private readonly surveysService = inject(SurveysService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly open = model<boolean>(false);
  readonly survey = input<PendingSurvey | null>(null);
  readonly cohortId = input<string>('');
  readonly mandatory = input<boolean>(true);

  readonly isMandatory = computed(() => {
    return this.mandatory() || !!this.survey();
  });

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
    this.i18n.lang();
    const fallback = this.i18n.t('surveys.respond.title');
    const f = this.form();
    let raw = f?.title ?? this.survey()?.title ?? fallback;
    raw = raw.replace(/\s+y\s+NPS/gi, '').trim();
    return raw || fallback;
  });

  readonly modalSubtitle = computed(() => {
    const f = this.form();
    const s = this.survey();
    const subject = f?.subjectName ?? s?.subjectName ?? '';
    return subject ? `${subject} • UTN FRC` : 'Universidad Tecnológica Nacional';
  });

  readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    const f = this.form();
    if (!f?.sections) return [];
    return f.sections.map((s, idx) => ({
      id: s.sectionId,
      label: s.title || this.i18n.t('surveys.respond.sectionLabel', { n: idx + 1 }),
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
      error: (err: unknown) => {
        this.loadError.set(surveyErrorMessage(err, this.i18n, 'surveys.respond.loadError'));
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
    if (this.isMandatory()) {
      this.open.set(true);
      return;
    }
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
          this.i18n.t('surveys.respond.successToastTitle'),
          this.i18n.t('surveys.respond.successToastBody'),
        );
        this.submitted.emit();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.toast.error(
          this.i18n.t('surveys.respond.errorToastTitle'),
          surveyErrorMessage(err, this.i18n, 'surveys.respond.errorToastBody'),
        );
      },
    });
  }
}
