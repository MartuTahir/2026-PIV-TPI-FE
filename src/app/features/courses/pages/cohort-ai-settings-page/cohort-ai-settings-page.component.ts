import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from '@angular/core';
import { Router } from '@angular/router';

import { GenericDisclosure, GenericSkeleton } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { TPipe } from '../../../../core/i18n';
import {
  LlmScope,
  MINE_SCOPE,
} from '../../../admin/slices/09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersPanelComponent } from '../../../admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component';
import { FunctionModelsService } from '../../../admin/slices/10-llm-models/data-access/function-models.service';
import { LlmFunctionsPanelComponent } from '../../../admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiFunctionsSummaryComponent } from '../../ui/course-ai-functions-summary/course-ai-functions-summary.component';
import { CourseAgentPanelComponent } from '../course-agent-panel/course-agent-panel.component';
import { PersonalKeysPanelComponent } from '../personal-keys-panel/personal-keys-panel.component';

/**
 * Curso → Configuración → IA del curso. Since 2026-10-21 a teacher turns on their personal key
 * ("Tu key en este curso") only for what they generate and for the students' tutor, and sees the
 * rest of the course AI read only; the keys themselves live in their account, and can also be added
 * from here. Only an ADMIN changes the platform models of the course.
 */
@Component({
  selector: 'app-cohort-ai-settings-page',
  imports: [
    CourseAgentPanelComponent,
    CourseAiFunctionsSummaryComponent,
    GenericDisclosure,
    GenericSkeleton,
    LlmFunctionsPanelComponent,
    LlmProvidersPanelComponent,
    PersonalKeysPanelComponent,
    TPipe,
  ],
  templateUrl: './cohort-ai-settings-page.component.html',
  styleUrl: './cohort-ai-settings-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAiSettingsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly models = inject(FunctionModelsService);

  /** The teacher's own keys: each teacher manages only theirs. */
  readonly mine = MINE_SCOPE;
  /** An ADMIN changes the platform models of the course; a teacher only reads them. */
  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');
  private readonly personal = viewChild(PersonalKeysPanelComponent);

  readonly scope = computed<LlmScope | null>(() => {
    const id = this.facade.cohort()?.id;
    return id ? { kind: 'course', courseId: id } : null;
  });
  private readonly teacherCourseId = computed(() =>
    this.isAdmin() ? undefined : this.facade.cohort()?.id,
  );

  readonly assignments = this.models.courseAssignmentsResource(() => this.teacherCourseId());
  readonly deployments = this.models.courseDeploymentsResource(() => this.teacherCourseId());
  readonly activations = this.models.personalKeysResource(() => this.teacherCourseId());
  readonly personalTutor = computed(
    () => this.activations.value().find(item => item.function === 'tutor') ?? null,
  );
  readonly summaryLoading = computed(
    () => this.assignments.isLoading() && this.assignments.value().length === 0,
  );

  /** The course evaluator waits for the course calibration: open that page. */
  goToCalibration(): void {
    const id = this.facade.cohort()?.id;
    if (id) {
      void this.router.navigate(['/courses', id, 'settings', 'calibration']);
    }
  }

  /** A key of mine changed below: the personal panel offers (or stops offering) its models. */
  reloadPersonal(): void {
    this.personal()?.refreshKeys();
  }

  /** A personal key was turned on or off: the tutor line of the summary follows it. */
  reloadSummary(): void {
    this.activations.reload();
  }

  /** Retry after the read-only summary failed to load. */
  retrySummary(): void {
    this.assignments.reload();
    this.deployments.reload();
  }

  /** Removing a key in use: the functions are on this same page. */
  focusFunctions(): void {
    const target = this.document.getElementById('course-ai-functions-title');
    if (!target) {
      return;
    }
    target.setAttribute('tabindex', '-1');
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.focus({ preventScroll: true });
  }
}
