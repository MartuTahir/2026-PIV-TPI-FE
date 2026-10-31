import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import {
  EMPTY,
  Subject,
  Observable,
  catchError,
  defer,
  expand,
  interval,
  map,
  retry,
  startWith,
  switchMap,
  throwError,
  timer,
} from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericProgress,
  GenericQrCode,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { errorStatus } from '../../../../../core/http/user-error-message';
import { TPipe } from '../../../../../core/i18n';
import { organizationSlugFromUrl } from '../../../../../core/organization/organization-slug.util';
import { TokenStoreService } from '../../../../../core/services/token-store.service';
import { AttendanceQrToken } from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { attendanceScanPath, attendanceScanSlug } from '../attendance-scan-path';

/** Wait before asking again for a token that could not be fetched. */
const RETRY_DELAY_MS = 2000;
/** Failed fetches in a row after which the projector says the code is not being renewed. */
const FAILURES_BEFORE_WARNING = 3;
/** Lowest wait before asking for the next token, so a window that reports 0 seconds cannot loop. */
const MIN_REFETCH_MS = 1000;

/** Refresh rate of the countdown bar. */
const COUNTDOWN_TICK_MS = 100;

/**
 * What goes on the classroom projector: the rotating QR, a countdown and the big counter. It
 * shows no names and no alerts on purpose, because the whole room sees it.
 */
