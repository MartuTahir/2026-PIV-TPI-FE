import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { joinSuites } from '../../data-access/dry-run/join-suites';
import { DryRunPanelComponent } from '../../ui/dry-run-panel/dry-run-panel.component';

/**
 * Container of the "3. Probar y publicar" section of the auto-grading page (HU-9.2-T8). It reads
 * the dry-run from `AutoGradingStore`, joins the suites of a completed run with the cards of the
 * form, and turns the panel events into store calls.
 */
@Component({
  selector: 'app-dry-run-section',
  standalone: true,
  imports: [DryRunPanelComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dry-run-section.component.html',
})
export class DryRunSectionComponent {
  readonly store = inject(AutoGradingStore);

  /** Suites of a completed run, with the names the teacher gave them in the form. */
  readonly suites = computed(() => {
    const result = this.store.dryRun().result;
    return result?.status === 'COMPLETED' ? joinSuites(result, this.store.cards()) : [];
  });

  /** Whether there is a dry-run to keep waiting for. */
  readonly canResume = computed(() => this.store.dryRun().dryRunId !== null);
}
