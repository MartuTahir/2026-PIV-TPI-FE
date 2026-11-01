import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map, Subscription } from 'rxjs';
import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
} from '@2026-p4-fe/ui';
import { errorBody, errorCode, errorStatus } from '../../../../../core/http';
import { httpStatusOf, ProblemFieldError } from '../../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { BreadcrumbService } from '../../../../../core/layout/breadcrumb/breadcrumb.service';
import { PageComponent } from '../../../../../core/layout/page/page.component';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { CohortContextFacade } from '../../../../courses/data-access/cohort-context.facade';
import {
  IntegrityContactHistoryState,
  IntegrityContactResponse,
} from '../../data-access/integrity-contact.models';
import { IntegrityContactService } from '../../data-access/integrity-contact.service';
import {
  IntegrityReviewEvent,
  IntegrityReviewQuestion,
} from '../../data-access/integrity-review.models';
import {
  IntegrityResolutionAction,
  IntegrityResolutionRequest,
  isResolvable,
} from '../../data-access/integrity-resolution.models';
import { IntegrityResolutionService } from '../../data-access/integrity-resolution.service';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { IntegrityContactFormComponent } from '../../ui/integrity-contact-form/integrity-contact-form.component';
import { IntegrityFlagActionsComponent } from '../../ui/integrity-flag-actions/integrity-flag-actions.component';
import { IntegritySnapshotPlayerComponent } from '../../ui/integrity-snapshot-player.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/** HTTP status the back answers when the alert is already dismissed or confirmed (HU117). */
const RESOLVED_CODE = 'THEORY_INTEGRITY_FLAG_RESOLVED';

/** What the contact form of one alert shows: the request in flight, its failure and its last acknowledgement. */
interface FlagContactState {
  readonly sending: boolean;
  readonly errorKey: string | null;
  readonly lastResult: IntegrityContactResponse | null;
}

const IDLE_CONTACT: FlagContactState = { sending: false, errorKey: null, lastResult: null };
const NO_HISTORY: IntegrityContactHistoryState = { status: 'idle', items: [], hasSnapshot: false };

