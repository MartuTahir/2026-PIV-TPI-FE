import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { GenericBadge, GenericButton, GenericCallout, Tone } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { failureAnswer, nextPollDelay } from '../../data-access/calibration.models';
import {
  CourseCalibrationVerificationService,
  verificationErrorCode,
} from '../../data-access/calibration-verification-api';
import {
  CalibrationVerification,
  isFinalVerification,
} from '../../data-access/calibration-verification.models';
import { IdempotencyKeys, mayRetry } from '../../data-access/course-calibration-api';
import { ReasonDrawerComponent } from '../../ui/reason-drawer/reason-drawer.component';

/**
 * "Verificar ahora" for the active calibration of a course: llm-service runs the course Golden Set
 * again against the calibrated model and says whether it is still within tolerance. The teacher
 * gives the reason; the panel follows the verification until it finishes.
 */
@Component({
  selector: 'app-calibration-verification-panel',
  imports: [GenericBadge, GenericButton, GenericCallout, ReasonDrawerComponent, TPipe],
  templateUrl: './calibration-verification-panel.component.html',
  styleUrl: './calibration-verification-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationVerificationPanelComponent {
  private readonly service = inject(CourseCalibrationVerificationService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = input.required<string>();
  /** Whether the teacher may start a verification (read-only teachers only see the result). */
  readonly canWrite = input(false);

  readonly drawerOpen = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  /** The verification this screen started; its detail is followed until it finishes. */
  readonly verificationId = signal<string | null>(null);
  /** The 202 answer, shown until the detail arrives. */
  private readonly started = signal<CalibrationVerification | null>(null);
  private readonly keys = new IdempotencyKeys();
  private pollingSince = 0;

  readonly detail = this.service.verificationResource(() => {
    const verificationId = this.verificationId();
    return verificationId ? { courseId: this.courseId(), verificationId } : undefined;
  });
  readonly current = computed(() => this.detail.value() ?? this.started());
  /** The state on screen may be stale: a started verification whose detail could not be read. */
  readonly readFailed = computed(() => {
    const verification = this.current();
    return !!verification && !isFinalVerification(verification.state) && !!this.detail.error();
  });

  constructor() {
    effect(onCleanup => {
      const verification = this.current();
      if (!verification || isFinalVerification(verification.state)) {
        this.pollingSince = 0;
        return;
      }
      const failure = this.detail.error();
      if (this.detail.isLoading() || (failure && !mayRetry(failure))) {
        return;
      }
      if (this.pollingSince === 0) {
        this.pollingSince = Date.now();
      }
      const timer = setTimeout(
        () => this.detail.reload(),
        nextPollDelay(Date.now() - this.pollingSince),
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** @returns the state in words, never color alone */
  stateText(verification: CalibrationVerification): string {
    return this.i18n.t(`courses.calibration.verification.state.${verification.state}`);
  }

  /** @returns the badge tone that goes with the state text */
  tone(verification: CalibrationVerification): Tone {
    switch (verification.state) {
      case 'PASSED':
        return 'success';
      case 'FAILED_TOLERANCE':
      case 'FAILED_OPERATIONAL':
        return 'danger';
      case 'CANCELLED':
        return 'neutral';
      default:
        return 'secondary';
    }
  }

  /** @returns what the result means for the course, when the detail says it */
  outcomeKey(verification: CalibrationVerification): string | null {
    switch (verification.state) {
      case 'PASSED':
        return 'courses.calibration.verification.outcome.passed';
      case 'FAILED_TOLERANCE':
        return 'courses.calibration.verification.outcome.tolerance';
      case 'FAILED_OPERATIONAL':
        return 'courses.calibration.verification.outcome.operational';
      default:
        return isFinalVerification(verification.state)
          ? null
          : 'courses.calibration.verification.outcome.running';
    }
  }

  openDrawer(): void {
    this.error.set('');
    this.drawerOpen.set(true);
  }

  /** @param reason why the teacher verifies now, kept in the audit trail */
  verify(reason: string): void {
    const courseId = this.courseId();
    this.busy.set(true);
    this.error.set('');
    this.keys
      .send(`verify|${courseId}|${reason}`, key => this.service.trigger(courseId, reason, key))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: verification => {
          this.busy.set(false);
          this.drawerOpen.set(false);
          this.started.set(verification);
          this.verificationId.set(verification.verification_id);
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.error.set(this.i18n.t(this.failureKey(failure)));
        },
      });
  }

  private failureKey(failure: unknown): string {
    const code = verificationErrorCode(failure);
    if (code) {
      return `courses.calibration.verification.errors.${code}`;
    }
    return failureAnswer(failure)?.status === 403
      ? 'courses.calibration.verification.errors.forbidden'
      : 'courses.calibration.verification.errors.generic';
  }
}
