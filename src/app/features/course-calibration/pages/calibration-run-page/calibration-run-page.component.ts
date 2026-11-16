import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericProgress,
  GenericSkeleton,
  Tone,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CALIBRATION_SCOPE } from '../../data-access/authoring-scope';
import { isFinalRun, nextPollDelay, runTone } from '../../data-access/calibration.models';
import {
  ChallengeCalibrationService,
  mayRetry,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';

/**
 * Follow-up of one calibration run (`/courses/:cohortId/ai-consumption/calibration/runs/:runId`):
 * how far it got and how it ended, in plain words. A passed run is already the course's
 * calibration; one that did not pass says why (what the backend sent) and goes back to the review
 * of the draft it came from. The actions that fix a score arrive with the corrections.
 *
 * It follows the run until it finishes (every 3 s for a minute, then every 10 s).
 */
@Component({
  selector: 'app-calibration-run-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericProgress,
    GenericSkeleton,
    RouterLink,
    TPipe,
  ],
  templateUrl: './calibration-run-page.component.html',
  styleUrl: './calibration-run-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationRunPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly challengeApi = inject(ChallengeCalibrationService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly router = inject(Router);
  private readonly calibration = inject(CALIBRATION_SCOPE, { optional: true });
  private readonly flow = this.calibration?.flow ?? null;

  /** Whose run it is; the admin's routes say `platform`. */
  readonly scope = input<'course' | 'platform'>('course');
  /** Route param. */
  readonly runId = input.required<string>();
  /** The draft this run came from (query param), to go back to its review. */
  readonly draft = input<string | undefined>(undefined);

  readonly platform = computed(() => this.scope() === 'platform' && this.flow !== null);
  readonly courseId = computed(() => (this.platform() ? undefined : this.facade.cohort()?.id));
  readonly canWrite = computed(() => this.facade.canWrite());
  private readonly courseRun = this.challengeApi.runResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, runId: this.runId() } : undefined;
  }, QUIET_WIRE);
  private readonly platformRun = this.flow?.run(() => (this.platform() ? this.runId() : undefined));
  /** The page shows a failed read of the run itself (the course's, or the platform's). */
  readonly run = {
    value: computed(() => (this.platform() ? this.platformRun?.value() : this.courseRun.value())),
    error: computed(() => (this.platform() ? this.platformRun?.error() : this.courseRun.error())),
    isLoading: computed(() =>
      this.platform() ? !!this.platformRun?.isLoading?.() : this.courseRun.isLoading(),
    ),
    reload: (): void =>
      void (this.platform() ? this.platformRun?.reload() : this.courseRun.reload()),
  };

  readonly current = computed(() => this.run.value());
  readonly finished = computed(() => {
    const run = this.current();
    return !!run && isFinalRun(run.state);
  });
  readonly passed = computed(() => this.current()?.state === 'PASSED');
  /** A run that ended without becoming the calibration: it did not pass, failed, expired or stopped. */
  readonly notPassed = computed(() => this.finished() && !this.passed());

  /** Why it did not pass, as the backend says it: the technical detail or the verdict text. */
  readonly reason = computed(() => {
    const run = this.current();
    return (run?.failure_detail ?? run?.reason ?? '').trim();
  });

  readonly backHref = computed(() => {
    if (this.platform()) return this.calibration?.launchLink().join('/') ?? '/admin/llm/golden-set';
    const base = `/courses/${this.courseId() ?? ''}/ai-consumption/calibration`;
    return this.draft() ? `${base}/review/${this.draft()}` : base;
  });
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));

  /** How far the run got, from 0 to 100. */
  readonly progressValue = computed(() => {
    const run = this.current();
    if (!run) return 0;
    return run.progress ?? (run.state === 'PASSED' ? 100 : 0);
  });

  /** When the page started following the run, to slow the polling down. */
  private pollingSince = 0;

  constructor() {
    effect(onCleanup => {
      const run = this.current();
      if (!run || isFinalRun(run.state)) {
        this.pollingSince = 0;
        return;
      }
      // A failure that asking again will not fix (a 403 or a 404) stops polling.
      const failure = this.run.error();
      if (this.run.isLoading() || (failure && !mayRetry(failure))) return;
      if (this.pollingSince === 0) this.pollingSince = Date.now();
      const timer = setTimeout(
        () => this.run.reload(),
        nextPollDelay(Date.now() - this.pollingSince),
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** @returns the run's state with text, never color alone */
  stateText(): string {
    const run = this.current();
    if (!run) return '';
    return run.state === 'RUNNING'
      ? this.i18n.t('calibrationFlow.run.running', { progress: run.progress ?? 0 })
      : this.i18n.t(`calibrationFlow.run.state.${run.state}`);
  }

  stateTone(): Tone {
    const run = this.current();
    return run ? runTone(run.state) : 'neutral';
  }

  /** @param value an ISO instant @returns it with the configured regional format, or a dash */
  date(value: string | undefined): string {
    return value ? this.regionalFormat.dateTime(value) : '—';
  }
}