@Component({
  selector: 'app-integrity-review-detail-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    IntegrityContactFormComponent,
    IntegrityFlagActionsComponent,
    IntegritySnapshotPlayerComponent,
    PageComponent,
    TheoryNavComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page
      focusTitle
      [title]="pageTitle()"
      [backLink]="backLink()"
      [backQueryParams]="backQuery()"
      [backLabel]="'integrity.title' | t"
    >
      <section class="detail-page" [attr.aria-busy]="detail.isLoading()">
        @if (!cohortId()) {
          <app-theory-nav />
        }
        <generic-button
          variant="secondary"
          size="sm"
          [disabled]="detail.isLoading()"
          (click)="detail.reload()"
        >
          {{ (detail.isLoading() ? 'integrity.refreshingState' : 'integrity.refreshState') | t }}
        </generic-button>
        @if (detail.isLoading() && !detail.value()) {
          <generic-spinner [label]="'integrity.loading' | t" />
        } @else if (detail.error()) {
          <generic-empty-state
            [title]="'integrity.errorTitle' | t"
            [description]="'integrity.detailErrorDescription' | t"
          >
            <generic-button variant="ghost" (click)="detail.reload()">
              {{ 'integrity.retry' | t }}
            </generic-button>
          </generic-empty-state>
        } @else if (detail.value(); as attempt) {
          <header>
            <p>
              {{ challengeTitle(attempt.challengeId) }} ·
              <time [attr.datetime]="attempt.submittedAt">
                {{ formatDate(attempt.submittedAt) }}
              </time>
            </p>
            <p class="student-name">
              <strong>{{ 'integrity.studentNameLabel' | t }}</strong>
              {{ studentDisplayName(attempt.studentName) }}
            </p>
          </header>
          <ol class="questions">
            @for (question of orderedQuestions(); track question.itemVersionId) {
              <li>
                <generic-card padding="md">
                  <article>
                    <header class="question-head">
                      <h3>{{ 'integrity.question' | t: { order: question.order } }}</h3>
                      @if (question.flags.length) {
                        <generic-badge tone="gold" appearance="soft">
                          {{ 'integrity.suspicious' | t }} ·
                          {{ flagCountLabel(question.flags.length) }}
                        </generic-badge>
                      }
                    </header>
                    <p class="statement">{{ question.statement }}</p>
                    @for (flag of question.flags; track flag.flagId) {
                      <section class="flag" [attr.aria-label]="flagLabel(flag.code)">
                        <generic-badge tone="gold" appearance="outline">
                          {{ flagLabel(flag.code) }}
                        </generic-badge>
                        @if (
                          canResolve() &&
                          isResolvable(flag.status) &&
                          contactStateOf(flag.flagId).errorKey !== 'integrityContactUi.resolved'
                        ) {
                          <app-integrity-flag-actions
                            [flag]="flag"
                            [busy]="stateOf(flag.flagId).busy"
                            [errorKey]="stateOf(flag.flagId).errorKey"
                            (resolveRequested)="resolve(flag.flagId, $event)"
                          />
                        }
                        <app-integrity-contact-form
                          class="contact-form"
                          [flag]="flag"
                          [canContact]="canResolve()"
                          [sending]="contactStateOf(flag.flagId).sending"
                          [errorKey]="contactStateOf(flag.flagId).errorKey"
                          [lastResult]="contactStateOf(flag.flagId).lastResult"
                          [history]="historyOf(flag.flagId).items"
                          [historyStatus]="historyOf(flag.flagId).status"
                          [historyHasSnapshot]="historyOf(flag.flagId).hasSnapshot"
                          (historyRefreshRequested)="loadHistory(flag.flagId)"
                          (contactRequested)="contact(flag.flagId, $event)"
                        />
                      </section>
                    }
                    @if (question.events.length) {
                      <section aria-labelledby="events-{{ question.itemVersionId }}">
                        <h4 id="events-{{ question.itemVersionId }}">
                          {{ 'integrity.timeline' | t }}
                        </h4>
                        <ol class="events">
                          @for (event of question.events; track event.seq) {
                            <li>
                              <time [attr.datetime]="event.clientTs">
                                {{ formatTime(event.clientTs) }}
                              </time>
                              <span>{{ eventDescription(event, question) }}</span>
                            </li>
                          }
                        </ol>
                      </section>
                    }
                    @if (question.snapshots.length) {
                      <section class="playback" aria-label="{{ 'integrity.player.label' | t }}">
                        <h4>{{ 'integrity.player.title' | t }}</h4>
                        <app-integrity-snapshot-player
                          [snapshots]="question.snapshots"
                          [events]="question.events"
                        />
                      </section>
                    } @else if (attempt.snapshotsPurgedAt) {
                      <p class="playback snapshots-purged" role="status">
                        {{
                          'integrity.player.purged'
                            | t: { date: formatDate(attempt.snapshotsPurgedAt) }
                        }}
                      </p>
                    }
                  </article>
                </generic-card>
              </li>
            }
          </ol>
        }
      </section>
    </app-page>
  `,
  styles: [
    `
      .detail-page {
        display: grid;
        gap: var(--space-4);
      }
      .questions,
      .events {
        display: grid;
        gap: var(--space-3);
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .question-head,
      .flag,
      .events li {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        flex-wrap: wrap;
      }
      h3,
      h4 {
        margin-block: 0 var(--space-2);
      }
      .statement {
        white-space: pre-wrap;
      }
      .student-name {
        font-weight: 600;
      }
      .flag {
        margin-block: var(--space-2);
      }
      .events li {
        align-items: baseline;
      }
      .events time {
        color: var(--tpi-text-secondary);
      }
      .playback {
        margin-top: var(--space-4);
      }
      .contact-form {
        display: block;
        width: 100%;
      }
    `,
  ],
})
export class IntegrityReviewDetailPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private contextEpoch = 0;
  private historySequence = 0;
  private readonly historyRequests = new Map<string, Subscription>();
  private readonly historyRequestIds = new Map<string, number>();
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly evaluationId = toSignal(
    this.route.paramMap.pipe(map(params => params.get('evaluationId') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('evaluationId') ?? '' },
  );
  /** The course the review was opened from (`?cohortId=`): inside it, the way back is to the review of that course. */
  protected readonly cohortId = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('cohortId') ?? '')),
    { initialValue: this.route.snapshot.queryParamMap.get('cohortId') ?? '' },
  );
  /** The challenge the review of the course was filtered by when it was opened (`?challengeId=`). */
  private readonly challengeFilter = toSignal(
    this.route.queryParamMap.pipe(map(params => params.get('challengeId') ?? '')),
    { initialValue: this.route.snapshot.queryParamMap.get('challengeId') ?? '' },
  );
  /** Back to the review of the course, with the course and the filter it was opened with. */
  protected readonly backLink = computed(() =>
    this.cohortId() ? ['/challenges/theoretical/integrity'] : undefined,
  );
  protected readonly backQuery = computed(() => {
    const challengeId = this.challengeFilter();
    return { cohortId: this.cohortId(), ...(challengeId ? { challengeId } : {}) };
  });
  private readonly contacts = inject(IntegrityContactService);
  protected readonly review = inject(IntegrityReviewService);
  protected readonly detail = this.review.detail(this.evaluationId);
  private readonly resolutions = inject(IntegrityResolutionService);
  private readonly permissions = inject(PermissionsService);
  private readonly cohortContext = inject(CohortContextFacade);
  /** Read-only readers (GESTOR, ADMIN, read-only professors) see the detail and the history, not the actions. */
  protected readonly canResolve = computed(() => {
    if (!this.permissions.can('resolveTheoreticalIntegrity')) return false;
    // Writing is the professor's of the course with write access, in the course of the link: the context
    // singleton may hold another one.
    const cohortId = this.cohortId();
    // Without a course in the link the context singleton says nothing about this alert: the back decides.
    if (!cohortId) return true;
    return this.cohortContext.cohort()?.id === cohortId && this.cohortContext.canWrite();
  });
  /** The review, or undefined while loading or failed: `value()` throws when the resource is in error. */
  private readonly loaded = computed(() =>
    this.detail.hasValue() ? this.detail.value() : undefined,
  );
  protected readonly pageTitle = computed(() => {
    const attempt = this.loaded();
    return attempt
      ? this.i18n.t('integrity.detailTitle', { attempt: attempt.attemptLabel })
      : this.i18n.t('integrity.title');
  });
  protected readonly orderedQuestions = computed(() =>
    [...(this.loaded()?.questions ?? [])].sort((a, b) => a.order - b.order),
  );
  /** The state of each alert's decision, by `flagId`: whether it is on its way and why it failed. */
  private readonly resolutionByFlag = signal<Readonly<Record<string, FlagResolutionState>>>({});
  protected readonly isResolvable = isResolvable;

  /**
   * The state of one alert's decision. An alert nobody has resolved yet has no entry.
   * @param flagId the alert
   * @returns whether a call for it is in flight and the message key of its last failure
   */
  protected stateOf(flagId: string): FlagResolutionState {
    return this.resolutionByFlag()[flagId] ?? IDLE;
  }

  /**
   * Sends the professor's decision about one alert (HU116). A success reloads the review, so the alert
   * leaves the actions; a failure keeps the page and shows its message on that alert.
   * @param flagId the alert to resolve
   * @param decision the decision and, to annul, its reason
   */
  protected resolve(
    flagId: string,
    decision: { action: IntegrityResolutionAction; reason: string | null },
  ): void {
    if (!this.canResolve()) return;
    const evaluationId = this.evaluationId();
    const epoch = this.contextEpoch;
    const request: IntegrityResolutionRequest =
      decision.reason === null
        ? { action: decision.action }
        : { action: decision.action, reason: decision.reason };
    this.setState(flagId, { busy: true, errorKey: null });
    this.resolutions
      .resolve(evaluationId, flagId, request)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (evaluationId !== this.evaluationId() || epoch !== this.contextEpoch) return;
          this.setState(flagId, IDLE);
          this.detail.reload();
        },
        error: (error: unknown) => {
          if (evaluationId !== this.evaluationId() || epoch !== this.contextEpoch) return;
          this.setState(flagId, { busy: false, errorKey: resolutionErrorKey(error) });
          if (httpStatusOf(error) === 0) this.detail.reload();
        },
      });
  }

  private setState(flagId: string, state: FlagResolutionState): void {
    this.resolutionByFlag.update(current => ({ ...current, [flagId]: state }));
  }

  /** Contact state per alert, so each form keeps its own request, failure and acknowledgement. */
  private readonly contactStates = signal<Readonly<Record<string, FlagContactState>>>({});
  /** The contact history of each alert, read from the back (HU117). */
  private readonly historyStates = signal<Readonly<Record<string, IntegrityContactHistoryState>>>(
    {},
  );
  /** The alerts whose history is displayed, as one string: the history is read again only when that set changes. */
  private readonly contactableFlagIds = computed(() =>
    (this.loaded()?.evaluationId === this.evaluationId() ? (this.loaded()?.questions ?? []) : [])
      .flatMap(question => question.flags)
      .map(flag => flag.flagId)
      .join(','),
  );

  constructor() {
    effect(() => {
      const cohortId = this.cohortId();
      // The titles of the course's quizzes (a co-teacher's too) are read for the course of the link.
      untracked(() => this.review.cohortId.set(cohortId));
      if (cohortId) untracked(() => this.cohortContext.loadCohort(cohortId));
    });
    // Inside a course the crumb above the page is that course's review, with the filter it was opened with.
    inject(BreadcrumbService).bindParentCrumb(() => {
      const cohortId = this.cohortId();
      if (!cohortId) return null;
      const query = new URLSearchParams({ cohortId });
      const challengeId = this.challengeFilter();
      if (challengeId) query.set('challengeId', challengeId);
      return {
        label: this.i18n.t('integrity.title'),
        path: `/challenges/theoretical/integrity?${query.toString()}`,
      };
    });
    effect(() => {
      this.evaluationId();
      untracked(() => {
        this.contextEpoch++;
        this.historyRequests.forEach(request => request.unsubscribe());
        this.historyRequests.clear();
        this.historyRequestIds.clear();
        this.historyStates.set({});
        this.contactStates.set({});
        this.resolutionByFlag.set({});
      });
    });
    effect(() => {
      this.evaluationId();
      const ids = this.contactableFlagIds();
      if (!ids) return;
      untracked(() => ids.split(',').forEach(flagId => this.loadHistory(flagId)));
    });
  }
  protected contactStateOf(flagId: string): FlagContactState {
    return this.contactStates()[flagId] ?? IDLE_CONTACT;
  }
  protected historyOf(flagId: string): IntegrityContactHistoryState {
    return this.historyStates()[flagId] ?? NO_HISTORY;
  }
  /** Refreshes one snapshot; a failure keeps older data visibly pending, never an empty success. */
  protected loadHistory(flagId: string): void {
    const evaluationId = this.evaluationId();
    const epoch = this.contextEpoch;
    const requestId = ++this.historySequence;
    this.historyRequests.get(flagId)?.unsubscribe();
    this.historyRequestIds.set(flagId, requestId);
    const previous = this.historyOf(flagId);
    this.historyStates.update(states => ({
      ...states,
      [flagId]: { ...previous, status: 'loading' },
    }));
    const current = (): boolean =>
      evaluationId === this.evaluationId() &&
      epoch === this.contextEpoch &&
      this.historyRequestIds.get(flagId) === requestId;
    const request = this.contacts
      .contacts(evaluationId, flagId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: items => {
          if (!current()) return;
          this.historyStates.update(states => ({
            ...states,
            [flagId]: { status: 'loaded', items, hasSnapshot: true },
          }));
        },
        error: () => {
          if (!current()) return;
          this.historyStates.update(states => ({
            ...states,
            [flagId]: { ...previous, status: 'error' },
          }));
        },
      });
    this.historyRequests.set(flagId, request);
  }
  /** Sends the professor's message to the student behind one alert, then reloads the detail so its state is the back's. */
  protected contact(flagId: string, message: string): void {
    if (!this.canResolve() || this.contactStateOf(flagId).sending) return;
    this.setContactState(flagId, { sending: true, errorKey: null, lastResult: null });
    const evaluationId = this.evaluationId();
    const epoch = this.contextEpoch;
    this.contacts
      .contact(evaluationId, flagId, message)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: response => {
          if (evaluationId !== this.evaluationId() || epoch !== this.contextEpoch) return;
          this.setContactState(flagId, { sending: false, errorKey: null, lastResult: response });
          this.detail.reload();
          this.loadHistory(flagId);
        },
        error: (error: unknown) => {
          if (evaluationId !== this.evaluationId() || epoch !== this.contextEpoch) return;
          this.setContactState(flagId, {
            sending: false,
            errorKey: this.contactErrorKey(error),
            lastResult: null,
          });
          if (integrityContactErrorKey(error) === 'integrityContactUi.uncertain')
            this.loadHistory(flagId);
        },
      });
  }
  private contactErrorKey(error: unknown): string {
    return integrityContactErrorKey(error);
  }
  private setContactState(flagId: string, state: FlagContactState): void {
    this.contactStates.update(states => ({ ...states, [flagId]: state }));
  }
  protected formatDate(value: string): string {
    return new Date(value).toLocaleString(this.i18n.locale());
  }
  protected studentDisplayName(value: string | null): string {
    const name = value?.trim();
    return name && name.length > 0 ? name : this.i18n.t('integrity.studentUnavailable');
  }
  protected formatTime(value: string): string {
    return new Date(value).toLocaleTimeString(this.i18n.locale(), {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  protected challengeTitle(challengeId: string | null): string {
    return this.review.titleOf(challengeId) ?? this.i18n.t('integrity.untitledChallenge');
  }
  protected flagCountLabel(count: number): string {
    return this.i18n.t(`integrity.flagCount.${count === 1 ? 'one' : 'many'}`, { count });
  }
  protected flagLabel(code: string): string {
    return this.i18n.t(`integrity.codes.${code}`);
  }
  protected eventDescription(
    event: IntegrityReviewEvent,
    question: IntegrityReviewQuestion,
  ): string {
    const length = Number(event.data['length'] ?? 0);
    if (event.type === 'VISIBILITY_HIDDEN' || event.type === 'WINDOW_BLUR') {
      const resume = question.events.find(
        next =>
          next.seq > event.seq &&
          (next.type === 'VISIBILITY_VISIBLE' || next.type === 'WINDOW_FOCUS'),
      );
      const seconds = resume
        ? Math.max(0, Math.round((Date.parse(resume.clientTs) - Date.parse(event.clientTs)) / 1000))
        : 0;
      return this.i18n.t('integrity.events.leftTab', { seconds });
    }
    if (event.type === 'PASTE')
      return this.i18n.t(
        event.data['internal'] === true
          ? 'integrity.events.internalPaste'
          : 'integrity.events.paste',
        { count: length },
      );
    if (event.type === 'COPY')
      return this.i18n.t(
        event.data['fromStatement'] === true
          ? 'integrity.events.copyStatement'
          : 'integrity.events.copyText',
        { count: length },
      );
    if (event.type === 'INPUT_DELTA')
      return this.i18n.t('integrity.events.input', {
        count: Math.max(
          0,
          Number(event.data['inserted'] ?? 0) - Number(event.data['keystrokes'] ?? 0),
        ),
      });
    return this.i18n.t(`integrity.events.${event.type}`);
  }
}

/** What the page knows about one alert's decision while it is being sent. */
interface FlagResolutionState {
  /** A call for this alert is on its way. */
  readonly busy: boolean;
  /** The i18n key of the message for the last failed call, or `null`. */
  readonly errorKey: string | null;
}

const IDLE: FlagResolutionState = { busy: false, errorKey: null };

/** HTTP status to message key under `integrityResolution.errors` (HU116). */
const RESOLUTION_ERRORS: Readonly<Record<number, string>> = {
  400: 'integrityResolution.errors.invalid',
  403: 'integrityResolution.errors.forbidden',
  404: 'integrityResolution.errors.notFound',
  409: 'integrityResolution.errors.conflict',
};

/**
 * Turns a failed decision into the message the professor reads.
 * @param error what HttpClient raised
 * @returns the i18n key; the generic one when the status is not one the screen explains
 */
export function resolutionErrorKey(error: unknown): string {
  if (errorCode(error) === RESOLVED_CODE) return 'errors.byCode.THEORY_INTEGRITY_FLAG_RESOLVED';
  if (httpStatusOf(error) === 0) return 'integrityResolution.errors.generic';
  if (errorStatus(error) === 400 && !hasIntegrityField(error, 'reason')) {
    return 'integrityResolution.errors.operationFailed';
  }
  return RESOLUTION_ERRORS[errorStatus(error)] ?? 'integrityResolution.errors.operationFailed';
}

/** Contact refusals are interpreted identically before and after the auth interceptor. */
export function integrityContactErrorKey(error: unknown): string {
  if (httpStatusOf(error) === null) return 'integrityContactUi.operationFailed';
  if (errorCode(error) === RESOLVED_CODE) return 'integrityContactUi.resolved';
  if (
    errorStatus(error) === 400 &&
    hasIntegrityField(error, 'message', [
      'integrity.message.required',
      'integrity.message.too_long',
    ])
  )
    return 'integrityContactUi.invalid';
  return (
    (
      {
        0: 'integrityContactUi.uncertain',
        403: 'integrityContactUi.forbidden',
        404: 'integrityContactUi.notAvailable',
        409: 'integrityContactUi.conflict',
      } as Readonly<Record<number, string>>
    )[errorStatus(error)] ?? 'integrityContactUi.operationFailed'
  );
}

/** A structured field is evidence of validation; a word in a free sentence is not. */
function hasIntegrityField(error: unknown, field: string, rules?: readonly string[]): boolean {
  const errors = errorBody(error)?.['errors'];
  return (
    Array.isArray(errors) &&
    (errors as readonly Partial<ProblemFieldError>[]).some(entry => {
      const rule = entry?.params?.['rule'];
      return (
        entry?.field === field && (!rules || (typeof rule === 'string' && rules.includes(rule)))
      );
    })
  );
}
