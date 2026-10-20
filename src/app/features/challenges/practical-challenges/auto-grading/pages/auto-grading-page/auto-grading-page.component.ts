import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDrawer,
  GenericEmptyState,
  GenericSkeleton,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { TPipe } from '../../../../../../core/i18n/t.pipe';

import { languageDefinition } from '../../../data-access/language-registry';
import { AUTO_GRADING_HELP_TOPICS } from '../../help-topics';
import { LeaveConfirmable } from '../../../../data-access/unsaved-changes.guard';
import { WorkspaceFileDto } from '../../../data-access/practical-challenges.models';
import { AutoGradingStore } from '../../data-access/auto-grading.store';
import { GradingYamlParseError, patchGradingExecution } from '../../data-access/grading-yaml.util';
import { ExecutionLimitsFormComponent } from '../../ui/execution-limits-form/execution-limits-form.component';
import { TestCardsSectionComponent } from '../test-cards-section/test-cards-section.component';

/**
 * Container page for the "Ejecución y límites" step of practical challenge authoring (HU-8.1).
 *
 * Coordinates loading and error states from `AutoGradingStore` and passes domain data
 * down to the presentational `ExecutionLimitsFormComponent` and the test cards section (HU-8.3).
 */
@Component({
  selector: 'app-auto-grading-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDrawer,
    GenericEmptyState,
    GenericSkeleton,
    GenericTitle,
    HelpHintComponent,
    ExecutionLimitsFormComponent,
    OverlayFocusDirective,
    TestCardsSectionComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auto-grading-page.component.html',
  styleUrl: './auto-grading-page.component.css',
})
export class AutoGradingPageComponent implements OnDestroy, LeaveConfirmable {
  readonly store = inject(AutoGradingStore);
  protected readonly help = AUTO_GRADING_HELP_TOPICS;

  readonly challengeId = input<string | null>(null);
  readonly languageCode = input('JAVA');
  /** Class/method card selectors parse JUnit; other languages author file tests in the template. */
  readonly javaTestSelectors = computed(
    () => languageDefinition(this.languageCode()).javaTestSelectors,
  );
  readonly gradingYaml = input<string | null>(null);
  /** Working copy of the template files; the tests section reads its test classes from them. */
  readonly testFiles = input<readonly WorkspaceFileDto[]>([]);
  readonly gradingYamlChange = output<string>();

  readonly patchError = signal(false);
  readonly drawerOpen = signal(false);
  readonly selectedProfileName = computed(
    () =>
      this.store.profiles().find(p => p.id === this.store.selectedProfileId())?.displayName ?? null,
  );
  readonly isYamlInvalid = computed(() => this.store.yamlInvalid() || this.patchError());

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
        this.patchError.set(false);
        this.store.reset();
        this.store.setLanguage(this.languageCode());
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
        this.patchError.set(false);
        if (yaml !== this.lastEmittedYaml) {
          this.lastEmittedYaml = null;
          untracked(() => {
            this.store.applyGradingYaml(yaml);
          });
        }
      }
    });
  }

  ngOnDestroy(): void {
    this.patchError.set(false);
    this.store.reset();
  }

  onProfileChange(profileId: string): void {
    const previous = this.store.selectedProfileId();
    this.store.selectProfile(profileId);
    this.emitPatch(() => {
      if (previous) {
        this.store.selectProfile(previous);
      }
    });
  }

  onTimeoutChange(timeoutSec: number): void {
    const previous = this.store.timeoutSec();
    this.store.setTimeoutSec(timeoutSec);
    this.emitPatch(() => {
      if (previous !== null) {
        this.store.setTimeoutSec(previous);
      }
    });
  }

  onMemoryChange(memoryMb: number): void {
    const previous = this.store.memoryMb();
    this.store.setMemoryMb(memoryMb);
    this.emitPatch(() => {
      if (previous !== null) {
        this.store.setMemoryMb(previous);
      }
    });
  }

  private emitPatch(revert: () => void): void {
    const profile = this.store.selectedProfileId();
    const timeoutSec = this.store.timeoutSec();
    const memoryMb = this.store.memoryMb();
    if (!profile || timeoutSec === null || memoryMb === null) {
      return;
    }
    const currentYaml = this.gradingYaml();
    try {
      const patched = patchGradingExecution(currentYaml, {
        profile,
        timeoutSec,
        memoryMb,
      });
      this.lastEmittedYaml = patched;
      this.patchError.set(false);
      this.gradingYamlChange.emit(patched);
    } catch (error) {
      if (error instanceof GradingYamlParseError) {
        revert();
        this.patchError.set(true);
        return;
      }
      throw error;
    }
  }

  /**
   * TODO(follow-up): Wire unsaved changes tracking once saving is implemented.
   * The form will read/write `tests/grading.yml` through G05's `template/files` and `template/sync`.
   */
  canLeave(_targetUrl?: string): boolean {
    return true;
  }
}
