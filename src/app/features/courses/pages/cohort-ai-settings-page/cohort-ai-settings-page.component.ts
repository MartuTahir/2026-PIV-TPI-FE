import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericSkeleton } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  LlmScope,
  MINE_SCOPE,
} from '../../../admin/slices/09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersPanelComponent } from '../../../admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component';
import { LlmFunctionsPanelComponent } from '../../../admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { MyKeysConsumptionComponent } from '../my-keys-consumption/my-keys-consumption.component';
import { CourseAiSectionNavComponent } from '../../ui/course-ai-section-nav/course-ai-section-nav.component';
import { CourseAiSettingsComponent } from '../course-ai-settings/course-ai-settings.component';
import { CourseAiPanelComponent } from '../course-ai-panel/course-ai-panel.component';

/** Course models and personal providers for the teacher; administrators manage platform models. */
@Component({
  selector: 'app-cohort-ai-settings-page',
  imports: [
    CourseAiPanelComponent,
    GenericSkeleton,
    HelpHintComponent,
    CourseAiSectionNavComponent,
    CourseAiSettingsComponent,
    LlmFunctionsPanelComponent,
    LlmProvidersPanelComponent,
    MyKeysConsumptionComponent,
    TPipe,
  ],
  templateUrl: './cohort-ai-settings-page.component.html',
  styleUrl: './cohort-ai-settings-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CohortAiSettingsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  readonly section: 'models' | 'providers' =
    this.route.snapshot.data['section'] === 'models' ? 'models' : 'providers';

  /** The keys a teacher manages here are their own, the same ones as in the account. */
  readonly mine = MINE_SCOPE;

  /** An ADMIN changes the platform models of the course; a teacher only reads them. */
  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');

  private readonly cohortId = computed(() => this.facade.cohort()?.id);

  readonly scope = computed<LlmScope | null>(() => {
    const id = this.cohortId();
    return id ? { kind: 'course', courseId: id } : null;
  });

  /** The course evaluator waits for the course calibration: open that page. */
  goToCalibration(): void {
    const id = this.cohortId();
    if (id) {
      void this.router.navigate(['/courses', id, 'ai-consumption', 'calibration']);
    }
  }
}
