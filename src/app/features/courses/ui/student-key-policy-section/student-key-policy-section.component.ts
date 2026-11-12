import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { StudentKeyPolicyFacade } from '../../data-access/student-key-policy.facade';
import {
  STUDENT_KEY_PRACTICE_MODES,
  StudentKeyPracticeMode,
  StudentKeyState,
} from '../../data-access/student-key-policy.models';

const PROVIDER_LABELS: Readonly<Record<string, string>> = {
  openai: 'OpenAI',
  gemini: 'Google Gemini',
};

const STATUS_TONES: Readonly<Record<StudentKeyState, 'success' | 'danger' | 'neutral'>> = {
  CONFIGURED: 'success',
  FAILING: 'danger',
  MISSING: 'neutral',
};

/** Label of a provider id; an unknown provider shows its id. */
export function providerLabel(provider: string): string {
  return PROVIDER_LABELS[provider] ?? provider;
}

/**
 * Course AI → students' own keys: the practice policy (platform key, student key first, or student
 * key only), the model per provider, and the key status of every student. Assessments always use
 * the platform key. The course id is the cohort id of the page; the section stays hidden for a
 * person without the capability and when llm-service answers 404.
 */
@Component({
  selector: 'app-student-key-policy-section',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericRadioGroup,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  providers: [StudentKeyPolicyFacade],
  templateUrl: './student-key-policy-section.component.html',
  styleUrl: './student-key-policy-section.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StudentKeyPolicySectionComponent {
  protected readonly facade = inject(StudentKeyPolicyFacade);
  private readonly cohort = inject(CohortContextFacade);
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nPort);

  /** The course id of the policy is the cohort id of the page. */
  protected readonly courseId = computed(() => this.cohort.cohort()?.id);
  protected readonly allowed = computed(() => this.permissions.can('manageStudentKeyPolicy'));
  protected readonly visible = computed(() => this.allowed() && this.facade.status() !== 'hidden');
  protected readonly resetOpen = signal(false);
  protected readonly providerLabel = providerLabel;

  protected readonly modeOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return STUDENT_KEY_PRACTICE_MODES.map(mode => ({
      value: mode,
      label: this.i18n.t(`courses.studentKeys.mode.${mode}.label`),
      description: this.i18n.t(`courses.studentKeys.mode.${mode}.description`),
    }));
  });

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'name', header: this.i18n.t('courses.studentKeys.status.columns.student') },
      { key: 'status', header: this.i18n.t('courses.studentKeys.status.columns.key') },
    ];
  });

  protected readonly tableRows = computed<GenericTableRow[]>(() =>
    this.facade.rows().map(row => ({
      id: row.studentId,
      name: row.name,
      status: row.status,
    })),
  );

  constructor() {
    effect(() => {
      const id = this.courseId();
      if (id && this.allowed()) untracked(() => this.facade.load(id));
    });
  }

  protected modelOptions(provider: string): GenericSelectOption[] {
    return this.facade
      .modelsOf(provider)
      .map(model => ({ value: model.deploymentId, label: model.displayName }));
  }

  protected tone(status: unknown): 'success' | 'danger' | 'neutral' {
    return STATUS_TONES[status as StudentKeyState] ?? 'neutral';
  }

  protected setMode(value: string | undefined): void {
    if (value) this.facade.setMode(value as StudentKeyPracticeMode);
  }

  protected save(): void {
    const id = this.courseId();
    if (id) this.facade.save(id);
  }

  protected reload(): void {
    const id = this.courseId();
    if (id) this.facade.load(id);
  }

  protected confirmReset(): void {
    const id = this.courseId();
    if (id) this.facade.reset(id);
  }
}