@Component({
  selector: 'app-attendance-qr-projector',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericProgress, GenericQrCode, GenericSkeleton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="projector">
      <div class="code-box" [attr.aria-busy]="isLoading()">
        @if (renewalFailing() && isLoading()) {
          <!-- The old code has expired: say so, instead of a countdown stuck at zero. -->
          <generic-callout tone="warning" [title]="'courses.attendance.qr.renewFailedTitle' | t">
            <p>{{ 'courses.attendance.qr.renewFailedBody' | t }}</p>
          </generic-callout>
        }
        @if (scanUrl(); as url) {
          <generic-qr-code
            size="fill"
            [value]="url"
            [label]="'courses.attendance.qr.codeAlt' | t"
          />
        } @else if (!organizationSlug()) {
          <generic-callout
            tone="warning"
            [title]="'courses.attendance.qr.tokenUnavailableTitle' | t"
          >
            <p>{{ 'courses.attendance.scan.missingOrganization' | t }}</p>
          </generic-callout>
        } @else {
          <div aria-live="polite">
            @if (loadFailed()) {
              <generic-callout
                tone="danger"
                [title]="'courses.attendance.qr.tokenUnavailableTitle' | t"
              >
                <p>{{ 'courses.attendance.qr.tokenUnavailableBody' | t }}</p>
                <generic-button variant="secondary" [disabled]="isLoading()" (click)="retryToken()">
                  {{ 'common.actions.retry' | t }}
                </generic-button>
              </generic-callout>
            } @else {
              <p>{{ 'courses.attendance.qr.tokenLoading' | t }}</p>
              <generic-skeleton variant="text" [lines]="2" aria-hidden="true" />
            }
          </div>
        }
        @if (scanUrl()) {
          <generic-progress
            class="countdown"
            size="sm"
            [value]="remainingSeconds()"
            [max]="windowSeconds()"
            [label]="'courses.attendance.qr.countdown' | t"
          />
        }
      </div>
      <div class="side">
        <div class="counter" aria-live="polite">
          <span class="number">{{ present() }}</span>
          <span class="caption">{{ 'courses.attendance.qr.presentCaption' | t }}</span>
          <span class="total">{{ 'courses.attendance.qr.ofTotal' | t: { total: total() } }}</span>
        </div>
        <generic-callout class="wifi-notice" tone="info">
          <p>{{ 'courses.attendance.qr.wifiNotice' | t }}</p>
        </generic-callout>
      </div>
    </div>
  `,
  styles: `
    .projector {
      display: grid;
      grid-template-columns: minmax(0, 28rem) 1fr;
      gap: 2rem;
      align-items: center;
      justify-items: center;
    }

    .code-box {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      width: 100%;
    }

    .side {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 1.5rem;
      width: 100%;
    }

    .wifi-notice {
      width: 70%;
    }

    .counter {
      display: flex;
      flex-direction: column;
      align-items: center;
      color: var(--text-primary);
    }

    .number {
      font-size: var(--fs-display);
      font-weight: 800;
      line-height: 1;
    }

    .caption {
      font-size: var(--fs-h2);
    }

    .total {
      color: var(--text-secondary);
    }

    @media (max-width: 48rem) {
      .projector {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AttendanceQrProjectorComponent {
  private readonly service = inject(AttendanceService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly tokenStore = inject(TokenStoreService);

  readonly classId = input.required<string>();
  readonly present = input<number>(0);
  readonly total = input<number>(0);

  private readonly token = signal('');
  private readonly tokenClassId = signal('');
  private readonly retryRequests = new Subject<void>();
  protected readonly isLoading = signal(true);
  protected readonly loadFailed = signal(false);
  private readonly expiresAtMs = signal(0);
  /** Warns while the bounded automatic retries are still in progress. */
  protected readonly renewalFailing = signal(false);
  protected readonly windowSeconds = signal(1);
  protected readonly remainingSeconds = signal(0);

  protected readonly organizationSlug = computed(() =>
    attendanceScanSlug(
      organizationSlugFromUrl(this.router.url),
      this.tokenStore.organizationSlug(),
    ),
  );

  /** The QR carries the data in the fragment, so it is neither logged nor sent in a request. */
  protected readonly scanUrl = computed(() => {
    const token = this.token();
    if (!token || this.tokenClassId() !== this.classId() || this.remainingSeconds() <= 0) return '';
    const origin = this.document.location.origin;
    const slug = this.organizationSlug();
    if (!slug) return '';
    return `${origin}${attendanceScanPath(slug)}#c=${encodeURIComponent(this.classId())}&t=${encodeURIComponent(token)}`;
  });

  constructor() {
    toObservable(this.classId)
      .pipe(
        switchMap(id =>
          this.retryRequests.pipe(
            startWith(undefined),
            switchMap(() => {
              this.token.set('');
              this.remainingSeconds.set(0);
              this.loadFailed.set(false);
              this.renewalFailing.set(false);
              if (!this.organizationSlug()) {
                this.isLoading.set(false);
                return EMPTY;
              }
              return this.tokens(id);
            }),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(next => {
        this.tokenClassId.set(this.classId());
        this.renewalFailing.set(false);
        this.token.set(next.token);
        this.isLoading.set(false);
        this.loadFailed.set(false);
        this.remainingSeconds.set(next.expiresInSeconds);
        this.windowSeconds.set(Math.max(1, next.expiresInSeconds));
        this.expiresAtMs.set(Date.now() + next.expiresInSeconds * 1000);
      });

    // The countdown only ticks while a token is on screen.
    toObservable(this.token)
      .pipe(
        switchMap(token => (token ? interval(COUNTDOWN_TICK_MS) : EMPTY)),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() =>
        this.remainingSeconds.set(Math.max(0, (this.expiresAtMs() - Date.now()) / 1000)),
      );
  }

  protected retryToken(): void {
    if (this.isLoading()) return;
    this.retryRequests.next();
  }

  /** Retries transient failures three times; a rejected request waits for a manual retry. */
  private tokens(classId: string): Observable<AttendanceQrToken> {
    const fetchToken = (): Observable<AttendanceQrToken> =>
      defer(() => {
        this.isLoading.set(true);
        return this.service.qrToken(classId);
      }).pipe(
        map(next => {
          if (
            !next.token?.trim() ||
            !Number.isFinite(next.expiresInSeconds) ||
            next.expiresInSeconds <= 0
          ) {
            throw new Error('Invalid attendance QR response');
          }
          return next;
        }),
        retry({
          count: 3,
          delay: (error: unknown, retryCount: number) => {
            if (retryCount >= FAILURES_BEFORE_WARNING) this.renewalFailing.set(true);
            this.loadFailed.set(true);
            const status = errorStatus(error);
            return status === 0 || status >= 500 ? timer(RETRY_DELAY_MS) : throwError(() => error);
          },
        }),
      );
    return fetchToken().pipe(
      expand((current: AttendanceQrToken) =>
        timer(Math.max(MIN_REFETCH_MS, current.expiresInSeconds * 1000)).pipe(
          switchMap(() => fetchToken()),
        ),
      ),
      catchError(() => {
        this.isLoading.set(false);
        this.loadFailed.set(true);
        return EMPTY;
      }),
    );
  }
}
