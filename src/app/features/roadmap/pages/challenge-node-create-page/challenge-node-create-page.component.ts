import { HttpContext } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDataList,
  type GenericDataItem,
  GenericDateTimeField,
  GenericIconPicker,
  type GenericIconPickerOption,
  GenericIconPickerPreview,
  GenericPageLoading,
  GenericSectionCard,
  GenericSegmented,
  type GenericSegmentedOption,
  type GenericStep,
  GenericStepper,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { HttpGenericService } from '../../../../core/http';
import { I18nPort, type I18nParams, TPipe } from '../../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { ToastService } from '../../../../core/services/toast.service';
import { safeReturnUrl } from '../../../../core/utils/safe-return-url';
import { SearchableSelectComponent } from '../../../../shared/ui/searchable-select/searchable-select.component';
import { createChallengeDraftForm } from '../../../challenges/data-access/challenge-draft-form';
import { challengeMutationErrorKey } from '../../../challenges/data-access/challenge-page-errors';
import {
  challengeRefusal,
  refusalMessageKeys,
  refusedValues,
} from '../../../challenges/data-access/challenge-refusal';
import { ChallengesService } from '../../../challenges/data-access/challenges.service';
import { TeachingOptionsService } from '../../../challenges/data-access/teaching-options.service';
import type { TeachingDestination } from '../../../challenges/data-access/teaching-options.models';
import type { LeaveConfirmable } from '../../../challenges/data-access/unsaved-changes.guard';
import { ChallengeAuthoringService } from '../../../challenges/practical-challenges/data-access/challenge-authoring.service';
import type { ChallengeType as PracticalChallengeType } from '../../../challenges/practical-challenges/data-access/practical-challenges.models';
import {
  WriteHttpError,
  languageFailureKey,
} from '../../../challenges/practical-challenges/data-access/write-http-error';
import type { Challenge } from '../../../challenges/types/challenge-response';
import { CHALLENGE_ITEM_EFFECTS } from '../../../challenges/types/challenge-settings';
import { ChallengeDefinitionCardComponent } from '../../../challenges/ui/challenge-definition-card/challenge-definition-card.component';
import { ChallengeRulesCardComponent } from '../../../challenges/ui/challenge-rules-card/challenge-rules-card.component';
import type { ChallengeAuthoringContext } from '../../../challenges/utils/challenge-authoring-context.util';
import { challengeAuthoringDestination } from '../../../challenges/utils/challenge-authoring-destination.util';
import { htmlToPlain } from '../../../challenges/utils/challenge-html.util';
import { courseAiPermission } from '../../../challenges/utils/course-ai-permission';
import type { CourseCohortDetail } from '../../../courses/data-access/cohort-detail.models';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { SectionsService } from '../../../courses/data-access/sections.service';
import {
  CatalogManageService,
  mapOffer,
} from '../../../marketplace/data-access/catalog-manage.service';
import type { CourseCatalogManageOffer } from '../../../marketplace/data-access/catalog-manage.models';
import { ChallengePoolStore } from '../../data-access/challenge-pool/challenge-pool.store';
import type { ChallengePoolItem } from '../../data-access/challenge-pool/challenge-pool.models';
import {
  ICON_KEYS,
  type Activity,
  type IconKey,
  type ItemEffect,
  type LivesPolicy,
  type NewActivity,
  type PrerequisiteMode,
} from '../../data-access/roadmap/roadmap.models';
import { RoadmapStore } from '../../data-access/roadmap/roadmap.store';
import { prerequisiteOptionsForNewNode } from '../../domain/prerequisite-options';
import { flatRule } from '../../domain/rule-tree';
import { AllowedItemsPickerComponent } from '../../ui/allowed-items-picker/allowed-items-picker.component';
import {
  dateTimeFieldValue,
  localDateTimeToIso,
  windowClosesBeforeItOpens,
} from '../../ui/entity-editor-dialog/editor-mappers';
import { Icon3dComponent } from '../../ui/icon-3d/icon-3d.component';
import { ICON_KEY_LABEL } from '../../ui/labels';
import { PrerequisitePickerComponent } from '../../ui/prerequisite-picker/prerequisite-picker.component';

