import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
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
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { redactTechnicalIds } from '../../../admin/utils/redact-technical-ids.util';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { failureAnswer } from '../../data-access/calibration.models';
import { CourseRubricsService, IdempotencyKeys } from '../../data-access/course-calibration-api';
import { ChallengeRubricOverlaysService } from '../../data-access/overlays-api';
import { OVERLAY_NAME_MAX } from '../../data-access/overlays.models';

/**
 * Own rubric of one challenge
 * (`/courses/:cohortId/settings/calibration/challenges/:challengeId/rubric-overlay`).
 *
 * A challenge can have its own modular rubric: one or more dimensions that the teacher names,
 * anchored to a published rubric of the course. This page lists its versions and starts a new draft
 * (named, with the course rubric it is anchored to); each version opens in its editor.
 */
@Component({
  selector: 'app-challenge-rubric-overlays-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSkeleton,
    RouterLink,
    TPipe,
  ],
  templateUrl: './challenge-rubric-overlays-page.component.html',
  styleUrl: './challenge-rubric-overlays-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeRubricOverlaysPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly overlays = inject(ChallengeRubricOverlaysService);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  /** A retry of a lost answer keeps its key, so the backend replays the first draft. */
  private readonly createKeys = new IdempotencyKeys();

  /** Route param. */
  readonly challengeId = input.required<string>();

  readonly nameMax = OVERLAY_NAME_MAX;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = computed(() => this.facade.canWrite());

  readonly list = this.overlays.versionsResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, challengeId: this.challengeId() } : undefined;
  });
  readonly items = computed(() =>
    [...(this.list.value()?.items ?? [])].sort((a, b) => b.version - a.version),
  );
  readonly rubrics = this.rubricsApi.rubricsResource(() => this.courseId());

  readonly baselineOptions = computed<GenericSelectOption[]>(() =>
    (this.rubrics.value()?.items ?? [])
      .filter(rubric => rubric.state === 'PUBLISHED')
      .sort((a, b) => a.version - b.version)
      .map(rubric => ({
        value: rubric.id,
        label: this.i18n.t('courses.calibration.start.versionOption', {
          name: rubric.name,
          version: rubric.version,
        }),
      })),
  );
  readonly baselineId = linkedSignal(() => this.baselineOptions().at(-1)?.value ?? '');

  readonly name = signal('');
  readonly creating = signal(false);
  readonly createError = signal<string | null>(null);

  readonly backTree = computed(() =>
    this.router.parseUrl(`/courses/${this.courseId() ?? ''}/settings/calibration?tab=rubric`),
  );

  /** @param versionId an overlay version @returns the route of its editor */
  editorLink(versionId: string): string[] {
    return [
      '/courses',
      this.courseId() ?? '',
      'settings',
      'calibration',
      'challenges',
      this.challengeId(),
      'rubric-overlay',
      versionId,
    ];
  }

  /** Creates a draft with the typed name, anchored to the chosen rubric, and opens it. */
  create(): void {
    const courseId = this.courseId();
    const name = this.name().trim();
    const baselineId = this.baselineId();
    if (!courseId || !name || !baselineId || this.creating()) {
      return;
    }
    this.creating.set(true);
    this.createError.set(null);
    const request = { name, baseline_version_id: baselineId };
    this.createKeys
      .send(`${courseId}|${this.challengeId()}|${name}|${baselineId}`, key =>
        this.overlays.createDraft(courseId, this.challengeId(), request, key),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.creating.set(false);
          void this.router.navigate(this.editorLink(created.id));
        },
        error: (failure: unknown) => {
          this.creating.set(false);
          const answer = failureAnswer(failure);
          const sent = answer?.body?.['detail'];
          // The reason llm-service sent may name an id: it is shown without it.
          const detail = typeof sent === 'string' ? redactTechnicalIds(sent) : '';
          this.createError.set(
            answer?.status === 422 && detail !== ''
              ? this.i18n.t('courses.calibration.overlays.errors.invalid', { detail })
              : this.i18n.t('courses.calibration.errors.generic'),
          );
        },
      });
  }
}
