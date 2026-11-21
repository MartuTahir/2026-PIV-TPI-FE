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
import { Observable } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericImportButton,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericStep,
  GenericStepper,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  calibrationErrorCode,
  failureAnswer,
  MIN_CASES,
} from '../../data-access/calibration.models';
import {
  CourseCalibrationDraftsService,
  CourseCalibrationVerificationService,
} from '../../data-access/calibration-verification-api';
import { CalibrationDraft } from '../../data-access/calibration-verification.models';
import {
  CourseGoldenSetsService,
  CourseRubricsService,
  IdempotencyKeys,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';

/** Steps of the wizard, in order. */
export const WIZARD_STEPS = ['resources', 'skills', 'confirm'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/** A skill file attached to the draft, with its size: the limit counts all of them together. */
interface AttachedSkill {
  readonly id: string;
  readonly name: string;
  readonly bytes: number;
}

/** Codes of a rejected start or draft write that the wizard explains. */
const EXPLAINED_CODES = [
  'CALIBRATION_VERSIONS_NOT_PUBLISHED',
  'CALIBRATION_MODEL_NOT_SELECTED',
  'CALIBRATION_GOLDEN_SET_INCOMPLETE',
] as const;

/**
 * Calibration with a draft (`/courses/:cohortId/ai-consumption/calibration/new`). The teacher picks the
 * course rubric and Golden Set, may attach Markdown skills, sees the institutional limits and
 * starts the run. The draft keeps the choice on the server with its revision as the optimistic
 * lock, and a draft starts one run only. `rubricVersionId` and `goldenSetVersionId` (query) preselect
 * the versions, e.g. to calibrate again with changes.
 */
@Component({
  selector: 'app-calibration-wizard-page',
  imports: [
    GenericButton,
    GenericCallout,
    GenericImportButton,
    GenericSelect,
    GenericSkeleton,
    GenericStepper,
    RouterLink,
    TPipe,
  ],
  templateUrl: './calibration-wizard-page.component.html',
  styleUrl: './calibration-wizard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationWizardPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly drafts = inject(CourseCalibrationDraftsService);
  private readonly verification = inject(CourseCalibrationVerificationService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Query param: rubric version to preselect. */
  readonly rubricVersionId = input<string | undefined>();
  /** Query param: Golden Set version to preselect. */
  readonly goldenSetVersionId = input<string | undefined>();

  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = computed(() => this.facade.canWrite());
  // A failed read of either list stops the wizard with a retry (loadFailed): no toast.
  readonly rubrics = this.rubricsApi.rubricsResource(() => this.courseId(), QUIET_WIRE);
  readonly goldenSets = this.goldenSetsApi.goldenSetsResource(() => this.courseId(), QUIET_WIRE);
  readonly limits = this.verification.limitsResource(() => this.courseId());

  readonly publishedRubrics = computed(() =>
    (this.rubrics.value()?.items ?? [])
      .filter(rubric => rubric.state === 'PUBLISHED')
      .sort((a, b) => a.version - b.version),
  );
  readonly publishedGoldenSets = computed(() =>
    (this.goldenSets.value()?.items ?? [])
      .filter(set => set.state === 'PUBLISHED' && (set.cases?.length ?? 0) >= MIN_CASES)
      .sort(
        (a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.version - b.version,
      ),
  );
  readonly rubricOptions = computed<GenericSelectOption[]>(() =>
    this.publishedRubrics().map(rubric => ({
      value: rubric.id,
      label: this.i18n.t('courses.calibration.start.versionOption', {
        name: rubric.name,
        version: rubric.version,
      }),
    })),
  );
  readonly goldenSetOptions = computed<GenericSelectOption[]>(() =>
    this.publishedGoldenSets().map(set => ({
      value: set.id,
      label: this.i18n.t('courses.calibration.start.goldenSetOption', {
        name: set.name,
        version: set.version,
        count: set.cases?.length ?? 0,
      }),
    })),
  );
  /** The version asked for in the URL when it is published, else the newest one. */
  readonly rubricId = linkedSignal(() => {
    const wanted = this.rubricVersionId();
    const list = this.publishedRubrics();
    return list.find(rubric => rubric.id === wanted)?.id ?? list.at(-1)?.id ?? '';
  });
  readonly goldenSetId = linkedSignal(() => {
    const wanted = this.goldenSetVersionId();
    const list = this.publishedGoldenSets();
    return list.find(set => set.id === wanted)?.id ?? list.at(-1)?.id ?? '';
  });

  readonly stepIndex = signal(0);
  readonly step = computed<WizardStep>(() => WIZARD_STEPS[this.stepIndex()]);
  readonly draft = signal<CalibrationDraft | null>(null);
  readonly skills = signal<readonly AttachedSkill[]>([]);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  /** The draft changed elsewhere (409): the teacher starts again from the course. */
  readonly stale = signal(false);

  readonly loading = computed(
    () =>
      (this.rubrics.isLoading() && !this.rubrics.value()) ||
      (this.goldenSets.isLoading() && !this.goldenSets.value()),
  );
  /** A list of versions could not be read: an empty list then says nothing about the course. */
  readonly loadFailed = computed(() => !!this.rubrics.error() || !!this.goldenSets.error());
  readonly ready = computed(() => !!this.rubricId() && !!this.goldenSetId());
  /** The versions the draft holds: the later steps show and run them, never unsaved ones. */
  private readonly savedSelection = signal<{ rubric: string; goldenSet: string } | null>(null);
  /** Whether the versions on screen are the ones the draft holds. */
  readonly selectionSaved = computed(() => {
    const saved = this.savedSelection();
    return !!saved && saved.rubric === this.rubricId() && saved.goldenSet === this.goldenSetId();
  });
  /** A version asked for in the URL that cannot be calibrated with, so another one is preselected. */
  readonly wantedMissing = computed(() => {
    if (!this.rubrics.value() || !this.goldenSets.value()) {
      return false;
    }
    const rubric = this.rubricVersionId();
    const goldenSet = this.goldenSetVersionId();
    return (
      (!!rubric && !this.publishedRubrics().some(item => item.id === rubric)) ||
      (!!goldenSet && !this.publishedGoldenSets().some(item => item.id === goldenSet))
    );
  });
  readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return WIZARD_STEPS.map((id, index) => ({
      id,
      label: this.i18n.t(`courses.calibration.wizard.steps.${id}`),
      // A later step needs the draft, which the first step creates, holding the versions on screen.
      locked: index > 0 && (!this.draft() || !this.selectionSaved()),
    }));
  });
  readonly selectedRubric = computed(() =>
    this.publishedRubrics().find(rubric => rubric.id === this.rubricId()),
  );
  readonly selectedGoldenSet = computed(() =>
    this.publishedGoldenSets().find(set => set.id === this.goldenSetId()),
  );

  private readonly draftKeys = new IdempotencyKeys();
  private readonly skillKeys = new IdempotencyKeys();
  private readonly runKeys = new IdempotencyKeys();

  /** @param index the step the stepper asked for (only unlocked ones emit) */
  /** Reads again the lists that failed, and only those. */
  retryLoad(): void {
    if (this.rubrics.error()) this.rubrics.reload();
    if (this.goldenSets.error()) this.goldenSets.reload();
  }

  goTo(index: number): void {
    this.error.set(null);
    this.stepIndex.set(index);
  }

  back(): void {
    this.goTo(Math.max(0, this.stepIndex() - 1));
  }

  /** Saves the chosen versions in the draft (creating it the first time) and moves on. */
  saveResources(): void {
    const courseId = this.courseId();
    if (!courseId || !this.ready()) {
      this.error.set(this.i18n.t('courses.calibration.wizard.errors.resources'));
      return;
    }
    // Nothing changed: the draft keeps its versions and the skills already attached.
    if (this.draft() && this.selectionSaved()) {
      this.goTo(1);
      return;
    }
    const selection = {
      rubric_version_id: this.rubricId(),
      golden_set_version_id: this.goldenSetId(),
    };
    const draft = this.draft();
    const intent = `resources|${draft?.draft_id ?? 'new'}|${selection.rubric_version_id}|${selection.golden_set_version_id}`;
    this.run(
      this.draftKeys.send(intent, key =>
        draft
          ? this.drafts.updateResources(courseId, draft.draft_id, draft.revision, selection, key)
          : this.drafts.create(courseId, selection, key),
      ),
      saved => {
        this.draft.set(saved);
        this.savedSelection.set({
          rubric: selection.rubric_version_id,
          goldenSet: selection.golden_set_version_id,
        });
        this.stepIndex.set(1);
      },
    );
  }

  /** Attaches the picked Markdown files to the draft, one after the other. */
  addSkills(files: File[]): void {
    const file = files[0];
    const courseId = this.courseId();
    const draft = this.draft();
    if (!file || !courseId || !draft) {
      return;
    }
    const problem = this.skillProblem(file);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.run(
      this.skillKeys.send(`skill|${draft.draft_id}|${file.name}|${file.size}`, key =>
        this.drafts.attachSkill(courseId, draft.draft_id, draft.revision, file, key),
      ),
      attached => {
        this.draft.set({ ...draft, revision: attached.revision });
        this.skills.update(list => [
          ...list,
          { id: attached.skill_version_id, name: file.name, bytes: file.size },
        ]);
        if (files.length > 1) {
          this.addSkills(files.slice(1));
        }
      },
    );
  }

  /** Starts the run of the draft and follows it on its page. */
  launch(): void {
    const courseId = this.courseId();
    const draft = this.draft();
    if (!courseId || !draft || !this.selectionSaved()) {
      return;
    }
    this.run(
      this.runKeys.send(`run|${draft.draft_id}`, key =>
        this.drafts.startRun(courseId, draft.draft_id, key),
      ),
      run => {
        void this.router.navigate([
          '/courses',
          courseId,
          'ai-consumption',
          'calibration',
          'runs',
          run.id,
        ]);
      },
    );
  }

  /** @param bytes a size in bytes @returns it in KB, for the limits line */
  kilobytes(bytes: number | undefined): number {
    return Math.floor((bytes ?? 0) / 1024);
  }

  /** The limits the backend enforces, checked first so the teacher knows before uploading. */
  private skillProblem(file: File): string | null {
    if (!file.name.toLowerCase().endsWith('.md')) {
      return this.i18n.t('courses.calibration.wizard.errors.notMarkdown');
    }
    const limits = this.limits.value();
    if (limits?.max_skill_count !== undefined && this.skills().length >= limits.max_skill_count) {
      return this.i18n.t('courses.calibration.wizard.errors.tooManySkills', {
        max: limits.max_skill_count,
      });
    }
    // llm-service adds up every skill of the draft, so the new file counts with the others.
    const total = this.skills().reduce((sum, skill) => sum + skill.bytes, file.size);
    if (limits?.max_skill_bytes !== undefined && total > limits.max_skill_bytes) {
      return this.i18n.t('courses.calibration.wizard.errors.skillTooLarge', {
        max: this.kilobytes(limits.max_skill_bytes),
      });
    }
    return null;
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.busy.set(false);
        done(value);
      },
      error: (failure: unknown) => {
        this.busy.set(false);
        this.error.set(this.i18n.t(this.failureKey(failure)));
      },
    });
  }

  private failureKey(failure: unknown): string {
    const code = calibrationErrorCode(failure);
    if (code && (EXPLAINED_CODES as readonly string[]).includes(code)) {
      return `courses.calibration.wizard.errors.${code}`;
    }
    switch (failureAnswer(failure)?.status) {
      case 409:
        this.stale.set(true);
        return 'courses.calibration.wizard.errors.stale';
      case 413:
        return 'courses.calibration.wizard.errors.payloadTooLarge';
      case 403:
        return 'courses.calibration.wizard.errors.forbidden';
      case 404:
        return 'courses.calibration.wizard.errors.notFound';
      case 400:
      case 422:
        return 'courses.calibration.wizard.errors.rejected';
      case 0:
        return 'courses.calibration.wizard.errors.network';
      case 500:
      case 502:
      case 503:
      case 504:
        return 'courses.calibration.wizard.errors.serverError';
      default:
        return 'courses.calibration.wizard.errors.generic';
    }
  }
}