/** Steps of the page, in order: the challenge, its rules, its place in the course, a review. */
export type ChallengeNodeStep = 'challenge' | 'rules' | 'course' | 'review';
const STEPS: readonly ChallengeNodeStep[] = ['challenge', 'rules', 'course', 'review'];

/** Where the challenge comes from: written here, or one the teacher already has. */
type ChallengeSource = 'new' | 'existing';

/** Node names the roadmap accepts (`GraphValidation`). */
const NODE_NAME_MIN_LENGTH = 2;
const NODE_NAME_MAX_LENGTH = 80;

/** What is already saved, so a retry continues from the step that failed instead of repeating it. */
interface Progress {
  readonly challenge: Challenge | null;
  readonly practicalReady: boolean;
  readonly nodeId: string | null;
  /** The node waits hidden: the roadmap creates nodes available, so it is hidden after the create. */
  readonly nodeHidden: boolean;
}

const NOTHING_SAVED: Progress = {
  challenge: null,
  practicalReady: false,
  nodeId: null,
  nodeHidden: false,
};

/**
 * «Añadir a la sección → Desafío»: one page where the teacher sets everything once, the challenge
 * the Motor keeps (definition and rules) and the node the roadmap keeps (dates, lives,
 * prerequisites), and only then writes its content. Saving creates the challenge as a draft and
 * its node hidden, already linked, and opens the content editor; the way back is the course.
 * Nothing the Motor owns is asked again for the node: the node inherits it.
 */
