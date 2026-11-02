import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericPagination,
  GenericSearchField,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { failureAnswer } from '../../data-access/calibration.models';
import { EvaluationPresetsService } from '../../data-access/catalogs-api';
import {
  PRESET_PAGE_SIZE,
  PresetDetail,
  presetDimensions,
  PresetSnapshotDimension,
  PresetSummary,
  SEARCH_DEBOUNCE_MS,
} from '../../data-access/catalogs.models';
import { CalibrationResource, IdempotencyKeys } from '../../data-access/course-calibration-api';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/**
 * Shared evaluation presets (`/courses/:cohortId/ai-consumption/calibration/presets`).
 *
 * A preset is a modular rubric (and maybe a Golden Set) another teacher published. The teacher
 * searches them, opens one to read its dimensions, and clones it into the course: the rubric
 * becomes a draft rubric pack of the course, and its Golden Set a Golden Set draft.
 */
@Component({
  selector: 'app-presets-page',
  imports: [
    AnnouncePaginationDirective,
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './presets-page.component.html',
  styleUrl: './presets-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PresetsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly presets = inject(EvaluationPresetsService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = PRESET_PAGE_SIZE;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = computed(() => this.facade.canWrite());
  readonly q = signal('');
  readonly page = signal(0);
  readonly list = this.presets.presetsResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, q: this.q(), page: this.page(), size: this.pageSize } : undefined;
  });
  readonly items = computed(() => this.list.value()?.items ?? []);
  readonly total = computed(() => this.list.value()?.total ?? 0);
  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/ai-consumption/calibration?tab=rubric`,
  );

  /** The same place as a route, so the link stays in the app and keeps its query (`?tab=`). */
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));

  /** One detail per preset, read the first time its disclosure opens. */
  private readonly details = signal<Readonly<Record<string, CalibrationResource<PresetDetail>>>>(
    {},
  );
  /** The preset being cloned, to disable its button. */
  readonly cloning = signal<string | null>(null);
  private readonly cloneKeys = new IdempotencyKeys();
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => clearTimeout(this.searchTimer));
  }

  /** @param value what is in the search box; it is searched once the typing pauses */
  typed(value: string): void {
    clearTimeout(this.searchTimer);
    if (!value.trim()) {
      this.search('');
      return;
    }
    this.searchTimer = setTimeout(() => this.search(value), SEARCH_DEBOUNCE_MS);
  }

  /** @param value the text searched in titles and descriptions */
  search(value: string): void {
    clearTimeout(this.searchTimer);
    this.q.set(value.trim());
    this.page.set(0);
  }

  /** @param page the zero-based page the pager asked for */
  setPage(page: number): void {
    this.page.set(page);
  }

  /** @param preset a preset @param open whether its disclosure opened */
  toggleDetail(preset: PresetSummary, open: boolean): void {
    const courseId = this.courseId();
    if (!open || !courseId) {
      return;
    }
    const current = this.details()[preset.id];
    if (current) {
      if (current.error()) {
        current.reload();
      }
      return;
    }
    const ids = { courseId, presetId: preset.id };
    const detail = runInInjectionContext(this.injector, () =>
      this.presets.detailResource(() => ids),
    );
    this.details.update(byId => ({ ...byId, [preset.id]: detail }));
  }

  /** @param presetId a preset @returns its detail resource, once its disclosure opened */
  detail(presetId: string): CalibrationResource<PresetDetail> | undefined {
    return this.details()[presetId];
  }

  /** @param detail a preset @returns the dimensions of its rubric */
  dimensions(detail: PresetDetail): PresetSnapshotDimension[] {
    return presetDimensions(detail);
  }

  /** @param detail a preset @returns how many Golden Set cases it brings */
  caseCount(detail: PresetDetail): number {
    return detail.golden_set_snapshot?.cases?.length ?? 0;
  }

  /** Clones the preset into the course and opens the new draft pack. */
  clone(preset: PresetSummary): void {
    const courseId = this.courseId();
    if (!courseId || this.cloning()) {
      return;
    }
    this.cloning.set(preset.id);
    this.cloneKeys
      .send(`${courseId}|${preset.id}`, key => this.presets.cloneToCourse(preset.id, courseId, key))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.cloning.set(null);
          this.toast.success(
            this.i18n.t('courses.calibration.presets.cloned'),
            this.i18n.t(
              preset.golden_set_case_count > 0
                ? 'courses.calibration.presets.clonedWithCases'
                : 'courses.calibration.presets.clonedBody',
            ),
          );
          void this.router.navigate([
            '/courses',
            courseId,
            'ai-consumption',
            'calibration',
            'rubric-packs',
            created.id,
          ]);
        },
        error: (failure: unknown) => {
          this.cloning.set(null);
          const status = failureAnswer(failure)?.status;
          this.toast.error(
            this.i18n.t(
              status === 403
                ? 'courses.calibration.presets.errors.forbidden'
                : status === 404
                  ? 'courses.calibration.presets.errors.notFound'
                  : 'courses.calibration.errors.generic',
            ),
          );
        },
      });
  }

  /** @param iso instant @returns the calendar day with the configured regional format */
  date(iso: string): string {
    return this.regionalFormat.date(iso);
  }
}
