import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { WorkspaceFileDto } from '../../../data-access/practical-challenges.models';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { PublishState } from '../../data-access/publish-state';
import { DryRunDisabledReason } from '../../data-access/dry-run/dry-run.store-slice';
import { joinSuites } from '../../data-access/dry-run/join-suites';
import {
  countClassMethodsErrors,
  validateClassMethods,
} from '../../data-access/test-tree/class-methods-validation';
import { testTreeFromFiles } from '../../data-access/test-tree/test-tree-from-files';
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

  /** Working copy of the template files; its private tests are the tree the classes must be in. */
  readonly testFiles = input<readonly WorkspaceFileDto[]>([]);

  /** Outcome of the last publish, which the authoring page writes back. */
  readonly publishState = input<PublishState>('idle');

  /** The teacher asks to publish the correction, once a full-score run unlocked it. */
  readonly publish = output<void>();

  /**
   * Whether a card has a class or methods error. Those are validated against the test tree, which
   * the store does not hold, so the store reason does not include them.
   */
  private readonly hasClassMethodsErrors = computed(() => {
    const classes = testTreeFromFiles(this.testFiles());
    const tree = { status: classes.length > 0 ? ('tree' as const) : ('manual' as const), classes };
    return this.store
      .cards()
      .some(card => countClassMethodsErrors(validateClassMethods(card, tree)) > 0);
  });

  /** The store reason, with the class and methods errors in the place of the card errors. */
  readonly disabledReason = computed((): DryRunDisabledReason | null => {
    const reason = this.store.dryRunDisabledReason();
    return (reason === null || reason === 'sandboxInvalid' || reason === 'noTarget') &&
      this.hasClassMethodsErrors()
      ? 'cardErrors'
      : reason;
  });

  /** Suites of a completed run, with the names the teacher gave them in the form. */
  readonly suites = computed(() => {
    const result = this.store.dryRun().result;
    return result?.status === 'COMPLETED' ? joinSuites(result, this.store.cards()) : [];
  });

  /** Whether there is a dry-run to keep waiting for. */
  readonly canResume = computed(() => this.store.dryRun().dryRunId !== null);

  /**
   * Starts the dry-run unless a card has an error the store does not see.
   */
  run(): void {
    if (this.disabledReason() === null) {
      this.store.start();
    }
  }
}
