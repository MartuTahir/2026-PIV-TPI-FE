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

import { EMPTY, defer, expand, interval, retry, switchMap, timer } from 'rxjs';

import { GenericCallout, GenericProgress, GenericQrCode } from '@2026-p4-fe/ui';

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
  imports: [GenericCallout, GenericProgress, GenericQrCode, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="projector">
      <div class="code-box">
        @if (renewalFailing()) {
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
        }
        <generic-progress
          class="countdown"
          size="sm"
          [value]="remainingSeconds()"
          [max]="windowSeconds()"
          [label]="'courses.attendance.qr.countdown' | t"
        />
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
    /* The bar slides between two ticks, so it reads as continuous. */
    :host ::ng-deep .countdown .tpi-bar > span {
      transition: width 100ms linear;
    }

    @media (prefers-reduced-motion: reduce) {
      :host ::ng-deep .countdown .tpi-bar > span {
        transition: none;
      }
    }

    .projector {
      display: grid;
      grid-template-columns: minmax(16rem, 28rem) 1fr;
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
      font-size: 8rem;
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
  private readonly expiresAtMs = signal(0);
  /** The token could not be renewed several times in a row; it keeps being retried. */
  protected readonly renewalFailing = signal(false);
  protected readonly windowSeconds = signal(1);
  protected readonly remainingSeconds = signal(0);

  /** The QR carries the data in the fragment, so it is neither logged nor sent in a request. */
  protected readonly scanUrl = computed(() => {
    const token = this.token();
    if (!token) return '';
    const origin = this.document.location.origin;
    const slug = attendanceScanSlug(
      organizationSlugFromUrl(this.router.url),
      this.tokenStore.organizationSlug(),
    );
    if (!slug) return '';
    return `${origin}${attendanceScanPath(slug)}#c=${encodeURIComponent(this.classId())}&t=${encodeURIComponent(token)}`;
  });

  constructor() {
    toObservable(this.classId)
      .pipe(
        switchMap(id => this.tokens(id)),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(next => {
        this.renewalFailing.set(false);
        this.token.set(next.token);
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

  /**
   * Fetches a token and, once its time is up, the next one. A failed fetch is retried (the request
   * is quiet, so no toast on each try); after a few failures in a row the projector says so.
   */
  private tokens(classId: string) {
    const fetchToken = () =>
      defer(() => this.service.qrToken(classId)).pipe(
        retry({
          delay: (_error: unknown, retryCount: number) => {
            if (retryCount >= FAILURES_BEFORE_WARNING) this.renewalFailing.set(true);
            return timer(RETRY_DELAY_MS);
          },
        }),
      );
    return fetchToken().pipe(
      expand((current: AttendanceQrToken) =>
        timer(Math.max(MIN_REFETCH_MS, current.expiresInSeconds * 1000)).pipe(
          switchMap(() => fetchToken()),
        ),
      ),
    );
  }
}
