import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { EMPTY, Observable, map, switchMap, tap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericTitle,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericSpinner,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';

import { CoursesService } from '../../../courses/data-access/courses.service';
import { ChallengesService } from '../../data-access/challenges.service';
import { DesafioPublishService } from '../../data-access/desafio-publish.service';
import {
  ChallengeDifficulty,
  ChallengeStatus,
  UpdateChallengeRequest,
} from '../../types/challenge-response';
import {
  ChallengeSettings,
  CHALLENGE_SETTINGS_DEFAULTS,
  resolveChallengeSettings,
} from '../../types/challenge-settings';
import { PublishDesafioRequest, PublishDesafioResponse } from '../../types/desafio-publish.model';
import {
  ChallengePublishMessageComponent,
  ChallengePublishMessagePayload,
} from '../../ui/challenge-publish-message/challenge-publish-message.component';
import { ChallengeFormTabsComponent } from '../../ui/challenge-form-tabs/challenge-form-tabs.component';
import { ChallengeSettingsFormComponent } from '../../ui/challenge-settings-form/challenge-settings-form.component';
import {
  CHALLENGE_FORM_SECTIONS,
  isChallengeFormPanel,
  isChallengeSettingsSection,
} from '../../types/challenge-form-sections';
import { challengeErrorMessage } from '../../data-access/challenge-error-message';

/**
 * Challenge detail and edition page.
 * Loads the current challenge definition and sends PUT /api/engine-challenge/challenges/{id} with baseVersion.
 */
@Component({
  selector: 'app-challenge-detail-page',
  standalone: true,
  imports: [
    ChallengeFormTabsComponent,
    ChallengePublishMessageComponent,
    ChallengeSettingsFormComponent,
    GenericBadge,
    GenericButton,
    GenericTitle,
    TPipe,
    GenericCallout,
    GenericEmptyState,
    GenericInput,
    GenericSelect,
    GenericSpinner,
    GenericSwitch,
    GenericTextarea,
  ],
  templateUrl: './challenge-detail-page.component.html',
  styleUrls: ['./challenge-detail-page.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChallengeDetailPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(ChallengesService);
  private readonly router = inject(Router);
  private readonly coursesService = inject(CoursesService);
  private readonly desafioPublishService = inject(DesafioPublishService);
  private readonly auth = inject(AuthService);
  private readonly settingsForm = viewChild(ChallengeSettingsFormComponent);

  /** Route input parameter binding */
  readonly challengeId = input<string>();
  /** `?tab=` opens the form directly on the requested panel, e.g. when publishing from the catalog. */
  readonly tab = input<string>();

  /** Background resources */
  readonly catalogResource = this.service.getChallengeResource(() => this.challengeId());
  readonly versionsResource = this.service.getChallengeVersionsResource(() => this.challengeId());

  /** Form field signals */
  readonly title = signal<string>('');
  readonly description = signal<string>('');
  readonly difficulty = signal<ChallengeDifficulty>('MEDIUM');
  readonly mandatory = signal<boolean>(true);
  readonly retries = signal<string>('2');
  readonly approvalThreshold = signal<string>('70');
  readonly baseVersion = signal<number>(1);
  /** Engine due date (HU33), as the local value a datetime-local input handles. */
  readonly deadline = signal<string>('');
  /** Configurable behavior of the loaded version (G09-HU37). */
  readonly settings = signal<ChallengeSettings>({ ...CHALLENGE_SETTINGS_DEFAULTS });

  /** Form status and UX signals */
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly isFormInitialized = signal<boolean>(false);
  readonly hasSubmitted = signal<boolean>(false);

  /** Active panel of the form shell; the settings time and scoring groups are their own panels. */
  readonly activeTab = signal<string>(CHALLENGE_FORM_SECTIONS[0].id);
  readonly settingsTab = computed(() => isChallengeSettingsSection(this.activeTab()));

  setTab(id: string): void {
    if (!this.isSubmitting()) this.activeTab.set(id);
  }

  /** Difficulty dropdown options */
  readonly difficultyOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return ['BASIC', 'MEDIUM', 'ADVANCED'].map(value => ({
      value,
      label: this.i18n.t('teacherCatalog.difficulties.' + value),
    }));
  });

  /** Resolves the initial challenge data from available resources */
  readonly resolvedChallenge = computed<
    | {
        title: string;
        description: string;
        difficulty: ChallengeDifficulty;
        mandatory: boolean;
        retries: number;
        approvalThreshold: number;
        settings: ChallengeSettings;
        deadline: string | null;
        currentVersion: number;
        /** Lifecycle from the identity lookup; the version history does not carry it. */
        status?: ChallengeStatus;
      }
    | undefined
  >(() => {
    const latestVersion = this.versionsResource.error()
      ? undefined
      : this.versionsResource.value()?.[0];
    if (!latestVersion) {
      return undefined;
    }
    const catalog = this.catalogResource.error() ? undefined : this.catalogResource.value();
    return {
      title: latestVersion.title,
      description: latestVersion.description ?? '',
      difficulty: latestVersion.difficulty,
      mandatory: latestVersion.mandatory,
      retries: latestVersion.retries,
      approvalThreshold: latestVersion.approvalThreshold,
      settings: resolveChallengeSettings(latestVersion.settings),
      deadline: latestVersion.dueDate ?? null,
      currentVersion: catalog?.currentVersion ?? latestVersion.versionNumber,
      status: catalog?.status,
    };
  });

  /* Challenge publication (HU2/5, Tema 11). */

  /** Cohorts owned by the authenticated docente, fed into the cohort select. */
  private readonly myCohortsResource = this.coursesService.getMyCohortsResource();

  /** Options for the cohort ("comisión") `GenericSelect`. */
  readonly cohortOptions = computed<GenericSelectOption[]>(() =>
    (this.myCohortsResource.value()?.content ?? []).map(cohort => ({
      value: cohort.id,
      label: cohort.courseBaseName,
    })),
  );

  readonly selectedCohortId = signal('');
  readonly dueDate = signal('');
  readonly stagedMessage = signal<ChallengePublishMessagePayload | null>(null);

  readonly publishing = signal(false);
  readonly publishError = signal<string | null>(null);
  readonly notifyError = signal<string | null>(null);
  readonly publishSuccessMessage = signal<string | null>(null);

  /**
   * Payload kept when the status flip succeeded but the notification failed, so
   * the retry re-notifies instead of publishing an already published challenge.
   */
  readonly pendingNotification = signal<{ id: string; request: PublishDesafioRequest } | null>(
    null,
  );

  /** Only shown for a still-unpublished challenge, or while a failed notification awaits retry. */
  readonly showPublishSection = computed(
    () => this.resolvedChallenge()?.status === 'DRAFT' || this.pendingNotification() !== null,
  );

  readonly canPublish = computed(
    () => !!this.selectedCohortId() && !!this.dueDate() && !this.publishing(),
  );

  /** A retry needs no inputs: it reuses the payload of the challenge it already published. */
  readonly canTriggerPublish = computed(
    () => this.pendingNotification() !== null || this.canPublish(),
  );

  readonly publishButtonLabelKey = computed(() => {
    if (this.publishing()) {
      return 'challengeForm.publishing';
    }
    return this.pendingNotification()
      ? 'challengeForm.retryNotification'
      : 'challengeForm.publishTitle';
  });

  /**
   * Publishes the challenge: pages through the chosen cohort's validated,
   * active enrollments to build the student list, flips the challenge's status
   * to `PUBLISHED`, and only then fires the notification with whatever message
   * was staged (or the backend's own fallback). Publishing first keeps a
   * notification failure from leaving a draft challenge behind.
   */
  onPublishChallenge(): void {
    const pending = this.pendingNotification();
    if (pending) {
      this.runPublish(this.notifyStudents(pending.id, pending.request));
      return;
    }
    if (!this.canPublish()) {
      return;
    }
    const challenge = this.resolvedChallenge();
    const id = this.challengeId();
    const currentUser = this.auth.currentUser();
    if (!challenge || !id || !currentUser) {
      this.publishError.set(this.i18n.t('challengeForm.errors.publishContext'));
      return;
    }

    const cohortId = this.selectedCohortId();
    const dueDateIso = new Date(this.dueDate()).toISOString();
    const sanitizedText = this.stagedMessage()?.sanitizedText;

    this.runPublish(
      this.desafioPublishService.getValidatedActiveStudentIds(cohortId).pipe(
        switchMap(studentUserIds => {
          if (studentUserIds.length === 0) {
            this.publishError.set(this.i18n.t('challengeForm.errors.publishRoster'));
            return EMPTY;
          }
          const request: PublishDesafioRequest = {
            docenteId: currentUser.id,
            comisionId: cohortId,
            title: challenge.title,
            dueDate: dueDateIso,
            ...(sanitizedText ? { customNotificationText: sanitizedText } : {}),
            studentUserIds,
          };
          return this.service
            .updateChallengeStatus(id, 'PUBLISHED')
            .pipe(map(() => ({ id, request })));
        }),
        switchMap(({ id: publishedId, request }) => this.notifyStudents(publishedId, request)),
      ),
    );
  }

  /** Runs a publish flow, reporting the failure next to the step that failed. */
  private runPublish(flow: Observable<PublishDesafioResponse>): void {
    this.publishing.set(true);
    this.publishError.set(null);
    this.notifyError.set(null);
    this.publishSuccessMessage.set(null);

    flow.subscribe({
      next: publishResponse => {
        this.publishing.set(false);
        this.pendingNotification.set(null);
        this.publishSuccessMessage.set(
          this.i18n.t('challengeForm.publishSuccess', { count: publishResponse.notifiedCount }),
        );
        this.versionsResource.reload();
        this.catalogResource.reload();
      },
      error: (err: unknown) => {
        this.publishing.set(false);
        if (this.pendingNotification()) {
          this.notifyError.set(
            challengeErrorMessage(err, this.i18n.t('challengeForm.errors.publishNotify')),
          );
          return;
        }
        this.publishError.set(this.extractPublishErrorDetail(err));
      },
      complete: () => {
        this.publishing.set(false);
      },
    });
  }

  /**
   * Notifies the cohort of a challenge that is already published, keeping the
   * payload on failure so the retry does not publish the challenge twice.
   */
  private notifyStudents(
    id: string,
    request: PublishDesafioRequest,
  ): Observable<PublishDesafioResponse> {
    return this.desafioPublishService
      .publish(id, request)
      .pipe(tap({ error: () => this.pendingNotification.set({ id, request }) }));
  }

  /** Extracts a user-facing message from the interceptor's ApiError. */
  private extractPublishErrorDetail(err: unknown): string {
    return challengeErrorMessage(err, this.i18n.t('challengeForm.errors.publish'));
  }

  /** Title of the challenge as saved in the backend (does not mutate while editing in the form) */
  readonly savedChallengeTitle = signal<string>('');

  /** Display title for the header */
  readonly challengeTitle = computed<string>(() => {
    const challenge = this.resolvedChallenge();
    return challenge ? this.savedChallengeTitle() || challenge.title : '';
  });

  /** Validation computed errors */
  readonly titleError = computed<string>(() => {
    this.i18n.lang();
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.title().trim();
    if (!val) {
      return this.i18n.t('challengeForm.validation.titleRequired');
    }
    if (val.length > 100) {
      return this.i18n.t('challengeForm.validation.titleTooLong');
    }
    return '';
  });

  readonly descriptionError = computed<string>(() => {
    this.i18n.lang();
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.description().trim();
    if (val.length > 100) {
      return this.i18n.t('challengeForm.validation.descriptionTooLong');
    }
    return '';
  });

  readonly retriesError = computed<string>(() => {
    this.i18n.lang();
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.retries().trim();
    if (val === '') {
      return this.i18n.t('challengeForm.validation.retriesRequired');
    }
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0) {
      return this.i18n.t('challengeForm.validation.retriesInvalid');
    }
    return '';
  });

  /** Score scale of the form (G09-HU37): the engine rejects a threshold above it. */
  readonly maximumThreshold = computed(() => this.settings().maxScore);

  readonly approvalThresholdError = computed<string>(() => {
    this.i18n.lang();
    if (!this.hasSubmitted()) {
      return '';
    }
    const val = this.approvalThreshold().trim();
    if (val === '') {
      return this.i18n.t('challengeForm.validation.thresholdRequired');
    }
    const maximum = this.maximumThreshold();
    const num = Number(val);
    if (!Number.isInteger(num) || num < 0 || num > maximum) {
      return this.i18n.t('challengeForm.validation.thresholdInvalid', { maximum });
    }
    return '';
  });

  private readonly loadedChallengeId = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.challengeId();
      const challenge = this.resolvedChallenge();
      if (challenge && this.loadedChallengeId() !== id) {
        this.title.set(challenge.title);
        this.savedChallengeTitle.set(challenge.title);
        this.description.set(challenge.description);
        this.difficulty.set(challenge.difficulty);
        this.mandatory.set(challenge.mandatory);
        this.retries.set(String(challenge.retries));
        this.approvalThreshold.set(String(challenge.approvalThreshold));
        this.deadline.set((challenge.deadline ?? '').slice(0, 16));
        this.settings.set(challenge.settings);
        this.baseVersion.set(challenge.currentVersion || 1);
        this.loadedChallengeId.set(id ?? null);
        this.isFormInitialized.set(true);
        const requestedTab = this.tab();
        if (requestedTab && isChallengeFormPanel(requestedTab)) this.activeTab.set(requestedTab);
      }
    });
  }

  /**
   * Navigates back to the challenges catalog.
   */
  goBack(): void {
    void this.router.navigate(['/challenges']);
  }

  /**
   * Submits the updated challenge definition.
   */
  onSubmit(): void {
    if (!this.resolvedChallenge()) {
      return;
    }
    this.hasSubmitted.set(true);

    if (
      this.titleError() ||
      this.descriptionError() ||
      this.retriesError() ||
      this.approvalThresholdError() ||
      this.settingsForm()?.hasErrors()
    ) {
      afterNextRender(
        () => {
          const field = this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]');
          const section =
            field?.closest('[data-settings-section]')?.getAttribute('data-settings-section') ??
            field?.closest('[data-form-view]')?.getAttribute('data-form-view');
          if (section) this.activeTab.set(section);
          afterNextRender(() => field?.focus(), { injector: this.injector });
        },
        { injector: this.injector },
      );
      return;
    }

    const id = this.challengeId();
    if (!id) {
      this.errorMessage.set(this.i18n.t('challengeForm.errors.invalidId'));
      return;
    }

    const payload: UpdateChallengeRequest = {
      title: this.title().trim(),
      description: this.description().trim(),
      difficulty: this.difficulty(),
      mandatory: this.mandatory(),
      retries: Number(this.retries().trim()),
      approvalThreshold: Number(this.approvalThreshold().trim()),
      dueDate: this.deadline() || null,
      settings: this.settings(),
      baseVersion: this.baseVersion(),
    };

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.service.updateChallenge(id, payload).subscribe({
      next: updated => {
        this.isSubmitting.set(false);
        this.successMessage.set(this.i18n.t('challengeForm.saveSuccess'));
        this.baseVersion.set(updated.currentVersion);
        this.title.set(updated.title);
        this.savedChallengeTitle.set(updated.title);
        this.description.set(updated.description ?? '');
        this.difficulty.set(updated.difficulty);
        this.mandatory.set(updated.mandatory);
        this.retries.set(String(updated.retries));
        this.approvalThreshold.set(String(updated.approvalThreshold));
        this.deadline.set((updated.dueDate ?? '').slice(0, 16));
        this.settings.set(resolveChallengeSettings(updated.settings));
        this.hasSubmitted.set(false);
        this.versionsResource.reload();
        this.catalogResource.reload();
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          challengeErrorMessage(err, this.i18n.t('challengeForm.errors.update')),
        );
      },
    });
  }

  /** Keeps retries as a non-negative integer. */
  onRetriesInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const clean = target.value.replace(/[^0-9]/g, '');
    if (clean === '') {
      target.value = '';
      this.retries.set('');
      return;
    }
    target.value = String(parseInt(clean, 10));
    this.retries.set(target.value);
  }

  /** Keeps the threshold as an integer inside the loaded score scale. */
  onApprovalThresholdInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const clean = target.value.replace(/[^0-9]/g, '');
    if (clean === '') {
      target.value = '';
      this.approvalThreshold.set('');
      return;
    }
    const maximum = this.maximumThreshold();
    target.value = String(Math.min(parseInt(clean, 10), maximum));
    this.approvalThreshold.set(target.value);
  }
}
