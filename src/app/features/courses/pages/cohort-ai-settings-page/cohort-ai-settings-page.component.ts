import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { GenericSkeleton, GenericTabs, type GenericTabItem } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  LlmScope,
  MINE_SCOPE,
} from '../../../admin/slices/09-llm-providers/data-access/llm-provider.models';
import { LlmProvidersPanelComponent } from '../../../admin/slices/09-llm-providers/pages/llm-providers-panel/llm-providers-panel.component';
import { LlmFunctionsPanelComponent } from '../../../admin/slices/10-llm-models/pages/llm-functions-panel/llm-functions-panel.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { MyKeysConsumptionComponent } from '../my-keys-consumption/my-keys-consumption.component';
import { CourseAiPanelComponent } from '../course-ai-panel/course-ai-panel.component';

/** The two tabs of a teacher's course AI, in the order of the Backoffice (providers, then models). */
export type CourseAiTab = 'providers' | 'models';

/**
 * Curso → Configuración → IA del curso. A teacher sees the course AI read only, on the same cards
 * the platform screen uses, and turns on their personal key ("Tu key en este curso") in the card of
 * any function. The keys live in
 * their account ("Mis keys") and are managed here with the same providers panel as there. The page
 * has two tabs like the Backoffice (providers, models). Only an ADMIN changes the platform models of
 * the course.
 */
@Component({
  selector: 'app-cohort-ai-settings-page',
  imports: [
    CourseAiPanelComponent,
    GenericSkeleton,
    GenericTabs,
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
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nPort);

  /** The open tab; `?tab=providers|models` opens it from a link and survives a refresh. */
  private readonly queryTab = toSignal(
    this.route.queryParamMap.pipe(
      map((params): CourseAiTab => (params.get('tab') === 'providers' ? 'providers' : 'models')),
    ),
    { initialValue: 'models' },
  );
  /** Follows the URL when it changes under the page (back button); a click sets it right away. */
  readonly activeTab = linkedSignal<CourseAiTab>(() => this.queryTab());
  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'providers', label: this.i18n.t('courses.aiSettings.tabs.providers') },
      { id: 'models', label: this.i18n.t('courses.aiSettings.tabs.models') },
    ];
  });

  /** The keys a teacher manages here are their own, the same ones as in the account. */
  readonly mine = MINE_SCOPE;
  private readonly personalKeys = viewChild(CourseAiPanelComponent);

  /** An ADMIN changes the platform models of the course; a teacher only reads them. */
  readonly isAdmin = computed(() => this.auth.currentUser()?.role === 'ADMIN');

  readonly scope = computed<LlmScope | null>(() => {
    const id = this.facade.cohort()?.id;
    return id ? { kind: 'course', courseId: id } : null;
  });

  /** The course evaluator waits for the course calibration: open that page. */
  goToCalibration(): void {
    const id = this.facade.cohort()?.id;
    if (id) {
      void this.router.navigate(['/courses', id, 'settings', 'calibration']);
    }
  }

  /** @param tab id of the tab the teacher chose */
  selectTab(tab: string): void {
    const id: CourseAiTab = tab === 'providers' ? 'providers' : 'models';
    this.activeTab.set(id);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: id },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** A key was added, edited, rotated or removed: the models to turn on follow it. */
  refreshPersonalKeys(): void {
    this.personalKeys()?.refreshKeys();
  }
}
