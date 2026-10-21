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
import { Router } from '@angular/router';
import { catchError, map, Observable, of, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { failureAnswer } from '../../data-access/calibration.models';
import { PackDimension } from '../../data-access/catalogs.models';
import { IdempotencyKeys } from '../../data-access/course-calibration-api';
import {
  customDimensionErrors,
  DimensionMessages,
  withEveryAnchor,
} from '../../data-access/custom-dimensions';
import { ChallengeRubricOverlaysService, OverlayAddress } from '../../data-access/overlays-api';
import { OVERLAY_NAME_MAX, OverlayInput } from '../../data-access/overlays.models';
import { CustomDimensionsEditorComponent } from '../../ui/custom-dimensions-editor/custom-dimensions-editor.component';

/** A field that failed the check, addressed as `index.field` (`0.weight`, `1.low.behavior`). */
type FieldErrors = Readonly<Record<string, string>>;

/**
 * Editor of the own rubric of a challenge
 * (`/courses/:cohortId/settings/calibration/challenges/:challengeId/rubric-overlay/:versionId`).
 *
 * The teacher names the overlay, writes an optional guiding message for the correction and lists
 * its dimensions (one or more, each with criterion, weight and three anchors). A draft needs every
 * field filled in; publishing also needs weights adding up to 100. A published version cannot be
 * edited: the teacher makes the next version from it and edits that draft instead.
 */
@Component({
  selector: 'app-challenge-rubric-overlay-editor-page',
  imports: [
    BackLinkComponent,
    CustomDimensionsEditorComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSkeleton,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './challenge-rubric-overlay-editor-page.component.html',
  styleUrl: './challenge-rubric-overlay-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeRubricOverlayEditorPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly overlays = inject(ChallengeRubricOverlaysService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly publishKeys = new IdempotencyKeys();
  private readonly nextKeys = new IdempotencyKeys();

  /** Route params. */
  readonly challengeId = input.required<string>();
  readonly versionId = input.required<string>();

  readonly nameMax = OVERLAY_NAME_MAX;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  private readonly address = computed<OverlayAddress | undefined>(() => {
    const courseId = this.courseId();
    return courseId
      ? { courseId, challengeId: this.challengeId(), versionId: this.versionId() }
      : undefined;
  });

  readonly overlay = this.overlays.overlayResource(() => this.address());

  readonly name = linkedSignal(() => this.overlay.value()?.name ?? '');
  readonly userPrompt = linkedSignal(() => this.overlay.value()?.user_prompt ?? '');
  readonly dimensions = linkedSignal<PackDimension[]>(() =>
    (this.overlay.value()?.custom_dimensions ?? []).map(withEveryAnchor),
  );
  readonly revision = linkedSignal(() => this.overlay.value()?.revision ?? 0);

  readonly state = computed(() => this.overlay.value()?.state ?? null);
  readonly editable = computed(() => this.facade.canWrite() && this.state() === 'DRAFT');
  readonly canCreateNext = computed(() => this.facade.canWrite() && this.state() === 'PUBLISHED');

  /** What an evaluation of the challenge applies; only a published version has one. */
  readonly effective = this.overlays.effectiveResource(() =>
    this.state() === 'PUBLISHED' ? this.address() : undefined,
  );

  readonly errors = signal<FieldErrors>({});
  readonly saving = signal(false);
  readonly publishing = signal(false);
  readonly creatingNext = signal(false);
  /** Another device saved first (409 on PATCH): reload before editing again. */
  readonly stale = signal(false);
  /** The server refused a write and said why (its 422 detail), or the generic text. */
  readonly actionError = signal<string | null>(null);
  readonly busy = computed(() => this.saving() || this.publishing() || this.creatingNext());

  readonly backTree = computed(() =>
    this.router.parseUrl(
      `/courses/${this.courseId() ?? ''}/settings/calibration/challenges/${this.challengeId()}/rubric-overlay`,
    ),
  );

  errorOf(field: string): string {
    return this.errors()[field] ?? '';
  }

  setName(value: string): void {
    this.name.set(value);
    this.clearErrors(field => field === 'name');
  }

  setDimensions(next: PackDimension[]): void {
    this.dimensions.set(next);
    this.clearErrors(() => true);
  }

  reload(): void {
    this.stale.set(false);
    this.actionError.set(null);
    this.overlay.reload();
  }

  save(): void {
    this.persist().subscribe(saved => {
      if (saved) {
        this.toast.success(this.i18n.t('courses.calibration.overlays.editor.saved'));
      }
    });
  }

  /** Validates for publishing, saves the draft, then publishes it. */
  publish(): void {
    const address = this.address();
    if (!address || !this.validate(true)) {
      return;
    }
    const intent = `${address.versionId}|${this.revision()}`;
    this.publishing.set(true);
    this.persist()
      .pipe(
        switchMap(saved =>
          saved || this.publishKeys.isPending(intent)
            ? this.publishKeys
                .send(intent, key => this.overlays.publish(address, key))
                .pipe(map(() => true))
            : of(false),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: published => {
          this.publishing.set(false);
          if (published) {
            this.toast.success(this.i18n.t('courses.calibration.overlays.editor.published'));
            this.overlay.reload();
          }
        },
        error: (failure: unknown) => {
          this.publishing.set(false);
          this.showFailure(failure, 'courses.calibration.overlays.errors.notPublishable');
        },
      });
  }

  createNextVersion(): void {
    const address = this.address();
    if (!address || this.busy()) {
      return;
    }
    this.creatingNext.set(true);
    this.actionError.set(null);
    this.nextKeys
      .send(address.versionId, key => this.overlays.nextVersion(address, key))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.creatingNext.set(false);
          void this.router.navigate([
            '/courses',
            address.courseId,
            'settings',
            'calibration',
            'challenges',
            address.challengeId,
            'rubric-overlay',
            created.id,
          ]);
        },
        error: (failure: unknown) => {
          this.creatingNext.set(false);
          this.showFailure(failure);
        },
      });
  }

  /**
   * Saves the draft with its revision as the optimistic lock. Failures are shown on the page.
   *
   * @returns emits true when saved, false otherwise
   */
  private persist(): Observable<boolean> {
    const address = this.address();
    if (!address || !this.editable() || !this.validate(false)) {
      return of(false);
    }
    this.saving.set(true);
    this.stale.set(false);
    this.actionError.set(null);
    return this.overlays.save(address, this.revision(), this.input()).pipe(
      map(saved => {
        this.saving.set(false);
        this.revision.set(saved.revision);
        return true;
      }),
      catchError((failure: unknown) => {
        this.saving.set(false);
        this.showFailure(failure);
        return of(false);
      }),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  private input(): OverlayInput {
    const userPrompt = this.userPrompt().trim();
    return {
      name: this.name().trim(),
      ...(userPrompt ? { user_prompt: userPrompt } : {}),
      custom_dimensions: this.dimensions().map(dimension => ({
        ...dimension,
        key: dimension.key.trim(),
        label: dimension.label.trim(),
        criterion: dimension.criterion.trim(),
      })),
    };
  }

  private messages(): DimensionMessages {
    return {
      required: this.i18n.t('courses.calibration.packs.errors.required'),
      duplicateKey: this.i18n.t('courses.calibration.packs.errors.duplicateKey'),
      weight: this.i18n.t('courses.calibration.rubricEditor.errors.weight'),
      score: this.i18n.t('courses.calibration.rubricEditor.errors.score'),
      noDimensions: this.i18n.t('courses.calibration.overlays.errors.noDimensions'),
      weights: total => this.i18n.t('courses.calibration.packs.errors.weights', { total }),
    };
  }

  /** @param toPublish whether the weights must add up to 100 @returns whether the rubric passes */
  private validate(toPublish: boolean): boolean {
    const errors = customDimensionErrors(
      this.name(),
      this.dimensions(),
      this.messages(),
      toPublish,
    );
    this.errors.set(errors);
    return Object.keys(errors).length === 0;
  }

  /** A 409 asks to reload; a 422 shows the server's reason; anything else is generic. */
  private showFailure(failure: unknown, conflictKey?: string): void {
    const answer = failureAnswer(failure);
    if (answer?.status === 409 && !conflictKey) {
      this.stale.set(true);
      return;
    }
    const detail = answer?.body?.['detail'];
    this.actionError.set(
      answer?.status === 409 && conflictKey
        ? this.i18n.t(conflictKey)
        : answer?.status === 422 && typeof detail === 'string'
          ? this.i18n.t('courses.calibration.overlays.errors.invalid', { detail })
          : this.i18n.t('courses.calibration.errors.generic'),
    );
  }

  private clearErrors(matches: (field: string) => boolean): void {
    const current = this.errors();
    if (Object.keys(current).some(matches)) {
      this.errors.set(
        Object.fromEntries(Object.entries(current).filter(([field]) => !matches(field))),
      );
    }
  }
}
