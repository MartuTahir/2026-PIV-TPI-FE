import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { ReportExportTracker } from '../../services/report-export-tracker.service';
import { ReportExportPanelComponent } from '../../ui/report-export-panel/report-export-panel.component';

/**
 * Asynchronous report exports (HU09, 09-T2): asks the server for a file and follows it until it is
 * ready to download. Smart wrapper of the export panel; it owns its own tracker, so leaving the
 * screen that shows it stops following every export.
 */
@Component({
  selector: 'app-report-export-section',
  standalone: true,
  imports: [ReportExportPanelComponent],
  providers: [ReportExportTracker],
  template: `
    <app-report-export-panel
      [jobs]="reportExports.jobs()"
      [submitting]="reportExports.submitting()"
      [downloadingJobId]="reportExports.downloadingJobId()"
      [error]="reportExports.error()"
      [readyJob]="reportExports.readyJob()"
      (exportRequested)="reportExports.request($event)"
      (downloadRequested)="reportExports.download($event)"
      (readyDismissed)="reportExports.dismissReady()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportExportSectionComponent {
  readonly reportExports = inject(ReportExportTracker);
}
