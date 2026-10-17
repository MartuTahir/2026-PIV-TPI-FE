import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { LeaveConfirmable } from '../../../../data-access/unsaved-changes.guard';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { patchGradingExecution } from '../../data-access/grading-yaml.util';
import { ExecutionLimitsFormComponent } from '../../ui/execution-limits-form/execution-limits-form.component';

/**
 * Container page for the "Ejecución y límites" step of practical challenge authoring (HU-8.1).
 *
 * Coordinates loading and error states from `AutoGradingStore` and passes domain data
 * down to the presentational `ExecutionLimitsFormComponent`.
 */
@Component({
  selector: 'app-auto-grading-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericSkeleton,
    GenericTitle,
    ExecutionLimitsFormComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auto-grading-page.component.html',
  styleUrl: './auto-grading-page.component.css',
})
export class AutoGradingPageComponent implements OnDestroy, LeaveConfirmable {
  readonly store = inject(AutoGradingStore);

  readonly challengeId = input<string | null>(null);
  readonly gradingYaml = input<string | null>(null);
  readonly gradingYamlChange = output<string>();

  private lastEmittedYaml: string | null = null;

  constructor() {
    let previousId: string | null | undefined = undefined;

    effect(() => {
      const currentId = this.challengeId();
      if (previousId !== undefined && currentId === previousId) {
        return;
      }
      previousId = currentId;
      untracked(() => {
        this.store.reset();
        this.store.applyGradingYaml(this.gradingYaml());
        this.store.loadProfiles();
      });
    });

    let previousYaml: string | null | undefined = undefined;
    effect(() => {
      const yaml = this.gradingYaml();
      if (previousYaml === undefined) {
        previousYaml = yaml;
        return;
      }
      if (yaml !== previousYaml) {
        previousYaml = yaml;
        if (yaml !== this.lastEmittedYaml) {
          untracked(() => {
            this.store.applyGradingYaml(yaml);
          });
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.store.reset();
  }

  onProfileChange(profileId: string): void {
    this.store.selectProfile(profileId);
    this.emitPatch();
  }

  onTimeoutChange(timeoutSec: number): void {
    this.store.setTimeoutSec(timeoutSec);
    this.emitPatch();
  }

  onMemoryChange(memoryMb: number): void {
    this.store.setMemoryMb(memoryMb);
    this.emitPatch();
  }

  private emitPatch(): void {
    const profile = this.store.selectedProfileId();
    const timeoutSec = this.store.timeoutSec();
    const memoryMb = this.store.memoryMb();
    if (!profile || timeoutSec === null || memoryMb === null) {
      return;
    }
    const currentYaml = this.gradingYaml();
    const patched = patchGradingExecution(currentYaml, {
      profile,
      timeoutSec,
      memoryMb,
    });
    this.lastEmittedYaml = patched;
    this.gradingYamlChange.emit(patched);
  }

  /**
   * TODO(follow-up): Wire unsaved changes tracking once saving is implemented.
   * The form will read/write `tests/grading.yml` through G05's `template/files` and `template/sync`.
   */
  canLeave(_targetUrl?: string): boolean {
    return true;
  }
}
