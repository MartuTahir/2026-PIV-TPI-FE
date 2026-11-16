import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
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
  STUDENT_KEY_FUNCTIONS,
  STUDENT_KEY_PRACTICE_MODES,
  StudentKeyFunction,
  StudentKeyPracticeMode,
  StudentKeyState,
} from '../../data-access/student-key-policy.models';

const STATUS_TONES: Readonly<Record<StudentKeyState, 'success' | 'danger' | 'neutral'>> = {
  CONFIGURED: 'success',
  FAILING: 'danger',
  MISSING: 'neutral',
};

const FUNCTION_LABELS: Readonly<Record<StudentKeyFunction, string>> = {
  tutor: 'courses.studentKeys.models.tutor',
  code_agent: 'courses.studentKeys.models.codeAgent',
};

/** One level of the effective state, ready to show. */
interface EffectiveRow {
  readonly key: string;
  readonly level: string;
  readonly available: boolean;
  /** `false`: the level answers (or not) without the student's key, whatever models are pinned. */
  readonly byokApplicable: boolean;
  readonly reason: string;
}

/**
 * Course AI → students' own keys: what each assistance level does today (the effective state the
 * server returns), the practice policy (platform key, student key first, or student key only), the
 * tutor and Ask/Agent model of each provider, and the key status of every student. Assessments
 * always use the platform key. The course id is the cohort id of the page; the section stays
 * hidden for a person without the capability, and when llm-service answers 404 it says the policy
 * is not available for the course instead of vanishing.
 */
@Component({
  selector: 'app-student-key-policy-section',
  imports: [
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericRadioGroup,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    RouterLink,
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
  protected readonly visible = computed(() => this.allowed());
  /** Only a person who can open the admin models screen gets the link that explains where to enable them. */
  protected readonly canOpenAdminModels = computed(() => this.permissions.can('viewAiModels'));
  protected readonly resetOpen = signal(false);
  protected readonly providerLabel = (provider: string): string =>
    this.facade.providerLabelOf(provider);
  protected readonly functions = STUDENT_KEY_FUNCTIONS;
  protected readonly functionLabels = FUNCTION_LABELS;

  /**
   * Dictionary key of the sentence that says why "Guardar política" is disabled. A model the admin
   * no longer enables has its own callout next to the selects, so it adds no second sentence.
   */
  protected readonly saveBlockKey = computed(() => {
    switch (this.facade.saveBlock()) {
      case 'noModels':
        return 'courses.studentKeys.saveBlock.noModels';
      case 'pickModel':
        return 'courses.studentKeys.saveBlock.pickModel';
      default:
        return null;
    }
  });

  protected readonly removalOpen = computed(() => this.facade.pendingRemoval() !== null);

  protected readonly modeOptions = computed<GenericRadioOption[]>(() => {
    this.i18n.lang();
    return STUDENT_KEY_PRACTICE_MODES.map(mode => ({
      value: mode,
      label: this.i18n.t(`courses.studentKeys.mode.${mode}.label`),
      description: this.i18n.t(`courses.studentKeys.mode.${mode}.description`),
    }));
  });

  /** What the server says each level does today; an unavailable level says why. */
  protected readonly effectiveRows = computed<EffectiveRow[]>(() => {
    this.i18n.lang();
    return this.facade.effective().map(level => ({
      key: `${level.assistance}-${level.function}`,
      level: this.i18n.t(`courses.studentKeys.effective.levels.${level.assistance}`),
      available: level.available,
      byokApplicable: level.byokApplicable !== false,
      reason: level.reason
        ? this.i18n.t(`courses.studentKeys.effective.reasons.${level.reason}`)
        : '',
    }));
  });

  protected readonly anyUnavailable = computed(() =>
    this.effectiveRows().some(row => !row.available || !row.byokApplicable),
  );

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'name', header: this.i18n.t('courses.studentKeys.status.columns.student') },
      { key: 'status', header: this.i18n.t('courses.studentKeys.status.columns.key') },
    ];
  });

  protected readonly tableRows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.facade.rows().map(row => ({
      id: row.studentId,
      name: row.name ?? this.i18n.t('courses.studentKeys.status.unknownStudent'),
      status: row.status,
    }));
  });

  constructor() {
    effect(() => {
      const id = this.courseId();
      if (id && this.allowed()) untracked(() => this.facade.load(id));
    });
  }

  protected modelOptions(provider: string, fn: StudentKeyFunction): GenericSelectOption[] {
    return this.facade
      .modelsOf(provider, fn)
      .map(model => ({ value: model.deploymentId, label: model.displayName }));
  }

  /** Short sentence on how a provider keeps what its models receive, or `null` without models. */
  protected retentionText(provider: string): string | null {
    this.i18n.lang();
    const retention = this.facade.retentionOf(provider);
    return retention ? this.i18n.t(`courses.studentKeys.retention.${retention}`) : null;
  }

  protected selectedModel(provider: string, fn: StudentKeyFunction): string {
    return this.facade.selection()[provider]?.[fn] ?? '';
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

  protected confirmRemoval(): void {
    const id = this.courseId();
    if (id) this.facade.confirmRemoval(id);
  }

  protected onRemovalOpen(open: boolean): void {
    if (!open) this.facade.cancelRemoval();
  }

  protected confirmReset(): void {
    const id = this.courseId();
    if (id) this.facade.reset(id);
  }
}
