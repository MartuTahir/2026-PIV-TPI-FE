import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { GenericBackLink, GenericSkeleton, GenericTabItem, GenericTabs } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CalibrationRunsTabComponent } from './calibration-runs-tab/calibration-runs-tab.component';
import { GoldenSetVersionsTabComponent } from './golden-set-versions-tab/golden-set-versions-tab.component';
import { RubricVersionsTabComponent } from './rubric-versions-tab/rubric-versions-tab.component';

/** The three parallel sections of the page; the active one lives in the `tab` query param. */
export type CalibrationTab = 'calibration' | 'rubric' | 'golden-set';

const TABS: readonly CalibrationTab[] = ['calibration', 'rubric', 'golden-set'];

/**
 * Curso → Configuración → Calibración del evaluador (teacher of the course). The course
 * calibrates its evaluator against a published rubric and a published Golden Set; the active
 * calibration is what lets the cohort use AI. The editors link back with `?tab=`.
 */
@Component({
  selector: 'app-course-calibration-page',
  imports: [
    CalibrationRunsTabComponent,
    GenericBackLink,
    GenericSkeleton,
    GenericTabs,
    GoldenSetVersionsTabComponent,
    RubricVersionsTabComponent,
    TPipe,
  ],
  templateUrl: './course-calibration-page.component.html',
  styleUrl: './course-calibration-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCalibrationPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  readonly courseId = computed<string | null>(() => this.facade.cohort()?.id ?? null);
  /** Read-only teachers and archived cohorts see everything and change nothing. */
  readonly canWrite = this.facade.canWrite;

  readonly backHref = computed(() => {
    const id = this.courseId();
    return id ? `/courses/${id}/settings` : '/courses';
  });

  private readonly tabParam = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('tab'))),
    { initialValue: null },
  );

  readonly activeTab = computed<CalibrationTab>(() => {
    const tab = this.tabParam();
    return TABS.includes(tab as CalibrationTab) ? (tab as CalibrationTab) : 'calibration';
  });

  readonly tabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'calibration', label: this.i18n.t('courses.calibration.tabs.calibration') },
      { id: 'rubric', label: this.i18n.t('courses.calibration.tabs.rubric') },
      { id: 'golden-set', label: this.i18n.t('courses.calibration.tabs.goldenSet') },
    ];
  });

  /** @param tab tab picked by the teacher (or a readiness link) */
  selectTab(tab: string): void {
    if (!TABS.includes(tab as CalibrationTab) || tab === this.activeTab()) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
