import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

/**
 * Payload emitted when the user requests a course KPI CSV download.
 */
export interface CourseCsvDownloadRequest {
  /** Identifier of the course to export. */
  courseId: string;
  /** Optional start date of the period (ISO date string, e.g. "2026-09-18"). */
  from?: string;
  /** Optional end date of the period (ISO date string, e.g. "2026-10-18"). */
  to?: string;
  /** Optional custom file name for the downloaded file. */
  filename?: string;
}

/**
 * Presentational button to trigger a course's KPI report CSV download (HU22 / S3-26).
 *
 * In accordance with CLAUDE.md presentational component guidelines, this component
 * manages no HTTP or side-effects directly; it delegates execution to its parent
 * container by emitting {@link download}.
 */
@Component({
  selector: 'app-course-csv-button',
  imports: [GenericButton, TPipe],
  template: `
    <generic-button
      [variant]="variant()"
      [size]="size()"
      [disabled]="isDisabled()"
      (click)="requestDownload()"
    >
      {{
        (downloading() ? 'admin.kpiDashboard.csv.downloading' : 'admin.kpiDashboard.csv.download')
          | t
      }}
    </generic-button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCsvButtonComponent {
  /** Identifier of the course to download KPIs for. */
  readonly courseId = input<string | null | undefined>(undefined);

  /** Whether the download is blocked externally (e.g. invalid date range, SYS-05). */
  readonly disabled = input(false);

  /** Whether a CSV download request is currently in progress. */
  readonly downloading = input(false);

  /** Optional start date of the period (ISO date string, e.g. "2026-09-18"). */
  readonly from = input<string | undefined>(undefined);

  /** Optional end date of the period (ISO date string, e.g. "2026-10-18"). */
  readonly to = input<string | undefined>(undefined);

  /** Optional custom file name for the downloaded file. */
  readonly filename = input<string | undefined>(undefined);

  /** Visual variant of the button. */
  readonly variant = input<
    'primary' | 'secondary' | 'gold' | 'success' | 'danger' | 'ghost' | 'quiet' | 'link'
  >('secondary');

  /** Size of the button. */
  readonly size = input<'sm' | 'md' | 'lg'>('md');

  /** Emitted when the user clicks the button and inputs are valid. */
  readonly download = output<CourseCsvDownloadRequest>();

  /** Whether the button should be disabled for user interaction. */
  readonly isDisabled = computed(
    () => this.disabled() || this.downloading() || !this.courseId()?.trim(),
  );

  /**
   * Triggers the course KPI CSV download event.
   */
  requestDownload(): void {
    const id = this.courseId()?.trim();
    if (this.isDisabled() || !id) {
      return;
    }

    const payload: CourseCsvDownloadRequest = { courseId: id };
    const fromVal = this.from()?.trim();
    if (fromVal && fromVal.length > 0) {
      payload.from = fromVal;
    }
    const toVal = this.to()?.trim();
    if (toVal && toVal.length > 0) {
      payload.to = toVal;
    }
    const filenameVal = this.filename()?.trim();
    if (filenameVal && filenameVal.length > 0) {
      payload.filename = filenameVal;
    }

    this.download.emit(payload);
  }
}
