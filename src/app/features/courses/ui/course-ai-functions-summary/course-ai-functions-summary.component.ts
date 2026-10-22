import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDataList,
  type GenericDataItem,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  COURSE_FUNCTIONS,
  CourseAssignment,
  CourseDeployment,
  PersonalKeyActivation,
} from '../../../admin/slices/10-llm-models/data-access/function-models.models';

/**
 * "Lo que usan tus alumnos": which AI each student function of the course runs with, read only.
 * Since 2026-10-21 only an ADMIN changes them; a teacher's personal key may only answer the tutor.
 */
@Component({
  selector: 'app-course-ai-functions-summary',
  imports: [GenericButton, GenericCallout, GenericDataList, GenericSkeleton, TPipe],
  templateUrl: './course-ai-functions-summary.component.html',
  styleUrl: './course-ai-functions-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseAiFunctionsSummaryComponent {
  private readonly i18n = inject(I18nPort);

  readonly assignments = input.required<readonly CourseAssignment[]>();
  readonly deployments = input<readonly CourseDeployment[]>([]);
  /** The tutor a teacher turned on with their personal key, if any. */
  readonly personalTutor = input<PersonalKeyActivation | null>(null);
  readonly loading = input(false);
  readonly failed = input(false);
  readonly retry = output<void>();

  readonly items = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    // The practical generator is a teacher's tool, not something the students run on.
    return COURSE_FUNCTIONS.filter(fn => fn.key !== 'AUTHORING').map(fn => ({
      label: this.i18n.t(`admin.llm.functions.${fn.key}.name`),
      value: this.valueOf(fn.key),
    }));
  });

  private valueOf(fn: CourseAssignment['function']): string {
    const tutor = this.personalTutor();
    if (fn === 'TUTOR' && tutor?.status === 'ACTIVE') {
      return this.i18n.t('courses.aiSettings.functions.personalTutor');
    }
    const assignment = this.assignments().find(item => item.function === fn);
    const deployment = this.deployments().find(
      item => item.id === assignment?.principalModelDeploymentId,
    );
    const model = deployment
      ? `${deployment.credentialName ?? deployment.provider} · ${deployment.modelId}`
      : this.i18n.t('courses.aiSettings.functions.unknownModel');
    const origin = this.i18n.t(
      assignment?.source === 'COURSE'
        ? 'courses.aiSettings.functions.course'
        : 'courses.aiSettings.functions.platform',
    );
    const pending =
      assignment?.activationState === 'PENDING_CALIBRATION'
        ? ` (${this.i18n.t('courses.aiSettings.functions.pending')})`
        : '';
    return `${origin} · ${model}${pending}`;
  }
}
