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
  GenericModal,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { redactTechnicalIds } from '../../../admin/utils/redact-technical-ids.util';
import { ToastService } from '../../../../core/services/toast.service';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { failureAnswer } from '../../data-access/calibration.models';
import { LeaveConfirmable } from '../../../challenges/data-access/unsaved-changes.guard';
import { PackDimension } from '../../data-access/catalogs.models';
import { IdempotencyKeys } from '../../data-access/course-calibration-api';
import {
  customDimensionErrors,
  DimensionMessages,
  withEveryAnchor,
} from '../../data-access/custom-dimensions';
import { ChallengeRubricOverlaysService, OverlayAddress } from '../../data-access/overlays-api';
import { OVERLAY_NAME_MAX, OverlayInput, RubricOverlay } from '../../data-access/overlays.models';
import { CustomDimensionsEditorComponent } from '../../ui/custom-dimensions-editor/custom-dimensions-editor.component';

/** A field that failed the check, addressed as `index.field` (`0.weight`, `1.low.behavior`). */
type FieldErrors = Readonly<Record<string, string>>;

/**
 * Editor of the own rubric of a challenge
 * (`/courses/:cohortId/ai-consumption/calibration/challenges/:challengeId/rubric-overlay/:versionId`).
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
    GenericModal,
    GenericSkeleton,
    GenericTextarea,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './challenge-rubric-overlay-editor-page.component.html',
  styleUrl: './challenge-rubric-overlay-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class ChallengeRubricOverlayEditorPageComponent implements LeaveConfirmable {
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
      `/courses/${this.courseId() ?? ''}/ai-consumption/calibration/challenges/${this.challengeId()}/rubric-overlay`,
    ),
  );

  /** Whether the draft has edits not saved yet. */
  readonly dirty = computed(() => {
    const current = this.overlay.value();
    if (!current || !this.editable()) {
      return false;
    }
    const saved = this.savedInput();
    return JSON.stringify(this.input()) !== JSON.stringify(saved ?? this.inputOf(current));
  });
  /** What the last successful save sent, so a saved draft is no longer dirty. */
  private readonly savedInput = linkedSignal<OverlayInput | null>(() => {
    this.overlay.value();
    return null;
  });

  /** Where a navigation held back by unsaved edits was heading, while the teacher decides. */
  readonly leaveTarget = signal<string | null>(null);
  /** Lets the resumed navigation through the guard once the teacher chose to leave. */
  private leaveConfirmed = false;

  errorOf(field: string): string {
    return this.errors()[field] ?? '';
  }

  setName(value: string): void {
    this.name.set(value);
    this.clearErrors(field => field === 'name');
  }

  /**
   * Keeps the errors of the dimensions that did not change. Adding or removing one shifts the
   * indexes, so then every dimension error goes.
   */
  setDimensions(next: PackDimension[]): void {
    const previous = this.dimensions();
    this.dimensions.set(next);
    const changed = (field: string): boolean => {
      if (field === 'dimensions') {
        return true;
      }
      const index = Number(field.split('.')[0]);
      if (!Number.isInteger(index)) {
        return false;
      }
      return previous.length !== next.length || previous[index] !== next[index];
    };
    this.clearErrors(changed);
  }

  /**
   * Asked by the route guard before any navigation leaves the page: with unsaved edits it holds the
   * navigation back and asks.
   *
   * @param targetUrl the URL the router was heading to
   */
  canLeave(targetUrl: string): boolean {
    if (this.leaveConfirmed || !this.dirty()) {
      return true;
    }
    this.leaveTarget.set(targetUrl);
    return false;
  }

  stay(): void {
    this.leaveTarget.set(null);
  }

  /** Drops the unsaved edits by resuming the navigation the guard held back. */
  leave(): void {
    const url = this.leaveTarget();
    this.leaveTarget.set(null);
    if (!url) {
      return;
    }
    this.leaveConfirmed = true;
    void this.router.navigateByUrl(url).finally(() => {
      this.leaveConfirmed = false;
    });
  }

  /** Closing or reloading the tab with unsaved edits asks the browser first. */
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) {
      event.preventDefault();
    }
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
    // Keyed on the version alone: the save before it moves the revision, and a retry of a publish
    // whose answer was lost has to replay the same key.
    const intent = address.versionId;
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
            this.stale.set(false);
            this.actionError.set(null);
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
            'ai-consumption',
            'calibration',
            'challenges',
            address.challengeId,
            'rubric-overlay',
            created.id,
          ]);
        },
        error: (failure: unknown) => {
          this.creatingNext.set(false);
          this.showFailure(failure, 'courses.calibration.overlays.errors.nextConflict');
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
    const sent = this.input();
    return this.overlays.save(address, this.revision(), sent).pipe(
      map(saved => {
        this.saving.set(false);
        this.revision.set(saved.revision);
        this.savedInput.set(sent);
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
    return this.toInput(this.name(), this.userPrompt(), this.dimensions());
  }

  /** @returns what the loaded version would send, to tell whether the draft changed */
  private inputOf(overlay: RubricOverlay): OverlayInput {
    return this.toInput(
      overlay.name,
      overlay.user_prompt ?? '',
      (overlay.custom_dimensions ?? []).map(withEveryAnchor),
    );
  }

  private toInput(
    name: string,
    prompt: string,
    dimensions: readonly PackDimension[],
  ): OverlayInput {
    const userPrompt = prompt.trim();
    return {
      name: name.trim(),
      ...(userPrompt ? { user_prompt: userPrompt } : {}),
      custom_dimensions: dimensions.map(dimension => ({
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
    const sent = answer?.body?.['detail'];
    // The reason llm-service sent may name an id: it is shown without it.
    const detail = typeof sent === 'string' ? redactTechnicalIds(sent) : '';
    this.actionError.set(
      answer?.status === 409 && conflictKey
        ? this.i18n.t(conflictKey)
        : answer?.status === 422 && detail !== ''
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