@Component({
  selector: 'app-challenge-node-create-page',
  standalone: true,
  imports: [
    AllowedItemsPickerComponent,
    ChallengeDefinitionCardComponent,
    ChallengeRulesCardComponent,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDataList,
    GenericDateTimeField,
    GenericIconPicker,
    GenericIconPickerPreview,
    GenericPageLoading,
    GenericSectionCard,
    GenericSegmented,
    GenericStepper,
    Icon3dComponent,
    PageComponent,
    PrerequisitePickerComponent,
    SearchableSelectComponent,
    TPipe,
  ],
  templateUrl: './challenge-node-create-page.component.html',
  // The challenge cards are styled by the challenge editor's sheets (unencapsulated, under
  // `.create-page`): the same look on both screens without a copy. This page's own sheet goes last.
  styleUrls: [
    '../../../challenges/pages/challenge-create-page/challenge-create-page.component.css',
    '../../../challenges/pages/challenge-create-page/challenge-create-page.layout.css',
    '../../../challenges/pages/challenge-create-page/challenge-create-page.cards.css',
    '../../../challenges/pages/challenge-create-page/challenge-create-page.overrides.css',
    './challenge-node-create-page.component.css',
  ],
  encapsulation: ViewEncapsulation.None,
  // One task in the whole window: the course header steps aside and only its tabs stay.
  host: { '(window:beforeunload)': 'onBeforeUnload($event)', 'data-hide-course-header': '' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeNodeCreatePageComponent implements LeaveConfirmable {
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly toast = inject(ToastService);
  private readonly regional = inject(RegionalFormatService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly challenges = inject(ChallengesService);
  private readonly practicalAuthoring = inject(ChallengeAuthoringService);
  private readonly facade = inject(CohortContextFacade);
  readonly teaching = inject(TeachingOptionsService);
  readonly store = inject(RoadmapStore);
  readonly pool = inject(ChallengePoolStore);

  /** Route `:cohortId`. */
  readonly cohortId = input.required<string>();
  /** Route `:sectionId`: the Courses section; absent for a unit that exists only in its roadmap. */
  readonly sectionId = input<string>();
  /** Query `nodeUnitId`: the roadmap unit the node goes into. */
  readonly nodeUnitId = input<string>();
  /** Query `returnUrl`: the course page the teacher came from. */
  readonly returnUrl = input<string>();

  /** The challenge's definition and rules: the same values and validation as the challenge editor. */
  readonly form = createChallengeDraftForm();

  // ---- Context.
  private readonly sectionResource = inject(SectionsService).getSectionById(() => this.sectionId());
  readonly unit = computed(() => {
    const id = this.nodeUnitId();
    return id ? this.store.sectionById(id) : undefined;
  });
  readonly loading = computed(
    () => this.store.roadmapStatus() !== 'ready' && this.store.roadmapStatus() !== 'error',
  );
  readonly unitMissing = computed(() => !this.loading() && !this.unit());
  readonly canWrite = this.facade.canWrite;
  /** «Course · Section» under the title. */
  readonly context = computed(() => {
    this.i18n.lang();
    const cohort = this.facade.cohort();
    const section = this.sectionResource.hasValue() ? this.sectionResource.value() : undefined;
    return [cohort ? cohortDisplayName(cohort) : '', section?.title ?? this.unit()?.name ?? '']
      .filter(part => !!part.trim())
      .join(' · ');
  });
  readonly exitUrl = computed(
    () => safeReturnUrl(this.returnUrl() ?? null) ?? `/courses/${this.cohortId()}/general`,
  );
  readonly backLink = computed(() => this.exitUrl().split(/[?#]/)[0]);

  // ---- Steps.
  readonly step = signal<ChallengeNodeStep>('challenge');
  readonly stepIndex = computed(() => STEPS.indexOf(this.step()));
  /** Steps reached so far: a later one opens only once the ones before it are valid. */
  private readonly reached = signal(0);
  readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    return STEPS.map((id, index) => ({
      id,
      label: this.i18n.t('challengeNodeCreate.steps.' + id),
      locked: index > this.reached() || (id === 'rules' && this.source() === 'existing'),
    }));
  });
  /** The step the page asks for a value it still lacks; null when every step is valid. */
  private readonly firstInvalidStep = computed<ChallengeNodeStep | null>(() => {
    if (!this.challengeStepValid()) return 'challenge';
    if (this.source() === 'new' && !this.rulesStepValid()) return 'rules';
    if (!this.courseStepValid()) return 'course';
    return null;
  });

  // ---- 1. The challenge.
  readonly source = signal<ChallengeSource>('new');
  readonly sourceOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'new', label: this.i18n.t('challengeNodeCreate.source.new') },
      { value: 'existing', label: this.i18n.t('challengeNodeCreate.source.existing') },
    ];
  });
  readonly existingId = signal('');
  readonly poolItems = computed<ChallengePoolItem[]>(() => {
    const catalog = this.pool.catalog();
    return [...catalog.THEORETICAL.challenges, ...catalog.PRACTICAL.challenges];
  });
  readonly poolLoading = computed(() => {
    const catalog = this.pool.catalog();
    return catalog.THEORETICAL.status === 'loading' || catalog.PRACTICAL.status === 'loading';
  });
  readonly poolFailed = computed(() => {
    const catalog = this.pool.catalog();
    return catalog.THEORETICAL.status === 'error' || catalog.PRACTICAL.status === 'error';
  });
  readonly poolOptions = computed(() => {
    this.i18n.lang();
    return this.poolItems().map(item => ({
      value: item.challengeId,
      label: item.title,
      description: this.i18n.t('teacherCatalog.types.' + item.type),
    }));
  });
  readonly existing = computed(() =>
    this.poolItems().find(item => item.challengeId === this.existingId()),
  );
  readonly iconKey = signal<IconKey>(ICON_KEYS[0]);
  readonly iconOptions = computed<GenericIconPickerOption[]>(() => {
    this.i18n.lang();
    return ICON_KEYS.map(key => ({ value: key, label: this.i18n.t(ICON_KEY_LABEL[key]) }));
  });
  /** Name the node takes: the challenge title as plain text. */
  readonly nodeName = computed(() => {
    const existing = this.existing();
    if (this.source() === 'existing') return existing?.title.trim() ?? '';
    return htmlToPlain(this.form.title()).trim();
  });
  readonly nodeNameError = computed(() => {
    this.i18n.lang();
    const length = this.nodeName().length;
    if (this.source() !== 'new' || length === 0) return '';
    return length < NODE_NAME_MIN_LENGTH || length > NODE_NAME_MAX_LENGTH
      ? this.i18n.t('entityEditor.titleLength', {
          min: NODE_NAME_MIN_LENGTH,
          max: NODE_NAME_MAX_LENGTH,
        })
      : '';
  });
  /** The title error the definition card shows: the engine's rule first, then the node's length. */
  readonly titleError = computed(() => this.form.titleError() || this.nodeNameError());
  readonly existingError = computed(() => {
    this.i18n.lang();
    return this.triedStep() === 'challenge' && this.source() === 'existing' && !this.existing()
      ? this.i18n.t('challengeNodeCreate.existing.required')
      : '';
  });
  readonly challengeStepValid = computed(() =>
    this.source() === 'existing'
      ? !!this.existing()
      : this.form.definitionValid() &&
        !this.nodeNameError() &&
        (this.form.type() !== 'PRACTICAL' || this.form.practicalChoiceValid()),
  );

  // ---- AI of the course: read fresh, the teaching list is not trusted for it.
  private readonly aiCohortResource = inject(HttpGenericService).resource<CourseCohortDetail>(
    () => ({
      url: `/course/course-cohorts/${encodeURIComponent(this.cohortId())}`,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    }),
  );
  readonly aiPermission = computed(() =>
    courseAiPermission(this.cohortId(), {
      loading: this.aiCohortResource.isLoading(),
      error: this.aiCohortResource.error(),
      value:
        this.aiCohortResource.error() != null || !this.aiCohortResource.hasValue()
          ? undefined
          : this.aiCohortResource.value(),
    }),
  );
  readonly aiHidden = computed(() => ['none', 'denied'].includes(this.aiPermission()));

  // ---- 2. Rules (the Motor's).
  /** The rules card validates its own fields; the page only needs to know whether it may go on. */
  private readonly rulesCard = viewChild(ChallengeRulesCardComponent);
  readonly rulesStepValid = computed(
    () => this.form.rulesValid() && !this.rulesCard()?.hasErrors(),
  );
  private readonly marketOffers = inject(CatalogManageService).catalogResource(() =>
    this.cohortId(),
  );
  readonly itemOffers = computed<CourseCatalogManageOffer[]>(() => {
    if (this.marketOffers.error()) return [];
    return (this.marketOffers.value() ?? []).map(mapOffer);
  });
  /** Effects the challenge allows, with the wire codes the picker uses (the Motor keeps aliases). */
  readonly itemEffects = computed<ItemEffect[]>(() =>
    CHALLENGE_ITEM_EFFECTS.filter(
      effect =>
        this.form.settings().allowedItemEffects.includes(effect.alias) ||
        this.form.settings().allowedItemEffects.includes(effect.wireCode),
    ).map(effect => effect.wireCode),
  );

  // ---- 3. The node in the course (the roadmap's).
  readonly availableFrom = signal(dateTimeFieldValue());
  readonly availableUntil = signal(dateTimeFieldValue(new Date(), 7));
  readonly isMandatory = signal(true);
  readonly publishVisible = signal(true);
  readonly livesPolicy = signal<LivesPolicy>('STANDARD');
  readonly livesOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'STANDARD', label: this.i18n.t('entityEditor.lives.consume') },
      { value: 'RECOVERY', label: this.i18n.t('entityEditor.lives.recovery') },
    ];
  });
  readonly prerequisiteIds = signal<readonly string[]>([]);
  readonly prerequisiteMode = signal<PrerequisiteMode>('AND');
  readonly modeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'AND', label: this.i18n.t('challengeNodeCreate.course.modeAll') },
      { value: 'OR', label: this.i18n.t('challengeNodeCreate.course.modeAny') },
    ];
  });
  readonly prerequisiteOptions = computed(() =>
    prerequisiteOptionsForNewNode(
      this.store.sections(),
      this.store.connections(),
      this.nodeUnitId() ?? '',
    ),
  );
  readonly windowError = computed(() => {
    this.i18n.lang();
    return windowClosesBeforeItOpens(
      localDateTimeToIso(this.availableFrom()),
      localDateTimeToIso(this.availableUntil()),
    )
      ? this.i18n.t('entityEditor.windowOrder')
      : '';
  });
  readonly courseStepValid = computed(() => !this.windowError());

  // ---- 4. Review.
  readonly summary = computed(() => {
    this.i18n.lang();
    const t = (key: string, params?: I18nParams): string => this.i18n.t(key, params);
    const existing = this.existing();
    const type = existing?.type ?? this.form.type();
    const difficulty = existing?.difficulty ?? this.form.difficulty();
    const challenge: GenericDataItem[] = [
      { label: t('challengeNodeCreate.review.name'), value: this.nodeName(), wide: true },
      { label: t('challengeNodeCreate.review.type'), value: t('teacherCatalog.types.' + type) },
      {
        label: t('challengeNodeCreate.review.difficulty'),
        value: t('teacherCatalog.difficulties.' + difficulty),
      },
    ];
    const settings = this.form.settings();
    const attempts = Number(this.form.retries()) + 1;
    const rules: GenericDataItem[] =
      this.source() === 'existing'
        ? []
        : [
            {
              label: t('challengeNodeCreate.review.threshold'),
              value: `${this.form.approvalThreshold()} / ${settings.maxScore}`,
            },
            { label: t('challengeNodeCreate.review.attempts'), value: attempts },
            {
              label: t('challengeNodeCreate.review.timeLimit'),
              value: settings.timeLimitMinutes
                ? t('challengeNodeCreate.review.minutes', { count: settings.timeLimitMinutes })
                : t('challengeNodeCreate.review.noLimit'),
            },
            { label: t('challengeNodeCreate.review.coins'), value: settings.coins },
            {
              label: t('challengeNodeCreate.review.items'),
              value: settings.itemsAllowed
                ? t('challengeNodeCreate.review.itemsCount', {
                    count: settings.allowedItemEffects.length,
                  })
                : t('challengeNodeCreate.review.none'),
            },
          ];
    const prerequisites = this.prerequisiteIds().length;
    const course: GenericDataItem[] = [
      {
        label: t('challengeNodeCreate.review.window'),
        value: `${this.formatDate(this.availableFrom())} → ${this.formatDate(this.availableUntil())}`,
        wide: true,
      },
      {
        label: t('challengeNodeCreate.review.mandatory'),
        value: t(
          this.isMandatory() ? 'challengeNodeCreate.review.yes' : 'challengeNodeCreate.review.no',
        ),
      },
      {
        label: t('entityEditor.sections.lives'),
        value: t(
          this.livesPolicy() === 'RECOVERY'
            ? 'entityEditor.lives.recovery'
            : 'entityEditor.lives.consume',
        ),
      },
      {
        label: t('challengeNodeCreate.review.prerequisites'),
        value: prerequisites
          ? t('challengeNodeCreate.review.prerequisitesCount', { count: prerequisites })
          : t('challengeNodeCreate.review.afterPrevious'),
      },
      {
        label: t('challengeNodeCreate.review.visible'),
        value: t(
          this.publishVisible()
            ? 'challengeNodeCreate.review.visibleOnPublish'
            : 'challengeNodeCreate.review.hidden',
        ),
      },
    ];
    return { challenge, rules, course };
  });

  // ---- Saving.
  readonly saving = signal(false);
  readonly errorMessage = signal('');
  private readonly progress = signal<Progress>(NOTHING_SAVED);
  /** Which step an attempt to continue marked, so its errors show only after the teacher tried. */
  readonly triedStep = signal<ChallengeNodeStep | null>(null);
  readonly submitLabelKey = computed(() => {
    if (this.saving()) return 'common.actions.saving';
    if (this.progress().challenge || this.progress().nodeId) return 'common.actions.retry';
    if (this.source() === 'existing') return 'challengeNodeCreate.actions.addToCourse';
    return this.form.type() === 'PRACTICAL'
      ? 'challengeNodeCreate.actions.createPractical'
      : 'challengeNodeCreate.actions.createTheoretical';
  });

  /** Cohort the practical challenge is prepared in: this course, resolved from the teaching list. */
  readonly practicalDestination = computed<TeachingDestination | undefined>(() => {
    if (this.teaching.loading() || this.teaching.error() || !this.teaching.enabled())
      return undefined;
    const cohort = this.teaching.options().cohorts.find(option => option.value === this.cohortId());
    return cohort ? { courseId: cohort.courseId, cohortId: cohort.value } : undefined;
  });

  // ---- Leaving.
  readonly pendingNavigation = signal<{ url: string } | null>(null);
  private leaveConfirmed = false;
  /** Anything typed or chosen: a pristine page leaves without asking. */
  readonly hasUnsavedChanges = computed(
    () =>
      this.progress() !== NOTHING_SAVED ||
      this.reached() > 0 ||
      !!this.form.title().trim() ||
      !!this.existingId(),
  );

  constructor() {
    effect(() => this.store.ensureOpen(this.cohortId()));
    effect(() => {
      if (this.source() === 'new' && this.form.type() === 'PRACTICAL') this.teaching.load();
    });
    // Without the course's AI, nothing about it is offered or saved.
    effect(() => {
      if (this.aiPermission() !== 'allowed') {
        untracked(() => {
          if (this.form.settings().llmAllowed) {
            this.form.settings.update(s => ({ ...s, llmAllowed: false }));
          }
          if (this.form.aiEvaluator()) this.form.aiEvaluator.set(false);
        });
      }
    });
    effect(() => {
      if (!this.form.evaluatorAvailable()) {
        untracked(() => {
          if (this.form.aiEvaluator()) this.form.aiEvaluator.set(false);
        });
      }
    });
  }

  setItemEffects(effects: ItemEffect[]): void {
    const aliases = CHALLENGE_ITEM_EFFECTS.filter(effect => effects.includes(effect.wireCode)).map(
      effect => effect.alias,
    );
    this.form.settings.update(settings => ({ ...settings, allowedItemEffects: aliases }));
  }

  togglePrerequisite(id: string): void {
    this.prerequisiteIds.update(ids =>
      ids.includes(id) ? ids.filter(existing => existing !== id) : [...ids, id],
    );
  }

  setSource(value: string): void {
    this.source.set(value === 'existing' ? 'existing' : 'new');
    this.triedStep.set(null);
  }

  setLivesPolicy(value: string): void {
    this.livesPolicy.set(value === 'RECOVERY' ? 'RECOVERY' : 'STANDARD');
  }

  setPrerequisiteMode(value: string): void {
    this.prerequisiteMode.set(value === 'OR' ? 'OR' : 'AND');
  }

  setIconKey(value: string): void {
    const key = ICON_KEYS.find(candidate => candidate === value);
    if (key) this.iconKey.set(key);
  }

  /** Jumps to a step the stepper offers (reached and not locked). */
  goTo(index: number): void {
    const target = STEPS[index];
    if (!target || index > this.reached()) return;
    this.show(target);
  }

  back(): void {
    let index = this.stepIndex() - 1;
    if (STEPS[index] === 'rules' && this.source() === 'existing') index -= 1;
    if (index >= 0) this.show(STEPS[index]);
  }

  /** Goes on when the current step is valid; otherwise marks its fields and focuses the first. */
  next(): void {
    const current = this.step();
    this.triedStep.set(current);
    if (current === 'challenge') this.form.hasSubmitted.set(true);
    if (!this.stepValid(current)) {
      this.focusFirstInvalidField();
      return;
    }
    let index = this.stepIndex() + 1;
    if (STEPS[index] === 'rules' && this.source() === 'existing') index += 1;
    this.reached.update(reached => Math.max(reached, index));
    this.show(STEPS[index]);
  }

  /**
   * Saves what is missing, in order, and opens the content editor: the challenge (a draft), its
   * practical workspace, then the node hidden and linked. A retry starts from what failed.
   */
  submit(): void {
    if (this.saving()) return;
    const invalid = this.firstInvalidStep();
    if (invalid) {
      this.show(invalid);
      this.next();
      return;
    }
    if (!this.unit()) {
      this.errorMessage.set(this.i18n.t('challengeNodeCreate.errors.unitMissing'));
      return;
    }
    this.errorMessage.set('');
    this.saving.set(true);
    this.saveChallenge();
  }

  private saveChallenge(): void {
    const saved = this.progress().challenge;
    if (this.source() === 'existing' || saved) {
      this.preparePractical();
      return;
    }
    this.form.refused.set({});
    const sent = this.form.sentValues();
    const llmAllowed =
      Boolean(this.form.settings().llmAllowed) && this.aiPermission() === 'allowed';
    this.challenges
      .createChallenge(this.form.createRequest(llmAllowed), {
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: challenge => {
          this.progress.update(progress => ({ ...progress, challenge }));
          this.preparePractical();
        },
        error: (err: unknown) => {
          const refusal = challengeRefusal(err);
          const keys = refusalMessageKeys(refusal);
          this.form.refused.set(refusedValues(refusal, sent));
          this.fail(
            keys.length
              ? keys.map(key => this.i18n.t(key)).join(' ')
              : this.i18n.t(challengeMutationErrorKey(err, 'challengeForm.errors.create')),
          );
        },
      });
  }

  private preparePractical(): void {
    const challenge = this.progress().challenge;
    if (challenge?.type !== 'PRACTICAL' || this.progress().practicalReady) {
      this.saveNode();
      return;
    }
    const destination = this.practicalDestination();
    if (!destination) {
      this.fail(this.i18n.t('challengeForm.practical.destinationRequired'));
      return;
    }
    const modality = this.form.practicalType() as PracticalChallengeType;
    this.practicalAuthoring
      .ensureFromMotor(
        challenge.id,
        destination.courseId,
        modality,
        destination.cohortId,
        ...this.form.creationArguments(modality),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: prepared => {
          if (prepared.courseCohortId !== destination.cohortId) {
            this.fail(this.i18n.t('teachingDestination.conflict'));
            return;
          }
          this.progress.update(progress => ({ ...progress, practicalReady: true }));
          this.saveNode();
        },
        error: (error: unknown) =>
          this.fail(
            this.i18n.t(
              error instanceof WriteHttpError
                ? (languageFailureKey(error.code ?? error.type) ??
                    'challengeForm.practical.prepareFailed')
                : 'challengeForm.practical.prepareFailed',
            ),
          ),
      });
  }

  private saveNode(): void {
    const unitId = this.unit()?.id;
    if (this.progress().nodeId || !unitId) {
      this.hideNode();
      return;
    }
    const dto = this.nodeDto();
    const created = (node?: Activity): void => {
      if (!node) {
        this.fail(this.i18n.t('challengeNodeCreate.errors.nodeFailed'));
        return;
      }
      this.progress.update(progress => ({ ...progress, nodeId: node.id }));
      this.hideNode();
    };
    const failed = (): void => this.fail(this.i18n.t('challengeNodeCreate.errors.nodeFailed'));
    const ids = this.prerequisiteIds();
    if (ids.length === 0) {
      this.store.addActivityAfterPrevious(unitId, dto, created, failed);
    } else {
      this.store.addActivityAt(
        unitId,
        dto,
        '__end',
        created,
        failed,
        flatRule(this.prerequisiteMode(), ids),
      );
    }
  }

  /**
   * The roadmap creates every node available and ignores the flag on the create: a node that has
   * to wait hidden is hidden right after, on its own endpoint. A retry only repeats this step.
   */
  private hideNode(): void {
    const nodeId = this.progress().nodeId;
    if (!nodeId || this.progress().nodeHidden || this.nodeDto().available !== false) {
      this.finish();
      return;
    }
    this.store.updateAvailability(
      nodeId,
      false,
      () => {
        this.progress.update(progress => ({ ...progress, nodeHidden: true }));
        this.finish();
      },
      () => this.fail(this.i18n.t('challengeNodeCreate.errors.hideFailed')),
    );
  }

  /** The node of the course: hidden until the challenge is ready, inheriting the Motor's rules. */
  private nodeDto(): NewActivity {
    const existing = this.existing();
    const challenge = this.progress().challenge;
    const type = existing?.type ?? challenge?.type ?? this.form.type();
    const availableFrom = localDateTimeToIso(this.availableFrom());
    const availableUntil = localDateTimeToIso(this.availableUntil());
    return {
      name: this.nodeName(),
      type: type === 'PRACTICAL' ? 'practical-challenge' : 'theoretical-challenge',
      isMandatory: this.isMandatory(),
      description:
        this.source() === 'new'
          ? htmlToPlain(this.form.description()).trim() || undefined
          : undefined,
      difficulty: existing?.difficulty ?? challenge?.difficulty ?? this.form.difficulty(),
      challengeId: existing?.challengeId ?? challenge?.id,
      livesPolicy: this.livesPolicy(),
      // A new challenge is a draft until its content is written: the node waits hidden for it.
      available: this.source() === 'existing' ? this.publishVisible() : false,
      iconKey: this.iconKey(),
      ...(availableFrom ? { availableFrom } : {}),
      ...(availableUntil ? { availableUntil } : {}),
      usesAi: Boolean(this.form.settings().llmAllowed) && this.aiPermission() === 'allowed',
    };
  }

  /** Everything is saved: the content editor of a new challenge, or the course for an existing one. */
  private finish(): void {
    const challenge = this.progress().challenge;
    const nodeId = this.progress().nodeId;
    this.leaveConfirmed = true;
    if (!challenge || !nodeId) {
      this.toast.success(this.i18n.t('challengeNodeCreate.toast.added', { name: this.nodeName() }));
      void this.router.navigateByUrl(this.exitUrl()).finally(() => this.saving.set(false));
      return;
    }
    const context: ChallengeAuthoringContext = {
      origin: 'course',
      courseCohortId: this.cohortId(),
      ...(this.sectionId() ? { sectionId: this.sectionId() } : {}),
      returnUrl: this.exitUrl(),
      nodeUnitId: this.unit()?.id,
      nodeId,
      publishVisible: this.publishVisible(),
      usesAi: Boolean(this.form.settings().llmAllowed) && this.aiPermission() === 'allowed',
    };
    const { commands, queryParams } = challengeAuthoringDestination({
      challenge,
      context,
      practicalType: this.form.practicalType(),
      programmingLanguage: this.form.programmingLanguage(),
      destinationCohortId: this.practicalDestination()?.cohortId,
      aiEvaluator:
        this.aiPermission() === 'allowed' && !this.aiHidden() ? this.form.aiEvaluator() : undefined,
    });
    void this.router
      .navigate(commands, { queryParams })
      .then(navigated => {
        if (!navigated) this.fail(this.i18n.t('challengeForm.openFailed'));
      })
      .catch(() => this.fail(this.i18n.t('challengeForm.openFailed')))
      .finally(() => this.saving.set(false));
  }

  private fail(message: string): void {
    this.leaveConfirmed = false;
    this.saving.set(false);
    this.errorMessage.set(message);
  }

  private stepValid(step: ChallengeNodeStep): boolean {
    if (step === 'challenge') return this.challengeStepValid();
    if (step === 'rules') return this.rulesStepValid();
    if (step === 'course') return this.courseStepValid();
    return true;
  }

  private show(step: ChallengeNodeStep): void {
    this.step.set(step);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('.step-title')?.focus(),
      { injector: this.injector },
    );
  }

  private focusFirstInvalidField(): void {
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  private formatDate(value: string): string {
    const iso = localDateTimeToIso(value);
    return iso ? this.regional.dateTime(iso) : this.i18n.t('challengeNodeCreate.review.noLimit');
  }

  // ---- Leaving.
  cancel(): void {
    if (this.saving()) return;
    void this.router.navigateByUrl(this.exitUrl());
  }

  /** Asked by the route guard: a draft holds the navigation and opens the confirmation. */
  canLeave(targetUrl: string): boolean {
    if (this.leaveConfirmed || !this.hasUnsavedChanges()) return true;
    if (!this.pendingNavigation()) this.pendingNavigation.set({ url: targetUrl });
    return false;
  }

  confirmLeave(): void {
    const pending = this.pendingNavigation();
    this.pendingNavigation.set(null);
    if (!pending) return;
    this.leaveConfirmed = true;
    void this.router.navigateByUrl(pending.url).then(departed => {
      if (!departed) this.leaveConfirmed = false;
    });
  }

  cancelLeave(): void {
    this.pendingNavigation.set(null);
  }

  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = '';
  }
}
