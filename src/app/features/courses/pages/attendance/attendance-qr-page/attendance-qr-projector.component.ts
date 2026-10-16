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

import { defer, expand, interval, retry, switchMap, timer } from 'rxjs';

import { GenericCallout, GenericProgress } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { AttendanceQrToken } from '../../../data-access/attendance/attendance.models';
import { AttendanceService } from '../../../data-access/attendance/attendance.service';
import { AttendanceQrCodeComponent } from '../../../ui/attendance/attendance-qr-code/attendance-qr-code.component';

/** Wait before asking again for a token that could not be fetched. */
const RETRY_DELAY_MS = 2000;

/** Refresh rate of the countdown bar. */
const COUNTDOWN_TICK_MS = 200;

/**
 * What goes on the classroom projector: the rotating QR, a countdown and the big counter. It
 * shows no names and no alerts on purpose, because the whole room sees it.
 */
@Component({
  selector: 'app-attendance-qr-projector',
  standalone: true,
  imports: [AttendanceQrCodeComponent, GenericCallout, GenericProgress, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="projector">
      <div class="code-box">
        @if (scanUrl(); as url) {
          <app-attendance-qr-code [value]="url" [alt]="'courses.attendance.qr.codeAlt' | t" />
        }
        <generic-progress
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

  readonly classId = input.required<string>();
  readonly present = input<number>(0);
  readonly total = input<number>(0);

  private readonly token = signal('');
  private readonly expiresAtMs = signal(0);
  protected readonly windowSeconds = signal(1);
  protected readonly remainingSeconds = signal(0);

  /** The QR carries the data in the fragment, so it is neither logged nor sent in a request. */
  protected readonly scanUrl = computed(() => {
    const token = this.token();
    if (!token) return '';
    const origin = this.document.location.origin;
    return `${origin}/attendance/scan#c=${encodeURIComponent(this.classId())}&t=${encodeURIComponent(token)}`;
  });

  constructor() {
    toObservable(this.classId)
      .pipe(
        switchMap(id => this.tokens(id)),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(next => {
        this.token.set(next.token);
        this.windowSeconds.set(next.expiresInSeconds);
        this.expiresAtMs.set(Date.now() + next.expiresInSeconds * 1000);
      });

    interval(COUNTDOWN_TICK_MS)
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() =>
        this.remainingSeconds.set(Math.max(0, (this.expiresAtMs() - Date.now()) / 1000)),
      );
  }

  /** Fetches a token and, once its time is up, the next one; a failed fetch is retried. */
  private tokens(classId: string) {
    const fetchToken = () =>
      defer(() => this.service.qrToken(classId)).pipe(retry({ delay: RETRY_DELAY_MS }));
    return fetchToken().pipe(
      expand((current: AttendanceQrToken) =>
        timer(current.expiresInSeconds * 1000).pipe(switchMap(() => fetchToken())),
      ),
    );
  }
}
