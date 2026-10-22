import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericSpinner,
  GenericTitle,
} from '@2026-p4-fe/ui';
import { httpStatusOf } from '../../../../../core/interceptors/auth.interceptor';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  IntegrityContactHistoryItem,
  IntegrityContactResponse,
} from '../../data-access/integrity-contact.models';
import { IntegrityContactService } from '../../data-access/integrity-contact.service';
import {
  IntegrityFlag,
  IntegrityReviewEvent,
  IntegrityReviewQuestion,
} from '../../data-access/integrity-review.models';
import { IntegrityReviewService } from '../../data-access/integrity-review.service';
import { IntegrityContactFormComponent } from '../../ui/integrity-contact-form/integrity-contact-form.component';
import { IntegritySnapshotPlayerComponent } from '../../ui/integrity-snapshot-player.component';
import { TheoryNavComponent } from '../../ui/theory-nav/theory-nav.component';

/** HTTP status the back answers when the alert is already dismissed or confirmed (HU117). */
const RESOLVED_STATUS = 409;
/** HTTP status the back answers when the message is blank or longer than 500 characters (HU117). */
const INVALID_MESSAGE_STATUS = 400;

/** What the contact form of one alert shows: the request in flight, its failure and its last acknowledgement. */
interface FlagContactState {
  readonly sending: boolean;
  readonly errorKey: string | null;
  readonly lastResult: IntegrityContactResponse | null;
}

const IDLE_CONTACT: FlagContactState = { sending: false, errorKey: null, lastResult: null };
const NO_HISTORY: readonly IntegrityContactHistoryItem[] = [];

@Component({
  selector: 'app-integrity-review-detail-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericSpinner,
    GenericTitle,
    IntegrityContactFormComponent,
    IntegritySnapshotPlayerComponent,
    TheoryNavComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="detail-page">
      <app-theory-nav />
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
          <generic-title [level]="2">
            {{ 'integrity.detailTitle' | t: { attempt: attempt.attemptLabel } }}
          </generic-title>
          <p>
            {{ challengeTitle(attempt.challengeId) }} ·
            <time [attr.datetime]="attempt.submittedAt">{{ formatDate(attempt.submittedAt) }}</time>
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
                      @if (canContact(flag)) {
                        <app-integrity-contact-form
                          class="contact-form"
                          [flag]="flag"
                          [sending]="contactStateOf(flag.flagId).sending"
                          [errorKey]="contactStateOf(flag.flagId).errorKey"
                          [lastResult]="contactStateOf(flag.flagId).lastResult"
                          [history]="historyOf(flag.flagId)"
                          (contactRequested)="contact(flag.flagId, $event)"
                        />
                      }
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
                  }
                </article>
              </generic-card>
            </li>
          }
        </ol>
      }
    </section>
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
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(I18nPort);
  private readonly evaluationId = toSignal(
    this.route.paramMap.pipe(map(params => params.get('evaluationId') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('evaluationId') ?? '' },
  );
  private readonly contacts = inject(IntegrityContactService);
  protected readonly review = inject(IntegrityReviewService);
  protected readonly detail = this.review.detail(this.evaluationId);
  /** Contact state per alert, so each form keeps its own request, failure and acknowledgement. */
  private readonly contactStates = signal<Readonly<Record<string, FlagContactState>>>({});
  /** The contact history of each alert, read from the back (HU117). */
  private readonly historyStates = signal<
    Readonly<Record<string, readonly IntegrityContactHistoryItem[]>>
  >({});
  /** The alerts that take a contact, as one string: the history is read again only when that set changes. */
  private readonly contactableFlagIds = computed(() =>
    (this.detail.value()?.questions ?? [])
      .flatMap(question => question.flags)
      .filter(flag => this.canContact(flag))
      .map(flag => flag.flagId)
      .join(','),
  );

  constructor() {
    effect(() => {
      const ids = this.contactableFlagIds();
      if (!ids) return;
      untracked(() => ids.split(',').forEach(flagId => this.loadHistory(flagId)));
    });
  }
  protected readonly orderedQuestions = computed(() =>
    [...(this.detail.value()?.questions ?? [])].sort((a, b) => a.order - b.order),
  );
  /** The form is for alerts still open for the professor: OPEN, or CONTACTED and waiting for a decision. */
  protected canContact(flag: IntegrityFlag): boolean {
    return flag.status === 'OPEN' || flag.status === 'CONTACTED';
  }
  protected contactStateOf(flagId: string): FlagContactState {
    return this.contactStates()[flagId] ?? IDLE_CONTACT;
  }
  protected historyOf(flagId: string): readonly IntegrityContactHistoryItem[] {
    return this.historyStates()[flagId] ?? NO_HISTORY;
  }
  /** Reads the contacts the back has for one alert. A failed read leaves the history empty, without a toast. */
  private loadHistory(flagId: string): void {
    this.contacts.contacts(this.evaluationId(), flagId).subscribe({
      next: items => this.historyStates.update(states => ({ ...states, [flagId]: items })),
      error: () => undefined,
    });
  }
  /** Sends the professor's message to the student behind one alert, then reloads the detail so its state is the back's. */
  protected contact(flagId: string, message: string): void {
    if (this.contactStateOf(flagId).sending) return;
    this.setContactState(flagId, { sending: true, errorKey: null, lastResult: null });
    this.contacts.contact(this.evaluationId(), flagId, message).subscribe({
      next: response => {
        this.setContactState(flagId, { sending: false, errorKey: null, lastResult: response });
        this.detail.reload();
        this.loadHistory(flagId);
      },
      error: (error: unknown) => {
        this.setContactState(flagId, {
          sending: false,
          errorKey: this.contactErrorKey(error),
          lastResult: null,
        });
        if (httpStatusOf(error) === RESOLVED_STATUS) this.detail.reload();
      },
    });
  }
  private contactErrorKey(error: unknown): string {
    const status = httpStatusOf(error);
    if (status === RESOLVED_STATUS) return 'integrityContactUi.resolved';
    if (status === INVALID_MESSAGE_STATUS) return 'integrityContactUi.invalid';
    return 'integrityContactUi.failed';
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
    return (
      (challengeId ? this.review.challengeTitles().get(challengeId) : undefined) ??
      this.i18n.t('integrity.untitledChallenge')
    );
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
