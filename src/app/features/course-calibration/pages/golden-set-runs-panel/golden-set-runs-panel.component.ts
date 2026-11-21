import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericButtonStyle, GenericSkeleton, Tone } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HistoryRun, isFinalRun, meetsPar14, runTone } from '../../data-access/calibration.models';
import { CourseCalibrationRunsService, QUIET_WIRE } from '../../data-access/course-calibration-api';

/** The newest runs of the course the panel looks at (the backend serves up to 100 per page). */
export const RUNS_LOOKED_AT = 100;

/**
 * The calibration runs of the course that used one Golden Set version, newest first, with their
 * verdict, plus the way to calibrate with it. A Golden Set does not run by itself: a calibration
 * run uses it, and its page follows the run until it finishes.
 */
@Component({
  selector: 'app-golden-set-runs-panel',
  imports: [GenericBadge, GenericButtonStyle, GenericSkeleton, RouterLink, TPipe],
  templateUrl: './golden-set-runs-panel.component.html',
  styleUrl: './golden-set-runs-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetRunsPanelComponent {
  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly courseId = input.required<string>();
  readonly goldenSetVersionId = input.required<string>();
  /** Only a published version can be calibrated with. */
  readonly published = input(false);
  /** Whether the teacher may start a calibration. */
  readonly canWrite = input(false);

  readonly looked = RUNS_LOOKED_AT;
  /** The panel says so itself when the runs cannot be read. */
  readonly history = this.runs.historyResource(
    () => ({
      courseId: this.courseId(),
      page: 0,
      size: RUNS_LOOKED_AT,
    }),
    QUIET_WIRE,
  );
  readonly used = computed<HistoryRun[]>(() =>
    (this.history.value()?.items ?? []).filter(
      run => run.golden_set_version_id === this.goldenSetVersionId(),
    ),
  );

  /** @param run a run @returns its detail page */
  link(run: HistoryRun): string[] {
    return ['/courses', this.courseId(), 'ai-consumption', 'calibration', 'runs', run.id];
  }

  /** @param run a run @returns its state (and PAR-14 verdict when finished) in words */
  stateText(run: HistoryRun): string {
    const state = this.i18n.t(`courses.calibration.run.state.${run.state}`);
    if (!isFinalRun(run.state) || run.mae_final === undefined) {
      return state;
    }
    const verdict = meetsPar14(run)
      ? 'courses.calibration.run.pass'
      : 'courses.calibration.run.fail';
    return `${state} · ${this.i18n.t(verdict)}`;
  }

  tone(run: HistoryRun): Tone {
    return runTone(run.state);
  }

  /** @param run a run @returns when it was created, with the configured regional format */
  date(run: HistoryRun): string {
    return run.created_at ? this.regionalFormat.dateTime(run.created_at) : '—';
  }
}
