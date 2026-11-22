import { CdkScrollable } from '@angular/cdk/scrolling';
import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { EMPTY } from 'rxjs';

import {
  GenericButtonStyle,
  GenericIcon,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { HttpGenericService, skipErrorToast } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { CourseCohortDetail } from '../../../courses/data-access/cohort-detail.models';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { GRADING_PLAN_ENABLED } from '../../practical-challenges/data-access/grading-plan.flag';
import { GradingPlanService } from '../../practical-challenges/data-access/grading-plan.service';
import { challengeEndpoint } from '../../practical-challenges/data-access/practical-challenges.service';
import { CourseAiPermission, courseAiPermission } from '../../utils/course-ai-permission';
import { TechnologySelectionStore } from '../../practical-challenges/data-access/technology-selection.store';
import { ChallengesService } from '../../data-access/challenges.service';
import { inlineErrors } from '../../data-access/challenge-error-message';
import { watchChallengeResourceRetries } from '../../data-access/challenge-resource-retries';
import { createChallengeDraftForm } from '../../data-access/challenge-draft-form';
import { resolveChallengeSettings } from '../../types/challenge-settings';
import { ChallengeDefinitionCardComponent } from '../../ui/challenge-definition-card/challenge-definition-card.component';
import { ChallengeRulesCardComponent } from '../../ui/challenge-rules-card/challenge-rules-card.component';
import { readChallengeFromState } from '../../utils/challenge-navigation.util';
import {
  readChallengeAuthoringContext,
  returnsToNode,
} from '../../utils/challenge-authoring-context.util';

/**
 * Read-only view of a challenge (`/challenges/:challengeId/view`). Challenges are created and
 * edited in the course node wizard; this page only shows what a challenge holds, with every field
 * disabled, and the way back to the course.
 */
@Component({
  selector: 'app-challenge-create-page',
  standalone: true,
  imports: [
    GenericButtonStyle,
    ChallengeDefinitionCardComponent,
    ChallengeRulesCardComponent,
    CdkScrollable,
    TPipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericSkeleton,
  ],
  providers: [TechnologySelectionStore],
  templateUrl: './challenge-create-page.component.html',
  // Split in cascade order so each sheet stays under the per-stylesheet budget.
  styleUrls: [
    './challenge-create-page.component.css',
    './challenge-create-page.layout.css',
    './challenge-create-page.cards.css',
    './challenge-create-page.overrides.css',
  ],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeCreatePageComponent {
  private readonly activatedRoute = inject(ActivatedRoute, { optional: true });
  private readonly location = inject(Location, { optional: true });
  /** Query params, kept live so a reused page follows the entry context. */
  private readonly queryParamMap = toSignal(this.activatedRoute?.queryParamMap ?? EMPTY);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly challengesService = inject(ChallengesService);
  /** Values of the challenge, in the shape the course page edits; here they are only shown. */
  private readonly form = createChallengeDraftForm();
  readonly practicalType = this.form.practicalType;
  readonly programmingLanguage = this.form.programmingLanguage;
  readonly frontendKind = this.form.frontendKind;
  readonly practicalTypeOptions = this.form.practicalTypeOptions;

  readonly challengeId = input<string>();
  /** Route snapshot fallback keeps the view loading even if input binding is unavailable. */
  private readonly routeChallengeId =
    this.activatedRoute?.snapshot.paramMap.get('challengeId') ?? null;
  readonly activeChallengeId = computed(
    () => this.challengeId() ?? this.routeChallengeId ?? undefined,
  );
  readonly navigationChallenge = computed(() =>
    readChallengeFromState(this.location?.getState() ?? null, this.activeChallengeId()),
  );
  // The page shows a failed read of the challenge and of its versions itself.
  readonly catalogResource = this.challengesService.getChallengeResource(
    () => this.activeChallengeId(),
    inlineErrors(),
  );
  /**
   * The practical-challenge service only knows workspace challenges. A theoretical challenge lives
   * in the Engine alone, so asking Practical for its detail or its grading plan answers 404.
   */
  private readonly isPractical = computed(() => this.catalogResource.value()?.type === 'PRACTICAL');
  readonly versionsResource = this.challengesService.getChallengeVersionsResource(
    () => this.activeChallengeId(),
    inlineErrors(),
  );
  private readonly resourceRetries = watchChallengeResourceRetries({
    catalog: {
      error: () => this.catalogResource.error(),
      isLoading: () => this.catalogResource.isLoading(),
      hasValue: () => this.catalogResource.hasValue?.() ?? false,
      reload: () => this.catalogResource.reload(),
    },
    versions: {
      error: () => this.versionsResource.error(),
      isLoading: () => this.versionsResource.isLoading(),
      hasValue: () => this.versionsResource.hasValue?.() ?? false,
      reload: () => this.versionsResource.reload(),
    },
  });
  readonly isFormInitialized = signal(false);
  readonly loadingFailed = computed(
    () => !!this.catalogResource.error() || !!this.versionsResource.error(),
  );
  readonly latestVersion = computed(() => {
    const catalog = this.catalogResource.value();
    const versions = this.versionsResource.value() ?? [];
    return (
      versions.find(version => version.versionNumber === catalog?.currentVersion) ??
      [...versions].sort((left, right) => right.versionNumber - left.versionNumber)[0]
    );
  });
  /** A challenge dado de baja: its data is no longer shown. */
  readonly archivedView = computed(() => this.catalogResource.value()?.status === 'ARCHIVED');
  /** Course-section context carried by the entry URL: it names the way back. */
  readonly authoringContext = computed(() =>
    readChallengeAuthoringContext(this.queryParamMap() ?? null),
  );
  /** Opened from a roadmap node: the way out names the node it goes back to. */
  readonly fromNode = computed(() => returnsToNode(this.authoringContext()));
  readonly backButtonKey = computed(() =>
    this.fromNode() ? 'challengeForm.backToNode' : 'challengeForm.backToCourse',
  );
  readonly courseCohortId = computed(() => this.authoringContext().courseCohortId ?? null);
  /**
   * Course of a practical challenge when the URL carries none: the practical-challenge service
   * knows it. Without it the view could not tell whether the course allows AI. A theoretical
   * challenge is never asked for here: Practical does not own it.
   */
  private readonly practicalChallenge = inject(HttpGenericService).resource<
    Record<string, unknown>
  >(() => {
    const id = this.activeChallengeId();
    if (!id || !this.isPractical()) return undefined;
    return {
      url: challengeEndpoint(id),
      context: skipErrorToast(),
    };
  });
  readonly aiCohortId = computed(() => {
    const fromUrl = this.authoringContext().courseCohortId ?? null;
    if (fromUrl) return fromUrl;
    const own = this.practicalChallenge.hasValue() ? this.practicalChallenge.value() : undefined;
    const id = own?.['courseCohortId'] ?? own?.['course_cohort_id'];
    return typeof id === 'string' && id ? id : null;
  });
  /** Fresh read of the origin cohort on every visit: used for breadcrumbs and AI permission. */
  readonly aiCohortResource = inject(HttpGenericService).resource<CourseCohortDetail>(() => {
    const id = this.aiCohortId();
    if (!id) return undefined;
    return {
      url: `/course/course-cohorts/${encodeURIComponent(id)}`,
      context: skipErrorToast(),
    };
  });
  readonly aiPermission = computed<CourseAiPermission>(() => {
    const requestedId = this.aiCohortId();
    const loading = this.aiCohortResource.isLoading();
    const error = this.aiCohortResource.error();
    const value =
      error != null || !this.aiCohortResource.hasValue()
        ? undefined
        : this.aiCohortResource.value();
    return courseAiPermission(requestedId, { loading, error, value });
  });

  /** What the roadmap node said about AI; absent when the page was not opened from a node. */
  readonly nodeUsesAi = computed(() => this.authoringContext().usesAi);
  /**
   * AI is not shown at all when the node was not configured with it, the course has none, or the
   * challenge is theoretical.
   */
  readonly aiHidden = computed(
    () =>
      this.nodeUsesAi() === false ||
      ['none', 'denied'].includes(this.aiPermission()) ||
      this.type() === 'THEORETICAL',
  );

  readonly aiEvaluator = this.form.aiEvaluator;

  private readonly gradingPlanEnabled = inject(GRADING_PLAN_ENABLED);
  /** The saved plan of a practical challenge: its AI criteria say whether the Evaluator is in use. */
  private readonly savedPlan = inject(GradingPlanService).state(() =>
    this.gradingPlanEnabled && this.isPractical() ? this.activeChallengeId() : undefined,
  );
  private readonly evaluatorSeededFor = signal<string | undefined>(undefined);
  private readonly evaluatorPlanUnknown = computed(
    () =>
      this.gradingPlanEnabled &&
      this.isPractical() &&
      this.evaluatorSeededFor() !== this.activeChallengeId(),
  );
  readonly evaluatorAvailable = computed(
    () => this.form.evaluatorAvailable() && !this.evaluatorPlanUnknown(),
  );
  readonly evaluatorReason = computed(() => {
    const reason = this.form.evaluatorReason();
    if (reason || !this.evaluatorPlanUnknown()) return reason;
    return this.savedPlan.error()
      ? 'challengeCreate.rules.aiEvaluatorReason.planUnavailable'
      : 'challengeCreate.rules.aiEvaluatorReason.planLoading';
  });

  retryAiPermission(): void {
    this.aiCohortResource.reload();
  }

  readonly resolvedChallenge = computed(() => {
    const version = this.latestVersion();
    const id = this.activeChallengeId();
    const catalog = this.catalogResource.value();
    const currentCatalog = catalog?.id === id ? catalog : undefined;
    const navigationChallenge = this.navigationChallenge();
    const apiVersionReady =
      !!version &&
      !!currentCatalog &&
      !this.catalogResource.isLoading() &&
      !this.versionsResource.isLoading();
    const apiResourcesSettled =
      !this.catalogResource.isLoading() && !this.versionsResource.isLoading();
    const source = apiVersionReady
      ? version
      : apiResourcesSettled
        ? navigationChallenge
        : undefined;
    if (!id || !source || (!apiVersionReady && !apiResourcesSettled)) return undefined;
    return {
      title: source.title,
      description: source.description ?? '',
      type: currentCatalog?.type ?? navigationChallenge?.type ?? 'PRACTICAL',
      difficulty: source.difficulty,
      retries: source.retries,
      approvalThreshold: source.approvalThreshold,
      settings: resolveChallengeSettings(source.settings),
    };
  });
  private readonly loadedChallengeId = signal<string | null>(null);

  /** Challenge values, shown by the cards (every field disabled). */
  readonly title = this.form.title;
  readonly description = this.form.description;
  readonly type = this.form.type;
  readonly difficulty = this.form.difficulty;
  readonly retries = this.form.retries;
  readonly approvalThreshold = this.form.approvalThreshold;
  readonly settings = this.form.settings;

  readonly pageHeadingKey = computed(
    () => `challengeCreate.ui.page.heading.view.${this.type().toLowerCase()}`,
  );

  reloadChallenge(): void {
    this.resourceRetries.retryAll();
  }

  constructor() {
    // The way back is the course the challenge belongs to: the entry link's own return URL when it
    // carried one, else the course home. Until the course answers (or when the challenge has none)
    // the route's "Desafíos" crumb stays.
    inject(BreadcrumbService).bindParentCrumb(() => {
      const context = this.authoringContext();
      if (context.origin !== 'course') return null;
      const courseId = this.courseCohortId();
      if (!courseId) return null;
      const course = this.aiCohortResource.hasValue() ? this.aiCohortResource.value() : undefined;
      const returnPath = context.returnUrl ?? `/courses/${courseId}/general`;
      if (course?.id === courseId) {
        return [
          {
            label: this.i18n.t('navbar.items.courses'),
            path: '/courses',
          },
          {
            label: cohortDisplayName(course),
            path: returnPath,
          },
        ];
      }
      if (this.aiCohortResource.error()) {
        return [
          {
            label: this.i18n.t('navbar.items.courses'),
            path: '/courses',
          },
          {
            label: this.i18n.t('challengeForm.courseCrumb'),
            path: returnPath,
          },
        ];
      }
      return null;
    });

    effect(() => {
      const id = this.activeChallengeId();
      const challenge = this.resolvedChallenge();
      if (!id) {
        this.isFormInitialized.set(true);
        this.loadedChallengeId.set(null);
        return;
      }
      if (this.loadedChallengeId() !== id) this.isFormInitialized.set(false);
      if (!challenge || this.loadedChallengeId() === id) return;

      this.title.set(challenge.title);
      this.description.set(challenge.description);
      this.type.set(challenge.type);
      this.difficulty.set(challenge.difficulty);
      this.retries.set(String(challenge.retries));
      this.approvalThreshold.set(String(challenge.approvalThreshold));
      this.form.loadSettings(challenge.settings);
      this.loadedChallengeId.set(id);
      this.isFormInitialized.set(true);
    });

    // The Evaluator starts from the saved plan, once: AI criteria already there mean it is on.
    effect(() => {
      const id = this.activeChallengeId();
      if (!id || this.evaluatorSeededFor() === id || !this.savedPlan.hasValue()) return;
      const plan = this.savedPlan.value();
      const version = plan?.candidate ?? plan?.active;
      const usesAi = version?.document.items.some(item => item.source === 'NON_DETERMINISTIC');
      untracked(() => this.aiEvaluator.set(!!usesAi));
      this.evaluatorSeededFor.set(id);
    });

    // The kind of the challenge comes from the service that owns it: the Evaluator only applies
    // to workspace challenges, never to an inline one.
    effect(() => {
      if (!this.practicalChallenge.hasValue()) return;
      const kind = this.practicalChallenge.value()?.['type'];
      if (typeof kind === 'string' && kind) untracked(() => this.practicalType.set(kind));
    });
  }

  /**
   * Leaves for the course section that opened the page, or for the course itself when the entry
   * carried no safe return path.
   */
  goBack(): void {
    const { returnUrl, courseCohortId } = this.authoringContext();
    void this.router.navigateByUrl(
      returnUrl ??
        (courseCohortId ? `/courses/${encodeURIComponent(courseCohortId)}/general` : '/courses'),
    );
  }
}
