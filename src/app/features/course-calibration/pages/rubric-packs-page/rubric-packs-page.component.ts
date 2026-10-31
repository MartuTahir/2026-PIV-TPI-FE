import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { failureAnswer } from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import { PACK_NAME_MAX } from '../../data-access/catalogs.models';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';

/**
 * Rubric packs of a course (`/courses/:cohortId/ai-consumption/calibration/rubric-packs`).
 *
 * A pack is a rubric with the teacher's own dimensions instead of the five institutional ones.
 * The list shows every version of every pack (by name, newest version first); a new pack starts
 * empty and is completed in its editor. Presets cloned into the course also show up here.
 */
@Component({
  selector: 'app-rubric-packs-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSkeleton,
    RouterLink,
    TPipe,
  ],
  templateUrl: './rubric-packs-page.component.html',
  styleUrl: './rubric-packs-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricPacksPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly packs = inject(CourseRubricPacksService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly nameMax = PACK_NAME_MAX;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = computed(() => this.facade.canWrite());
  readonly list = this.packs.packsResource(() => this.courseId());
  readonly items = computed(() => this.list.value()?.items ?? []);
  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/ai-consumption/calibration?tab=rubric`,
  );

  /** The same place as a route, so the link stays in the app and keeps its query (`?tab=`). */
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));

  readonly name = signal('');
  readonly creating = signal(false);
  readonly createError = signal<string | null>(null);

  /** @param versionId a pack version @returns the route of its editor */
  editorLink(versionId: string): string[] {
    return [
      '/courses',
      this.courseId() ?? '',
      'ai-consumption',
      'calibration',
      'rubric-packs',
      versionId,
    ];
  }

  /** Creates an empty draft with the typed name and opens it. */
  create(): void {
    const courseId = this.courseId();
    const name = this.name().trim();
    if (!courseId || !name || this.creating()) {
      return;
    }
    this.creating.set(true);
    this.createError.set(null);
    this.packs
      .create(courseId, { name, dimensions: [] })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.creating.set(false);
          void this.router.navigate(this.editorLink(created.id));
        },
        error: (failure: unknown) => {
          this.creating.set(false);
          const answer = failureAnswer(failure);
          const detail = answer?.body?.['detail'];
          this.createError.set(
            answer?.status === 422 && typeof detail === 'string'
              ? this.i18n.t('courses.calibration.packs.errors.invalid', { detail })
              : this.i18n.t('courses.calibration.errors.generic'),
          );
        },
      });
  }
}
